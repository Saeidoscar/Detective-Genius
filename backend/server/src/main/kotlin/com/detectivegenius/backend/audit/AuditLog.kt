package com.detectivegenius.backend.audit

import java.sql.Connection
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

/**
 * The write side of `audit_events`, shared by every service that changes something a
 * person would want a record of (plan §10.1).
 *
 * What goes in: who (account id, or nothing for a system sweep), what happened (a stable
 * event name), which request (for correlation with the log line), and a small object of
 * facts. What never goes in: a token, a hash, a password, a full profile. An audit trail
 * is evidence, not a second copy of the data — so `profile.updated` records *which fields*
 * changed, and a guest creation records a device label the client already sent.
 *
 * Metadata is written as JSON through a `CAST(? AS jsonb)`, so values are bound as text and
 * still queryable with `->>` afterwards.
 */
class AuditLog {

    fun record(
        connection: Connection,
        accountId: UUID?,
        eventType: String,
        requestId: String?,
        metadata: Map<String, Any?>,
        now: Instant,
    ) {
        connection.prepareStatement(
            """
            INSERT INTO audit_events (id, account_id, event_type, request_id, metadata, created_at)
            VALUES (?, ?, ?, ?, CAST(? AS jsonb), ?)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, UUID.randomUUID())
            statement.setObject(2, accountId)
            statement.setString(3, eventType)
            statement.setString(4, requestId)
            statement.setString(5, toJson(metadata))
            statement.setObject(6, OffsetDateTime.ofInstant(now, ZoneOffset.UTC))
            statement.executeUpdate()
        }
    }

    fun countFor(connection: Connection, accountId: UUID, eventType: String): Int =
        connection.prepareStatement(
            "SELECT count(*) FROM audit_events WHERE account_id = ? AND event_type = ?",
        ).use { statement ->
            statement.setObject(1, accountId)
            statement.setString(2, eventType)
            statement.executeQuery().use { rows -> if (rows.next()) rows.getInt(1) else 0 }
        }

    /** A handful of short values; a JSON library would be more code, not more safety. */
    private fun toJson(metadata: Map<String, Any?>): String =
        metadata.entries.joinToString(prefix = "{", postfix = "}") { (key, value) ->
            val rendered = when (value) {
                null -> "null"
                is Int, is Long, is Boolean -> value.toString()
                else -> "\"" + value.toString().replace("\\", "\\\\").replace("\"", "\\\"") + "\""
            }
            "\"$key\":$rendered"
        }
}
