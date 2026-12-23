package com.detectivegenius.networking.server

import com.detectivegenius.core.model.Player
import com.detectivegenius.core.protocol.*
import com.detectivegenius.gameengine.state.DetectiveGameEngine
import com.detectivegenius.networking.platform.JvmLock
import com.detectivegenius.gameengine.state.GameSessionSnapshot
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

interface ClientConnectionChannel {
    fun send(packet: ServerPacket)
    fun close()
}

class DetectiveHostServer(
    val roomPin: String,
    val hostPlayerId: String,
    val engine: DetectiveGameEngine = DetectiveGameEngine(roomPin, hostPlayerId, lock = JvmLock())
) {
    private val sessions = ConcurrentHashMap<String, String>() // sessionToken -> playerId
    private val playerChannels = ConcurrentHashMap<String, ClientConnectionChannel>() // playerId -> channel
    private val seenMessageIds = ConcurrentHashMap<String, Long>() // messageId -> timestamp

    private data class RateLimitTracker(var count: Int, var windowStartEpochMillis: Long)
    private val guessRateLimits = ConcurrentHashMap<String, RateLimitTracker>()
    private val chatRateLimits = ConcurrentHashMap<String, RateLimitTracker>()

    private fun checkRateLimit(
        trackerMap: ConcurrentHashMap<String, RateLimitTracker>,
        playerId: String,
        maxPerWindow: Int,
        windowMillis: Long,
        now: Long
    ): Boolean {
        val tracker = trackerMap.compute(playerId) { _, existing ->
            if (existing == null || now - existing.windowStartEpochMillis >= windowMillis) {
                RateLimitTracker(1, now)
            } else {
                existing.count++
                existing
            }
        }
        return tracker!!.count <= maxPerWindow
    }

    /**
     * The room's chat. The audience rule lives in `ChatLog` (engine-core) so the
     * LAN room and the pass-the-phone table cannot disagree about who may read a
     * private line.
     */
    private val chatLog = ChatLog()
    val chatHistory: List<ChatMessageDto> get() = chatLog.history

    /** The lines one player is allowed to read — served inside their view. */
    fun chatVisibleTo(playerId: String): List<ChatMessageDto> = chatLog.visibleTo(playerId)

    private val _isServerRunning = MutableStateFlow(false)
    val isServerRunning: StateFlow<Boolean> get() = _isServerRunning

    fun start() {
        _isServerRunning.value = true
    }

    fun stop() {
        _isServerRunning.value = false
        playerChannels.values.forEach { it.close() }
        playerChannels.clear()
        sessions.clear()
        seenMessageIds.clear()
        guessRateLimits.clear()
        chatRateLimits.clear()
    }

    fun registerChannel(playerId: String, channel: ClientConnectionChannel) {
        playerChannels[playerId] = channel
        val view = engine.createClientView(playerId)
        channel.send(
            ServerPacket.StateSync(
                messageId = UUID.randomUUID().toString(),
                timestamp = System.currentTimeMillis(),
                view = view
            )
        )
    }

    fun unregisterChannel(playerId: String) {
        playerChannels.remove(playerId)
        engine.removePlayer(playerId)
        broadcastStateUpdate()
    }

    /**
     * Authoritative packet processing with duplicate filtering,
     * session validation, rate limiting, and strict privacy isolation.
     */
    fun processPacket(packet: ClientPacket, channel: ClientConnectionChannel): ServerPacket? {
        val now = System.currentTimeMillis()

        // 1. Packet validation & duplicate protection
        if (packet.messageId.isBlank()) {
            return ServerPacket.Error(
                messageId = UUID.randomUUID().toString(),
                timestamp = now,
                code = "MALFORMED_PACKET",
                message = "Packet messageId cannot be blank."
            )
        }

        if (seenMessageIds.putIfAbsent(packet.messageId, now) != null) {
            return null
        }

        // Periodic seenMessageIds pruning to avoid unbounded memory growth
        if (seenMessageIds.size > 2000) {
            val cutoff = now - 300_000L
            seenMessageIds.entries.removeIf { it.value < cutoff }
        }

        // 2. Strict Session Authorization for all non-JoinRoom packets
        if (packet !is ClientPacket.JoinRoom) {
            val authorizedPlayerId = sessions[packet.sessionId]
            if (authorizedPlayerId == null || authorizedPlayerId != packet.playerId) {
                return ServerPacket.Error(
                    messageId = UUID.randomUUID().toString(),
                    timestamp = now,
                    code = "UNAUTHORIZED_SESSION",
                    message = "Invalid or expired session token for player ${packet.playerId}."
                )
            }
        }

        return when (packet) {
            is ClientPacket.JoinRoom -> {
                if (packet.pin != roomPin) {
                    return ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "INVALID_PIN",
                        message = "Invalid Room PIN entered."
                    )
                }

                // Check if this is an existing player reconnecting
                if (engine.players.containsKey(packet.playerId)) {
                    engine.reconnectPlayer(packet.playerId)
                    val sessionToken = UUID.randomUUID().toString()
                    sessions[sessionToken] = packet.playerId
                    playerChannels[packet.playerId] = channel

                    val view = engine.createClientView(packet.playerId)
                    val response = ServerPacket.RoomJoined(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        assignedPlayerId = packet.playerId,
                        sessionToken = sessionToken,
                        hostPlayerId = hostPlayerId,
                        view = view
                    )
                    broadcastStateUpdate()
                    return response
                }

                val player = Player(
                    id = packet.playerId,
                    nickname = packet.nickname.trim(),
                    avatarId = packet.avatarId
                )

                val joinResult = engine.joinPlayer(player)
                if (joinResult.isFailure) {
                    return ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "JOIN_REJECTED",
                        message = joinResult.exceptionOrNull()?.message ?: "Join failed"
                    )
                }

                val sessionToken = UUID.randomUUID().toString()
                sessions[sessionToken] = packet.playerId
                playerChannels[packet.playerId] = channel

                val view = engine.createClientView(packet.playerId)
                val response = ServerPacket.RoomJoined(
                    messageId = UUID.randomUUID().toString(),
                    timestamp = now,
                    assignedPlayerId = packet.playerId,
                    sessionToken = sessionToken,
                    hostPlayerId = hostPlayerId,
                    view = view
                )

                broadcastStateUpdate()
                response
            }

            is ClientPacket.SetReady -> {
                val res = engine.setPlayerReady(packet.playerId, packet.isReady)
                if (res.isSuccess) {
                    broadcastStateUpdate()
                }
                null
            }

            is ClientPacket.StartGame -> {
                if (packet.playerId != hostPlayerId) {
                    return ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "UNAUTHORIZED",
                        message = "Only the room host can start the game."
                    )
                }
                val res = engine.startGame(packet.playerId)
                if (res.isSuccess) {
                    broadcastStateUpdate()
                } else {
                    return ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "START_FAILED",
                        message = res.exceptionOrNull()?.message ?: "Cannot start game"
                    )
                }
                null
            }

            is ClientPacket.SubmitQuestions -> {
                val res = engine.submitQuestions(packet.playerId, packet.questions)
                if (res.isSuccess) {
                    broadcastStateUpdate()
                } else {
                    return ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "INVALID_QUESTIONS",
                        message = res.exceptionOrNull()?.message ?: "Question validation failed"
                    )
                }
                null
            }

            is ClientPacket.SubmitAnswers -> {
                val res = engine.submitAnswers(packet.playerId, packet.answers)
                if (res.isSuccess) {
                    broadcastStateUpdate()
                } else {
                    return ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "INVALID_ANSWERS",
                        message = res.exceptionOrNull()?.message ?: "Answer validation failed"
                    )
                }
                null
            }

            is ClientPacket.SubmitGuess -> {
                if (!checkRateLimit(guessRateLimits, packet.playerId, maxPerWindow = 5, windowMillis = 1000L, now = now)) {
                    return ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "RATE_LIMITED",
                        message = "Please wait before submitting another deduction."
                    )
                }

                val guessResult = engine.submitGuess(
                    playerId = packet.playerId,
                    challengeType = packet.challengeType,
                    singleSuspectId = packet.singleSuspectId,
                    suspectPair = packet.suspectPair
                )

                val response = when (guessResult) {
                    is com.detectivegenius.core.model.GuessValidationResult.Correct -> {
                        ServerPacket.GuessResponse(
                            messageId = UUID.randomUUID().toString(),
                            timestamp = now,
                            challengeType = packet.challengeType,
                            isCorrect = true,
                            currentMistakes = engine.playerProgress[packet.playerId]?.ordinaryMistakesUsed ?: 0,
                            isEliminated = false,
                            message = "Correct deduction!"
                        )
                    }
                    is com.detectivegenius.core.model.GuessValidationResult.Incorrect -> {
                        ServerPacket.GuessResponse(
                            messageId = UUID.randomUUID().toString(),
                            timestamp = now,
                            challengeType = packet.challengeType,
                            isCorrect = false,
                            currentMistakes = guessResult.currentMistakes,
                            isEliminated = guessResult.isEliminated,
                            message = "Incorrect deduction. Mistake recorded."
                        )
                    }
                    is com.detectivegenius.core.model.GuessValidationResult.AlreadySolved -> {
                        ServerPacket.Error(
                            messageId = UUID.randomUUID().toString(),
                            timestamp = now,
                            code = "ALREADY_SOLVED",
                            message = "Mystery already solved."
                        )
                    }
                    is com.detectivegenius.core.model.GuessValidationResult.PlayerEliminated -> {
                        ServerPacket.Error(
                            messageId = UUID.randomUUID().toString(),
                            timestamp = now,
                            code = "PLAYER_ELIMINATED",
                            message = "Eliminated detectives cannot submit deductions."
                        )
                    }
                    is com.detectivegenius.core.model.GuessValidationResult.InvalidSubmission -> {
                        ServerPacket.Error(
                            messageId = UUID.randomUUID().toString(),
                            timestamp = now,
                            code = "INVALID_SUBMISSION",
                            message = guessResult.reason
                        )
                    }
                }

                broadcastStateUpdate()
                response
            }

            is ClientPacket.SubmitJokerIdentification -> {
                val result = engine.submitJokerIdentification(packet.playerId, packet.accusedPlayerId)
                val msg = when (result) {
                    is com.detectivegenius.core.model.JokerIdentificationResult.Correct ->
                        "Golden Envelope: Correct Joker identification! Bonus mistake allowance granted."
                    is com.detectivegenius.core.model.JokerIdentificationResult.IncorrectFirst ->
                        "Warning: Incorrect identification. Unused bonus allowance forfeited."
                    is com.detectivegenius.core.model.JokerIdentificationResult.IncorrectSecondEliminated ->
                        "Elimination: Second incorrect Joker identification. You have been eliminated."
                    is com.detectivegenius.core.model.JokerIdentificationResult.InvalidSubmission ->
                        result.reason
                }
                broadcastStateUpdate()
                ServerPacket.JokerIdentificationResponse(
                    messageId = UUID.randomUUID().toString(),
                    timestamp = now,
                    result = result,
                    message = msg
                )
            }

            is ClientPacket.SendChat -> {
                if (!checkRateLimit(chatRateLimits, packet.playerId, maxPerWindow = 10, windowMillis = 1000L, now = now)) {
                    return ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "RATE_LIMITED",
                        message = "Chat rate limit exceeded. Please slow down."
                    )
                }

                val sender = engine.players[packet.playerId] ?: return null
                val chatMsg = chatLog.post(
                    id = UUID.randomUUID().toString(),
                    senderId = sender.id,
                    senderNickname = sender.nickname,
                    senderAvatarId = sender.avatarId,
                    recipientId = packet.recipientId,
                    text = packet.text,
                    timestamp = now
                ) ?: return ServerPacket.Error(
                    messageId = UUID.randomUUID().toString(),
                    timestamp = now,
                    code = "INVALID_CHAT",
                    message = "A chat line must be between 1 and ${ChatLog.MAX_LENGTH} characters."
                )

                if (packet.recipientId == null) {
                    // Group chat: broadcast to all connected players
                    val envelope = ServerPacket.ChatDelivered(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        message = chatMsg
                    )
                    playerChannels.values.forEach { it.send(envelope) }
                } else {
                    // Private chat: deliver strictly to sender and recipient ONLY!
                    val envelope = ServerPacket.ChatDelivered(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        message = chatMsg
                    )
                    playerChannels[packet.playerId]?.send(envelope)
                    playerChannels[packet.recipientId]?.send(envelope)
                }
                null
            }

            is ClientPacket.SendTyping -> {
                val typingDto = TypingIndicatorDto(
                    senderId = packet.playerId,
                    recipientId = packet.recipientId,
                    isTyping = packet.isTyping
                )
                val envelope = ServerPacket.TypingDelivered(
                    messageId = UUID.randomUUID().toString(),
                    timestamp = now,
                    typing = typingDto
                )
                if (packet.recipientId == null) {
                    playerChannels.values.forEach { if (it != channel) it.send(envelope) }
                } else {
                    playerChannels[packet.recipientId]?.send(envelope)
                }
                null
            }

            is ClientPacket.SubmitWill -> {
                val willType = try {
                    com.detectivegenius.core.model.WillType.valueOf(packet.willType)
                } catch (_: Throwable) {
                    return ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "INVALID_WILL_TYPE",
                        message = "Invalid will type: ${packet.willType}"
                    )
                }

                val result = engine.submitWill(
                    playerId = packet.playerId,
                    willType = willType,
                    targetPlayerId = packet.targetPlayerId,
                    payloadText = packet.payloadText,
                    isSelfInference = packet.isSelfInference
                )

                if (result.isSuccess) {
                    val will = result.getOrThrow()
                    val willDto = com.detectivegenius.core.protocol.WillRecordDto(
                        id = will.id,
                        playerId = will.playerId,
                        playerNickname = will.playerNickname,
                        playerAvatarId = will.playerAvatarId,
                        willType = will.willType.name,
                        targetPlayerId = will.targetPlayerId,
                        targetPlayerNickname = will.targetPlayerNickname,
                        payloadText = will.payloadText,
                        answerText = will.answerText,
                        isSelfInference = will.isSelfInference,
                        timestamp = will.submittedAt
                    )
                    broadcastStateUpdate()
                    ServerPacket.WillPublished(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        will = willDto
                    )
                } else {
                    ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "WILL_SUBMISSION_FAILED",
                        message = result.exceptionOrNull()?.message ?: "Failed to submit will"
                    )
                }
            }

            is ClientPacket.AnswerWillQuestion -> {
                val result = engine.answerWillQuestion(
                    playerId = packet.playerId,
                    willId = packet.willId,
                    answerText = packet.answerText
                )
                if (result.isSuccess) {
                    broadcastStateUpdate()
                } else {
                    return ServerPacket.Error(
                        messageId = UUID.randomUUID().toString(),
                        timestamp = now,
                        code = "WILL_ANSWER_FAILED",
                        message = result.exceptionOrNull()?.message ?: "Failed to answer will question"
                    )
                }
                null
            }

            is ClientPacket.SkipWill -> {
                engine.skipWill(packet.playerId)
                broadcastStateUpdate()
                null
            }

            is ClientPacket.Heartbeat -> {
                checkRoundTimeout(now)
                ServerPacket.HeartbeatAck(
                    messageId = UUID.randomUUID().toString(),
                    timestamp = now
                )
            }
        }
    }

    /**
     * Checks if the active investigation round has exceeded its authoritative deadline.
     * Evaluates timeout atomics and broadcasts sanitized state sync if transition occurred.
     */
    fun checkRoundTimeout(currentEpochMillis: Long = System.currentTimeMillis()): List<String> {
        val rs = engine.roundState ?: return emptyList()
        if (engine.phase == com.detectivegenius.core.model.GamePhase.INVESTIGATION && !rs.isResolved && engine.isRoundTimedOut(currentEpochMillis)) {
            val eliminated = engine.evaluateRoundTimeout(engine.currentRound)
            broadcastStateUpdate()
            return eliminated
        }
        return emptyList()
    }

    /**
     * Authoritatively evaluates round timeout for an explicit round or current round.
     */
    fun evaluateRoundTimeout(targetRound: com.detectivegenius.core.model.GameRound? = null): List<String> {
        val eliminated = engine.evaluateRoundTimeout(targetRound)
        broadcastStateUpdate()
        return eliminated
    }

    /**
     * Broadcasts personalized, sanitized views to each individual connected player.
     * ZERO unauthorized secrets or author/answerer package identities are ever broadcast.
     */
    fun broadcastStateUpdate() {
        val now = System.currentTimeMillis()
        for ((playerId, channel) in playerChannels) {
            val sanitizedView = engine.createClientView(playerId)
            channel.send(
                ServerPacket.StateSync(
                    messageId = UUID.randomUUID().toString(),
                    timestamp = now,
                    view = sanitizedView
                )
            )
        }
    }

    fun createSnapshot(): GameSessionSnapshot {
        return engine.createSnapshot()
    }

    fun restoreSnapshot(snapshot: GameSessionSnapshot) {
        engine.restoreFromSnapshot(snapshot)
        broadcastStateUpdate()
    }
}
