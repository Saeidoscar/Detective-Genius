package com.detectivegenius.backend

import java.net.URI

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
