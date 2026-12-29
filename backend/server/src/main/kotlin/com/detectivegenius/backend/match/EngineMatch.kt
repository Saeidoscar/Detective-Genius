package com.detectivegenius.backend.match

import com.detectivegenius.core.model.ChallengeType
import com.detectivegenius.core.model.GamePhase
import com.detectivegenius.core.model.GameRound
import com.detectivegenius.core.model.GuessValidationResult
import com.detectivegenius.core.model.JokerIdentificationResult
import com.detectivegenius.core.model.Player
import com.detectivegenius.core.model.WillRecord
import com.detectivegenius.core.model.WillType
import com.detectivegenius.core.protocol.WireEncoding
import com.detectivegenius.gameengine.state.DetectiveGameEngine
import com.detectivegenius.gameengine.state.GameSessionSnapshot
import com.detectivegenius.platform.Lock
import com.detectivegenius.backend.room.RoomMemberView
import kotlinx.coroutines.sync.Mutex
import java.util.concurrent.locks.ReentrantLock

/**
 * One live match, in one process.
 *
 * It wraps the canonical engine — it does not re-implement any rule. Seats are the room's
 * members, in the order they joined, and the engine's `startGame` is what decides whether the
 * table may begin. The only decision this class makes is which engine player a caller may see,
 * and it makes it by taking the player id from the *account*, never from a request body.
 */
class EngineMatch private constructor(val engine: DetectiveGameEngine) {

    /**
     * Serialises intents for one match.
     *
     * The engine has its own lock around every method, but a version bump and its snapshot have
     * to be one unit: two intents that both read version 7 must not both write version 8.
     */
    val intentLock = Mutex()

    /** Starts the investigation, or returns the engine's own refusal. */
    fun start(): Result<Unit> = engine.startGame(engine.hostPlayerId)

    /** The whole authoritative state, secrets included. Only [SnapshotCodec] may serialise it. */
    fun snapshot(): GameSessionSnapshot = engine.createSnapshot()

    // --- intents, each a thin call to the engine's own method -----------------

    fun submitQuestions(playerId: String, questions: List<String>): Result<Unit> =
        engine.submitQuestions(playerId, questions)

    fun submitAnswers(playerId: String, answers: Map<String, String>): Result<Unit> =
        engine.submitAnswers(playerId, answers)

    fun submitGuess(
        playerId: String,
        challengeType: ChallengeType,
        singleSuspectId: String?,
        suspectPair: Set<String>?,
    ): GuessValidationResult = engine.submitGuess(playerId, challengeType, singleSuspectId, suspectPair)

    fun submitJokerIdentification(playerId: String, accusedPlayerId: String): JokerIdentificationResult =
        engine.submitJokerIdentification(playerId, accusedPlayerId)

    fun submitWill(
        playerId: String,
        willType: WillType,
        targetPlayerId: String?,
        payloadText: String,
        isSelfInference: Boolean,
    ): Result<WillRecord> =
        engine.submitWill(playerId, willType, targetPlayerId, payloadText, isSelfInference)

    fun answerWill(playerId: String, willId: String, answerText: String): Result<WillRecord> =
        engine.answerWillQuestion(playerId, willId, answerText)

    fun skipWill(playerId: String): Result<Unit> = engine.skipWill(playerId)

    /** The engine's own early advancement: every active detective has met the round's threshold. */
    fun checkEarlyAdvancement(): Boolean = engine.checkEarlyRoundAdvancement()

    /** Resolves an expired round. [round] guards against a stale timer from an earlier round. */
    fun evaluateTimeout(round: GameRound?): List<String> = engine.evaluateRoundTimeout(round)

    /**
     * Whether the round's deadline has passed.
     *
     * The engine's own test, with the clock supplied by the caller so a tick can be made
     * deterministic in a test instead of waiting five minutes for a round to end.
     */
    fun isTimedOut(nowMillis: Long): Boolean = engine.isRoundTimedOut(nowMillis)

    /** The engine finished the case: somebody won, or a round's clock decided it. */
    val isFinished: Boolean get() = engine.phase == GamePhase.FINISHED

    /** The engine's sentence about why the case ended, for the match row's `end_reason`. */
    val endReason: String? get() = engine.gameEndReason

    val currentRound: GameRound get() = engine.currentRound

    /**
     * This player's projection.
     *
     * `createClientView` is the engine's per-player allowlist and `WireEncoding.encodeView` is
     * the wire allowlist; passing both means a detective's payload cannot contain the Joker's
     * database even if a future engine field is added, because neither map names it.
     */
    fun projection(playerId: String): Map<String, Any?> {
        val view = engine.createClientView(playerId)
        val encoded = WireEncoding.encodeView(view)
        if (view.receivedPackages.isEmpty()) return encoded
        val players = engine.players
        val packages = engine.packages.associateBy { it.id }
        // Add only shared cosmetic keys to packages already visible to this seat.
        return encoded + ("receivedPackages" to view.receivedPackages.map { visible ->
            val source = packages.getValue(visible.id)
            buildMap<String, Any?> {
                put("id", visible.id)
                put("questions", visible.questions)
                put("answers", visible.answers)
                players[source.authorId]?.signatureStyleId?.let { put("questionHand", it) }
                players[source.answererId]?.signatureStyleId?.let { put("answerHand", it) }
            }
        })
    }

    companion object {

        /**
         * Seats a room into a fresh engine.
         *
         * Readiness is passed through from the room rows rather than assumed: the engine's
         * "all players must be ready" rule is only meaningful if the flags reach it.
         *
         * @throws IllegalStateException if the engine refuses a seat, which can only happen
         *   for a full table — the room's own capacity is checked before this is called.
         */
        fun seat(roomPin: String, hostPlayerId: String, seats: List<RoomMemberView>): EngineMatch {
            val engine = DetectiveGameEngine(
                roomPin = roomPin,
                hostPlayerId = hostPlayerId,
                lock = JvmLock(),
            )
            seats.forEach { seat ->
                engine.joinPlayer(
                    Player(
                        id = seat.accountId.toString(),
                        nickname = seat.nickname,
                        avatarId = seat.avatarId,
                        signatureStyleId = seat.signatureStyleId,
                        isReady = seat.ready,
                    ),
                ).getOrThrow()
            }
            return EngineMatch(engine)
        }

        /**
         * Rebuilds a match from a verified snapshot.
         *
         * `restoreFromSnapshot` clears every collection before filling it, so restoring into a
         * fresh engine and into a dirty one are the same operation.
         */
        fun restore(snapshot: GameSessionSnapshot): EngineMatch {
            val engine = DetectiveGameEngine(
                roomPin = snapshot.roomPin,
                hostPlayerId = snapshot.hostPlayerId,
                lock = JvmLock(),
            )
            engine.restoreFromSnapshot(snapshot)
            return EngineMatch(engine)
        }
    }
}

/**
 * The engine's thread-safety seam, implemented with a reentrant lock.
 *
 * `Lock.None` would be correct only for a single thread; a Ktor server is not that. The seam
 * exists precisely so this choice is made here, by the process that shares the engine, and not
 * inside `commonMain`.
 */
private class JvmLock : Lock {
    private val lock = ReentrantLock()

    override fun enter() = lock.lock()

    override fun exit() = lock.unlock()
}
