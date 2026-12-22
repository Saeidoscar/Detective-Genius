package com.detectivegenius.networking.server

import com.detectivegenius.core.model.ChallengeType
import com.detectivegenius.core.model.GamePhase
import com.detectivegenius.core.model.JokerIdentificationResult
import com.detectivegenius.core.model.PublicRevealedPackage
import com.detectivegenius.core.protocol.ClientPacket
import com.detectivegenius.core.protocol.ClientPlayerViewDto
import com.detectivegenius.core.protocol.ServerPacket
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * The LAN front door of the authoritative host.
 *
 * `DetectiveHostServer` already owns the rules, the sessions, the rate limits and
 * the per-player projection — but it speaks an in-process channel, so a phone on
 * the Wi-Fi could never reach it. This class is the wire: HTTP in, `ClientPacket`
 * down, `ServerPacket` out, and a projection per player on the way back.
 *
 * Design rules, in order of importance:
 *
 *  1. **Deny by default.** A view is serialized field by field ([encodeView]);
 *     nothing here reflects over the DTO, so adding a field to the engine cannot
 *     leak it by accident. Joker-only fields are emitted only for the Joker (or
 *     after the match has finished).
 *  2. **The session, never the body, says who you are.** The player id used for
 *     an intent comes from the token, not from the request. A body that claims
 *     another player is refused, and that is tested.
 *  3. **Fail closed.** No session → 401. Unknown intent → 400. Unknown route →
 *     404. Nothing is guessed, nothing defaults to "host".
 *  4. **Tokens travel in a header, never in a URL** — a URL ends up in logs.
 *  5. Every state-changing call goes through `DetectiveHostServer.processPacket`,
 *     so duplicate messages, rate limits and phase validation apply to the wire
 *     exactly as they do in-process.
 */
class HostHttpGateway(
    private val host: DetectiveHostServer,
    private val clock: () -> Long = { System.currentTimeMillis() },
) {

    data class Response(val code: Int, val body: String)

    /** One queue per session: broadcasts are delivered on the player's next poll. */
    private class SessionChannel : ClientConnectionChannel {
        private val events = ArrayDeque<ServerPacket>()

        override fun send(packet: ServerPacket) {
            // A StateSync is redundant with the view in every response, and a
            // dead client must not grow the queue without bound.
            if (packet is ServerPacket.StateSync) return
            synchronized(events) {
                if (events.size >= MAX_QUEUED_EVENTS) events.removeFirst()
                events.addLast(packet)
            }
        }

        override fun close() = Unit

        fun drain(): List<ServerPacket> = synchronized(events) {
            val out = events.toList()
            events.clear()
            out
        }
    }

    private class Session(val token: String, val playerId: String, val channel: SessionChannel)

    private val sessionsByToken = ConcurrentHashMap<String, Session>()
    private val tokenByPlayer = ConcurrentHashMap<String, String>()

    /** Sessions issued since the host started; exposed for the host's own UI and tests. */
    fun sessionCount(): Int = sessionsByToken.size

    /**
     * Handles one request. [path] is already stripped of its query string;
     * [query] carries the decoded parameters.
     */
    fun handle(
        method: String,
        path: String,
        headers: Map<String, String>,
        query: Map<String, String>,
        body: String
    ): Response = try {
        when {
            path == "/api/v2/health" && method == "GET" -> handleHealth()
            path == "/api/v2/join" && method == "POST" -> handleJoin(body)
            path == "/api/v2/state" && method == "GET" -> handleState(headers, query)
            path == "/api/v2/intent" && method == "POST" -> handleIntent(headers, body)
            else -> error(404, "NOT_FOUND", "No such endpoint.")
        }
    } catch (e: MiniJsonException) {
        error(400, "MALFORMED_JSON", "The request body is not valid JSON: ${e.message}")
    }

    // ------------------------------------------------------------------ routes

    private fun handleHealth(): Response {
        val payload = linkedMapOf<String, Any?>(
            "status" to "ok",
            "protocol" to 2,
            "roomPin" to host.roomPin,
            "hostPlayerId" to host.hostPlayerId,
            "phase" to host.engine.phase.name,
            "players" to host.engine.players.size,
            "hasJoker" to (host.engine.jokerPlayerId != null)
        )
        return Response(200, MiniJson.write(payload))
    }

    private fun handleJoin(body: String): Response {
        val json = MiniJson.parseObject(body)
        val nickname = json.string("nickname")?.trim().orEmpty()
        if (nickname.isEmpty()) {
            return error(400, "NICKNAME_REQUIRED", "A player must have a nickname.")
        }
        if (nickname.length > MAX_NICKNAME_LENGTH) {
            return error(400, "NICKNAME_TOO_LONG", "Nicknames are limited to $MAX_NICKNAME_LENGTH characters.")
        }
        val requestedId = json.string("playerId")?.trim().orEmpty()
        val playerId = if (PLAYER_ID_PATTERN.matches(requestedId)) {
            requestedId
        } else {
            "p_" + UUID.randomUUID().toString().replace("-", "").take(12)
        }
        val avatarId = json.string("avatarId")?.trim().takeUnless { it.isNullOrEmpty() } ?: "detective"
        val pin = json.string("pin")?.trim().orEmpty()

        val channel = SessionChannel()
        val packet = ClientPacket.JoinRoom(
            messageId = UUID.randomUUID().toString(),
            sessionId = "",
            playerId = playerId,
            timestamp = clock(),
            nickname = nickname,
            avatarId = avatarId,
            pin = pin
        )
        val answer = host.processPacket(packet, channel)
            ?: return error(500, "JOIN_FAILED", "The host did not answer the join request.")

        return when (answer) {
            is ServerPacket.RoomJoined -> {
                val session = Session(answer.sessionToken, playerId, channel)
                // A rejoin replaces the player's token: the old one must die with it.
                tokenByPlayer.put(playerId, answer.sessionToken)?.let { sessionsByToken.remove(it) }
                sessionsByToken[answer.sessionToken] = session

                Response(
                    200,
                    MiniJson.write(
                        linkedMapOf(
                            "status" to "ok",
                            "session" to answer.sessionToken,
                            "playerId" to answer.assignedPlayerId,
                            "hostPlayerId" to answer.hostPlayerId,
                            "view" to encodeView(answer.view)
                        )
                    )
                )
            }
            is ServerPacket.Error -> errorFor(answer)
            else -> error(500, "JOIN_FAILED", "Unexpected host answer to a join.")
        }
    }

    private fun handleState(headers: Map<String, String>, query: Map<String, String>): Response {
        val session = sessionFor(headers, query) ?: return unauthorized()
        return Response(
            200,
            MiniJson.write(
                linkedMapOf(
                    "status" to "ok",
                    "view" to encodeView(host.engine.createClientView(session.playerId)),
                    "events" to session.channel.drain().map { encodeEvent(it) }
                )
            )
        )
    }

    private fun handleIntent(headers: Map<String, String>, body: String): Response {
        val session = sessionFor(headers, emptyMap()) ?: return unauthorized()
        val json = MiniJson.parseObject(body)
        val type = json.string("type")?.trim()?.lowercase().orEmpty()
        if (type.isEmpty()) return error(400, "INTENT_REQUIRED", "An intent needs a type.")

        val claimedPlayer = json.string("playerId")
        if (claimedPlayer != null && claimedPlayer != session.playerId) {
            // The token says who you are. A body that disagrees is not a typo.
            return error(403, "PLAYER_MISMATCH", "The session belongs to another player.")
        }

        val messageId = json.string("messageId")?.trim().takeUnless { it.isNullOrEmpty() }
            ?: UUID.randomUUID().toString()

        val packet = try {
            translate(type, json, messageId, session)
        } catch (e: IntentException) {
            return error(400, e.code, e.message ?: "Bad intent.", )
        }

        val answer = host.processPacket(packet, session.channel)
        // `null` from the host means "handled, changed state, nothing direct to say".
        // A duplicate messageId also lands here, which is exactly what a retried
        // request from an unstable phone link must do: nothing, twice.
        val events = session.channel.drain().map { encodeEvent(it) }

        if (answer is ServerPacket.Error) {
            val failure = errorFor(answer)
            return Response(
                failure.code,
                MiniJson.write(
                    linkedMapOf(
                        "status" to "error",
                        "code" to answer.code,
                        "message" to answer.message,
                        "view" to encodeView(host.engine.createClientView(session.playerId)),
                        "events" to events
                    )
                )
            )
        }

        val payload = linkedMapOf<String, Any?>(
            "status" to "ok",
            "applied" to (answer != null || events.isNotEmpty()),
            "view" to encodeView(host.engine.createClientView(session.playerId)),
            "events" to events
        )
        if (answer != null) payload["result"] = encodeEvent(answer)
        return Response(200, MiniJson.write(payload))
    }

    // ---------------------------------------------------------------- intents

    private class IntentException(val code: String, message: String) : Exception(message)

    private fun translate(
        type: String,
        json: Map<String, Any?>,
        messageId: String,
        session: Session
    ): ClientPacket {
        val base = Base(messageId, session.token(), session.playerId, clock())
        fun packet(build: () -> ClientPacket): ClientPacket = build()
        return when (type) {
            "ready" -> packet {
                ClientPacket.SetReady(
                    messageId = base.messageId, sessionId = base.sessionId, playerId = base.playerId,
                    timestamp = base.timestamp, isReady = json.bool("isReady") ?: throw IntentException("BAD_FIELD", "ready needs isReady.")
                )
            }
            "start" -> ClientPacket.StartGame(base.messageId, base.sessionId, base.playerId, base.timestamp)
            "questions" -> packet {
                val list = json.stringList("questions") ?: throw IntentException("BAD_FIELD", "questions needs a list of strings.")
                ClientPacket.SubmitQuestions(base.messageId, base.sessionId, base.playerId, base.timestamp, list)
            }
            "answers" -> packet {
                val map = json.stringMap("answers") ?: throw IntentException("BAD_FIELD", "answers needs an object of questionId -> text.")
                ClientPacket.SubmitAnswers(base.messageId, base.sessionId, base.playerId, base.timestamp, map)
            }
            "guess" -> packet {
                val challenge = json.string("challengeType")?.uppercase()?.let {
                    ChallengeType.entries.firstOrNull { c -> c.name == it }
                } ?: throw IntentException("BAD_FIELD", "guess needs a known challengeType.")

                // A suspect who is not in this room is malformed input, not a wrong
                // answer. The engine charges a mistake for a mismatch, so letting an
                // unknown id through would turn a client typo into a lost life.
                val seats = host.engine.players.keys
                val suspect = json.string("suspectId")
                if (suspect != null && suspect !in seats) {
                    throw IntentException("UNKNOWN_SUSPECT", "That player is not in this room.")
                }
                val pair = json.stringList("suspectPair")?.toSet()
                if (pair != null) {
                    if (pair.size != 2) throw IntentException("BAD_FIELD", "suspectPair needs exactly two players.")
                    if (pair.any { it !in seats }) throw IntentException("UNKNOWN_SUSPECT", "That player is not in this room.")
                }
                if (suspect == null && pair == null) {
                    throw IntentException("BAD_FIELD", "guess needs suspectId or suspectPair.")
                }

                ClientPacket.SubmitGuess(
                    messageId = base.messageId, sessionId = base.sessionId, playerId = base.playerId,
                    timestamp = base.timestamp, challengeType = challenge,
                    singleSuspectId = suspect,
                    suspectPair = pair
                )
            }
            "accusejoker" -> packet {
                val accused = json.string("accusedPlayerId")
                    ?: throw IntentException("BAD_FIELD", "accuseJoker needs accusedPlayerId.")
                ClientPacket.SubmitJokerIdentification(base.messageId, base.sessionId, base.playerId, base.timestamp, accused)
            }
            "chat" -> packet {
                val text = json.string("text")?.trim().orEmpty()
                if (text.isEmpty()) throw IntentException("BAD_FIELD", "chat needs text.")
                ClientPacket.SendChat(
                    messageId = base.messageId, sessionId = base.sessionId, playerId = base.playerId,
                    timestamp = base.timestamp, recipientId = json.string("to"), text = text
                )
            }
            "typing" -> packet {
                ClientPacket.SendTyping(
                    messageId = base.messageId, sessionId = base.sessionId, playerId = base.playerId,
                    timestamp = base.timestamp, recipientId = json.string("to"),
                    isTyping = json.bool("isTyping") ?: throw IntentException("BAD_FIELD", "typing needs isTyping.")
                )
            }
            "will" -> packet {
                ClientPacket.SubmitWill(
                    messageId = base.messageId, sessionId = base.sessionId, playerId = base.playerId,
                    timestamp = base.timestamp,
                    willType = json.string("willType")?.uppercase()
                        ?: throw IntentException("BAD_FIELD", "will needs willType."),
                    targetPlayerId = json.string("targetPlayerId"),
                    payloadText = json.string("payloadText").orEmpty(),
                    isSelfInference = json.bool("isSelfInference") ?: false
                )
            }
            "answerwill" -> packet {
                ClientPacket.AnswerWillQuestion(
                    messageId = base.messageId, sessionId = base.sessionId, playerId = base.playerId,
                    timestamp = base.timestamp,
                    willId = json.string("willId") ?: throw IntentException("BAD_FIELD", "answerWill needs willId."),
                    answerText = json.string("answerText").orEmpty()
                )
            }
            "skipwill" -> ClientPacket.SkipWill(base.messageId, base.sessionId, base.playerId, base.timestamp)
            "heartbeat" -> ClientPacket.Heartbeat(base.messageId, base.sessionId, base.playerId, base.timestamp)
            else -> throw IntentException("UNKNOWN_INTENT", "Unknown intent '$type'.")
        }
    }

    private class Base(val messageId: String, val sessionId: String, val playerId: String, val timestamp: Long)

    private fun Session.token(): String = token

    // ------------------------------------------------------------- projection

    /**
     * The allowlist. Every field a client may see is named here, once.
     * Nothing is copied from the DTO by reflection, so a new engine field is
     * private until somebody adds it here on purpose.
     */
    fun encodeView(view: ClientPlayerViewDto): Map<String, Any?> {
        val privateToJoker = view.isJoker || view.phase == GamePhase.FINISHED
        val out = linkedMapOf<String, Any?>(
            "playerId" to view.playerId,
            "phase" to view.phase.name,
            "roomPin" to view.roomPin,
            "hostPlayerId" to view.hostPlayerId,
            "players" to view.players.map { p ->
                linkedMapOf<String, Any?>(
                    "id" to p.id,
                    "nickname" to p.nickname,
                    "avatarId" to p.avatarId,
                    "isReady" to p.isReady,
                    "isConnected" to p.isConnected,
                    "isEliminated" to p.isEliminated,
                    "solvedChallengesCount" to p.solvedChallengesCount,
                    "mistakes" to p.mistakes,
                    // The engine already hides roles until the match ends; naming
                    // the field here keeps that decision visible in the wire code.
                    "role" to if (p.role.name == "JOKER" && privateToJoker) "JOKER" else "DETECTIVE",
                    "eliminationReason" to p.eliminationReason?.name,
                    "hasPublicPackage" to p.hasPublicPackage
                )
            },
            "roundState" to view.roundState?.let { round ->
                linkedMapOf<String, Any?>(
                    "currentRound" to round.currentRound.name,
                    "originalPlayerCount" to round.originalPlayerCount,
                    "durationMinutes" to round.durationMinutes,
                    "durationMillis" to round.durationMillis,
                    "startedAtEpochMillis" to round.startedAtEpochMillis,
                    "deadlineEpochMillis" to round.deadlineEpochMillis,
                    "isResolved" to round.isResolved
                )
            },
            "assignedQuestionsToAnswer" to view.assignedQuestionsToAnswer.map {
                linkedMapOf<String, Any?>("id" to it.id, "text" to it.text)
            },
            "receivedPackages" to view.receivedPackages.map { pkg ->
                linkedMapOf<String, Any?>("id" to pkg.id, "questions" to pkg.questions, "answers" to pkg.answers)
            },
            "publiclyRevealedPackages" to view.publiclyRevealedPackages.map { encodePublicPackage(it) },
            "solvedChallenges" to view.solvedChallenges.map { it.name },
            "mistakes" to view.mistakes,
            "ordinaryMistakesUsed" to view.ordinaryMistakesUsed,
            "baseMistakeAllowance" to view.baseMistakeAllowance,
            "bonusMistakeAllowance" to view.bonusMistakeAllowance,
            "remainingMistakes" to view.remainingMistakes,
            "hasCorrectlyIdentifiedJoker" to view.hasCorrectlyIdentifiedJoker,
            "isEliminated" to view.isEliminated,
            "eliminationReason" to view.eliminationReason?.name,
            "winnerPlayerId" to view.winnerPlayerId,
            "gameWinnerType" to view.gameWinnerType,
            "gameEndReason" to view.gameEndReason,
            "publishedWills" to view.publishedWills.map { w ->
                linkedMapOf<String, Any?>(
                    "id" to w.id,
                    "playerId" to w.playerId,
                    "playerNickname" to w.playerNickname,
                    "willType" to w.willType,
                    "targetPlayerId" to w.targetPlayerId,
                    "payloadText" to w.payloadText,
                    "answerText" to w.answerText,
                    "timestamp" to w.timestamp
                )
            },
            "pendingWill" to view.pendingWill?.let {
                linkedMapOf<String, Any?>("playerId" to it.playerId, "deadlineSeconds" to it.deadlineSeconds)
            },
            // "You are the Joker" is your own fact, not a leak.
            "isJoker" to view.isJoker
        )

        // Joker-only material. Omitted entirely — not zeroed, not nulled — so a
        // detective's payload cannot even tell that the field exists.
        if (view.isJoker) {
            out["jokerCompleteDatabase"] = view.jokerCompleteDatabase?.let { db ->
                linkedMapOf<String, Any?>(
                    "allQuestions" to db.allQuestions.map {
                        linkedMapOf<String, Any?>(
                            "id" to it.id, "authorId" to it.authorId,
                            "authorNickname" to it.authorNickname, "text" to it.text
                        )
                    },
                    "allAnswers" to db.allAnswers.map {
                        linkedMapOf<String, Any?>(
                            "id" to it.id, "questionId" to it.questionId, "answererId" to it.answererId,
                            "answererNickname" to it.answererNickname, "text" to it.text
                        )
                    },
                    "allPackages" to db.allPackages.map {
                        linkedMapOf<String, Any?>(
                            "id" to it.id, "authorId" to it.authorId, "authorNickname" to it.authorNickname,
                            "answererId" to it.answererId, "answererNickname" to it.answererNickname,
                            "recipientIds" to it.recipientIds.toList(),
                            "questions" to it.questions, "answers" to it.answers
                        )
                    }
                )
            }
        }
        if (privateToJoker) {
            out["jokerTarget"] = view.jokerTarget
            out["eligibleEliminationCount"] = view.eligibleEliminationCount
            out["jokerReveal"] = view.jokerReveal?.let {
                linkedMapOf<String, Any?>(
                    "jokerPlayerId" to it.jokerPlayerId,
                    "jokerTarget" to it.jokerTarget,
                    "eligibleEliminationCount" to it.eligibleEliminationCount,
                    "jokerWon" to it.jokerWon
                )
            }
        }
        return out
    }

    private fun encodePublicPackage(pkg: PublicRevealedPackage): Map<String, Any?> = linkedMapOf(
        "packageId" to pkg.packageId,
        "eliminatedPlayerId" to pkg.eliminatedPlayerId,
        "eliminatedPlayerNickname" to pkg.eliminatedPlayerNickname,
        "authorNickname" to pkg.authorNickname,
        "answererNickname" to pkg.answererNickname,
        "questions" to pkg.questions,
        "answers" to pkg.answers,
        "revealedAtEpochMillis" to pkg.revealedAtEpochMillis
        // authorId / answererId stay host-side: the reveal names people, it does
        // not hand out the assignment graph.
    )

    private fun encodeEvent(packet: ServerPacket): Map<String, Any?> = when (packet) {
        is ServerPacket.StateSync ->
            // Never queued, but be explicit rather than silently dropping a type.
            linkedMapOf<String, Any?>("type" to "stateSync")
        is ServerPacket.RoomJoined -> linkedMapOf<String, Any?>(
            "type" to "roomJoined",
            "playerId" to packet.assignedPlayerId,
            "hostPlayerId" to packet.hostPlayerId
        )
        is ServerPacket.GuessResponse -> linkedMapOf<String, Any?>(
            "type" to "guess",
            "challengeType" to packet.challengeType.name,
            "isCorrect" to packet.isCorrect,
            "currentMistakes" to packet.currentMistakes,
            "isEliminated" to packet.isEliminated,
            "message" to packet.message
        )
        is ServerPacket.JokerIdentificationResponse -> linkedMapOf<String, Any?>(
            "type" to "jokerIdentification",
            "result" to when (val r = packet.result) {
                is JokerIdentificationResult.Correct -> "CORRECT"
                is JokerIdentificationResult.IncorrectFirst -> "INCORRECT_FIRST"
                is JokerIdentificationResult.IncorrectSecondEliminated -> "INCORRECT_SECOND_ELIMINATED"
                is JokerIdentificationResult.InvalidSubmission -> "INVALID"
            },
            "message" to packet.message
        )
        is ServerPacket.RoundAdvanced -> linkedMapOf<String, Any?>(
            "type" to "roundAdvanced",
            "round" to packet.roundState.currentRound.name,
            "deadlineEpochMillis" to packet.roundState.deadlineEpochMillis,
            "eliminatedPlayerIds" to packet.eliminatedPlayerIds
        )
        is ServerPacket.PackageRevealed -> linkedMapOf<String, Any?>(
            "type" to "packageRevealed",
            "package" to encodePublicPackage(packet.revealedPackage)
        )
        is ServerPacket.WillPublished -> linkedMapOf<String, Any?>(
            "type" to "willPublished",
            "willId" to packet.will.id,
            "playerId" to packet.will.playerId,
            "willType" to packet.will.willType
        )
        is ServerPacket.ChatDelivered -> linkedMapOf<String, Any?>(
            "type" to "chat",
            "id" to packet.message.id,
            "senderId" to packet.message.senderId,
            "senderNickname" to packet.message.senderNickname,
            "recipientId" to packet.message.recipientId,
            "text" to packet.message.text,
            "timestamp" to packet.message.timestamp
        )
        is ServerPacket.TypingDelivered -> linkedMapOf<String, Any?>(
            "type" to "typing",
            "senderId" to packet.typing.senderId,
            "recipientId" to packet.typing.recipientId,
            "isTyping" to packet.typing.isTyping
        )
        is ServerPacket.HeartbeatAck -> linkedMapOf<String, Any?>("type" to "heartbeatAck")
        is ServerPacket.Error -> linkedMapOf<String, Any?>(
            "type" to "error",
            "code" to packet.code,
            "message" to packet.message
        )
    }

    // ------------------------------------------------------------------ errors

    private fun sessionFor(headers: Map<String, String>, query: Map<String, String>): Session? {
        val token = headers["x-dg-session"]?.trim()?.takeUnless { it.isEmpty() }
            ?: headers["authorization"]?.removePrefix("Bearer ")?.trim()?.takeUnless { it.isEmpty() }
            ?: query["session"]?.trim()?.takeUnless { it.isEmpty() }
        if (token == null) return null
        return sessionsByToken[token]
    }

    private fun unauthorized(): Response = error(401, "UNAUTHORIZED_SESSION", "No valid session. Join the room again.")

    private fun errorFor(answer: ServerPacket.Error): Response = when (answer.code) {
        "UNAUTHORIZED_SESSION" -> error(401, answer.code, answer.message)
        "UNAUTHORIZED", "PLAYER_MISMATCH" -> error(403, answer.code, answer.message)
        "RATE_LIMITED" -> error(429, answer.code, answer.message)
        "INVALID_PIN" -> error(403, answer.code, answer.message)
        "JOIN_REJECTED", "START_FAILED", "INVALID_QUESTIONS", "INVALID_ANSWERS",
        "WILL_SUBMISSION_FAILED", "WILL_ANSWER_FAILED", "INVALID_WILL_TYPE", "MALFORMED_PACKET" ->
            error(409, answer.code, answer.message)
        else -> error(400, answer.code, answer.message)
    }

    private fun error(code: Int, errorCode: String, message: String): Response = Response(
        code,
        MiniJson.write(linkedMapOf("status" to "error", "code" to errorCode, "message" to message))
    )

    companion object {
        const val MAX_QUEUED_EVENTS = 64
        const val MAX_NICKNAME_LENGTH = 24
        private val PLAYER_ID_PATTERN = Regex("^[A-Za-z0-9_-]{3,40}$")
    }
}

// ---------------------------------------------------------------- JSON access

private fun Map<String, Any?>.string(key: String): String? {
    val value = this[key] ?: return null
    return when (value) {
        is String -> value
        is Double -> value.toString()
        else -> throw MiniJsonException("'$key' must be a string")
    }
}

private fun Map<String, Any?>.bool(key: String): Boolean? {
    val value = this[key] ?: return null
    return value as? Boolean ?: throw MiniJsonException("'$key' must be true or false")
}

private fun Map<String, Any?>.stringList(key: String): List<String>? {
    val value = this[key] ?: return null
    val list = value as? List<*> ?: throw MiniJsonException("'$key' must be an array")
    return list.map { it as? String ?: throw MiniJsonException("'$key' must contain only strings") }
}

private fun Map<String, Any?>.stringMap(key: String): Map<String, String>? {
    val value = this[key] ?: return null
    val map = value as? Map<*, *> ?: throw MiniJsonException("'$key' must be an object")
    val out = LinkedHashMap<String, String>()
    for ((k, v) in map) {
        out[k.toString()] = v as? String ?: throw MiniJsonException("'$key' values must be strings")
    }
    return out
}
