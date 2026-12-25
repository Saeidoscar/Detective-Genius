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
                id, room_id, status, protocol_version, engine_version, seats, state_version,
                started_at, updated_at, ended_at, end_reason
            ) VALUES (?, ?, ?, ?, ?, CAST(? AS jsonb), ?, ?, ?, ?, ?)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, match.id)
            statement.setObject(2, match.roomId)
            statement.setString(3, match.status.name)
            statement.setInt(4, match.protocolVersion)
            statement.setString(5, match.engineVersion)
            statement.setString(6, seatsAsJson)
            statement.setLong(7, match.stateVersion)
            statement.setObject(8, timestamp(match.startedAt))
            statement.setObject(9, timestamp(match.startedAt))
            statement.setObject(10, match.endedAt?.let { timestamp(it) })
            statement.setString(11, match.endReason)
            statement.executeUpdate()
        }
    }

    /** The match that is running in this room, if one is. */
    fun activeByRoom(connection: Connection, roomId: UUID): MatchRecord? =
        connection.prepareStatement("$COLUMNS WHERE room_id = ? AND status = 'IN_PROGRESS'").use { statement ->
            statement.setObject(1, roomId)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toMatch() else null }
        }

    /** One match by id — what a clock tick and a socket push need, without a room code. */
    fun findById(connection: Connection, matchId: UUID): MatchRecord? =
        connection.prepareStatement("$COLUMNS WHERE id = ?").use { statement ->
            statement.setObject(1, matchId)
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

    /** Appends the snapshot for [version]. The primary key makes a re-write a bug, not a race. */
    fun insertSnapshot(
        connection: Connection,
        matchId: UUID,
        version: Long,
        schema: Int,
        protocolVersion: Int,
        engineVersion: String,
        checksum: String,
        stateAsJson: String,
        now: Instant,
    ) {
        connection.prepareStatement(
            """
            INSERT INTO match_snapshots (
                match_id, state_version, snapshot_schema, protocol_version, engine_version,
                checksum, engine_state, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, CAST(? AS jsonb), ?)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, matchId)
            statement.setLong(2, version)
            statement.setInt(3, schema)
            statement.setInt(4, protocolVersion)
            statement.setString(5, engineVersion)
            statement.setString(6, checksum)
            statement.setString(7, stateAsJson)
            statement.setObject(8, timestamp(now))
            statement.executeUpdate()
        }
    }

    /**
     * The ids of the matches that are still running, oldest first, at most [limit].
     *
     * What a restart needs to know: this process holds no match until one is read, so the set of
     * "matches somebody is waiting on" has to come from the table rather than from memory. Bounded
     * so a pathological table cannot make the first housekeeping pass read the whole history.
     */
    fun activeMatchIds(connection: Connection, limit: Int): List<UUID> =
        connection.prepareStatement(
            "SELECT id FROM matches WHERE status = 'IN_PROGRESS' ORDER BY started_at LIMIT ?",
        ).use { statement ->
            statement.setInt(1, limit)
            statement.executeQuery().use { rows ->
                buildList { while (rows.next()) add(rows.getObject(1, UUID::class.java)) }
            }
        }

    /**
     * Drops every snapshot of [matchId] except the newest [keep] versions.
     *
     * The trail is a history, not a ledger: a restore reads only the newest row, and the walk back
     * that would need the others does not exist. Without this, one accepted intent is one full
     * engine state kept forever — `ONL-9`, and the reason a busy laptop fills its disk. The delete
     * is keyed on `state_version`, so it keeps the *newest* rows rather than the first ones.
     */
    fun pruneSnapshots(connection: Connection, matchId: UUID, keep: Int): Int {
        if (keep < 1) return 0
        return connection.prepareStatement(
            """
            DELETE FROM match_snapshots
             WHERE match_id = ?
               AND state_version <= (
                   SELECT coalesce(max(state_version), 0) - ? FROM match_snapshots WHERE match_id = ?
               )
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, matchId)
            statement.setInt(2, keep)
            statement.setObject(3, matchId)
            statement.executeUpdate()
        }
    }

    /** The newest snapshot for a match, if any. */
    fun latestSnapshot(connection: Connection, matchId: UUID): SnapshotRow? =
        connection.prepareStatement(
            """
            SELECT state_version, snapshot_schema, protocol_version, engine_version, checksum,
                   engine_state::text AS engine_state
            FROM match_snapshots WHERE match_id = ? ORDER BY state_version DESC LIMIT 1
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, matchId)
            statement.executeQuery().use { rows ->
                if (!rows.next()) return null
                SnapshotRow(
                    stateVersion = rows.getLong("state_version"),
                    schema = rows.getInt("snapshot_schema"),
                    protocolVersion = rows.getInt("protocol_version"),
                    engineVersion = rows.getString("engine_version"),
                    checksum = rows.getString("checksum"),
                    state = rows.getString("engine_state"),
                )
            }
        }

    /** Records the version the newest snapshot holds. */
    /** How many snapshots this match has stored. Used by the metadata route and its test. */
    fun countSnapshots(connection: Connection, matchId: UUID): Long =
        connection.prepareStatement("SELECT count(*) FROM match_snapshots WHERE match_id = ?").use { statement ->
            statement.setObject(1, matchId)
            statement.executeQuery().use { rows -> if (rows.next()) rows.getLong(1) else 0L }
        }

    fun setStateVersion(connection: Connection, matchId: UUID, version: Long, now: Instant): Boolean =
        connection.prepareStatement("UPDATE matches SET state_version = ?, updated_at = ? WHERE id = ?")
            .use { statement ->
                statement.setLong(1, version)
                statement.setObject(2, timestamp(now))
                statement.setObject(3, matchId)
                statement.executeUpdate() > 0
            }

    private fun ResultSet.toMatch(): MatchRecord = MatchRecord(
        id = getObject("id", UUID::class.java),
        roomId = getObject("room_id", UUID::class.java),
        status = MatchStatus.valueOf(getString("status")),
        protocolVersion = getInt("protocol_version"),
        engineVersion = getString("engine_version"),
        seats = parseSeats(getString("seats")),
        stateVersion = getLong("state_version"),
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
            "seats::text AS seats, state_version, started_at, ended_at, end_reason FROM matches"
    }
}

/** One stored snapshot, exactly as the column holds it. */
data class SnapshotRow(
    val stateVersion: Long,
    val schema: Int,
    val protocolVersion: Int,
    val engineVersion: String,
    val checksum: String,
    val state: String,
)

/** `JsonObject` for the column, as a string the repository can bind. */
fun JsonObject.asJsonbText(): String = toString()
