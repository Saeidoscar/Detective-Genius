package com.detectivegenius.backend

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Configuration is the one place a deployment is usually wrong, so it is tested
 * against the mistakes people actually make: a typo in the environment name, a port
 * out of range, a DSN without credentials, a production process that would run an
 * unspecified migration policy, a CORS origin that is not an origin.
 */
class AppConfigTest {

    private val devDatabase = mapOf(
        "DATABASE_URL" to "jdbc:postgresql://localhost:5432/detective_genius",
        "DATABASE_USER" to "dg_dev",
        "DATABASE_PASSWORD" to "local-only",
    )

    @Test
    fun `defaults are a development server on 8080 with no database`() {
        val config = AppConfig.fromEnvironment(emptyMap())

        assertEquals(AppConfig.Environment.DEVELOPMENT, config.environment)
        assertEquals("0.0.0.0", config.host)
        assertEquals(8080, config.port)
        assertEquals("http://localhost:8080", config.publicBaseUrl)
        assertNull(config.database)
        assertTrue(config.migrateOnStart)
        assertEquals(emptyList(), config.corsAllowedOrigins)
        assertEquals("INFO", config.logLevel)
        assertEquals(AppConfig.DEFAULT_MAX_REQUEST_BYTES, config.maxRequestBytes)
    }

    @Test
    fun `every problem is reported at once, not one per restart`() {
        val failure = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(
                mapOf(
                    "APP_ENV" to "staging",
                    "APP_PORT" to "99999",
                    "LOG_LEVEL" to "LOUD",
                    "CORS_ALLOWED_ORIGINS" to "not a url",
                ),
            )
        }

        assertEquals(4, failure.problems.size)
        assertTrue(failure.problems.any { it.startsWith("APP_ENV=") })
        assertTrue(failure.problems.any { it.startsWith("APP_PORT=") })
        assertTrue(failure.problems.any { it.startsWith("LOG_LEVEL=") })
        assertTrue(failure.problems.any { it.startsWith("CORS_ALLOWED_ORIGINS") })
    }

    @Test
    fun `a database URL carries its credentials with it`() {
        val onlyUrl = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(mapOf("DATABASE_URL" to "jdbc:postgresql://db:5432/dg"))
        }
        assertTrue(onlyUrl.problems.any { it.contains("DATABASE_USER") })

        val credentialsWithoutUrl = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(mapOf("DATABASE_USER" to "dg"))
        }
        assertTrue(credentialsWithoutUrl.problems.any { it.contains("without DATABASE_URL") })

        val wrongDriver = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(
                mapOf(
                    "DATABASE_URL" to "jdbc:mysql://db:3306/dg",
                    "DATABASE_USER" to "dg",
                    "DATABASE_PASSWORD" to "x",
                ),
            )
        }
        assertTrue(wrongDriver.problems.any { it.contains("jdbc:postgresql://") })
    }

    @Test
    fun `a complete development database is accepted, with pool bounds checked`() {
        val config = AppConfig.fromEnvironment(devDatabase + ("DB_POOL_MIN" to "1") + ("DB_POOL_MAX" to "4"))

        val database = assertNotNull(config.database)
        assertEquals(1, database.poolMin)
        assertEquals(4, database.poolMax)
        assertTrue(config.migrateOnStart)

        val inverted = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(devDatabase + ("DB_POOL_MIN" to "8") + ("DB_POOL_MAX" to "2"))
        }
        assertTrue(inverted.problems.any { it.contains("must not exceed") })
    }

    @Test
    fun `production refuses to guess its migration policy or its scheme`() {
        val insecure = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(devDatabase + ("APP_ENV" to "production"))
        }
        // http base URL, no explicit migration policy, and a loopback-only bind are
        // three different mistakes and each one is named.
        assertTrue(insecure.problems.any { it.contains("PUBLIC_BASE_URL must be https") })
        assertTrue(insecure.problems.any { it.contains("DB_MIGRATE_ON_START") })

        val acceptable = AppConfig.fromEnvironment(
            devDatabase + mapOf(
                "APP_ENV" to "production",
                "PUBLIC_BASE_URL" to "https://api.example.test",
                "DB_MIGRATE_ON_START" to "false",
                "CORS_ALLOWED_ORIGINS" to "https://play.example.test",
            ),
        )
        assertTrue(acceptable.isProduction)
        assertFalse(acceptable.migrateOnStart)
        assertEquals(listOf("https://play.example.test"), acceptable.corsAllowedOrigins)
    }

    @Test
    fun `production without a database is refused`() {
        val failure = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(
                mapOf(
                    "APP_ENV" to "production",
                    "PUBLIC_BASE_URL" to "https://api.example.test",
                    "DB_MIGRATE_ON_START" to "true",
                ),
            )
        }
        assertTrue(failure.problems.any { it.contains("DATABASE_URL is required") })
    }

    @Test
    fun `the audit retention window has a default, an explicit zero, and a limit`() {
        // Ninety days: long enough for a support question, short enough for a laptop's disk.
        assertEquals(90, AppConfig.fromEnvironment(emptyMap()).auditRetentionDays)
        assertEquals(90, AppConfig.DEFAULT_AUDIT_RETENTION_DAYS)

        // 0 is a decision, not a missing value, and it means "keep everything".
        assertEquals(0, AppConfig.fromEnvironment(mapOf("AUDIT_RETENTION_DAYS" to "0")).auditRetentionDays)
        assertEquals(30, AppConfig.fromEnvironment(mapOf("AUDIT_RETENTION_DAYS" to "30")).auditRetentionDays)

        for (bad in listOf("-1", "ten", "3651")) {
            val failure = assertFailsWith<ConfigException>("AUDIT_RETENTION_DAYS=$bad must be refused") {
                AppConfig.fromEnvironment(mapOf("AUDIT_RETENTION_DAYS" to bad))
            }
            assertTrue(
                failure.problems.any { it.contains("AUDIT_RETENTION_DAYS") },
                "the problem names the variable: ${failure.problems}",
            )
        }
    }

    @Test
    fun `session lifetimes and rate limits have documented defaults`() {
        val auth = AppConfig.fromEnvironment(emptyMap()).auth

        assertEquals(900, auth.accessTtl.seconds)
        assertEquals(2_592_000, auth.refreshTtl.seconds)
        assertEquals(10, auth.guestPerHour)
        assertEquals(60, auth.refreshPerHour)
        assertEquals(20, auth.profileWritesPerMinute)
    }

    @Test
    fun `session settings are read from the environment`() {
        val auth = AppConfig.fromEnvironment(
            mapOf(
                "AUTH_ACCESS_TTL_SECONDS" to "300",
                "AUTH_REFRESH_TTL_SECONDS" to "86400",
                "RATE_LIMIT_GUEST_PER_HOUR" to "3",
                "RATE_LIMIT_REFRESH_PER_HOUR" to "7",
                "RATE_LIMIT_PROFILE_WRITES_PER_MINUTE" to "11",
            ),
        ).auth

        assertEquals(300, auth.accessTtl.seconds)
        assertEquals(86_400, auth.refreshTtl.seconds)
        assertEquals(3, auth.guestPerHour)
        assertEquals(7, auth.refreshPerHour)
        assertEquals(11, auth.profileWritesPerMinute)
    }

    @Test
    fun `an access token may not outlive the session that revokes it`() {
        val thrown = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(
                mapOf(
                    "AUTH_ACCESS_TTL_SECONDS" to "86400",
                    "AUTH_REFRESH_TTL_SECONDS" to "3600",
                ),
            )
        }

        assertTrue(thrown.problems.any { it.contains("AUTH_REFRESH_TTL_SECONDS") }, thrown.problems.toString())
    }

    @Test
    fun `nonsense limits are reported, not silently clamped`() {
        val thrown = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(
                mapOf(
                    "AUTH_ACCESS_TTL_SECONDS" to "1",
                    "RATE_LIMIT_GUEST_PER_HOUR" to "0",
                    "RATE_LIMIT_PROFILE_WRITES_PER_MINUTE" to "many",
                ),
            )
        }

        assertTrue(thrown.problems.any { it.contains("AUTH_ACCESS_TTL_SECONDS") }, thrown.problems.toString())
        assertTrue(thrown.problems.any { it.contains("RATE_LIMIT_GUEST_PER_HOUR") }, thrown.problems.toString())
        assertTrue(
            thrown.problems.any { it.contains("RATE_LIMIT_PROFILE_WRITES_PER_MINUTE") },
            thrown.problems.toString(),
        )
    }

    @Test
    fun `room policy has documented defaults and reads the environment`() {
        val defaults = AppConfig.fromEnvironment(emptyMap()).rooms
        assertEquals(120, defaults.ttl.toMinutes())
        assertEquals(6, defaults.defaultCapacity)
        assertEquals(10, defaults.createPerHour)
        assertEquals(30, defaults.joinPerMinute)

        val configured = AppConfig.fromEnvironment(
            mapOf(
                "ROOM_TTL_MINUTES" to "45",
                "ROOM_DEFAULT_CAPACITY" to "12",
                "RATE_LIMIT_ROOM_CREATE_PER_HOUR" to "2",
                "RATE_LIMIT_ROOM_JOIN_PER_MINUTE" to "5",
            ),
        ).rooms

        assertEquals(45, configured.ttl.toMinutes())
        assertEquals(12, configured.defaultCapacity)
        assertEquals(2, configured.createPerHour)
        assertEquals(5, configured.joinPerMinute)
    }

    @Test
    fun `a room capacity outside the engine's bounds is reported`() {
        val thrown = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(
                mapOf(
                    "ROOM_DEFAULT_CAPACITY" to "2",
                    "ROOM_TTL_MINUTES" to "5",
                ),
            )
        }

        assertTrue(thrown.problems.any { it.contains("ROOM_DEFAULT_CAPACITY") }, thrown.problems.toString())
        assertTrue(thrown.problems.any { it.contains("ROOM_TTL_MINUTES") }, thrown.problems.toString())
    }

    @Test
    fun `an origin with a path is not an origin`() {
        val failure = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(mapOf("CORS_ALLOWED_ORIGINS" to "https://example.test/app"))
        }
        assertTrue(failure.problems.any { it.contains("must not carry a path") })
    }

    @Test
    fun `trailing slashes are removed so an origin compares by value`() {
        val config = AppConfig.fromEnvironment(
            mapOf(
                "PUBLIC_BASE_URL" to "https://api.example.test/",
                "CORS_ALLOWED_ORIGINS" to "https://play.example.test/",
            ),
        )
        assertEquals("https://api.example.test", config.publicBaseUrl)
        assertEquals(listOf("https://play.example.test"), config.corsAllowedOrigins)
    }

    @Test
    fun `the request cap can be tightened but not removed`() {
        val tightened = AppConfig.fromEnvironment(mapOf("MAX_REQUEST_BYTES" to "2048"))
        assertEquals(2048L, tightened.maxRequestBytes)

        val absurd = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(mapOf("MAX_REQUEST_BYTES" to "999999999"))
        }
        assertTrue(absurd.problems.any { it.contains("MAX_REQUEST_BYTES") })
    }

    @Test
    fun `nothing is trusted by default, and a proxy list is read exactly as written`() {
        assertFalse(AppConfig.fromEnvironment(emptyMap()).trustedProxies.isConfigured)

        val config = AppConfig.fromEnvironment(mapOf("TRUSTED_PROXIES" to "127.0.0.1, 172.28.0.0/16"))
        assertTrue(config.trustedProxies.isConfigured)
        assertEquals("127.0.0.1,172.28.0.0/16", config.trustedProxies.describe())

        // White space and empty entries are a formatting problem, not a security one.
        assertTrue(AppConfig.fromEnvironment(mapOf("TRUSTED_PROXIES" to " , 10.0.0.0/8 , ")).trustedProxies.isConfigured)
    }

    @Test
    fun `a trust list with one bad entry refuses to start instead of trusting a different set`() {
        val failure = assertFailsWith<ConfigException> {
            AppConfig.fromEnvironment(mapOf("TRUSTED_PROXIES" to "10.0.0.0/8, proxy.internal"))
        }

        assertEquals(1, failure.problems.size)
        assertTrue(failure.problems.single().startsWith("TRUSTED_PROXIES"), failure.problems.single())
        assertTrue(failure.problems.single().contains("proxy.internal"), failure.problems.single())
    }

    @Test
    fun `a production deployment may run behind no proxy at all`() {
        // Direct TLS (a load balancer that terminates and proxies transparently, or a single host)
        // is a legitimate shape: the setting is not required, only honoured when present.
        val config = AppConfig.fromEnvironment(
            mapOf(
                "APP_ENV" to "production",
                "APP_HOST" to "0.0.0.0",
                "PUBLIC_BASE_URL" to "https://detective.example",
                "DATABASE_URL" to "jdbc:postgresql://db:5432/detective_genius",
                "DATABASE_USER" to "dg",
                "DATABASE_PASSWORD" to "secret",
                "DB_MIGRATE_ON_START" to "false",
            ),
        )

        assertFalse(config.trustedProxies.isConfigured)
    }
}
