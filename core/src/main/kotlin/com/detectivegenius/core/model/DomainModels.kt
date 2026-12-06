package com.detectivegenius.core.model

import kotlinx.serialization.Serializable

@Serializable
enum class GamePhase {
    LOBBY,
    QUESTION_CREATION,
    ANSWERING,
    DISTRIBUTION,
    INVESTIGATION,
    FINISHED
}

@Serializable
enum class GameRound {
    ROUND_1,
    ROUND_2,
    ROUND_3;

    val cumulativeMysteryThreshold: Int
        get() = when (this) {
            ROUND_1 -> 2
            ROUND_2 -> 3
            ROUND_3 -> 4
        }

    fun next(): GameRound? = when (this) {
        ROUND_1 -> ROUND_2
        ROUND_2 -> ROUND_3
        ROUND_3 -> null
    }
}

@Serializable
enum class PlayerRole {
    DETECTIVE,
    JOKER
}

@Serializable
enum class EliminationReason {
    ORDINARY_MISTAKES,
    ROUND_1_QUALIFICATION_FAILED,
    ROUND_2_QUALIFICATION_FAILED,
    SECOND_WRONG_JOKER_IDENTIFICATION,
    COLLECTIVE_JOKER_IDENTIFICATION_PENALTY
}

@Serializable
enum class ChallengeType {
    Q1_WHO_ANSWERED_MY_QUESTIONS,
    Q2_WHOSE_QUESTIONS_DID_I_ANSWER,
    Q3_WHOSE_QUESTIONS_AM_I_HOLDING,
    Q4_WHOSE_ANSWERS_AM_I_HOLDING;

    val isSetBased: Boolean
        get() = false
}

@Serializable
enum class JokerStatus {
    ACTIVE,
    WON,
    LOST
}

@Serializable
enum class GameWinnerType {
    NONE,
    REGULAR,
    JOKER
}

@Serializable
enum class WillStatus {
    UNAVAILABLE,
    PENDING,
    SUBMITTED,
    SKIPPED,
    EXPIRED
}

@Serializable
enum class WillType {
    ACCUSATION,
    REVELATION,
    QUESTION
}

@Serializable
data class WillRecord(
    val id: String,
    val playerId: String,
    val playerNickname: String,
    val playerAvatarId: String,
    val willType: WillType,
    val targetPlayerId: String? = null,
    val targetPlayerNickname: String? = null,
    val payloadText: String,
    val answerText: String? = null,
    val isSelfInference: Boolean = false,
    val submittedAt: Long = System.currentTimeMillis()
)

@Serializable
data class Player(
    val id: String,
    val nickname: String,
    val avatarId: String,
    val role: PlayerRole = PlayerRole.DETECTIVE,
    val isReady: Boolean = false,
    val isConnected: Boolean = true,
    val isEliminated: Boolean = false
)

@Serializable
data class Question(
    val id: String,
    val authorId: String,
    val text: String
)

@Serializable
data class Answer(
    val id: String,
    val questionId: String,
    val answererId: String,
    val text: String
)

/**
 * Internal authoritative model containing hidden identities.
 * STRICTLY HOST-ONLY: This model is never serialized directly to ordinary clients.
 */
@Serializable
data class QuestionPackage(
    val id: String,
    val authorId: String,
    val answererId: String,
    val questionIds: List<String>,
    val recipientIds: Set<String>
)

@Serializable
data class RoundState(
    val currentRound: GameRound = GameRound.ROUND_1,
    val originalPlayerCount: Int = 0,
    val durationMinutes: Int = 0,
    val durationMillis: Long = 0L,
    val startedAtEpochMillis: Long = 0L,
    val deadlineEpochMillis: Long = 0L,
    val isResolved: Boolean = false
)

@Serializable
data class PlayerProgress(
    val playerId: String,
    val role: PlayerRole = PlayerRole.DETECTIVE,
    val solvedChallenges: Set<ChallengeType> = emptySet(),
    val ordinaryMistakesUsed: Int = 0,
    val ordinaryMistakeAllowance: Int = 3,
    val bonusMistakeAllowance: Int = 0,
    val jokerIdentificationFailures: Int = 0,
    val hasCorrectlyIdentifiedJoker: Boolean = false,
    val isEliminated: Boolean = false,
    val eliminationReason: EliminationReason? = null,
    val evidencePackagePublic: Boolean = false
) {
    val isComplete: Boolean
        get() = solvedChallenges.size == ChallengeType.entries.size

    val totalMistakeAllowance: Int
        get() = ordinaryMistakeAllowance + bonusMistakeAllowance

    val remainingMistakes: Int
        get() = maxOf(0, totalMistakeAllowance - ordinaryMistakesUsed)

    // Legacy compatibility bridge
    val mistakes: Int
        get() = ordinaryMistakesUsed
}

@Serializable
data class MysteryGuess(
    val challengeType: ChallengeType,
    val singleSuspectId: String? = null,
    val suspectPair: Set<String>? = null
)

@Serializable
sealed class GuessValidationResult {
    @Serializable
    data class Correct(val challengeType: ChallengeType) : GuessValidationResult()
    @Serializable
    data class Incorrect(val challengeType: ChallengeType, val currentMistakes: Int, val isEliminated: Boolean) : GuessValidationResult()
    @Serializable
    data class AlreadySolved(val challengeType: ChallengeType) : GuessValidationResult()
    @Serializable
    data object PlayerEliminated : GuessValidationResult()
    @Serializable
    data class InvalidSubmission(val reason: String) : GuessValidationResult()
}

@Serializable
sealed class JokerIdentificationResult {
    @Serializable
    data class Correct(val bonusMistakesAwarded: Int) : JokerIdentificationResult()
    @Serializable
    data class IncorrectFirst(val bonusForfeited: Int) : JokerIdentificationResult()
    @Serializable
    data object IncorrectSecondEliminated : JokerIdentificationResult()
    @Serializable
    data class InvalidSubmission(val reason: String) : JokerIdentificationResult()
}

@Serializable
data class PublicRevealedPackage(
    val packageId: String,
    val eliminatedPlayerId: String,
    val eliminatedPlayerNickname: String,
    val authorId: String,
    val authorNickname: String,
    val answererId: String,
    val answererNickname: String,
    val questions: List<String>,
    val answers: List<String>,
    val revealedAtEpochMillis: Long = System.currentTimeMillis()
)

@Serializable
data class JokerCompleteDatabase(
    val allQuestions: List<QuestionSummary>,
    val allAnswers: List<AnswerSummary>,
    val allPackages: List<PackageSummary>
) {
    @Serializable
    data class QuestionSummary(
        val id: String,
        val authorId: String,
        val authorNickname: String,
        val text: String
    )
    @Serializable
    data class AnswerSummary(
        val id: String,
        val questionId: String,
        val answererId: String,
        val answererNickname: String,
        val text: String
    )
    @Serializable
    data class PackageSummary(
        val id: String,
        val authorId: String,
        val authorNickname: String,
        val answererId: String,
        val answererNickname: String,
        val recipientIds: Set<String>,
        val questions: List<String>,
        val answers: List<String>
    )
}
