package com.detectivegenius.bridge

import com.detectivegenius.core.model.ChallengeType
import com.detectivegenius.core.model.GamePhase
import com.detectivegenius.core.model.GuessValidationResult
import com.detectivegenius.core.model.JokerIdentificationResult
import com.detectivegenius.core.model.Player
import com.detectivegenius.core.model.WillType
import com.detectivegenius.core.protocol.ChatLog
import com.detectivegenius.core.protocol.ServerPacket
import com.detectivegenius.core.protocol.WireEncoding
import com.detectivegenius.gameengine.state.DetectiveGameEngine
import com.detectivegenius.platform.Lock
import kotlin.js.ExperimentalJsExport
import kotlin.js.JsExport
import kotlin.random.Random

/**
 * The pass-the-phone host, as the phone can run it.
 *
 * Why this exists: one device must be able to run a whole game with no network,
 * and the rules must still be the canonical Kotlin engine — not a second
 * re-implementation in TypeScript. So `engine-core` is compiled to JavaScript
 * (`./gradlew :engine-core:jsNodeProductionLibraryDistribution`, or the plain
 * `kotlinc-js` pipeline in `scripts/build-local-engine.sh`) and this class is
 * the only surface the web client talks to.
 *
 * The design rule is that this file is a **host**, exactly like
 * `networking/.../DetectiveHostServer.kt`: one method per intent, each one
 * delegating the actual decision to `DetectiveGameEngine`, then publishing the
 * projection that `WireEncoding` — the same allowlist the LAN host uses —
 * produces. No scoring, no thresholds, no elimination logic lives here. If a
 * rule ever needs to change, it changes in `commonMain` and both hosts follow.
 *
 * Boundary format: JSON strings in and out, not typed objects. The wire between
 * the LAN host and the client is JSON, so the local host speaks the same
 * language and the client parses both with the same parser
 * (`parseHostView`). It also keeps the exported surface tiny: primitives,
 * strings and arrays only, which is what `@JsExport` handles well.
 *
 * The Kotlin/JS build is a real build target in CI, so a change here that does
 * not compile to JS fails the pipeline rather than shipping silently.
 */
@OptIn(ExperimentalJsExport::class)
@JsExport
class LocalTable(pin: String, hostId: String, seed: Int) {

    private val engine = DetectiveGameEngine(
        roomPin = pin,
        hostPlayerId = hostId,
        random = Random(seed),
        lock = Lock.None
    )

    /** Packets the next poll would deliver. Drained by the client, like the HTTP host. */
    private val pending = mutableListOf<ServerPacket>()

    private var lastRoundName: String = "ROUND_1"

    /**
     * The room's chat. One phone, several detectives: a public line is the whole
     * table, a private line is sealed to two seats. `ChatLog` decides who may
     * read a line, and it is the same object the LAN host uses, so the audience
     * rule cannot drift between a networked room and a case on one device.
     */
    private val chatLog = ChatLog()

    // ------------------------------------------------------------------ lobby

    /** Adds a seat. Returns null on success, or the reason the seat was refused. */
    fun addPlayer(playerId: String, nickname: String, avatarId: String): String? =
        engine.joinPlayer(
            Player(
                id = playerId,
                nickname = nickname.trim(),
                avatarId = avatarId,
                isReady = false,
                isConnected = true
            )
        ).exceptionOrNull()?.message

    fun setReady(playerId: String, isReady: Boolean): String? =
        engine.setPlayerReady(playerId, isReady).exceptionOrNull()?.message

    fun start(playerId: String): String? {
        val failure = engine.startGame(playerId).exceptionOrNull()
        if (failure != null) return failure.message
        noteRoundChange(emptyList())
        return null
    }

    // -------------------------------------------------------- question phases

    fun questions(playerId: String, texts: Array<String>): String? =
        engine.submitQuestions(playerId, texts.toList()).exceptionOrNull()?.message

    fun answers(playerId: String, questionIds: Array<String>, texts: Array<String>): String? {
        if (questionIds.size != texts.size) return "Every question needs exactly one answer"
        val map = questionIds.zip(texts).toMap()
        val failure = engine.submitAnswers(playerId, map).exceptionOrNull()
        if (failure != null) return failure.message
        noteRoundChange(emptyList())
        return null
    }

    // ----------------------------------------------------------- investigation

    /**
     * A deduction. Mirrors `DetectiveHostServer`'s handler: the engine decides,
     * and its own verdict is turned into the same event packet the LAN host
     * would have queued for this player.
     */
    fun guess(
        playerId: String,
        challengeType: String,
        suspectId: String?,
        pairA: String?,
        pairB: String?
    ): String? {
        val type = ChallengeType.entries.firstOrNull { it.name == challengeType.uppercase() }
            ?: return "Unknown challenge '$challengeType'"
        val seats = engine.players.keys
        if (suspectId != null && suspectId !in seats) return "That player is not in this room"
        val pair = if (pairA != null && pairB != null) setOf(pairA, pairB) else null
        if (pair != null) {
            if (pair.size != 2) return "A pair needs two different players"
            if (pair.any { it !in seats }) return "That player is not in this room"
        }
        if (suspectId == null && pair == null) return "A deduction needs a suspect"

        val result = engine.submitGuess(
            playerId = playerId,
            challengeType = type,
            singleSuspectId = suspectId,
            suspectPair = pair
        )
        val now = now()
        when (result) {
            is GuessValidationResult.Correct -> pending.add(
                ServerPacket.GuessResponse(
                    messageId = messageId(), timestamp = now, challengeType = type,
                    isCorrect = true,
                    currentMistakes = engine.playerProgress[playerId]?.ordinaryMistakesUsed ?: 0,
                    isEliminated = false,
                    message = "Correct deduction!"
                )
            )
            is GuessValidationResult.Incorrect -> pending.add(
                ServerPacket.GuessResponse(
                    messageId = messageId(), timestamp = now, challengeType = type,
                    isCorrect = false,
                    currentMistakes = result.currentMistakes,
                    isEliminated = result.isEliminated,
                    message = "Incorrect deduction. Mistake recorded."
                )
            )
            is GuessValidationResult.AlreadySolved ->
                return "Mystery already solved."
            is GuessValidationResult.PlayerEliminated ->
                return "Eliminated detectives cannot submit deductions."
            is GuessValidationResult.InvalidSubmission ->
                return result.reason
        }
        noteRoundChange(emptyList())
        return null
    }

    fun accuseJoker(playerId: String, accusedPlayerId: String): String? {
        val result = engine.submitJokerIdentification(playerId, accusedPlayerId)
        val message = when (result) {
            is JokerIdentificationResult.Correct ->
                "Golden Envelope: correct Joker identification. Bonus mistake allowance granted."
            is JokerIdentificationResult.IncorrectFirst ->
                "Warning: incorrect identification. Unused bonus allowance forfeited."
            is JokerIdentificationResult.IncorrectSecondEliminated ->
                "Elimination: second incorrect Joker identification."
            is JokerIdentificationResult.InvalidSubmission -> result.reason
        }
        pending.add(
            ServerPacket.JokerIdentificationResponse(
                messageId = messageId(), timestamp = now(), result = result, message = message
            )
        )
        if (result is JokerIdentificationResult.InvalidSubmission) return message
        noteRoundChange(emptyList())
        return null
    }

    // ------------------------------------------------------------------- wills

    fun will(
        playerId: String,
        willType: String,
        targetPlayerId: String?,
        payloadText: String,
        isSelfInference: Boolean
    ): String? {
        val type = WillType.entries.firstOrNull { it.name == willType.uppercase() }
            ?: return "Unknown will type '$willType'"
        val failure = engine.submitWill(
            playerId = playerId,
            willType = type,
            targetPlayerId = targetPlayerId,
            payloadText = payloadText,
            isSelfInference = isSelfInference
        ).exceptionOrNull()
        return failure?.message
    }

    fun answerWill(playerId: String, willId: String, answerText: String): String? =
        engine.answerWillQuestion(playerId, willId, answerText).exceptionOrNull()?.message

    fun skipWill(playerId: String): String? =
        engine.skipWill(playerId).exceptionOrNull()?.message

    // -------------------------------------------------------------------- chat

    /**
     * Sends a chat line as one seat.
     *
     * `recipientId == null` is the public room; a player id makes it private to
     * that seat. Returns null on success or the reason it was refused.
     */
    fun chat(senderId: String, recipientId: String?, text: String): String? {
        val sender = engine.players[senderId] ?: return "That player is not in this room"
        if (recipientId != null && recipientId == senderId) {
            return "A private line needs somebody else to read it"
        }
        if (recipientId != null && engine.players[recipientId] == null) {
            return "That player is not in this room"
        }
        chatLog.post(
            id = messageId(),
            senderId = sender.id,
            senderNickname = sender.nickname,
            senderAvatarId = sender.avatarId,
            recipientId = recipientId,
            text = text,
            timestamp = now()
        ) ?: return if (text.trim().isEmpty()) "A chat line cannot be empty" else "That chat line is too long"
        return null
    }

    // ------------------------------------------------------------------- clock

    /**
     * The host's timer tick. Called by the client roughly once a second while a
     * round is running; it only asks the engine whether the round timed out and
     * publishes the engine's own answer. Returns the number of eliminations it
     * caused, as a string, so the caller can decide whether to re-render.
     */
    fun tick(nowEpochMillis: Double): String {
        if (engine.phase != GamePhase.INVESTIGATION) return "0"
        val now = nowEpochMillis.toLong()
        if (!engine.isRoundTimedOut(now)) return "0"
        val eliminated = engine.evaluateRoundTimeout(engine.currentRound)
        noteRoundChange(eliminated)
        return eliminated.size.toString()
    }

    // -------------------------------------------------------------- projection

    /** The per-player projection, encoded by the shared allowlist. */
    fun view(playerId: String): String =
        Json.write(
            WireEncoding.encodeView(
                engine.createClientView(playerId),
                chat = chatLog.visibleTo(playerId)
            )
        )

    /** Events queued since the last drain, as a JSON array string. */
    fun drainEvents(): String {
        val encoded = pending.map { WireEncoding.encodeEvent(it) }
        pending.clear()
        return Json.write(encoded)
    }

    fun phase(): String = engine.phase.name

    fun roomPin(): String = engine.roomPin

    // ------------------------------------------------------------------ internals

    private fun noteRoundChange(eliminated: List<String>) {
        val round = engine.roundState ?: return
        val name = engine.currentRound.name
        if (name == lastRoundName && eliminated.isEmpty()) return
        lastRoundName = name
        pending.add(
            ServerPacket.RoundAdvanced(
                messageId = messageId(), timestamp = now(),
                roundState = round, eliminatedPlayerIds = eliminated
            )
        )
    }

    private var counter = 0
    private fun messageId(): String {
        counter += 1
        return "local-$counter"
    }

    private fun now(): Long = kotlin.time.Clock.System.now().toEpochMilliseconds()
}

/**
 * A minimal JSON writer for the projection maps.
 *
 * It writes exactly the value types `WireEncoding` produces — strings, numbers,
 * booleans, null, lists, sets and string-keyed maps — and throws on anything
 * else, so an unencodable value surfaces here instead of reaching a client as
 * `"undefined"`. Kotlin/JS has no stdlib JSON writer, and adding a serialization
 * plugin to the JS target for this would be a dependency the engine does not
 * otherwise need.
 */
internal object Json {

    fun write(value: Any?): String {
        val out = StringBuilder()
        writeValue(out, value)
        return out.toString()
    }

    private fun writeValue(out: StringBuilder, value: Any?) {
        when (value) {
            null -> out.append("null")
            is String -> writeString(out, value)
            is Boolean -> out.append(if (value) "true" else "false")
            is Int, is Long, is Short, is Byte -> out.append(value.toString())
            is Double -> out.append(if (value.isFinite()) value.toString() else "null")
            is Float -> out.append(if (value.isFinite()) value.toString() else "null")
            is Map<*, *> -> {
                out.append('{')
                var first = true
                for ((k, v) in value) {
                    if (!first) out.append(',')
                    first = false
                    writeString(out, k.toString())
                    out.append(':')
                    writeValue(out, v)
                }
                out.append('}')
            }
            is Iterable<*> -> {
                out.append('[')
                var first = true
                for (item in value) {
                    if (!first) out.append(',')
                    first = false
                    writeValue(out, item)
                }
                out.append(']')
            }
            is Array<*> -> {
                out.append('[')
                value.forEachIndexed { index, item ->
                    if (index > 0) out.append(',')
                    writeValue(out, item)
                }
                out.append(']')
            }
            else -> throw IllegalArgumentException("Cannot encode this value as JSON")
        }
    }

    private fun writeString(out: StringBuilder, value: String) {
        out.append('"')
        for (ch in value) {
            when (ch) {
                '"' -> out.append("\\\"")
                '\\' -> out.append("\\\\")
                '\n' -> out.append("\\n")
                '\r' -> out.append("\\r")
                '\t' -> out.append("\\t")
                '\b' -> out.append("\\b")
                '\u000C' -> out.append("\\f")
                else ->
                    if (ch < ' ') out.append("\\u").append(ch.code.toString(16).padStart(4, '0'))
                    else out.append(ch)
            }
        }
        out.append('"')
    }
}
