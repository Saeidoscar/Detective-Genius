package com.detectivegenius.core.protocol

import com.detectivegenius.core.model.ChallengeType
import com.detectivegenius.core.model.EliminationReason
import com.detectivegenius.core.model.GamePhase
import com.detectivegenius.core.model.JokerCompleteDatabase
import com.detectivegenius.core.model.JokerLetter
import com.detectivegenius.core.model.PlayerRole
import com.detectivegenius.core.model.PublicRevealedPackage
import com.detectivegenius.core.model.RoundState

/**
 * Sanitized client package: Contains questions and answers,
 * but NEVER authorId or answererId.
 */
data class ClientPackageDto(
    val id: String,
    val questions: List<String>,
    val answers: List<String>
)

/**
 * Sanitized question presented to the designated answerer:
 * Has question text and id, but NEVER authorId.
 */
data class AssignedQuestionDto(
    val id: String,
    val text: String
)

/**
 * A question this player wrote, in their own words.
 *
 * The notebook exists because a case takes an evening: by the third round nobody
 * remembers which three questions they wrote or what they replied to a stranger's
 * question, and asking the host again is impossible — the answering screen is
 * gone. The card carries no answer: the answer to your own question went into
 * somebody else's package, and pulling it here would hand out evidence.
 */
data class MyQuestionDto(
    val text: String
)

/** A question this player answered for somebody else, and the reply they gave. */
data class MyAnswerDto(
    val questionText: String,
    val answerText: String
)

data class PlayerSummaryDto(
    val id: String,
    val nickname: String,
    val avatarId: String,
    val isReady: Boolean,
    val isConnected: Boolean,
    val isEliminated: Boolean,
    val solvedChallengesCount: Int,
    val mistakes: Int,
    val role: PlayerRole = PlayerRole.DETECTIVE,
    val eliminationReason: EliminationReason? = null,
    val hasPublicPackage: Boolean = false
)

data class JokerRevealDto(
    val jokerPlayerId: String,
    val jokerTarget: Int,
    val eligibleEliminationCount: Int,
    val jokerWon: Boolean
)

data class PendingWillDto(
    val playerId: String,
    val deadlineSeconds: Int = 45
)

data class WillRecordDto(
    val id: String,
    val playerId: String,
    val playerNickname: String,
    val playerAvatarId: String,
    val willType: String, // ACCUSATION, REVELATION, QUESTION
    val targetPlayerId: String? = null,
    val targetPlayerNickname: String? = null,
    val payloadText: String,
    val answerText: String? = null,
    val isSelfInference: Boolean = false,
    val timestamp: Long = 0L
)

/**
 * Complete personalized view sent to an individual player.
 */
data class ClientPlayerViewDto(
    val playerId: String,
    val role: PlayerRole = PlayerRole.DETECTIVE,
    val phase: GamePhase,
    val players: List<PlayerSummaryDto>,
    val roundState: RoundState? = null,
    val assignedQuestionsToAnswer: List<AssignedQuestionDto> = emptyList(),
    /** The player's own papers: what they wrote, and what they replied. */
    val myQuestions: List<MyQuestionDto> = emptyList(),
    val myAnswers: List<MyAnswerDto> = emptyList(),
    /** Challenge name -> the suspect's nickname this player named. Their own claim. */
    val solvedSuspects: Map<String, String> = emptyMap(),
    val receivedPackages: List<ClientPackageDto> = emptyList(),
    val publiclyRevealedPackages: List<PublicRevealedPackage> = emptyList(),
    val solvedChallenges: Set<ChallengeType> = emptySet(),
    val mistakes: Int = 0,
    val ordinaryMistakesUsed: Int = 0,
    /**
     * The ledger, as the seat may read it.
     *
     * [baseMistakeAllowance] is what this detective may *survive* (ceil N/4 + 1),
     * [bonusMistakeAllowance] the reward granted, [forfeitedAllowance] what a wrong
     * Joker identification gave up, [remainingMistakes] what is left of that, and
     * [maximumMistakeAllowance] the ceiling the match was dealt. The client prints
     * these; it never derives one from another.
     */
    val baseMistakeAllowance: Int = 0,
    val bonusMistakeAllowance: Int = 0,
    val forfeitedAllowance: Int = 0,
    val remainingMistakes: Int = 0,
    val maximumMistakeAllowance: Int = 0,
    val jokerRewardGranted: Boolean = false,
    val isOnLastChance: Boolean = false,
    val hasCorrectlyIdentifiedJoker: Boolean = false,
    val isEliminated: Boolean = false,
    val eliminationReason: EliminationReason? = null,
    val winnerPlayerId: String? = null,
    val roomPin: String = "",
    val hostPlayerId: String = "",
    // Joker & Will properties
    val isJoker: Boolean = false,
    val jokerCompleteDatabase: JokerCompleteDatabase? = null, // ONLY non-null for authenticated Joker!
    val jokerLetter: JokerLetter? = null, // the Joker's commission — ONLY for the Joker
    val jokerTarget: Int = 0,
    val eligibleEliminationCount: Int = 0,
    /** True once the collective accusation wave has fired. Public: it is spent. */
    val collectivePenaltyServed: Boolean = false,
    val jokerStatus: String = "ACTIVE",
    val gameWinnerType: String = "NONE",
    val gameEndReason: String? = null,
    val jokerReveal: JokerRevealDto? = null,
    val pendingWill: PendingWillDto? = null,
    val publishedWills: List<WillRecordDto> = emptyList()
)

data class ChatMessageDto(
    val id: String,
    val senderId: String,
    val senderNickname: String,
    val senderAvatarId: String,
    val recipientId: String? = null, // null for public room chat, specific playerId for private
    val text: String,
    val timestamp: Long
)

data class TypingIndicatorDto(
    val senderId: String,
    val recipientId: String?,
    val isTyping: Boolean
)
