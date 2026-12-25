package com.detectivegenius.backend.audit

import com.detectivegenius.backend.Database
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.sql.Connection
import java.sql.ResultSet
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

/**
 * The read side of `audit_events`, and the policy that stops it growing without end.
 *
 * `ONL-7`: the trail was written by the identity and room services and read by nothing — no
 * endpoint, no report, no retention. A record nobody can reach is not evidence, and a table that only
 * ever grows is a disk that fills. Both halves are here because they are the same question: which
 * rows is this deployment keeping, and who may read them.
 *
 * Two readers exist, deliberately different in scope:
 *
 * - **A subject may read their own trail** — `GET /api/v1/me/audit` is the only HTTP reader, it is
 *   scoped to the caller's account id by construction (the query takes it from the session, never
 *   from the request), and it is what a support conversation about "why was I removed from that
 *   room" needs.
 * - **The operator may read all of it** — `scripts/audit-export.sh`, a `psql` reader with filters and
 *   JSON output. It needs no auth surface in the server because it needs no server: it reads the
 *   database the operator already holds.
 *
 * A row's `metadata` is written by [AuditLog] and never contains a token or a hash, so reading it
 * back is not a credential risk — but it is still returned as JSON text rather than re-serialised,
 * so a field added by a writer tomorrow is readable today.
 */
class AuditTrail {

    /**
     * One page of an account's events, newest first.
     *
     * Keyset paging, not `OFFSET`: `created_at` descends while rows keep arriving, and an offset
     * would skip or repeat rows for a reader who is paging through its own activity. [beforeId] is
     * the tiebreaker for rows written in the same millisecond, which a test and a burst both
     * produce.
     */
    fun pageForAccount(
        connection: Connection,
        accountId: UUID,
        eventType: String?,
        before: Instant?,
        beforeId: UUID?,
        limit: Int,
    ): List<AuditEventRow> {
        val sql = buildString {
            append(
                """
                SELECT id, account_id, event_type, request_id, metadata::text AS metadata, created_at
                  FROM audit_events
                 WHERE account_id = ?
                """.trimIndent(),
            )
            if (eventType != null) append(" AND event_type = ?")
            if (before != null) append(" AND (created_at < ? OR (created_at = ? AND id < ?))")
            append(" ORDER BY created_at DESC, id DESC LIMIT ?")
        }
        return connection.prepareStatement(sql).use { statement ->
            var index = 1
            statement.setObject(index++, accountId)
            if (eventType != null) statement.setString(index++, eventType)
            if (before != null && beforeId != null) {
                val stamp = OffsetDateTime.ofInstant(before, ZoneOffset.UTC)
                statement.setObject(index++, stamp)
                statement.setObject(index++, stamp)
                statement.setObject(index++, beforeId)
            }
            statement.setInt(index, limit)
            statement.executeQuery().use { rows -> buildList { while (rows.next()) add(rows.toRow()) } }
        }
    }

    /**
     * Deletes events older than [keepDays], and returns how many went.
     *
     * A retention window is a policy, so it is a number the operator sets (`AUDIT_RETENTION_DAYS`)
     * rather than a constant compiled into the binary: an incident investigation and a laptop's disk
     * want different answers. `0` means keep everything, and it is honoured here rather than by the
     * caller, so no code path can pass "zero" to mean "delete everything".
     */
    fun prune(connection: Connection, now: Instant, keepDays: Int): Int {
        if (keepDays <= 0) return 0
        val cutoff = now.minus(Duration.ofDays(keepDays.toLong()))
        return connection.prepareStatement("DELETE FROM audit_events WHERE created_at < ?").use { statement ->
            statement.setObject(1, OffsetDateTime.ofInstant(cutoff, ZoneOffset.UTC))
            statement.executeUpdate()
        }
    }

    /** [prune] on the pool, off the request threads: housekeeping calls this once a minute. */
    suspend fun pruneOlderThan(database: Database, keepDays: Int, now: Instant = Instant.now()): Int =
        withContext(Dispatchers.IO) {
            database.withConnection { connection -> prune(connection, now, keepDays) }
        }

    private fun ResultSet.toRow(): AuditEventRow = AuditEventRow(
        id = getObject("id", UUID::class.java),
        accountId = getObject("account_id", UUID::class.java),
        eventType = getString("event_type"),
        requestId = getString("request_id"),
        metadata = getString("metadata"),
        createdAt = getObject("created_at", OffsetDateTime::class.java).toInstant(),
    )
}

/** One row, as the column holds it. `accountId` is null for a system event (a sweep). */
data class AuditEventRow(
    val id: UUID,
    val accountId: UUID?,
    val eventType: String,
    val requestId: String?,
    val metadata: String,
    val createdAt: Instant,
)
