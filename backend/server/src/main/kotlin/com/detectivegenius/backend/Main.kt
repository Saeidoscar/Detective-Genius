package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.RateLimiter
import io.ktor.server.engine.embeddedServer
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

    // Identity is only wired when there is a database to keep it in. Without one the
    // process still serves health and meta, and `meta` says guestAccounts: false
    // instead of offering routes that could only fail.
    val authSurface = database?.let { db ->
        AuthSurface(
            service = AuthService(
                database = db,
                settings = config.auth,
                limiter = RateLimiter(),
            ),
        )
    }

    val server = embeddedServer(
        factory = Netty,
        host = config.host,
        port = config.port,
    ) {
        detectiveGeniusModule(config, ServerDeps(readiness, authSurface))
    }

    Runtime.getRuntime().addShutdownHook(
        Thread {
            log.info("shutting down (env {})", config.environment.label)
            runCatching { server.stop(1_000, 5_000) }
            runCatching { database?.close() }
        },
    )

    log.info(
        "detective-genius backend listening on {}:{} (env {}, migrations on start: {}, database: {}, identity: {})",
        config.host,
        config.port,
        config.environment.label,
        config.migrateOnStart,
        if (database == null) "none" else "configured",
        if (authSurface == null) "disabled" else "guest sessions",
    )

    server.start(wait = true)
}
