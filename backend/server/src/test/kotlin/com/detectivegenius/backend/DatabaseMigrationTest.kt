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
            assertEquals("1", first.currentVersion, "the baseline migration defines version 1")

            // Readiness is derived from the schema, not from a flag set at boot.
            val probe = database.probe()
            assertTrue(probe.ready, "readiness after migrate: ${probe.detail}")
            assertEquals("ok", probe.detail)

            // Running again is a no-op: migrations are versioned, not re-applied.
            val second = database.migrate()
            assertEquals(0, second.applied)
            assertEquals("1", second.currentVersion)

            val tables = tablesIn(config)
            assertTrue(
                tables.containsAll(setOf("accounts", "player_profiles", "flyway_schema_history")),
                "expected the baseline tables, found: $tables",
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
