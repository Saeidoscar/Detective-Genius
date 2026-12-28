package com.detectivegenius.core.protocol

import com.detectivegenius.core.model.ChallengeType
import com.detectivegenius.core.model.JokerIdentificationResult
import com.detectivegenius.core.model.PublicRevealedPackage
import com.detectivegenius.core.model.RoundState

/**
 * Wire/rule contract version.
 *
 * Bumped to 3 with the guess-economy change: a snapshot written under 2 holds the
 * old *elimination threshold* in `ordinaryMistakeAllowance`, which the engine now
 * reads as *tolerated mistakes*. Refusing it is the honest answer — the alternative
 * is resuming a case under arithmetic it was not written for.
 */
const val CURRENT_PROTOCOL_VERSION = 3

sealed class ClientPacket {
    abstract val messageId: String
    abstract val sessionId: String
    abstract val playerId: String
    abstract val timestamp: Long

    data class JoinRoom(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long,
        val nickname: String,
        val avatarId: String,
        val pin: String
    ) : ClientPacket()

    data class SetReady(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long,
        val isReady: Boolean
    ) : ClientPacket()

    data class StartGame(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long
    ) : ClientPacket()

    data class SubmitQuestions(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long,
        val questions: List<String>
    ) : ClientPacket()

    data class SubmitAnswers(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long,
        val answers: Map<String, String> // questionId -> answer text
    ) : ClientPacket()

    data class SubmitGuess(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long,
        val challengeType: ChallengeType,
        val singleSuspectId: String? = null,
        val suspectPair: Set<String>? = null
    ) : ClientPacket()

    data class SubmitJokerIdentification(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long,
        val accusedPlayerId: String
    ) : ClientPacket()

    data class SubmitWill(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long,
        val willType: String,
        val targetPlayerId: String? = null,
        val payloadText: String,
        val isSelfInference: Boolean = false
    ) : ClientPacket()

    data class AnswerWillQuestion(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long,
        val willId: String,
        val answerText: String
    ) : ClientPacket()

    data class SkipWill(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long
    ) : ClientPacket()

    data class SendChat(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long,
        val recipientId: String? = null,
        val text: String
    ) : ClientPacket()

    data class SendTyping(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long,
        val recipientId: String? = null,
        val isTyping: Boolean
    ) : ClientPacket()

    data class Heartbeat(
        override val messageId: String,
        override val sessionId: String,
        override val playerId: String,
        override val timestamp: Long
    ) : ClientPacket()
}

sealed class ServerPacket {
    abstract val messageId: String
    abstract val timestamp: Long

    data class RoomJoined(
        override val messageId: String,
        override val timestamp: Long,
        val assignedPlayerId: String,
        val sessionToken: String,
        val hostPlayerId: String,
        val view: ClientPlayerViewDto
    ) : ServerPacket()

    data class StateSync(
        override val messageId: String,
        override val timestamp: Long,
        val view: ClientPlayerViewDto
    ) : ServerPacket()

    data class GuessResponse(
        override val messageId: String,
        override val timestamp: Long,
        val challengeType: ChallengeType,
        val isCorrect: Boolean,
        val currentMistakes: Int,
        val isEliminated: Boolean,
        val message: String
    ) : ServerPacket()

    data class JokerIdentificationResponse(
        override val messageId: String,
        override val timestamp: Long,
        val result: JokerIdentificationResult,
        val message: String
    ) : ServerPacket()

    data class RoundAdvanced(
        override val messageId: String,
        override val timestamp: Long,
        val roundState: RoundState,
        val eliminatedPlayerIds: List<String> = emptyList()
    ) : ServerPacket()

    data class PackageRevealed(
        override val messageId: String,
        override val timestamp: Long,
        val revealedPackage: PublicRevealedPackage
    ) : ServerPacket()

    data class WillPublished(
        override val messageId: String,
        override val timestamp: Long,
        val will: WillRecordDto
    ) : ServerPacket()

    data class ChatDelivered(
        override val messageId: String,
        override val timestamp: Long,
        val message: ChatMessageDto
    ) : ServerPacket()

    data class TypingDelivered(
        override val messageId: String,
        override val timestamp: Long,
        val typing: TypingIndicatorDto
    ) : ServerPacket()

    data class Error(
        override val messageId: String,
        override val timestamp: Long,
        val code: String,
        val message: String
    ) : ServerPacket()

    data class HeartbeatAck(
        override val messageId: String,
        override val timestamp: Long
    ) : ServerPacket()
}
