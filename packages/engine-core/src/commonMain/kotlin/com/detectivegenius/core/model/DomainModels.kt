package com.detectivegenius.core.model
import com.detectivegenius.gameengine.rules.ValidationRules
import kotlin.time.Clock


enum class GamePhase {
    LOBBY,
    QUESTION_CREATION,
    ANSWERING,
    DISTRIBUTION,
    INVESTIGATION,
    FINISHED
}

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

enum class PlayerRole {
    DETECTIVE,
    JOKER
}

enum class EliminationReason {
    ORDINARY_MISTAKES,
    ROUND_1_QUALIFICATION_FAILED,
    ROUND_2_QUALIFICATION_FAILED,
    SECOND_WRONG_JOKER_IDENTIFICATION,
    COLLECTIVE_JOKER_IDENTIFICATION_PENALTY
}

enum class ChallengeType {
    Q1_WHO_ANSWERED_MY_QUESTIONS,
    Q2_WHOSE_QUESTIONS_DID_I_ANSWER,
    Q3_WHOSE_QUESTIONS_AM_I_HOLDING,
    Q4_WHOSE_ANSWERS_AM_I_HOLDING;

    val isSetBased: Boolean
        get() = false
}

enum class JokerStatus {
    ACTIVE,
    WON,
    LOST
}

enum class GameWinnerType {
    NONE,
    REGULAR,
    JOKER
}

enum class WillStatus {
    UNAVAILABLE,
    PENDING,
    SUBMITTED,
    SKIPPED,
    EXPIRED
}

enum class WillType {
    ACCUSATION,
    REVELATION,
    QUESTION
}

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
    val submittedAt: Long = Clock.System.now().toEpochMilliseconds()
)

data class Player(
    val id: String,
    val nickname: String,
    val avatarId: String,
    val role: PlayerRole = PlayerRole.DETECTIVE,
    val isReady: Boolean = false,
    val isConnected: Boolean = true,
    val isEliminated: Boolean = false,
    val signatureStyleId: String? = null
)

data class Question(
    val id: String,
    val authorId: String,
    val text: String
)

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
data class QuestionPackage(
    val id: String,
    val authorId: String,
    val answererId: String,
    val questionIds: List<String>,
    val recipientIds: Set<String>
)

data class RoundState(
    val currentRound: GameRound = GameRound.ROUND_1,
    val originalPlayerCount: Int = 0,
    val durationMinutes: Int = 0,
    val durationMillis: Long = 0L,
    val startedAtEpochMillis: Long = 0L,
    val deadlineEpochMillis: Long = 0L,
    val isResolved: Boolean = false
)

data class PlayerProgress(
    val playerId: String,
    val role: PlayerRole = PlayerRole.DETECTIVE,
    val solvedChallenges: Set<ChallengeType> = emptySet(),
    /**
     * The name a detective gave when they cracked each mystery.
     *
     * Kept because the board must be able to say *whom* they named beside the
     * solved mark — "I solved three, but which of the four did I pin on whom?" is
     * a question every player asks a round later, and a tick mark cannot answer
     * it. It is their own claim, not the solution: the solution stays in the
     * engine, and this map never leaves the seat that guessed.
     */
    val solvedSuspects: Map<ChallengeType, String> = emptyMap(),
    val ordinaryMistakesUsed: Int = 0,
    /**
     * Wrong ordinary guesses this detective may *survive*, frozen at match start.
     *
     * Not "the guess that kills them": a detective with 2 here makes two mistakes
     * and is eliminated by the third. The seat count is frozen at start; nothing
     * resets it at a round boundary, and eligibility never changes it.
     */
    val ordinaryMistakeAllowance: Int = DEFAULT_TOLERATED_MISTAKES,
    /** The Golden Envelope, granted at most once per detective per match. */
    val bonusMistakeAllowance: Int = 0,
    /**
     * Allowance explicitly given up. A first wrong Joker identification forfeits
     * the reward, and it is *recorded* rather than silently zeroed so a badge can
     * say "your reward was forfeited" instead of quietly showing one fewer.
     */
    val forfeitedAllowance: Int = 0,
    val jokerIdentificationFailures: Int = 0,
    val hasCorrectlyIdentifiedJoker: Boolean = false,
    /** Guards the flat reward: once granted, a second correct ID pays nothing. */
    val jokerRewardGranted: Boolean = false,
    val isEliminated: Boolean = false,
    val eliminationReason: EliminationReason? = null,
    val evidencePackagePublic: Boolean = false
) {
    val isComplete: Boolean
        get() = solvedChallenges.size == ChallengeType.entries.size

    val totalMistakeAllowance: Int
        get() = maxOf(0, ordinaryMistakeAllowance + bonusMistakeAllowance - forfeitedAllowance)

    val remainingMistakes: Int
        get() = maxOf(0, totalMistakeAllowance - ordinaryMistakesUsed)

    /** True when the next ordinary mistake is the fatal one. */
    val isOnLastChance: Boolean
        get() = !isEliminated && remainingMistakes == 0

    // Legacy compatibility bridge
    val mistakes: Int
        get() = ordinaryMistakesUsed

    companion object {
        /**
         * Fallback for a progress record that was built without a table — the
         * four-seat allowance. Matches always seed the real number from
         * `ValidationRules.calculateInitialAllowance`; this exists so a stray
         * default can never become a rule.
         */
        val DEFAULT_TOLERATED_MISTAKES = ValidationRules.calculateInitialAllowance(ValidationRules.MIN_PLAYERS)
    }
}

data class MysteryGuess(
    val challengeType: ChallengeType,
    val singleSuspectId: String? = null,
    val suspectPair: Set<String>? = null
)

sealed class GuessValidationResult {
    data class Correct(val challengeType: ChallengeType) : GuessValidationResult()
    data class Incorrect(val challengeType: ChallengeType, val currentMistakes: Int, val isEliminated: Boolean) : GuessValidationResult()
    data class AlreadySolved(val challengeType: ChallengeType) : GuessValidationResult()
    data object PlayerEliminated : GuessValidationResult()
    data class InvalidSubmission(val reason: String) : GuessValidationResult()
}

sealed class JokerIdentificationResult {
    data class Correct(val bonusMistakesAwarded: Int) : JokerIdentificationResult()
    data class IncorrectFirst(val bonusForfeited: Int) : JokerIdentificationResult()
    data object IncorrectSecondEliminated : JokerIdentificationResult()
    data class InvalidSubmission(val reason: String) : JokerIdentificationResult()
}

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
    val revealedAtEpochMillis: Long = Clock.System.now().toEpochMilliseconds()
)

/**
 * The Joker's commission.
 *
 * The role used to be announced by nothing but the database appearing on the
 * screen: no document, no moment, no fiction. This is the letter the case hands
 * the Joker — written by the engine, addressed to one player, and private to
 * them the same way the database is.
 *
 * The text itself is not stored here. A letter is prose, and prose is the
 * client's job (it is the only layer that knows whether this table reads
 * Persian or English). What the engine owns are the facts the letter must not
 * get wrong: who it is for, in which case, and what the Joker's number is.
 */
data class JokerLetter(
    val recipientId: String,
    val recipientNickname: String,
    val roomPin: String,
    val jokerTarget: Int,
    val issuedAtEpochMillis: Long
)

data class JokerCompleteDatabase(
    val allQuestions: List<QuestionSummary>,
    val allAnswers: List<AnswerSummary>,
    val allPackages: List<PackageSummary>
) {
    data class QuestionSummary(
        val id: String,
        val authorId: String,
        val authorNickname: String,
        val text: String
    )
    data class AnswerSummary(
        val id: String,
        val questionId: String,
        val answererId: String,
        val answererNickname: String,
        val text: String
    )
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
