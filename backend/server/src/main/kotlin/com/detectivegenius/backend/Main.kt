package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.RateLimiter
import com.detectivegenius.backend.match.MatchService
import com.detectivegenius.backend.match.MatchSurface
import com.detectivegenius.backend.realtime.MatchHub
import com.detectivegenius.backend.realtime.MatchSocket
import com.detectivegenius.backend.realtime.RealtimeSettings
import com.detectivegenius.backend.realtime.RealtimeSurface
import com.detectivegenius.backend.audit.AuditTrail
import com.detectivegenius.backend.realtime.RoundClock
import com.detectivegenius.backend.room.JoinThrottle
import com.detectivegenius.backend.room.RoomService
import com.detectivegenius.backend.room.RoomSurface
import io.ktor.server.engine.embeddedServer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import io.ktor.server.netty.Netty
import org.slf4j.LoggerFactory
import kotlin.system.exitProcess

/**
 * Start the online backend.
 *
 * The order is the design: configuration is validated before a socket exists;
 * migrations run before the server accepts a request (when the policy says so);
 * readiness is wired to the same [Database] the rest of the process will use; and
 * shutdown closes the pool after the server stops taking work.
 *
 * Exit codes are part of the contract for a supervisor: `2` means the environment
 * is wrong and no retry can fix it, `3` means the schema could not be brought up to
 * date. Anything else is a crash with a stack trace in the log.
 */
fun main() {
    val log = LoggerFactory.getLogger("com.detectivegenius.backend.Main")

    val config = try {
        AppConfig.fromEnvironment(System.getenv())
    } catch (e: ConfigException) {
        log.error("refusing to start — the environment is not valid:\n{}", e.problems.joinToString("\n") { "  - $it" })
        exitProcess(2)
    }

    // Only the Windows distribution sets this. Acquire before migrations or clocks run.
    val control = System.getenv("DG_CONTROL_DIR")?.let { WindowsControl.acquire(java.nio.file.Path.of(it)) }

    val database = config.database?.let { Database(it) }

    if (database != null && config.migrateOnStart) {
        try {
            val outcome = database.migrate()
            log.info("schema ready: {} migration(s) applied, version {}", outcome.applied, outcome.currentVersion)
        } catch (e: Exception) {
            log.error("refusing to start — migrations failed", e)
            database.close()
            exitProcess(3)
        }
    }

    val readiness = ReadinessProbe {
        database?.probe() ?: ProbeResult(false, "no-database-configured")
    }

    // One limiter for the whole process: identity and rooms share the map, so a caller
    // cannot double their allowance by spreading attempts across features.
    val limiter = RateLimiter()

    // Identity and rooms are only wired when there is a database to keep them in. Without
    // one the process still serves health and meta, and `meta` says guestAccounts/rooms:
    // false instead of offering routes that could only fail.
    val authSurface = database?.let { db ->
        AuthSurface(
            service = AuthService(
                database = db,
                settings = config.auth,
                limiter = limiter,
            ),
        )
    }
    // The socket's registry comes before the rooms: the match service nudges it after every
    // accepted mutation, the socket route reads from it, and since Phase 8 the room service asks
    // it who is connected and ends a socket when a host removes or bans somebody. One instance,
    // one process (see ONL-5).
    val hub = MatchHub()
    val roomSurface = database?.let { db ->
        RoomSurface(
            service = RoomService(
                database = db,
                policy = config.rooms,
                limiter = limiter,
                presence = hub,
                trackLobby = true,
            ),
            auth = requireNotNull(authSurface).service,
        )
    }
    val realtimeSettings = RealtimeSettings(
        // A socket frame is a small JSON object; the HTTP cap is the ceiling, not the target.
        maxFrameBytes = config.maxRequestBytes.coerceAtMost(64L * 1024),
        maxFrameChars = config.maxRequestBytes.coerceAtMost(64L * 1024).toInt(),
        // The clock runs in production and not in tests: a test that wants a tick asks for one.
        clockInterval = java.time.Duration.ofSeconds(5),
    )

    // Matches need rooms and identity, and they carry the build version so a future resume
    // can refuse a snapshot written by another engine build.
    val matchService = roomSurface?.let { _ ->
        MatchService(
            database = requireNotNull(database),
            engineVersion = config.buildVersion,
            events = hub,
        )
    }
    val matchSurface = matchService?.let { service ->
        MatchSurface(
            service = service,
            auth = requireNotNull(authSurface).service,
        )
    }

    // The round clock's scope outlives any single request; it is cancelled with the process,
    // after the server stops taking connections.
    val realtimeScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    val realtimeSurface = matchService?.let { service ->
        RealtimeSurface(
            socket = MatchSocket(
                auth = requireNotNull(authSurface).service,
                matches = service,
                hub = hub,
                // Its own limiter instance: a socket budget must not spend the room-join budget.
                limiter = RateLimiter(),
                settings = realtimeSettings,
            ),
            roundClock = RoundClock(service, realtimeSettings),
        ).also { surface -> surface.roundClock.start(realtimeScope) }
    }

    // The work that is nobody's request: a waiting room past its expiry, and a match left running
    // by a restart. Both used to happen only when a player poked the API, which on a laptop that
    // is rebooted means "a room that stays joinable" and "a table that never moves again".
    val auditTrail = AuditTrail()
    // The throttle's own retention is seven days (a record that cannot refuse anything is a log of
    // typed mistakes); the audit window is the operator's number. Both are "old rows", one task.
    val joinThrottle = JoinThrottle()
    val housekeeping = if (roomSurface != null && matchService != null) {
        Housekeeping(
            interval = HOUSEKEEPING_INTERVAL,
            sweepRooms = { roomSurface.service.sweepExpired() },
            warmUpMatches = { matchService.warmUp() },
            pruneHistory = {
                val db = requireNotNull(database)
                auditTrail.pruneOlderThan(db, config.auditRetentionDays) + joinThrottle.pruneOlderThan(db)
            },
        ).also { it.start(realtimeScope) }
    } else {
        null
    }

    val server = embeddedServer(
        factory = Netty,
        host = config.host,
        port = config.port,
    ) {
        detectiveGeniusModule(
            config,
            ServerDeps(readiness, authSurface, roomSurface, matchSurface, realtimeSurface),
        )
    }

    Runtime.getRuntime().addShutdownHook(
        Thread {
            log.info("shutting down (env {})", config.environment.label)
            runCatching { realtimeScope.cancel() }
            runCatching { server.stop(1_000, 5_000) }
            runCatching { database?.close() }
            control?.close()
        },
    )

    log.info(
        "detective-genius backend listening on {}:{} (env {}, migrations on start: {}, database: {}, identity: {}, rooms: {}, matches: {})",
        config.host,
        config.port,
        config.environment.label,
        config.migrateOnStart,
        if (database == null) "none" else "configured",
        if (authSurface == null) "disabled" else "guest sessions",
        if (roomSurface == null) "disabled" else "rooms",
        if (matchSurface == null) "disabled" else "engine ${config.buildVersion}",
    )
    // Said out loud at boot, because the failure it prevents is silent: without trust, every
    // request behind a proxy shares the proxy's address as its rate-limit key.
    log.info(
        "housekeeping: {} (room expiry, match warm-up, retention {})",
        housekeeping?.let { "every ${HOUSEKEEPING_INTERVAL.toSeconds()}s" } ?: "disabled",
        if (config.auditRetentionDays == 0) "off: audit events are kept forever" else "${config.auditRetentionDays}d",
    )
    // Said out loud at boot, because the failure it prevents is silent: without trust, every
    // request behind a proxy shares the proxy's address as its rate-limit key.
    log.info(
        "proxy trust: {}",
        if (config.trustedProxies.isConfigured) config.trustedProxies.describe() else "none (forwarded headers are ignored)",
    )

    if (control == null) {
        server.start(wait = true)
    } else {
        server.start(wait = false)
        control.awaitStop()
        exitProcess(0) // use the same shutdown hook as Ctrl+C
    }
}

/**
 * How often housekeeping runs.
 *
 * A minute, not a second: both jobs are coarse by nature (a room's TTL is hours, a match warm-up
 * repairs a restart), and the sweep is one `UPDATE` that matches nothing on a quiet server. The
 * round clock keeps its own five-second cadence — that one is gameplay.
 */
private val HOUSEKEEPING_INTERVAL: java.time.Duration = java.time.Duration.ofSeconds(60)
