package com.detectivegenius.backend.match

import com.detectivegenius.backend.Database
import com.detectivegenius.backend.audit.AuditLog
import com.detectivegenius.backend.auth.AuthenticatedSession
import com.detectivegenius.backend.room.RoomCodes
import com.detectivegenius.backend.room.RoomFailure
import com.detectivegenius.backend.room.RoomRecord
import com.detectivegenius.backend.room.RoomRepository
import com.detectivegenius.backend.room.RoomRole
import com.detectivegenius.backend.room.RoomStatus
import com.detectivegenius.core.protocol.CURRENT_PROTOCOL_VERSION
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.sql.Connection
import java.time.Clock
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * Starting, reading and ending a match.
 *
 * The boundary this phase is honest about: a match lives **in this process**. The database
 * records that it started and who was seated, but not the engine's state — there is no snapshot
 * codec yet (Phase 5), and a JSON column nothing can read back would be a promise, not a
 * recovery. So a restart cannot resume a match, and the service says so instead of pretending:
 * see [abandonOnRestart].
 *
 * What is *not* deferred, because it is the point of the phase:
 *  - the rules that decide whether a table may start are the engine's (`startGame`), including
 *    the minimum, the even-seat requirement and the readiness rule;
 *  - a player's view comes from the engine's own projection, so a detective's payload cannot
 *    contain the Joker's database;
 *  - a caller can only ever read *their own* player id, because it comes from the session.
 */
class MatchService(
    private val database: Database,
    private val engineVersion: String,
    private val rooms: RoomRepository = RoomRepository(),
    private val matches: MatchRepository = MatchRepository(),
    private val audit: AuditLog = AuditLog(),
    private val clock: Clock = Clock.systemUTC(),
) {

    /** The live matches of this process, by match id. */
    private val runtimes = ConcurrentHashMap<UUID, EngineMatch>()

    /** Starts the investigation for a room. Host only, and only if the engine agrees. */
    suspend fun start(caller: AuthenticatedSession, rawCode: String, requestId: String?): MatchProjection = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()

        val started = database.inTransaction { connection ->
            rooms.expireWaitingRooms(connection, now)
            val room = rooms.lockRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val member = rooms.findMember(connection, room.id, caller.account.id)
            if (member == null || !member.present) throw RoomFailure.notFound()
            if (member.role != RoomRole.OWNER) {
                throw MatchFailure.forbidden("Only the host can start the investigation.")
            }
            // A row in `matches` outlives this process; the runtime map does not. Both are
            // checked, so a room cannot be started twice across a restart boundary.
            if (matches.activeByRoom(connection, room.id) != null) throw MatchFailure.alreadyStarted()
            if (room.status != RoomStatus.WAITING) throw RoomFailure.notActive()

            val seats = rooms.membersOf(connection, room.id)
            val runtime = EngineMatch.seat(
                roomPin = room.code,
                hostPlayerId = room.ownerAccountId.toString(),
                seats = seats,
            )
            // The engine decides. Its sentence is the refusal a player reads.
            runtime.start().exceptionOrNull()?.let { refusal ->
                throw MatchFailure.notStartable(refusal.message ?: "That table cannot start.")
            }

            val match = MatchRecord(
                id = UUID.randomUUID(),
                roomId = room.id,
                status = MatchStatus.IN_PROGRESS,
                protocolVersion = CURRENT_PROTOCOL_VERSION,
                engineVersion = engineVersion,
                seats = seats.associate { it.accountId to it.playerId },
                startedAt = now,
            )
            matches.insert(connection, match, seatsJson(seats).asJsonbText())
            if (!rooms.updateStatus(connection, room.id, RoomStatus.WAITING, RoomStatus.IN_PROGRESS, now)) {
                // Lost a race with another start: the match row above is rolled back with it.
                throw MatchFailure.alreadyStarted()
            }
            rooms.setCurrentMatch(connection, room.id, match.id, now)
            audit.record(
                connection = connection,
                accountId = caller.account.id,
                eventType = MatchAuditEvents.MATCH_STARTED,
                requestId = requestId,
                metadata = mapOf(
                    "matchId" to match.id.toString(),
                    "code" to room.code,
                    "players" to seats.size,
                    "protocolVersion" to CURRENT_PROTOCOL_VERSION,
                    "engineVersion" to engineVersion,
                ),
                now = now,
            )
            match to runtime
        }

        val (match, runtime) = started
        runtimes[match.id] = runtime
        MatchProjection(match.id, caller.account.id.toString(), runtime.projection(caller.account.id.toString()))
    }

    /** The caller's own view of the room's current match. */
    suspend fun projection(caller: AuthenticatedSession, rawCode: String): MatchProjection = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()

        // Read first, act after: the abandonment below has to commit, so it cannot happen
        // inside a transaction that a thrown refusal turns into a rollback.
        val (match, runtime) = database.withConnection { connection ->
            val room = rooms.findRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val member = rooms.findMember(connection, room.id, caller.account.id)
            if (member == null || !member.present) throw RoomFailure.notFound()
            val match = matches.latestByRoom(connection, room.id) ?: throw MatchFailure.notFound()
            match to runtimes[match.id]
        }

        if (!match.status.active) throw MatchFailure.notActive()
        val live = runtime ?: abandonOnRestart(match, now)

        MatchProjection(match.id, caller.account.id.toString(), live.projection(caller.account.id.toString()))
    }

    /** The host ends a match that has no natural ending yet. Phase 5 gives matches one. */
    suspend fun abandon(caller: AuthenticatedSession, rawCode: String, requestId: String?): Unit = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()

        val matchId = database.inTransaction { connection ->
            val room = rooms.lockRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val member = rooms.findMember(connection, room.id, caller.account.id)
            if (member == null || !member.present) throw RoomFailure.notFound()
            if (member.role != RoomRole.OWNER) {
                throw MatchFailure.forbidden("Only the host can end the investigation.")
            }
            val match = matches.activeByRoom(connection, room.id) ?: throw MatchFailure.notActive()
            endMatch(
                connection = connection,
                room = room,
                match = match,
                status = MatchStatus.ABANDONED,
                reason = "abandoned_by_host",
                actorAccountId = caller.account.id,
                eventType = MatchAuditEvents.MATCH_ABANDONED,
                requestId = requestId,
                now = now,
            )
            match.id
        }

        runtimes.remove(matchId)
    }

    /**
     * A match row says `IN_PROGRESS` but no runtime is holding it: this process either just
     * started or restarted. Rather than a 500 or a lie, the match is closed as abandoned and
     * the room is finished, so players see an end instead of a room that cannot be left.
     *
     * Phase 5 replaces this branch with a snapshot restore, and the row's `end_reason` is what
     * tells the two histories apart afterwards.
     */
    private suspend fun abandonOnRestart(match: MatchRecord, now: Instant): Nothing {
        database.inTransaction { connection ->
            val room = rooms.findRoomById(connection, match.roomId)
            if (room != null) {
                endMatch(
                    connection = connection,
                    room = room,
                    match = match,
                    status = MatchStatus.ABANDONED,
                    reason = "server_restart",
                    actorAccountId = room.ownerAccountId,
                    eventType = MatchAuditEvents.MATCH_ABANDONED,
                    requestId = null,
                    now = now,
                )
            } else {
                matches.end(connection, match.id, MatchStatus.ABANDONED, "server_restart", now)
            }
        }
        throw MatchFailure.unavailable()
    }

    /**
     * Ends a match and the room with it. Both rows move in one transaction: a finished match
     * in a waiting room (or the reverse) is a state no client should ever have to interpret.
     */
    private fun endMatch(
        connection: Connection,
        room: RoomRecord,
        match: MatchRecord,
        status: MatchStatus,
        reason: String,
        actorAccountId: UUID,
        eventType: String,
        requestId: String?,
        now: Instant,
    ) {
        matches.end(connection, match.id, status, reason, now)
        rooms.updateStatus(connection, room.id, room.status, RoomStatus.FINISHED, now)
        audit.record(
            connection = connection,
            accountId = actorAccountId,
            eventType = eventType,
            requestId = requestId,
            metadata = mapOf(
                "matchId" to match.id.toString(),
                "code" to room.code,
                "status" to status.name,
                "reason" to reason,
            ),
            now = now,
        )
    }

    private suspend fun <T> io(block: suspend () -> T): T = withContext(Dispatchers.IO) { block() }
}
