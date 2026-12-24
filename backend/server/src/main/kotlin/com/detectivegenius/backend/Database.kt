package com.detectivegenius.backend

import org.flywaydb.core.Flyway
import org.flywaydb.core.api.MigrationState
import org.slf4j.LoggerFactory
import java.sql.Connection
import java.sql.SQLException
import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource

/** What a successful migration run did, for the startup log. */
data class MigrationOutcome(val applied: Int, val currentVersion: String)

/**
 * The database, and the only place that knows how to reach it.
 *
 * Two deliberate properties:
 *
 *  1. **Schema changes never happen implicitly.** Migrations are SQL files under
 *     `db/migration`, applied by Flyway, recorded in its history table. Nothing
 *     here creates or alters a table by inference, and a checksum change is a
 *     failure rather than a patch (plan §8.1, §17 rule 15).
 *  2. **A database that is down is not a crash.** The pool is created lazily and
 *     readiness reports the truth, so `/health/live` still answers and an
 *     orchestrator can see *why* the process is not ready. Startup migration, on
 *     the other hand, is allowed to refuse to start — a process that cannot reach
 *     the schema it needs has nothing useful to serve.
 */
class Database(private val config: DatabaseConfig) : AutoCloseable {

    private val logger = LoggerFactory.getLogger(Database::class.java)

    private val dataSource = HikariDataSource(
        HikariConfig().apply {
            jdbcUrl = config.url
            username = config.user
            password = config.password
            maximumPoolSize = config.poolMax
            minimumIdle = config.poolMin
            poolName = "dg-backend"
            connectionTimeout = 5_000
            validationTimeout = 2_000
            // Start even when the database is unreachable; readiness tells the truth.
            initializationFailTimeout = -1
        },
    )

    private fun flyway(): Flyway = Flyway.configure()
        .dataSource(dataSource)
        .locations("classpath:db/migration")
        .validateOnMigrate(true)
        .cleanDisabled(true)
        .load()

    fun migrate(): MigrationOutcome {
        val flyway = flyway()
        val result = flyway.migrate()
        // Not `result.targetSchemaVersion`: on a no-op migrate it is null, which read
        // as "no schema" in the first CI run against a real database. Ask Flyway what
        // it applied instead of reporting what the call returned.
        val current = flyway.info().current()?.version?.version ?: "none"
        logger.info("flyway: {} migration(s) applied, schema now {}", result.migrationsExecuted, current)
        return MigrationOutcome(applied = result.migrationsExecuted, currentVersion = current)
    }

    /** One pooled connection, always returned to the pool — including on failure. */
    fun <T> withConnection(block: (Connection) -> T): T = dataSource.connection.use(block)

    /**
     * One transaction, committed only when the block returns normally.
     *
     * The auto-commit setting is restored in `finally` because a pool hands the same
     * physical connection to the next caller: leaving a connection in manual-commit
     * mode is how a later request silently loses its writes.
     */
    fun <T> inTransaction(block: (Connection) -> T): T = dataSource.connection.use { connection ->
        val previousAutoCommit = connection.autoCommit
        connection.autoCommit = false
        try {
            val result = block(connection)
            connection.commit()
            result
        } catch (failure: Throwable) {
            runCatching { connection.rollback() }
            throw failure
        } finally {
            runCatching { connection.autoCommit = previousAutoCommit }
        }
    }

    fun probe(): ProbeResult {
        val reachable = try {
            dataSource.connection.use { connection ->
                connection.createStatement().use { it.execute("SELECT 1") }
            }
            true
        } catch (e: SQLException) {
            logger.warn("readiness: database unreachable ({})", e.sqlState ?: "no-sqlstate")
            false
        }
        if (!reachable) return ProbeResult(false, "unreachable")

        val info = try {
            flyway().info()
        } catch (e: Exception) {
            logger.warn("readiness: migration state unreadable ({})", e::class.simpleName)
            return ProbeResult(false, "migration-state-unreadable")
        }

        // Flyway 10's `MigrationInfoService` has no `failed()`: a failed migration is
        // an entry in `all()` whose state says so, and inventing a count from
        // anything else would report success for a database that cannot migrate.
        val failed = info.all().count { it.state == MigrationState.FAILED }
        val pending = info.pending().size
        return when {
            failed > 0 -> ProbeResult(false, "migrations-failed:$failed")
            pending > 0 -> ProbeResult(false, "migrations-pending:$pending")
            else -> ProbeResult(true, "ok")
        }
    }

    override fun close() {
        dataSource.close()
    }
}
