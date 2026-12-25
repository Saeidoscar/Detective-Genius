package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthSettings
import com.detectivegenius.backend.room.RoomPolicy
import java.net.URI
import java.time.Duration

/**
 * Configuration, validated once, before anything binds a socket.
 *
 * The rule this file enforces is "fail fast and say why": a missing or nonsensical
 * setting produces a [ConfigException] listing **every** problem at once, so a
 * deployment is not debugged one restart at a time. Nothing here reads a file: the
 * values come from the environment, and production values are supplied by the
 * deployment, never by the repository (plan §4.1, §17 rule 9).
 */
class ConfigException(val problems: List<String>) :
    RuntimeException("invalid configuration:\n" + problems.joinToString("\n") { " - $it" })

data class DatabaseConfig(
    val url: String,
    val user: String,
    val password: String,
    val poolMin: Int,
    val poolMax: Int,
)

data class AppConfig(
    val environment: Environment,
    val host: String,
    val port: Int,
    val publicBaseUrl: String,
    val database: DatabaseConfig?,
    val migrateOnStart: Boolean,
    val corsAllowedOrigins: List<String>,
    val logLevel: String,
    val maxRequestBytes: Long,
    val buildVersion: String,
    /**
     * Token lifetimes and abuse limits. Defaulted so a test that builds a config for
     * the health endpoints does not have to know about sessions.
     */
    val auth: AuthSettings = AuthSettings(),
    /** Room lifetimes, capacity defaults and abuse limits. */
    val rooms: RoomPolicy = RoomPolicy(),
    /**
     * Which peers may tell this server where a request came from (Phase 9).
     *
     * Empty by default, and empty means *nothing* is trusted: with no proxy configured, a
     * `X-Forwarded-For` header is a client's wish, not a fact. A deployment behind Caddy or nginx
     * sets `TRUSTED_PROXIES` to that proxy's address or subnet.
     */
    val trustedProxies: ProxyTrust = ProxyTrust.NONE,
    /**
     * How long `audit_events` is kept (`ONL-7`).
     *
     * Ninety days by default: long enough for an incident to be investigated a quarter later, short
     * enough that a laptop's disk is not a permanent record of every sign-in. `0` keeps everything
     * forever, and says so in the boot log, because "the trail is unbounded" is a fact an operator
     * should be told rather than discover.
     */
    val auditRetentionDays: Int = DEFAULT_AUDIT_RETENTION_DAYS,
) {
    enum class Environment(val label: String) {
        DEVELOPMENT("development"),
        TEST("test"),
        PRODUCTION("production"),
    }

    val isProduction: Boolean get() = environment == Environment.PRODUCTION

    companion object {
        /** 1 MB, matching the LAN host's cap (`EmbeddedHttpServer.MAX_PAYLOAD_BYTES`). */
        const val DEFAULT_MAX_REQUEST_BYTES = 1_048_576L

        /** Ninety days. See [AppConfig.auditRetentionDays] for why this number. */
        const val DEFAULT_AUDIT_RETENTION_DAYS = 90

        private val LOG_LEVELS = setOf("TRACE", "DEBUG", "INFO", "WARN", "ERROR")

        fun fromEnvironment(raw: Map<String, String>): AppConfig {
            val problems = mutableListOf<String>()

            fun value(name: String): String? = raw[name]?.trim()?.takeUnless { it.isEmpty() }

            val environment = when (val text = value("APP_ENV")?.lowercase() ?: "development") {
                "development" -> Environment.DEVELOPMENT
                "test" -> Environment.TEST
                "production" -> Environment.PRODUCTION
                else -> {
                    problems += "APP_ENV='$text' is not one of development, test, production"
                    Environment.DEVELOPMENT
                }
            }

            val host = value("APP_HOST") ?: "0.0.0.0"

            val port = intInRange(value("APP_PORT"), 8080, 1..65_535, "APP_PORT", problems)

            val publicBaseUrl = value("PUBLIC_BASE_URL") ?: "http://localhost:8080"
            problems += urlProblems(publicBaseUrl, "PUBLIC_BASE_URL")

            val maxRequestBytes = longInRange(
                value("MAX_REQUEST_BYTES"),
                DEFAULT_MAX_REQUEST_BYTES,
                1_024L..16_777_216L,
                "MAX_REQUEST_BYTES",
                problems,
            )

            val logLevel = (value("LOG_LEVEL") ?: "INFO").uppercase()
            if (logLevel !in LOG_LEVELS) {
                problems += "LOG_LEVEL='$logLevel' is not one of ${LOG_LEVELS.joinToString(", ")}"
            }

            val origins = (value("CORS_ALLOWED_ORIGINS") ?: "")
                .split(",")
                .map { it.trim() }
                .filter { it.isNotEmpty() }
            origins.forEach { origin -> problems += urlProblems(origin, "CORS_ALLOWED_ORIGINS entry '$origin'") }

            val databaseUrl = value("DATABASE_URL")
            val databaseUser = value("DATABASE_USER")
            val databasePassword = value("DATABASE_PASSWORD")
            val database = when {
                databaseUrl == null -> {
                    if (environment == Environment.PRODUCTION) {
                        problems += "DATABASE_URL is required when APP_ENV=production"
                    }
                    if (databaseUser != null || databasePassword != null) {
                        problems += "DATABASE_USER/DATABASE_PASSWORD are set without DATABASE_URL"
                    }
                    null
                }
                !databaseUrl.startsWith("jdbc:postgresql://") -> {
                    problems += "DATABASE_URL must be a jdbc:postgresql:// URL"
                    null
                }
                databaseUser == null || databasePassword == null -> {
                    problems += "DATABASE_URL requires DATABASE_USER and DATABASE_PASSWORD"
                    null
                }
                else -> {
                    val poolMin = intInRange(value("DB_POOL_MIN"), 2, 0..32, "DB_POOL_MIN", problems)
                    val poolMax = intInRange(value("DB_POOL_MAX"), 10, 1..32, "DB_POOL_MAX", problems)
                    if (poolMin > poolMax) {
                        problems += "DB_POOL_MIN ($poolMin) must not exceed DB_POOL_MAX ($poolMax)"
                    }
                    DatabaseConfig(databaseUrl, databaseUser, databasePassword, poolMin, poolMax)
                }
            }

            val trustedProxies = when (val raw = value("TRUSTED_PROXIES")) {
                null -> ProxyTrust.NONE
                else -> ProxyTrust.parse(raw).getOrElse { failure ->
                    problems += "TRUSTED_PROXIES: ${failure.message}"
                    ProxyTrust.NONE
                }
            }

            val auditRetentionDays = intInRange(
                value("AUDIT_RETENTION_DAYS"),
                DEFAULT_AUDIT_RETENTION_DAYS,
                0..3_650,
                "AUDIT_RETENTION_DAYS",
                problems,
            )

            val auth = authSettings({ name -> value(name) }, problems)
            val rooms = roomPolicy({ name -> value(name) }, problems)

            val migrateRaw = value("DB_MIGRATE_ON_START")
            val migrateOnStart = when {
                migrateRaw == null && environment == Environment.PRODUCTION -> {
                    // A production process must state its migration policy; guessing
                    // is how a schema changes during a rollback.
                    problems += "DB_MIGRATE_ON_START must be set explicitly (true or false) when APP_ENV=production"
                    true
                }
                migrateRaw == null -> true
                migrateRaw.equals("true", ignoreCase = true) -> true
                migrateRaw.equals("false", ignoreCase = true) -> false
                else -> {
                    problems += "DB_MIGRATE_ON_START='$migrateRaw' is not true or false"
                    true
                }
            }

            if (environment == Environment.PRODUCTION) {
                if (!publicBaseUrl.startsWith("https://")) {
                    problems += "PUBLIC_BASE_URL must be https in production"
                }
                origins.filterNot { it.startsWith("https://") }.forEach { origin ->
                    problems += "CORS_ALLOWED_ORIGINS entry '$origin' must be https in production"
                }
                if (host == "127.0.0.1" || host == "localhost") {
                    problems += "APP_HOST must not be a loopback address in production (behind the proxy, bind 0.0.0.0)"
                }
            }

            if (problems.isNotEmpty()) throw ConfigException(problems)

            return AppConfig(
                environment = environment,
                host = host,
                port = port,
                publicBaseUrl = publicBaseUrl.removeSuffix("/"),
                database = database,
                migrateOnStart = migrateOnStart,
                corsAllowedOrigins = origins.map { it.removeSuffix("/") },
                logLevel = logLevel,
                maxRequestBytes = maxRequestBytes,
                buildVersion = value("BUILD_VERSION") ?: "dev",
                auth = auth,
                rooms = rooms,
                trustedProxies = trustedProxies,
                auditRetentionDays = auditRetentionDays,
            )
        }

        /**
         * Room policy, with the capacity default kept inside the bounds the engine itself
         * enforces (4..20). A default outside them would produce a room nobody could fill.
         */
        private fun roomPolicy(value: (String) -> String?, problems: MutableList<String>): RoomPolicy {
            val ttlMinutes = longInRange(value("ROOM_TTL_MINUTES"), 120L, 10L..1_440L, "ROOM_TTL_MINUTES", problems)
            val capacity = intInRange(value("ROOM_DEFAULT_CAPACITY"), 6, 4..20, "ROOM_DEFAULT_CAPACITY", problems)
            val createPerHour = intInRange(
                value("RATE_LIMIT_ROOM_CREATE_PER_HOUR"),
                10,
                1..100_000,
                "RATE_LIMIT_ROOM_CREATE_PER_HOUR",
                problems,
            )
            val joinPerMinute = intInRange(
                value("RATE_LIMIT_ROOM_JOIN_PER_MINUTE"),
                30,
                1..100_000,
                "RATE_LIMIT_ROOM_JOIN_PER_MINUTE",
                problems,
            )

            return RoomPolicy(
                ttl = Duration.ofMinutes(ttlMinutes),
                defaultCapacity = capacity,
                createPerHour = createPerHour,
                joinPerMinute = joinPerMinute,
            )
        }

        /**
         * Session lifetimes and rate limits, with the cross-checks that keep the
         * defaults meaningful: an access token must not outlive its session, and a
         * limit of zero would refuse every request rather than none.
         */
        private fun authSettings(value: (String) -> String?, problems: MutableList<String>): AuthSettings {
            val accessSeconds = longInRange(
                value("AUTH_ACCESS_TTL_SECONDS"),
                900L,
                60L..86_400L,
                "AUTH_ACCESS_TTL_SECONDS",
                problems,
            )
            val refreshSeconds = longInRange(
                value("AUTH_REFRESH_TTL_SECONDS"),
                2_592_000L,
                3_600L..7_776_000L,
                "AUTH_REFRESH_TTL_SECONDS",
                problems,
            )
            // Reported as a problem *and* clamped, so the config object stays
            // constructible: the operator sees every problem at once instead of the
            // first one that happened to throw.
            val safeRefreshSeconds = if (refreshSeconds <= accessSeconds) {
                problems += "AUTH_REFRESH_TTL_SECONDS ($refreshSeconds) must exceed AUTH_ACCESS_TTL_SECONDS ($accessSeconds)"
                accessSeconds * 2
            } else {
                refreshSeconds
            }

            val guest = intInRange(value("RATE_LIMIT_GUEST_PER_HOUR"), 10, 1..100_000, "RATE_LIMIT_GUEST_PER_HOUR", problems)
            val refresh = intInRange(value("RATE_LIMIT_REFRESH_PER_HOUR"), 60, 1..100_000, "RATE_LIMIT_REFRESH_PER_HOUR", problems)
            val writes = intInRange(
                value("RATE_LIMIT_PROFILE_WRITES_PER_MINUTE"),
                20,
                1..100_000,
                "RATE_LIMIT_PROFILE_WRITES_PER_MINUTE",
                problems,
            )

            return AuthSettings(
                accessTtl = Duration.ofSeconds(accessSeconds),
                refreshTtl = Duration.ofSeconds(safeRefreshSeconds),
                guestPerHour = guest,
                refreshPerHour = refresh,
                profileWritesPerMinute = writes,
            )
        }

        /** Empty when the value is an absolute http(s) URL with no path beyond "/". */
        private fun urlProblems(raw: String, label: String): List<String> {
            val uri = try {
                URI(raw)
            } catch (_: Exception) {
                return listOf("$label='$raw' is not a URL")
            }
            val scheme = uri.scheme?.lowercase()
            if (scheme != "http" && scheme != "https") {
                return listOf("$label='$raw' must start with http:// or https://")
            }
            if (uri.host.isNullOrEmpty()) {
                return listOf("$label='$raw' has no host")
            }
            if (!uri.path.isNullOrEmpty() && uri.path != "/") {
                return listOf("$label='$raw' must not carry a path")
            }
            return emptyList()
        }

        private fun intInRange(
            raw: String?,
            default: Int,
            range: IntRange,
            label: String,
            problems: MutableList<String>,
        ): Int {
            if (raw == null) return default
            val parsed = raw.toIntOrNull()
            if (parsed == null) {
                problems += "$label='$raw' is not an integer"
                return default
            }
            if (parsed !in range) {
                problems += "$label=$parsed is outside ${range.first}..${range.last}"
                return default
            }
            return parsed
        }

        private fun longInRange(
            raw: String?,
            default: Long,
            range: LongRange,
            label: String,
            problems: MutableList<String>,
        ): Long {
            if (raw == null) return default
            val parsed = raw.toLongOrNull()
            if (parsed == null) {
                problems += "$label='$raw' is not a number"
                return default
            }
            if (parsed !in range) {
                problems += "$label=$parsed is outside ${range.first}..${range.last}"
                return default
            }
            return parsed
        }
    }
}
