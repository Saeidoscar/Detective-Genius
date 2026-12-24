package com.detectivegenius.backend.match

import kotlinx.serialization.json.JsonObject
import java.sql.Connection
import java.sql.ResultSet
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

/** Every statement the match service uses. Parameterised, like the rest of the backend. */
class MatchRepository {

    fun insert(connection: Connection, match: MatchRecord, seatsAsJson: String) {
        connection.prepareStatement(
            """
            INSERT INTO matches (
                id, room_id, status, protocol_version, engine_version, seats,
                started_at, updated_at, ended_at, end_reason
            ) VALUES (?, ?, ?, ?, ?, CAST(? AS jsonb), ?, ?, ?, ?)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, match.id)
            statement.setObject(2, match.roomId)
            statement.setString(3, match.status.name)
            statement.setInt(4, match.protocolVersion)
            statement.setString(5, match.engineVersion)
            statement.setString(6, seatsAsJson)
            statement.setObject(7, timestamp(match.startedAt))
            statement.setObject(8, timestamp(match.startedAt))
            statement.setObject(9, match.endedAt?.let { timestamp(it) })
            statement.setString(10, match.endReason)
            statement.executeUpdate()
        }
    }

    /** The match that is running in this room, if one is. */
    fun activeByRoom(connection: Connection, roomId: UUID): MatchRecord? =
        connection.prepareStatement("$COLUMNS WHERE room_id = ? AND status = 'IN_PROGRESS'").use { statement ->
            statement.setObject(1, roomId)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toMatch() else null }
        }

    /** The most recent match in this room, whatever its state. */
    fun latestByRoom(connection: Connection, roomId: UUID): MatchRecord? =
        connection.prepareStatement("$COLUMNS WHERE room_id = ? ORDER BY started_at DESC LIMIT 1").use { statement ->
            statement.setObject(1, roomId)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toMatch() else null }
        }

    fun end(connection: Connection, matchId: UUID, status: MatchStatus, reason: String, now: Instant): Boolean =
        connection.prepareStatement(
            """
            UPDATE matches SET status = ?, ended_at = ?, end_reason = ?, updated_at = ?
            WHERE id = ? AND status = 'IN_PROGRESS'
            """.trimIndent(),
        ).use { statement ->
            statement.setString(1, status.name)
            statement.setObject(2, timestamp(now))
            statement.setString(3, reason)
            statement.setObject(4, timestamp(now))
            statement.setObject(5, matchId)
            statement.executeUpdate() > 0
        }

    private fun ResultSet.toMatch(): MatchRecord = MatchRecord(
        id = getObject("id", UUID::class.java),
        roomId = getObject("room_id", UUID::class.java),
        status = MatchStatus.valueOf(getString("status")),
        protocolVersion = getInt("protocol_version"),
        engineVersion = getString("engine_version"),
        seats = parseSeats(getString("seats")),
        startedAt = instant(getObject("started_at", OffsetDateTime::class.java)),
        endedAt = getObject("ended_at", OffsetDateTime::class.java)?.let { instant(it) },
        endReason = getString("end_reason"),
    )

    /**
     * `{"<accountId>":"<playerId>", …}` — flat, so a hand-written parse is honest rather than
     * clever. Anything else in the column is a bug this throws on instead of guessing.
     */
    private fun parseSeats(raw: String): Map<UUID, UUID> {
        val body = raw.trim().removePrefix("{").removeSuffix("}")
        if (body.isBlank()) return emptyMap()
        return body.split(",").associate { entry ->
            val parts = entry.split(":", limit = 2)
            require(parts.size == 2) { "malformed seat entry: $entry" }
            val account = parts[0].trim().trim('"')
            val player = parts[1].trim().trim('"')
            UUID.fromString(account) to UUID.fromString(player)
        }
    }

    private fun timestamp(value: Instant): OffsetDateTime = value.atOffset(ZoneOffset.UTC)

    private fun instant(value: OffsetDateTime): Instant = value.toInstant()

    private companion object {
        const val COLUMNS = "SELECT id, room_id, status, protocol_version, engine_version, " +
            "seats::text AS seats, started_at, ended_at, end_reason FROM matches"
    }
}

/** `JsonObject` for the column, as a string the repository can bind. */
fun JsonObject.asJsonbText(): String = toString()
