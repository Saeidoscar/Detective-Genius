package com.detectivegenius.backend.match

import com.detectivegenius.backend.Database
import com.detectivegenius.backend.audit.AuditLog
import com.detectivegenius.backend.auth.AuthenticatedSession
import com.detectivegenius.backend.auth.RateLimiter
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
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import java.time.Duration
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
    /**
     * Who hears about an accepted mutation: the socket hub, or nobody.
     *
     * A nudge rather than a payload — each subscriber pulls its *own* projection when it wakes, so
     * one player's view can never be fanned out to another.
     */
    private val events: MatchEvents = MatchEvents.NONE,
    /**
     * How many snapshots of a match are kept. The newest is the only one a restore reads, so the
     * rest is history — and history that grows by one full engine state per accepted action is
     * `ONL-9`. Thirty-two is generous for debugging a case and bounded for a laptop's disk.
     */
    private val snapshotRetention: Int = SNAPSHOT_RETENTION,
    /** What a round gets back when it is restored already expired. See [ResumeClock]. */
    private val resumeGrace: Duration = ResumeClock.GRACE,
    /**
     * Whether a match survives a **deploy** (`ONL-11`).
     *
     * `engineVersion` is the build — the commit — so a strict gate here means every upgrade ends
     * every live table, which is the worst possible moment to end one. The gate that actually
     * protects a restore is [SnapshotCodec]'s: the snapshot's schema and protocol version must
     * match this build's, and a change to either is what a rules change is supposed to bump. With
     * this on, a deploy resumes the tables and logs which build wrote each snapshot; with it off,
     * the pre-`ONL-11` behaviour is one constructor argument away, and a test pins both.
     */
    private val resumeAcrossBuilds: Boolean = true,
    /**
     * The budget for intents, per account per room.
     *
     * Before this, a signed-in player could submit intents as fast as the socket and the HTTP
     * stack allowed (`ONL-12`), and each accepted one wrote a snapshot row. The limit is generous
     * for play — a round is a handful of actions — and it is a separate limiter instance from
     * identity, so a flood cannot spend somebody's login budget.
     */
    private val limiter: RateLimiter = RateLimiter(),
    private val intentLimit: Int = INTENT_LIMIT,
    private val intentWindow: Duration = INTENT_WINDOW,
) {

    private val log: Logger = LoggerFactory.getLogger(MatchService::class.java)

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
            finished = false,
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
            body = runtime.privateView(caller.account.id.toString(), match.id, clock.millis(), events.connections(match.id)),
            finished = runtime.isFinished,
        )
    }

    /**
     * A subscriber's own projection, by match id.
     *
     * Two differences from [projection], both deliberate: membership is re-checked on every push
     * (a kicked player stops receiving rather than fading out), and a *finished* match answers
     * instead of refusing — the socket needs to deliver the final state and then close, and a
     * `MATCH_NOT_ACTIVE` refusal would leave the client without the ending it is waiting for.
     */
    suspend fun projectionFor(matchId: UUID, accountId: UUID): MatchView = io {
        val match = database.withConnection { connection ->
            val found = matches.findById(connection, matchId) ?: throw MatchFailure.notFound()
            val member = rooms.findMember(connection, found.roomId, accountId)
            if (member == null || !member.present) throw RoomFailure.notFound()
            found
        }
        val runtime = runtimeFor(match)
        MatchView(
            matchId = match.id,
            playerId = accountId.toString(),
            stateVersion = match.stateVersion,
            outcome = null,
            body = runtime.privateView(accountId.toString(), match.id, clock.millis(), events.connections(match.id)),
            finished = !match.status.active || runtime.isFinished,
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
        val (room, match) = activeMatch(code, caller.account.id)
        if (!match.status.active) throw MatchFailure.notActive()

        // Per account *and* room: a player flooding one table cannot spend the budget of a
        // different one, and a host cannot be drowned by a guest. Checked before the lock, so a
        // flood costs a map lookup rather than a queue behind the match's mutex.
        val budget = limiter.check(Budget.INTENT, "${caller.account.id}|$code", intentLimit, intentWindow)
        if (!budget.allowed) throw MatchFailure.rateLimited(budget.retryAfterSeconds)
        val now = clock.instant()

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

            val exchange = if (intent.type == "EXCHANGE") {
                runtime.exchange(intent, match.id, playerId, version, clock.millis(), events.connections(match.id))
            } else null
            val side = when (intent.type.trim().uppercase()) {
                "SUBMIT_QUESTIONS" -> "q"
                "SUBMIT_ANSWERS" -> "a"
                else -> null
            }
            val hand = allowedHand(intent.hand)
            val hands = if (side != null && hand != null) runtime.hands + ("$side:$playerId" to hand) else runtime.hands
            val outcome = if (exchange != null) "exchange" else
                applyIntent(runtime, playerId, room.ownerAccountId == caller.account.id, intent)
            val nextVersion = version + 1

            database.inTransaction { connection ->
                matches.setStateVersion(connection, match.id, nextVersion, now)
                writeSnapshot(connection, match, runtime, nextVersion, now, exchange ?: runtime.exchanges, hands)
                // A guess can win the case. The row must say so in the same transaction, or the
                // match is `IN_PROGRESS` in the database and finished in every projection.
                finalizeIfFinished(connection, room, match, runtime, nextVersion, now)
            }

            runtime.hands = hands
            if (exchange != null) runtime.exchanges = exchange
            events.published(MatchUpdate(match.id, nextVersion, runtime.isFinished))

            MatchView(
                matchId = match.id,
                playerId = playerId,
                stateVersion = nextVersion,
                outcome = outcome,
                body = runtime.privateView(playerId, match.id, clock.millis(), events.connections(match.id)),
                finished = runtime.isFinished,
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
        events.published(MatchUpdate(matchId, stateVersion = 0, finished = true))
    }

    /**
     * One turn of the round clock: resolve the rounds whose time is up.
     *
     * This is what replaces "a round only advances when somebody presses something". It walks the
     * matches *this process holds* — a match is restored the first time it is read, so the clock
     * never invents state it has not verified — and only pays for a database round trip when a
     * deadline has actually passed.
     *
     * @return how many matches were resolved. Zero is the normal answer, and it must be cheap.
     */
    suspend fun tick(): Int = io {
        var resolved = 0
        for (matchId in runtimes.keys.toList()) {
            val runtime = runtimes[matchId] ?: continue
            val now = clock.instant()
            val changed = runtime.intentLock.withLock {
                if (!runtime.isTimedOut(now.toEpochMilli())) return@withLock false

                val loaded = database.withConnection { connection ->
                    val found = matches.findById(connection, matchId) ?: return@withConnection null
                    val room = rooms.findRoomById(connection, found.roomId) ?: return@withConnection null
                    room to found
                } ?: return@withLock false
                val (room, match) = loaded

                if (!match.status.active) {
                    // The row already ended; the runtime is a leftover, not a live match.
                    runtimes.remove(matchId)
                    return@withLock false
                }

                // The engine decides: it may eliminate detectives, start the next round, or end
                // the case with the Joker as the winner. This code only records what it decided.
                runtime.evaluateTimeout(runtime.currentRound)
                val nextVersion = match.stateVersion + 1

                database.inTransaction { connection ->
                    matches.setStateVersion(connection, match.id, nextVersion, now)
                    writeSnapshot(connection, match, runtime, nextVersion, now)
                    finalizeIfFinished(connection, room, match, runtime, nextVersion, now)
                }
                events.published(MatchUpdate(match.id, nextVersion, runtime.isFinished))
                true
            }
            if (changed) resolved += 1
        }
        resolved
    }

    /**
     * Restores the running matches this process does not hold yet.
     *
     * A match lives in this process's memory once anybody reads it, and the round clock ticks only
     * what it holds — so after a restart a table waits for a player to open the board before its
     * clock moves at all (`ONL-16`). Housekeeping calls this once a minute; the first pass at boot
     * is what makes "the server came back" mean the table resumed rather than the table froze.
     *
     * A match that cannot be restored is left to [runtimeFor], which ends it with a reason; this
     * catches that refusal per match so one broken snapshot does not stop the others.
     *
     * @return how many matches this pass added to memory.
     */
    suspend fun warmUp(limit: Int = WARM_UP_LIMIT): Int = io {
        val ids = database.withConnection { connection -> matches.activeMatchIds(connection, limit) }
        var restored = 0
        for (matchId in ids) {
            if (runtimes.containsKey(matchId)) continue
            val match = database.withConnection { connection -> matches.findById(connection, matchId) }
            if (match == null) continue
            try {
                runtimeFor(match)
                restored += 1
            } catch (cancellation: kotlinx.coroutines.CancellationException) {
                throw cancellation
            } catch (failure: MatchFailure) {
                // `runtimeFor` has already ended the match and recorded why; this is the log line
                // an operator reads to see which one, without the state.
                log.info("match {} could not be restored: {}", matchId, failure.message)
            } catch (failure: Exception) {
                log.warn("match {} could not be restored: {}", matchId, failure.message)
            }
        }
        restored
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

        val decoded = try {
            SnapshotCodec.decode(envelope, engineVersion, acceptOtherBuilds = resumeAcrossBuilds)
        } catch (rejected: SnapshotRejected) {
            abandonBecause(match, "snapshot_rejected: ${rejected.message}")
        }
        // Provenance, not a decision: an operator asking "why is this match still alive after a
        // deploy?" gets an answer, and the row keeps saying which build wrote it.
        if (row.engineVersion != engineVersion) {
            log.info(
                "match {} resumed a snapshot written by engine {} into {}",
                match.id,
                row.engineVersion,
                engineVersion,
            )
        }
        // The round a restart lands in is not the round it left: if its clock ran out while the
        // process was down, the engine would eliminate everyone the moment it ticked (`ONL-10`).
        val snapshot = decoded.copy(
            roundState = decoded.roundState?.let { round ->
                ResumeClock.rebaseIfExpired(round, clock.millis(), resumeGrace)
            },
        )

        return runtimes.computeIfAbsent(match.id) {
            EngineMatch.restore(snapshot).also { it.exchanges = envelope.restoreExchanges(snapshot)
                it.hands = envelope["hands"]?.jsonObject?.mapNotNull { (key, value) ->
                    allowedHand(value.jsonPrimitive.content)?.let { key to it }
                }?.toMap().orEmpty() }
        }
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
        ledger: com.detectivegenius.gameengine.state.ExchangeLedger = runtime.exchanges,
        hands: Map<String, String> = runtime.hands,
    ) {
        val envelope = SnapshotCodec.envelope(runtime.snapshot(), engineVersion).let { ledger.seal(it, hands) }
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
        // Same transaction as the insert: a crash between the two must not leave the trail
        // unbounded, and a prune that runs before the insert would keep the wrong end.
        matches.pruneSnapshots(connection, match.id, snapshotRetention)
    }

    /**
     * Records an ending the *engine* reached — every mystery solved, or a round clock that
     * decided the Joker won.
     *
     * Separate from [endMatch] because the actor is not a person: nobody pressed abandon, the
     * case simply ended. The audit event says which, and the engine's reason is kept as-is.
     */
    private fun finalizeIfFinished(
        connection: Connection,
        room: RoomRecord,
        match: MatchRecord,
        runtime: EngineMatch,
        stateVersion: Long,
        now: Instant,
    ) {
        if (!runtime.isFinished) return
        val reason = runtime.endReason ?: "engine_finished"
        if (!matches.end(connection, match.id, MatchStatus.FINISHED, reason, now)) return
        rooms.updateStatus(connection, room.id, room.status, RoomStatus.FINISHED, now)
        audit.record(
            connection = connection,
            accountId = room.ownerAccountId,
            eventType = MatchAuditEvents.MATCH_FINISHED,
            requestId = null,
            metadata = mapOf(
                "matchId" to match.id.toString(),
                "code" to room.code,
                "reason" to reason,
                "stateVersion" to stateVersion,
            ),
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

/** The buckets this service spends from. Distinct from identity's, by design. */
object Budget {
    const val INTENT = "match-intent"
}

/** How many snapshots of one match are kept. See `ONL-9` and [MatchService]. */
const val SNAPSHOT_RETENTION = 32

/** How many running matches one housekeeping pass restores. */
const val WARM_UP_LIMIT = 200

/** Intents per account per room, per minute — far above play, far below a flood. */
const val INTENT_LIMIT = 120

val INTENT_WINDOW: Duration = Duration.ofMinutes(1)
