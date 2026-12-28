package com.detectivegenius.gameengine.rules

enum class RuleSetVersion {
    V1_CLASSIC,
    V2_PROPORTIONAL
}

object ValidationRules {
    const val MIN_PLAYERS = 4
    const val MAX_PLAYERS = 20
    const val QUESTIONS_PER_PACKAGE = 3
    const val ANSWERS_PER_PACKAGE = 3
    const val PACKAGES_RECEIVED_PER_PLAYER = 1

    /**
     * The guess economy, in three stated numbers instead of one hidden threshold.
     *
     * A detective tolerates [FREE_ALLOWANCE] wrong guesses *more* than the table's
     * calculated share, and one more again if they name the Joker correctly. So the
     * allowance is "mistakes survived", not "the guess that kills you": with 4 at the
     * table a detective survives two wrong guesses and is eliminated on the third.
     *
     * [JOKER_REWARD] is flat and once per detective per match. The old tiered reward
     * (1 at small tables, up to 3 at large ones) never matched
     * `docs/gameplay/OPEN_RULE_DECISIONS.md` ORD-01, which has always recorded +1 as
     * the active baseline and the 1/2/3 scaling as *proposed, unapproved*.
     */
    const val FREE_ALLOWANCE = 1
    const val JOKER_REWARD = 1

    const val MIN_QUESTION_LENGTH = 5
    const val MAX_QUESTION_LENGTH = 300
    const val MAX_ANSWER_LENGTH = 500

    /**
     * Calculates the base maximum allowed incorrect guesses (G).
     * In V2: G = ceil(N * 0.25) = (N + 3) / 4
     * In V1: Fixed at 2 (eliminated on 3rd).
     */
    fun calculateBaseAllowedWrongGuesses(playerCount: Int, version: RuleSetVersion = RuleSetVersion.V2_PROPORTIONAL): Int {
        return when (version) {
            RuleSetVersion.V1_CLASSIC -> 2
            RuleSetVersion.V2_PROPORTIONAL -> (playerCount + 3) / 4
        }
    }

    /** The table's calculated share before the free allowance: ceil(N * 0.25). */
    fun calculateCalculatedAllowance(playerCount: Int): Int = (playerCount + 3) / 4

    /**
     * The mistakes a detective may make before the next one is fatal:
     * ceil(N * 0.25) + 1. Frozen at match start from the original player count.
     */
    fun calculateInitialAllowance(
        playerCount: Int,
        version: RuleSetVersion = RuleSetVersion.V2_PROPORTIONAL
    ): Int = calculateBaseAllowedWrongGuesses(playerCount, version) + FREE_ALLOWANCE

    /** The most a detective can ever tolerate: the initial allowance plus the Joker reward. */
    fun calculateMaximumAllowance(
        playerCount: Int,
        version: RuleSetVersion = RuleSetVersion.V2_PROPORTIONAL
    ): Int = calculateInitialAllowance(playerCount, version) + JOKER_REWARD

    /**
     * The Joker's number: how many detectives must leave the case for him to win.
     *
     * ceil(2N / 3) of the *whole table*, written as (2N + 2) / 3 so it stays in
     * integers. It counts seats, not detectives: at four seats he needs three,
     * which is every detective, and the old "two thirds of the detectives" copy
     * was simply wrong there.
     */
    fun calculateJokerTarget(playerCount: Int): Int = (2 * playerCount + 2) / 3

    /**
     * The collective accusation wave: ceil(N / 2) of the table, counting the
     * Joker. That many detectives naming him at once are thrown out together.
     */
    fun calculateCollectiveWaveSize(playerCount: Int): Int = (playerCount + 1) / 2

    /**
     * The guess that kills: one past the tolerated allowance (G + 2 under V2).
     *
     * Kept as a named boundary because the *threshold* is what an observer reasons
     * about ("he dies on the third"), while the engine stores the *tolerated* count.
     * Both derive from the constants above so the two can never drift apart.
     */
    fun calculateEliminationMistakeThreshold(playerCount: Int, version: RuleSetVersion = RuleSetVersion.V2_PROPORTIONAL): Int {
        return calculateInitialAllowance(playerCount, version) + 1
    }

    sealed class QuestionValidationResult {
        data object Valid : QuestionValidationResult()
        data class Error(val message: String) : QuestionValidationResult()
    }

    sealed class AnswerValidationResult {
        data object Valid : AnswerValidationResult()
        data class Error(val message: String) : AnswerValidationResult()
    }

    fun validateQuestions(questions: List<String>): QuestionValidationResult {
        if (questions.size != QUESTIONS_PER_PACKAGE) {
            return QuestionValidationResult.Error("Exactly $QUESTIONS_PER_PACKAGE questions are required, got ${questions.size}.")
        }

        for ((idx, q) in questions.withIndex()) {
            val trimmed = q.trim()
            if (trimmed.length < MIN_QUESTION_LENGTH) {
                return QuestionValidationResult.Error("Question ${idx + 1} is too short (minimum $MIN_QUESTION_LENGTH characters).")
            }
            if (trimmed.length > MAX_QUESTION_LENGTH) {
                return QuestionValidationResult.Error("Question ${idx + 1} exceeds maximum of $MAX_QUESTION_LENGTH characters.")
            }
        }

        val uniqueCount = questions.map { it.trim().lowercase() }.distinct().size
        if (uniqueCount != QUESTIONS_PER_PACKAGE) {
            return QuestionValidationResult.Error("Duplicate questions from the same author are forbidden.")
        }

        return QuestionValidationResult.Valid
    }

    fun validateAnswers(answers: Map<String, String>, expectedQuestionIds: List<String>): AnswerValidationResult {
        if (answers.size != expectedQuestionIds.size) {
            return AnswerValidationResult.Error("All ${expectedQuestionIds.size} questions must be answered.")
        }

        for (qId in expectedQuestionIds) {
            val ans = answers[qId]?.trim()
            if (ans.isNullOrEmpty()) {
                return AnswerValidationResult.Error("Missing answer for question $qId.")
            }
            if (ans.length > MAX_ANSWER_LENGTH) {
                return AnswerValidationResult.Error("Answer exceeds maximum of $MAX_ANSWER_LENGTH characters.")
            }
        }

        return AnswerValidationResult.Valid
    }

    fun canStartGame(playerCount: Int, allReady: Boolean): Pair<Boolean, String?> {
        if (playerCount < MIN_PLAYERS) {
            return false to "At least $MIN_PLAYERS players required."
        }
        if (playerCount > MAX_PLAYERS) {
            return false to "Maximum $MAX_PLAYERS players allowed."
        }
        if (playerCount % 2 != 0) {
            return false to "Player count must be an even number."
        }
        if (!allReady) {
            return false to "All players must mark themselves ready."
        }
        return true to null
    }
}
