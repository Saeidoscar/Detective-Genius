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
import com.detectivegenius.core.model.ChallengeType
import com.detectivegenius.core.model.GuessValidationResult
import com.detectivegenius.core.model.JokerIdentificationResult
import com.detectivegenius.core.model.WillType
import com.detectivegenius.core.protocol.CURRENT_PROTOCOL_VERSION
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import java.sql.Connection
import java.time.Clock
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * The match: starting it, applying intents to it, projecting it, and surviving a restart.
 *
 * Every intent follows one path — find the match, take its lock, ask the engine, write a
 * snapshot at the next state version, project — so there is exactly one place where "the state
 * changed" is defined, and exactly one place where it is made durable.
 *
 * The engine stays canonical. Nothing here re-implements a rule: `submitQuestions` is
 * `engine.submitQuestions`, a refusal is the engine's own sentence, and a guess's outcome is the
 * engine's `GuessValidationResult`. What this service owns is *when* a snapshot is taken (after
 * every accepted intent) and *what* a caller may see (their own seat).
 */
class MatchService(
    private val database: Database,
    private val engineVersion: String,
    private val rooms: RoomRepository = RoomRepository(),
    private val matches: MatchRepository = MatchRepository(),
    private val audit: AuditLog = AuditLog(),
    private val clock: Clock = Clock.systemUTC(),
) {

    /** The live matches of this process, by match id. Empty after a restart, by design. */
    private val runtimes = ConcurrentHashMap<UUID, EngineMatch>()

    /** Starts the investigation for a room. Host only, and only if the engine agrees. */
    suspend fun start(caller: AuthenticatedSession, rawCode: String, requestId: String?): MatchView = io {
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
                stateVersion = 1,
                startedAt = now,
            )
            matches.insert(connection, match, seatsJson(seats).asJsonbText())
            // Version 1 is the state the start produced: the case exists before anybody plays it.
            writeSnapshot(connection, match, runtime, version = 1, now = now)
            if (!rooms.updateStatus(connection, room.id, RoomStatus.WAITING, RoomStatus.IN_PROGRESS, now)) {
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
        MatchView(
            matchId = match.id,
            playerId = caller.account.id.toString(),
            stateVersion = 1,
            outcome = "started",
            body = runtime.projection(caller.account.id.toString()),
        )
    }

    /** The caller's own view of the room's current match. */
    suspend fun projection(caller: AuthenticatedSession, rawCode: String): MatchView = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val (_, match) = activeMatch(code, caller.account.id)
        if (!match.status.active) throw MatchFailure.notActive()
        val runtime = runtimeFor(match)
        MatchView(
            matchId = match.id,
            playerId = caller.account.id.toString(),
            stateVersion = match.stateVersion,
            outcome = null,
            body = runtime.projection(caller.account.id.toString()),
        )
    }

    /** The snapshot trail's metadata for the caller's match. Never the state itself. */
    suspend fun snapshotMeta(caller: AuthenticatedSession, rawCode: String): SnapshotMeta = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val (_, match) = activeMatch(code, caller.account.id)
        val (row, count) = database.withConnection { connection ->
            val snapshot = matches.latestSnapshot(connection, match.id)
                ?: throw MatchFailure.notFound()
            snapshot to matches.countSnapshots(connection, match.id)
        }
        SnapshotMeta(
            matchId = match.id,
            stateVersion = row.stateVersion,
            protocolVersion = row.protocolVersion,
            engineVersion = row.engineVersion,
            schemaVersion = row.schema,
            snapshots = count,
        )
    }

    /**
     * Applies one intent and makes the result durable.
     *
     * One lock per match: the version read and the version written must be the same number, or
     * two intents that both saw version 7 would both write 8 and one would vanish.
     */
    suspend fun intent(
        caller: AuthenticatedSession,
        rawCode: String,
        intent: MatchIntent,
        requestId: String?,
    ): MatchView = io {
        val code = RoomCodes.normalize(rawCode) ?: throw RoomFailure.invalidCode()
        val now = clock.instant()
        val (room, match) = activeMatch(code, caller.account.id)
        if (!match.status.active) throw MatchFailure.notActive()

        val playerId = caller.account.id.toString()
        val runtime = runtimeFor(match)

        runtime.intentLock.withLock {
            // Re-read the version inside the lock: a restore or an earlier intent may have moved it.
            val version = database.withConnection { connection ->
                matches.latestByRoom(connection, match.roomId)?.stateVersion
            } ?: match.stateVersion
            intent.expectedVersion?.let { expected ->
                if (expected != version) throw MatchFailure.stale(expected, version)
            }

            val outcome = applyIntent(runtime, playerId, room.ownerAccountId == caller.account.id, intent)
            val nextVersion = version + 1

            database.inTransaction { connection ->
                matches.setStateVersion(connection, match.id, nextVersion, now)
                writeSnapshot(connection, match, runtime, nextVersion, now)
            }

            MatchView(
                matchId = match.id,
                playerId = playerId,
                stateVersion = nextVersion,
                outcome = outcome,
                body = runtime.projection(playerId),
            )
        }
    }

    /** The host ends a match that has no natural ending yet. */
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

    // --- intents -------------------------------------------------------------

    /**
     * One intent, one engine call.
     *
     * The player id is the caller's account — never a field of the request — which is what makes
     * "cannot act as another player" structural rather than a check.
     *
     * @return a short outcome for the client (`correct`, `round_advanced`, …), or null when the
     *   engine's answer is the state itself.
     */
    private fun applyIntent(
        runtime: EngineMatch,
        playerId: String,
        isHost: Boolean,
        intent: MatchIntent,
    ): String = when (intent.type.trim().uppercase()) {
        MatchIntentTypes.SUBMIT_QUESTIONS -> {
            val questions = intent.questions
                ?: throw MatchFailure.invalidIntent("SUBMIT_QUESTIONS needs 'questions'.")
            runtime.submitQuestions(playerId, questions).orRejected()
            "questions_submitted"
        }

        MatchIntentTypes.SUBMIT_ANSWERS -> {
            val answers = intent.answers
                ?: throw MatchFailure.invalidIntent("SUBMIT_ANSWERS needs 'answers'.")
            runtime.submitAnswers(playerId, answers).orRejected()
            "answers_submitted"
        }

        MatchIntentTypes.SUBMIT_GUESS -> {
            val challenge = intent.challengeType?.trim()?.uppercase()?.let { name ->
                ChallengeType.entries.firstOrNull { it.name == name }
            } ?: throw MatchFailure.invalidIntent(
                "SUBMIT_GUESS needs 'challengeType' to be one of ${ChallengeType.entries.joinToString()}.",
            )
            val outcome = when (
                val result = runtime.submitGuess(playerId, challenge, intent.singleSuspectId, intent.suspectPair)
            ) {
                is GuessValidationResult.Correct -> "correct"
                is GuessValidationResult.Incorrect ->
                    if (result.isEliminated) "incorrect_eliminated" else "incorrect"
                is GuessValidationResult.AlreadySolved -> "already_solved"
                GuessValidationResult.PlayerEliminated -> throw MatchFailure.rejected("You are out of this case.")
                is GuessValidationResult.InvalidSubmission -> throw MatchFailure.rejected(result.reason)
            }
            if (runtime.checkEarlyAdvancement()) {
                "$outcome;round_advanced"
            } else {
                outcome
            }
        }

        MatchIntentTypes.SUBMIT_JOKER_IDENTIFICATION -> {
            val accused = intent.accusedPlayerId
                ?: throw MatchFailure.invalidIntent("SUBMIT_JOKER_IDENTIFICATION needs 'accusedPlayerId'.")
            when (val result = runtime.submitJokerIdentification(playerId, accused)) {
                is JokerIdentificationResult.Correct -> "identified"
                is JokerIdentificationResult.IncorrectFirst -> "incorrect_first"
                is JokerIdentificationResult.IncorrectSecondEliminated -> "incorrect_second_eliminated"
                is JokerIdentificationResult.InvalidSubmission -> throw MatchFailure.rejected(result.reason)
            }
        }

        MatchIntentTypes.SUBMIT_WILL -> {
            val willType = intent.willType?.trim()?.uppercase()?.let { name ->
                WillType.entries.firstOrNull { it.name == name }
            } ?: throw MatchFailure.invalidIntent("SUBMIT_WILL needs 'willType' to be one of ${WillType.entries.joinToString()}.")
            val payload = intent.payloadText
                ?: throw MatchFailure.invalidIntent("SUBMIT_WILL needs 'payloadText'.")
            runtime.submitWill(playerId, willType, intent.targetPlayerId, payload, intent.isSelfInference).orRejected()
            "will_submitted"
        }

        MatchIntentTypes.ANSWER_WILL -> {
            val willId = intent.willId ?: throw MatchFailure.invalidIntent("ANSWER_WILL needs 'willId'.")
            val answer = intent.answerText ?: throw MatchFailure.invalidIntent("ANSWER_WILL needs 'answerText'.")
            runtime.answerWill(playerId, willId, answer).orRejected()
            "will_answered"
        }

        MatchIntentTypes.SKIP_WILL -> {
            runtime.skipWill(playerId).orRejected()
            "will_skipped"
        }

        /**
         * Round time is evaluated when somebody asks, not by a timer thread — the same choice as
         * room expiry, and for the same reason. Host only: a player must not be able to end a
         * round they are losing.
         */
        MatchIntentTypes.ADVANCE_TIMEOUTS -> {
            if (!isHost) throw MatchFailure.forbidden("Only the host can resolve a round's clock.")
            val eliminated = runtime.evaluateTimeout(runtime.currentRound)
            if (eliminated.isEmpty()) "round_resolved" else "round_resolved;eliminated=${eliminated.size}"
        }

        else -> throw MatchFailure.invalidIntent(
            "Unknown intent '${intent.type}'. Known: " +
                listOf(
                    MatchIntentTypes.SUBMIT_QUESTIONS,
                    MatchIntentTypes.SUBMIT_ANSWERS,
                    MatchIntentTypes.SUBMIT_GUESS,
                    MatchIntentTypes.SUBMIT_JOKER_IDENTIFICATION,
                    MatchIntentTypes.SUBMIT_WILL,
                    MatchIntentTypes.ANSWER_WILL,
                    MatchIntentTypes.SKIP_WILL,
                    MatchIntentTypes.ADVANCE_TIMEOUTS,
                ).joinToString(),
        )
    }

    private fun <T> Result<T>.orRejected(): T = getOrElse { refusal ->
        throw MatchFailure.rejected(refusal.message ?: "The engine refused that action.")
    }

    // --- restore -------------------------------------------------------------

    /**
     * The runtime for a match, restoring it from its newest snapshot if this process does not
     * hold it.
     *
     * This is the branch Phase 4 could not write: a restart used to end the match. It ends it
     * only when there is nothing trustworthy to restore — no snapshot, a rejected checksum, or a
     * snapshot from another engine build. Refusing to restore a lie is the point of the checksum.
     */
    private suspend fun runtimeFor(match: MatchRecord): EngineMatch {
        runtimes[match.id]?.let { return it }

        val row = database.withConnection { connection -> matches.latestSnapshot(connection, match.id) }
            ?: abandonBecause(match, "server_restart_no_snapshot")

        val envelope = Json.parseToJsonElement(row.state).jsonObject
        val computed = SnapshotCodec.checksumOf(envelope)
        if (computed != row.checksum) {
            abandonBecause(match, "snapshot_checksum_mismatch")
        }

        val snapshot = try {
            SnapshotCodec.decode(envelope, engineVersion)
        } catch (rejected: SnapshotRejected) {
            abandonBecause(match, "snapshot_rejected: ${rejected.message}")
        }

        return runtimes.computeIfAbsent(match.id) { EngineMatch.restore(snapshot) }
    }

    /**
     * The match cannot be resumed: end it, finish the room, and say why.
     *
     * A player must not be left staring at a room that will never move. The reason goes into the
     * audit trail and the match row, so "why did this case end?" is answerable afterwards.
     */
    private suspend fun abandonBecause(match: MatchRecord, reason: String): Nothing {
        database.inTransaction { connection ->
            val room = rooms.findRoomById(connection, match.roomId)
            if (room != null) {
                endMatch(
                    connection = connection,
                    room = room,
                    match = match,
                    status = MatchStatus.ABANDONED,
                    reason = reason,
                    actorAccountId = room.ownerAccountId,
                    eventType = MatchAuditEvents.MATCH_ABANDONED,
                    requestId = null,
                    now = clock.instant(),
                )
            } else {
                matches.end(connection, match.id, MatchStatus.ABANDONED, reason, clock.instant())
            }
        }
        runtimes.remove(match.id)
        throw MatchFailure.unavailable().let { failure ->
            MatchFailure(failure.code, "${failure.message} Reason: $reason.", failure.status)
        }
    }

    // --- shared --------------------------------------------------------------

    /** The room and its current match, with membership checked before anything else. */
    private suspend fun activeMatch(code: String, accountId: UUID): Pair<RoomRecord, MatchRecord> =
        database.withConnection { connection ->
            val room = rooms.findRoomByCode(connection, code) ?: throw RoomFailure.notFound()
            val member = rooms.findMember(connection, room.id, accountId)
            // A stranger gets the room's own 404, so a match cannot be probed either.
            if (member == null || !member.present) throw RoomFailure.notFound()
            val match = matches.latestByRoom(connection, room.id) ?: throw MatchFailure.notFound()
            room to match
        }

    private fun writeSnapshot(
        connection: Connection,
        match: MatchRecord,
        runtime: EngineMatch,
        version: Long,
        now: Instant,
    ) {
        val envelope = SnapshotCodec.envelope(runtime.snapshot(), engineVersion)
        matches.insertSnapshot(
            connection = connection,
            matchId = match.id,
            version = version,
            schema = SnapshotCodec.SCHEMA,
            protocolVersion = CURRENT_PROTOCOL_VERSION,
            engineVersion = engineVersion,
            checksum = SnapshotCodec.checksumOf(envelope),
            stateAsJson = envelope.toString(),
            now = now,
        )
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
                "stateVersion" to match.stateVersion,
            ),
            now = now,
        )
    }

    private suspend fun <T> io(block: suspend () -> T): T = withContext(Dispatchers.IO) { block() }
}
