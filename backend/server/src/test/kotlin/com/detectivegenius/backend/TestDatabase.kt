package com.detectivegenius.backend

import org.junit.jupiter.api.Assumptions.assumeTrue
import java.sql.Connection
import kotlin.test.assertNotNull

/**
 * One migrated database for the tests that need a real one, emptied before each use.
 *
 * The same opt-in as `DatabaseMigrationTest`: without `DATABASE_URL`,
 * `DATABASE_USER` and `DATABASE_PASSWORD` the tests that need PostgreSQL are
 * *skipped*, and CI always supplies all three from a service container. A skip is
 * the laptop case, never the gate.
 *
 * `TRUNCATE ... CASCADE` rather than dropping the schema: the migration is the thing
 * under test in the other class, and re-migrating for every test would make the suite
 * assert Flyway rather than the code.
 */
internal object TestDatabase {

    private var shared: Database? = null

    fun configOrNull(): DatabaseConfig? {
        fun value(name: String): String? = System.getenv(name)?.trim()?.takeUnless { it.isEmpty() }
        val url = value("DATABASE_URL") ?: return null
        val user = value("DATABASE_USER") ?: return null
        val password = value("DATABASE_PASSWORD") ?: return null
        return DatabaseConfig(url, user, password, poolMin = 1, poolMax = 4)
    }

    /**
     * The shared, migrated database with every mutable table empty, or a skipped
     * test. Returns the config too, so a test that wants a *second* connection
     * (a simulated restart) does not re-read the environment.
     */
    fun require(): Pair<Database, DatabaseConfig> {
        val config = configOrNull()
        assumeTrue(config != null, "no PostgreSQL configured; set DATABASE_URL/USER/PASSWORD to run this")
        val resolved = assertNotNull(config)

        val database = shared ?: Database(resolved).also { fresh ->
            fresh.migrate()
            shared = fresh
        }
        database.withConnection { connection ->
            connection.createStatement().use { statement ->
                // Phase 3's tables included: a test that leaves a room behind would make
                // the next one's capacity assertions lie.
                // `matches` and `match_snapshots` are listed even though `rooms` cascades to
                // them: a reader should not have to reason about cascade order to know what a
                // fresh test starts from.
                statement.execute(
                    "TRUNCATE audit_events, match_snapshots, matches, room_members, rooms, " +
                        "auth_sessions, player_profiles, accounts CASCADE",
                )
            }
        }
        return database to resolved
    }

    fun close() {
        shared?.close()
        shared = null
    }
}

/** A single text value from a query, or `null` when the query returned no row. */
internal fun Database.string(sql: String, vararg parameters: Any?): String? = withConnection { connection ->
    connection.prepareStatement(sql).use { statement ->
        parameters.forEachIndexed { index, value -> statement.setObject(index + 1, value) }
        statement.executeQuery().use { rows -> if (rows.next()) rows.getString(1) else null }
    }
}

/** A single value from a query, with parameters bound positionally. */
internal fun Database.scalarLong(sql: String, vararg parameters: Any?): Long = withConnection { connection ->
    connection.prepareStatement(sql).use { statement ->
        parameters.forEachIndexed { index, value -> statement.setObject(index + 1, value) }
        statement.executeQuery().use { rows -> if (rows.next()) rows.getLong(1) else 0L }
    }
}

internal fun Database.execute(sql: String, vararg parameters: Any?): Int = withConnection { connection ->
    connection.prepareStatement(sql).use { statement ->
        parameters.forEachIndexed { index, value -> statement.setObject(index + 1, value) }
        statement.executeUpdate()
    }
}

internal fun Connection.execute(sql: String, vararg parameters: Any?): Int =
    prepareStatement(sql).use { statement ->
        parameters.forEachIndexed { index, value -> statement.setObject(index + 1, value) }
        statement.executeUpdate()
    }
