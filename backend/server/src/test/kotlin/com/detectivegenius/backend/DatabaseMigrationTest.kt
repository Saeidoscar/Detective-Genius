package com.detectivegenius.backend

import org.junit.jupiter.api.Assumptions.assumeTrue
import java.sql.DriverManager
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * The migration path against a real PostgreSQL, because a migration test against a
 * mock proves only that the mock was written twice.
 *
 * The test opts in: without `DATABASE_URL`, `DATABASE_USER` and `DATABASE_PASSWORD`
 * it is skipped, and it says so in the report. CI sets all three from a service
 * container (`.github/workflows/ci.yml`, job `backend`), so the skip is the local
 * case, not the gated one.
 */
class DatabaseMigrationTest {

    private fun value(name: String): String? =
        System.getenv(name)?.trim()?.takeUnless { it.isEmpty() }

    private fun configOrNull(): DatabaseConfig? {
        val url = value("DATABASE_URL") ?: return null
        val user = value("DATABASE_USER") ?: return null
        val password = value("DATABASE_PASSWORD") ?: return null
        return DatabaseConfig(url, user, password, poolMin = 1, poolMax = 4)
    }

    @Test
    fun `migrations bring an empty database to the baseline and settle afterwards`() {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")

        Database(assertNotNull(config)).use { database ->
            val first = database.migrate()
            assertEquals("2", first.currentVersion, "Phase 2 is the current schema version")

            // Readiness is derived from the schema, not from a flag set at boot.
            val probe = database.probe()
            assertTrue(probe.ready, "readiness after migrate: ${probe.detail}")
            assertEquals("ok", probe.detail)

            // Running again is a no-op: migrations are versioned, not re-applied.
            val second = database.migrate()
            assertEquals(0, second.applied)
            assertEquals("2", second.currentVersion)

            val tables = tablesIn(config)
            assertTrue(
                tables.containsAll(
                    setOf("accounts", "player_profiles", "auth_sessions", "audit_events", "flyway_schema_history"),
                ),
                "expected the Phase 1 and Phase 2 tables, found: $tables",
            )
        }
    }

    @Test
    fun `the baseline schema constrains what it says it constrains`() {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")

        Database(assertNotNull(config)).use { it.migrate() }

        DriverManager.getConnection(config!!.url, config.user, config.password).use { connection ->
            // A guest is not a provider identity: two guests, both with NULL provider
            // columns, must coexist (the partial unique index is on the pair, not on NULL).
            connection.createStatement().use { statement ->
                statement.execute(
                    """
                    INSERT INTO accounts (id, is_guest, status) VALUES
                        ('00000000-0000-0000-0000-00000000000a', true, 'active'),
                        ('00000000-0000-0000-0000-00000000000b', true, 'active')
                    ON CONFLICT (id) DO NOTHING
                    """.trimIndent(),
                )
            }

            // An unknown status is refused by the check constraint.
            val rejected = runCatching {
                connection.createStatement().use { statement ->
                    statement.execute(
                        "INSERT INTO accounts (id, is_guest, status) VALUES ('00000000-0000-0000-0000-00000000000c', true, 'retired')",
                    )
                }
            }
            assertTrue(rejected.isFailure, "a status outside the enumerated set must be refused")
        }
    }

    @Test
    fun `the session schema refuses a revoked row that does not say why, and a reason without revocation`() {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")

        Database(assertNotNull(config)).use { it.migrate() }

        DriverManager.getConnection(config!!.url, config.user, config.password).use { connection ->
            connection.createStatement().use { statement ->
                statement.execute(
                    """
                    INSERT INTO accounts (id, is_guest, status)
                    VALUES ('00000000-0000-0000-0000-0000000000f1', true, 'active')
                    ON CONFLICT (id) DO NOTHING
                    """.trimIndent(),
                )
            }

            fun insertSession(reason: String?, revokedAt: String?) = runCatching {
                connection.prepareStatement(
                    """
                    INSERT INTO auth_sessions (
                        id, account_id, token_family_id, refresh_token_hash, access_token_hash,
                        created_at, access_expires_at, expires_at, revoked_at, revoked_reason
                    ) VALUES (
                        gen_random_uuid(), '00000000-0000-0000-0000-0000000000f1', gen_random_uuid(),
                        md5(random()::text), md5(random()::text),
                        now(), now() + interval '15 minutes', now() + interval '30 days',
                        -- Bound as text, so the cast is explicit: otherwise PG infers
                        -- varchar from the parameter and refuses the assignment.
                        CAST(? AS timestamptz), ?
                    )
                    """.trimIndent(),
                ).use { statement ->
                    statement.setString(1, revokedAt)
                    statement.setString(2, reason)
                    statement.executeUpdate()
                }
            }

            // ISO-8601 rather than `now()`: the parameter is bound as text and the
            // column parses it, which is what a wrong literal would expose here.
            val stamp = "2026-01-01T00:00:00Z"

            // Each assertion carries its SQL error, so a failure says *why* rather than
            // that a boolean was false.
            fun expect(label: String, expectedSuccess: Boolean, reason: String?, revokedAt: String?) {
                val attempt = insertSession(reason, revokedAt)
                assertEquals(
                    expectedSuccess,
                    attempt.isSuccess,
                    "$label: ${attempt.exceptionOrNull()?.message ?: "accepted"}",
                )
            }

            // Valid: neither, or both.
            expect("a live session", true, null, null)
            expect("a logout with a timestamp", true, "logout", stamp)
            // Invalid: a revocation with no reason, and a reason with no revocation.
            expect("a timestamp with no reason", false, null, stamp)
            expect("a reason with no timestamp", false, "logout", null)

            connection.createStatement().use { statement ->
                statement.execute("DELETE FROM auth_sessions WHERE account_id = '00000000-0000-0000-0000-0000000000f1'")
                statement.execute("DELETE FROM accounts WHERE id = '00000000-0000-0000-0000-0000000000f1'")
            }
        }
    }

    private fun tablesIn(config: DatabaseConfig): Set<String> =
        DriverManager.getConnection(config.url, config.user, config.password).use { connection ->
            val names = mutableSetOf<String>()
            connection.createStatement().use { statement ->
                statement.executeQuery(
                    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
                ).use { rows ->
                    while (rows.next()) names += rows.getString(1)
                }
            }
            names
        }
}
