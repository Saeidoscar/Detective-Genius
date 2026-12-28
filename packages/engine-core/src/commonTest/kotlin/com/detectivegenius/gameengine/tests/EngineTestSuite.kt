package com.detectivegenius.gameengine.tests

import com.detectivegenius.core.model.*
import com.detectivegenius.core.protocol.ChatLog
import com.detectivegenius.core.protocol.WireEncoding
import com.detectivegenius.gameengine.assignment.AssignmentSolver
import com.detectivegenius.gameengine.rules.MysteryValidator
import com.detectivegenius.gameengine.rules.ValidationRules
import com.detectivegenius.gameengine.state.DetectiveGameEngine
import kotlin.random.Random
import kotlin.time.Clock
import com.detectivegenius.platform.Lock

/**
 * `message` has a default on purpose: many call sites are `assert(condition)`,
 * which used to resolve to `kotlin.assert` — a JVM-only declaration. That made
 * this "common" suite fail to compile for JS/Wasm, which is exactly the platform
 * assumption V-1 exists to catch.
 */
fun assert(condition: Boolean, message: String = "") {
    if (!condition) {
        throw AssertionError("ASSERTION FAILED: $message")
    }
}

fun assertEquals(expected: Any?, actual: Any?, message: String = "") {
    if (expected != actual) {
        throw AssertionError("ASSERTION FAILED: Expected '$expected', but got '$actual'. $message")
    }
}

fun main() {
    println("=== STARTING DETECTIVE GENIUS ENGINE TEST SUITE ===")

    testValidationRules()
    println("✓ testValidationRules passed")

    testAssignmentSolverInvariantsAcrossPlayerCounts()
    println("✓ testAssignmentSolverInvariantsAcrossPlayerCounts passed (9,000 simulations)")

    testCompleteGameFlowAndRules()
    println("✓ testCompleteGameFlowAndRules passed")

    testMysteryChallengesAndPartialCorrectnessSecrecy()
    println("✓ testMysteryChallengesAndPartialCorrectnessSecrecy passed")

    testMistakesAndElimination()
    println("✓ testMistakesAndElimination passed")

    testWinnerDeterminationAndImmediateVictory()
    println("✓ testWinnerDeterminationAndImmediateVictory passed")

    testRoundsAndCumulativeQualification()
    println("✓ testRoundsAndCumulativeQualification passed")

    testRoundTimersFormula()
    println("✓ testRoundTimersFormula passed")

    testJokerPermanentImmunity()
    println("✓ testJokerPermanentImmunity passed")

    testJokerCompleteDatabaseDistribution()
    println("✓ testJokerCompleteDatabaseDistribution passed")

    testPublicEvidencePackageReveal()
    println("✓ testPublicEvidencePackageReveal passed")

    testSecretJokerIdentificationAndBonusMistakes()
    println("✓ testSecretJokerIdentificationAndBonusMistakes passed")

    testCollectiveJokerIdentificationPenalty()
    println("✓ testCollectiveJokerIdentificationPenalty passed")

    testCollectivePenaltyIsServedOnce()
    println("✓ testCollectivePenaltyIsServedOnce passed")

    testJokerTargetIsPublicToEveryPlayer()
    println("✓ testJokerTargetIsPublicToEveryPlayer passed")

    testJokerDatabaseCarriesAnswers()
    println("✓ testJokerDatabaseCarriesAnswers passed")

    testJokerReceivesACommissionLetter()
    println("✓ testJokerReceivesACommissionLetter passed")

    testNotebookHandsBackMyOwnPapers()
    println("✓ testNotebookHandsBackMyOwnPapers passed")

    testSolvedMysteryRemembersTheNameGuessed()
    println("✓ testSolvedMysteryRemembersTheNameGuessed passed")

    testChatLogKeepsPrivateLinesPrivate()
    println("✓ testChatLogKeepsPrivateLinesPrivate passed")

    testJokerVictoryByEliminationTarget()
    println("✓ testJokerVictoryByEliminationTarget passed")

    testJokerVictoryByRound3Timeout()
    println("✓ testJokerVictoryByRound3Timeout passed")

    testWillSubmissionAndValidation()
    println("✓ testWillSubmissionAndValidation passed")

    testSnapshotAndRestoreWithNewRules()
    println("✓ testSnapshotAndRestoreWithNewRules passed")

    testSnapshotAndRestoreInAnsweringPhaseWithRawAssignments()
    println("✓ testSnapshotAndRestoreInAnsweringPhaseWithRawAssignments passed")

    testStaleRoundTimeoutRejectionAndMonotonicClock()
    println("✓ testStaleRoundTimeoutRejectionAndMonotonicClock passed")

    testWillRejectionAfterMatchFinished()
    println("✓ testWillRejectionAfterMatchFinished passed")

    testDataPrivacySanitization()
    println("✓ testDataPrivacySanitization passed")

    testDeterministicMatchSimulatorAcrossAllPlayerCounts()
    println("✓ testDeterministicMatchSimulatorAcrossAllPlayerCounts passed (500 full match simulations)")

    testV2ProportionalWrongGuessAllowanceAcrossAllPlayerCounts()
    println("✓ testV2ProportionalWrongGuessAllowanceAcrossAllPlayerCounts passed (V2 Master Brief §7.5 formula)")

    testGuessEconomyFlatJokerRewardAcrossAllPlayerCounts()
    println("✓ testGuessEconomyFlatJokerRewardAcrossAllPlayerCounts passed (flat +1, once per detective)")

    testGuessEconomyForfeitureIsRecordedAndNeedsARewardToBite()
    println("✓ testGuessEconomyForfeitureIsRecordedAndNeedsARewardToBite passed")

    testGuessEconomyRejectionsCostNothing()
    println("✓ testGuessEconomyRejectionsCostNothing passed")

    println("=== ALL ENGINE TESTS PASSED SUCCESSFULLY! ===")
}

fun testValidationRules() {
    val shortQ = listOf("Hey", "Valid question two?", "Valid question three?")
    val res1 = ValidationRules.validateQuestions(shortQ)
    assert(res1 is ValidationRules.QuestionValidationResult.Error, "Should reject question < 5 chars")

    val dupQ = listOf("What is your secret?", "what is your secret?", "A distinct question?")
    val res2 = ValidationRules.validateQuestions(dupQ)
    assert(res2 is ValidationRules.QuestionValidationResult.Error, "Should reject duplicate questions")

    val validQ = listOf("Who do you trust most?", "Where were you at 9 PM?", "What is in your briefcase?")
    val res3 = ValidationRules.validateQuestions(validQ)
    assert(res3 is ValidationRules.QuestionValidationResult.Valid, "Should accept valid questions")

    val (canStartOdd, _) = ValidationRules.canStartGame(playerCount = 5, allReady = true)
    assert(!canStartOdd, "Should reject odd player count")

    val (canStartLess, _) = ValidationRules.canStartGame(playerCount = 2, allReady = true)
    assert(!canStartLess, "Should reject < 4 players")

    val (canStartNotReady, _) = ValidationRules.canStartGame(playerCount = 4, allReady = false)
    assert(!canStartNotReady, "Should reject when not all ready")

    val (canStartValid, _) = ValidationRules.canStartGame(playerCount = 4, allReady = true)
    assert(canStartValid, "Should allow start for 4 ready players")
}

fun testAssignmentSolverInvariantsAcrossPlayerCounts() {
    val solver = AssignmentSolver()
    val counts = listOf(4, 6, 8, 10, 12, 14, 16, 18, 20)
    val random = Random(1337)

    for (count in counts) {
        val players = (1..count).map { "player_$it" }
        for (sim in 1..1000) {
            val assignments = solver.solve(players, random)
            assert(assignments != null, "Assignment failed for count $count at simulation $sim")
            val valid = solver.validateAllInvariants(players, assignments!!)
            assert(valid, "Invariants violated for count $count at simulation $sim")
        }
    }
}

fun testCompleteGameFlowAndRules() {
    val engine = DetectiveGameEngine(
        roomPin = "1234",
        hostPlayerId = "player_1",
        random = Random(42),
        lock = Lock.None
    )

    val playerIds = listOf("player_1", "player_2", "player_3", "player_4")
    playerIds.forEach {
        val res = engine.joinPlayer(Player(id = it, nickname = "Nick_$it", avatarId = "avatar_$it"))
        assert(res.isSuccess, "Player $it should join")
        engine.setPlayerReady(it, true)
    }

    engine.assignJoker("player_4")
    val startRes = engine.startGame("player_1")
    assert(startRes.isSuccess, "Game should start")
    assertEquals(GamePhase.QUESTION_CREATION, engine.phase)
    assertEquals(4, engine.originalPlayerCount)

    playerIds.forEach { pId ->
        val questions = listOf(
            "Question 1 from $pId with enough text?",
            "Question 2 from $pId with enough text?",
            "Question 3 from $pId with enough text?"
        )
        val qRes = engine.submitQuestions(pId, questions)
        assert(qRes.isSuccess, "Questions submission should succeed for $pId")
    }

    assertEquals(GamePhase.ANSWERING, engine.phase)

    playerIds.forEach { pId ->
        val view = engine.createClientView(pId)
        val answers = view.assignedQuestionsToAnswer.associate { it.id to "Authoritative answer from $pId" }
        val aRes = engine.submitAnswers(pId, answers)
        assert(aRes.isSuccess, "Answers submission should succeed for $pId")
    }

    assertEquals(GamePhase.INVESTIGATION, engine.phase)
    assertEquals(GameRound.ROUND_1, engine.currentRound)
    assert(engine.roundState != null, "Round state must be active")
    assertEquals(20, engine.roundState!!.durationMinutes, "4 players * 5 min = 20 min")
}

fun testMysteryChallengesAndPartialCorrectnessSecrecy() {
    val engine = DetectiveGameEngine(roomPin = "5678", hostPlayerId = "p1", random = Random(101), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "owl", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")

    players.forEach { pId ->
        engine.submitQuestions(pId, listOf("First question $pId?", "Second question $pId?", "Third question $pId?"))
    }
    players.forEach { pId ->
        val view = engine.createClientView(pId)
        val ansMap = view.assignedQuestionsToAnswer.associate { it.id to "Answer" }
        engine.submitAnswers(pId, ansMap)
    }

    val validator = MysteryValidator()
    val correct = validator.deriveCorrectAnswers("p1", engine.packages)

    // Q1 correct
    val q1Res = engine.submitGuess("p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, correct.q1AnswererOfMyQuestions, null)
    assert(q1Res is GuessValidationResult.Correct, "Q1 guess should be Correct")

    // Q1 duplicate
    val q1Dup = engine.submitGuess("p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, correct.q1AnswererOfMyQuestions, null)
    assert(q1Dup is GuessValidationResult.AlreadySolved, "Q1 retry should be AlreadySolved")

    // Q2 wrong then right
    val wrongQ2 = players.first { it != correct.q2AuthorOfQuestionsIAnswered }
    val q2Wrong = engine.submitGuess("p1", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, wrongQ2, null)
    assert(q2Wrong is GuessValidationResult.Incorrect, "Q2 wrong suspect should be Incorrect")

    val q2Right = engine.submitGuess("p1", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, correct.q2AuthorOfQuestionsIAnswered, null)
    assert(q2Right is GuessValidationResult.Correct, "Q2 right suspect should be Correct")
}

fun testMistakesAndElimination() {
    val engine = DetectiveGameEngine(roomPin = "0000", hostPlayerId = "p1", random = Random(777), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach {
        engine.joinPlayer(Player(id = it, nickname = "Nick_$it", avatarId = "cat", isReady = true))
    }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 of $it?", "Q2 of $it?", "Q3 of $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    val validator = MysteryValidator()
    val correct = validator.deriveCorrectAnswers("p2", engine.packages)
    val wrongSuspect = players.first { it != correct.q1AnswererOfMyQuestions }

    // Mistake 1
    val m1 = engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, wrongSuspect, null) as GuessValidationResult.Incorrect
    assertEquals(1, m1.currentMistakes)
    assert(!m1.isEliminated, "Player should be active after 1 mistake")

    // Mistake 2 — the last tolerated one at four seats (ceil(4/4) + 1 = 2).
    val m2 = engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, wrongSuspect, null) as GuessValidationResult.Incorrect
    assertEquals(2, m2.currentMistakes)
    assert(!m2.isEliminated, "Player should be active after 2 mistakes")
    assert(engine.playerProgress["p2"]!!.isOnLastChance, "…and be told the next one is fatal")

    // Mistake 3 -> Elimination
    val m3 = engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, wrongSuspect, null) as GuessValidationResult.Incorrect
    assertEquals(3, m3.currentMistakes)
    assert(m3.isEliminated, "Player must be eliminated on the mistake past the allowance")
    assert(engine.players["p2"]!!.isEliminated, "Player state must be updated to eliminated")
    assertEquals(EliminationReason.ORDINARY_MISTAKES, engine.playerProgress["p2"]!!.eliminationReason)

    // Attempting further guess after elimination
    val postElimGuess = engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, correct.q1AnswererOfMyQuestions, null)
    assert(postElimGuess is GuessValidationResult.PlayerEliminated, "Eliminated player cannot submit guesses")
}

fun testWinnerDeterminationAndImmediateVictory() {
    val engine = DetectiveGameEngine(roomPin = "1111", hostPlayerId = "p1", random = Random(123), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "fox", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 of $it?", "Q2 of $it?", "Q3 of $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    val validator = MysteryValidator()
    val c1 = validator.deriveCorrectAnswers("p1", engine.packages)
    engine.submitGuess("p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, c1.q1AnswererOfMyQuestions, null)
    engine.submitGuess("p1", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, c1.q2AuthorOfQuestionsIAnswered, null)
    engine.submitGuess("p1", ChallengeType.Q3_WHOSE_QUESTIONS_AM_I_HOLDING, c1.q3AuthorOfPackageIHeld, null)

    // Still active at 3/4
    assertEquals(GamePhase.INVESTIGATION, engine.phase)

    // 4th challenge solved -> Immediate victory!
    engine.submitGuess("p1", ChallengeType.Q4_WHOSE_ANSWERS_AM_I_HOLDING, c1.q4AnswererOfPackageIHeld, null)
    assertEquals(GamePhase.FINISHED, engine.phase)
    assertEquals("p1", engine.winnerPlayerId)
    assertEquals(GameWinnerType.REGULAR, engine.gameWinnerType)
    assertEquals(JokerStatus.LOST, engine.jokerStatus)
}

fun testRoundsAndCumulativeQualification() {
    val engine = DetectiveGameEngine(roomPin = "2222", hostPlayerId = "p1", random = Random(888), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    assertEquals(GameRound.ROUND_1, engine.currentRound)

    val validator = MysteryValidator()
    val c1 = validator.deriveCorrectAnswers("p1", engine.packages)
    val c2 = validator.deriveCorrectAnswers("p2", engine.packages)

    // p1 solves 2 mysteries
    engine.submitGuess("p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, c1.q1AnswererOfMyQuestions, null)
    engine.submitGuess("p1", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, c1.q2AuthorOfQuestionsIAnswered, null)

    // p2 solves only 1 mystery
    engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, c2.q1AnswererOfMyQuestions, null)

    // p3 solves 2 mysteries (qualifies for Round 2)
    val c3 = validator.deriveCorrectAnswers("p3", engine.packages)
    engine.submitGuess("p3", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, c3.q1AnswererOfMyQuestions, null)
    engine.submitGuess("p3", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, c3.q2AuthorOfQuestionsIAnswered, null)

    // Round 1 timeout happens: p2 has not met 2/4 cumulative target, so p2 is eliminated!
    val eliminatedInR1 = engine.evaluateRoundTimeout()
    assert(eliminatedInR1.contains("p2"), "p2 should be eliminated for failing Round 1 qualification")
    assert(!eliminatedInR1.contains("p3"), "p3 solved 2/4 so should not be eliminated in Round 1")
    assertEquals(EliminationReason.ROUND_1_QUALIFICATION_FAILED, engine.playerProgress["p2"]!!.eliminationReason)
    assertEquals(GameRound.ROUND_2, engine.currentRound, "Engine should advance to Round 2")

    // Now in Round 2: cumulative target is 3/4
    // p1 solves 3rd mystery (total 3/4)
    engine.submitGuess("p1", ChallengeType.Q3_WHOSE_QUESTIONS_AM_I_HOLDING, c1.q3AuthorOfPackageIHeld, null)
    assertEquals(3, engine.playerProgress["p1"]!!.solvedChallenges.size)
    // p3 stays at 2/4

    // If Round 2 times out, p3 with 2/4 is eliminated
    val eliminatedInR2 = engine.evaluateRoundTimeout()
    assert(eliminatedInR2.contains("p3"), "p3 should be eliminated in Round 2")
    assertEquals(EliminationReason.ROUND_2_QUALIFICATION_FAILED, engine.playerProgress["p3"]!!.eliminationReason)
    assertEquals(GameRound.ROUND_3, engine.currentRound, "Engine should advance to Round 3")
}

fun testRoundTimersFormula() {
    val counts = listOf(4, 6, 8, 10, 12, 14, 16, 18, 20)
    for (count in counts) {
        val engine = DetectiveGameEngine(roomPin = "PIN_$count", hostPlayerId = "p1", random = Random(42), lock = Lock.None)
        val players = (1..count).map { "p$it" }
        players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
        engine.startGame("p1")
        players.forEach { engine.submitQuestions(it, listOf("Q1 of $it?", "Q2 of $it?", "Q3 of $it?")) }
        players.forEach {
            val view = engine.createClientView(it)
            engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
        }
        val expectedMinutes = count * 5
        val expectedMillis = expectedMinutes * 60 * 1000L
        assertEquals(expectedMinutes, engine.roundState!!.durationMinutes)
        assertEquals(expectedMillis, engine.roundState!!.durationMillis)
    }
}

fun testJokerPermanentImmunity() {
    val engine = DetectiveGameEngine(roomPin = "3333", hostPlayerId = "p1", random = Random(555), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // 1. Joker cannot submit guesses
    val jokerGuess = engine.submitGuess("p4", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "p1", null)
    assert(jokerGuess is GuessValidationResult.InvalidSubmission, "Joker cannot submit mystery deductions")

    // 2. Direct attempt to eliminate Joker must fail safely with zero mutations
    val elim1 = engine.eliminateDetectiveAtomically("p4", EliminationReason.ORDINARY_MISTAKES)
    assert(!elim1, "Joker elimination must be rejected")
    val elim2 = engine.eliminateDetectiveAtomically("p4", EliminationReason.ROUND_1_QUALIFICATION_FAILED)
    assert(!elim2, "Joker qualification elimination must be rejected")
    val elim3 = engine.eliminateDetectiveAtomically("p4", EliminationReason.SECOND_WRONG_JOKER_IDENTIFICATION)
    assert(!elim3, "Joker wrong accusation elimination must be rejected")
    val elim4 = engine.eliminateDetectiveAtomically("p4", EliminationReason.COLLECTIVE_JOKER_IDENTIFICATION_PENALTY)
    assert(!elim4, "Joker collective penalty elimination must be rejected")

    assert(!engine.players["p4"]!!.isEliminated, "Joker must NEVER be marked eliminated")
    assertEquals(0, engine.eligibleEliminationCount, "Eligible elimination count must remain 0")
}

fun testJokerCompleteDatabaseDistribution() {
    val engine = DetectiveGameEngine(roomPin = "4444", hostPlayerId = "p1", random = Random(999), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // Joker view MUST have complete database
    val jokerView = engine.createClientView("p4")
    assert(jokerView.isJoker, "p4 is the Joker")
    assert(jokerView.jokerCompleteDatabase != null, "Joker must receive complete database")
    assertEquals(12, jokerView.jokerCompleteDatabase!!.allQuestions.size)
    assertEquals(12, jokerView.jokerCompleteDatabase!!.allAnswers.size)
    assertEquals(4, jokerView.jokerCompleteDatabase!!.allPackages.size)

    // Ordinary detective views MUST NOT have complete database
    val d1View = engine.createClientView("p1")
    assert(!d1View.isJoker, "p1 is ordinary detective")
    assert(d1View.jokerCompleteDatabase == null, "Detective must not receive Joker database")
}

fun testPublicEvidencePackageReveal() {
    val engine = DetectiveGameEngine(roomPin = "5555", hostPlayerId = "p1", random = Random(42), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    assertEquals(0, engine.publiclyRevealedPackages.size)

    // Eliminate p2
    repeat(3) {
        engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "WRONG_ID", null)
    }

    assert(engine.players["p2"]!!.isEliminated)
    assertEquals(1, engine.publiclyRevealedPackages.size, "p2 package must be publicly revealed")
    val revealed = engine.publiclyRevealedPackages.first()
    assertEquals("p2", revealed.eliminatedPlayerId)
    assertEquals(3, revealed.questions.size)
    assertEquals(3, revealed.answers.size)

    // All players (including Joker and other detectives) now see this revealed package
    val p1View = engine.createClientView("p1")
    assertEquals(1, p1View.publiclyRevealedPackages.size)
    val jokerView = engine.createClientView("p4")
    assertEquals(1, jokerView.publiclyRevealedPackages.size)
}

fun testSecretJokerIdentificationAndBonusMistakes() {
    val engine = DetectiveGameEngine(roomPin = "6666", hostPlayerId = "p1", random = Random(12345), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // 1. Self targeting rejected
    val selfRes = engine.submitJokerIdentification("p1", "p1")
    assert(selfRes is JokerIdentificationResult.InvalidSubmission)

    // 2. Joker cannot accuse
    val jokerRes = engine.submitJokerIdentification("p4", "p1")
    assert(jokerRes is JokerIdentificationResult.InvalidSubmission)

    // 3. Correct identification of p4 by p1: flat +1 reward, once.
    // At 4 seats the allowance is ceil(4/4) + 1 = 2 tolerated mistakes, so one
    // envelope takes it to 3.
    val correctRes = engine.submitJokerIdentification("p1", "p4")
    assert(correctRes is JokerIdentificationResult.Correct)
    assertEquals(1, (correctRes as JokerIdentificationResult.Correct).bonusMistakesAwarded)
    assertEquals(1, engine.playerProgress["p1"]!!.bonusMistakeAllowance)
    assert(engine.playerProgress["p1"]!!.jokerRewardGranted)
    assertEquals(3, engine.playerProgress["p1"]!!.totalMistakeAllowance)

    // Duplicate correct identification rejected
    val dupCorrect = engine.submitJokerIdentification("p1", "p4")
    assert(dupCorrect is JokerIdentificationResult.InvalidSubmission)

    // 4. First wrong identification by p2: forfeits the reward it never earned,
    //    which changes nothing but is recorded rather than silently dropped.
    val wrong1 = engine.submitJokerIdentification("p2", "p3")
    assert(wrong1 is JokerIdentificationResult.IncorrectFirst)
    assert(!engine.players["p2"]!!.isEliminated)
    assertEquals(2, engine.playerProgress["p2"]!!.totalMistakeAllowance)

    // 5. Second wrong identification by p2: eliminates p2!
    val wrong2 = engine.submitJokerIdentification("p2", "p1")
    assert(wrong2 is JokerIdentificationResult.IncorrectSecondEliminated)
    assert(engine.players["p2"]!!.isEliminated)
    assertEquals(EliminationReason.SECOND_WRONG_JOKER_IDENTIFICATION, engine.playerProgress["p2"]!!.eliminationReason)
    assert(engine.publiclyRevealedPackages.any { it.eliminatedPlayerId == "p2" })
}

fun testCollectiveJokerIdentificationPenalty() {
    // 1. Test N = 4 (3 detectives + 1 Joker): collective threshold = ceil(4 / 2) = 2
    val engine4 = DetectiveGameEngine(roomPin = "7777", hostPlayerId = "p1", random = Random(456), lock = Lock.None)
    val players4 = listOf("p1", "p2", "p3", "p4") // N = 4 total players INCLUDING Joker
    players4.forEach { engine4.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine4.assignJoker("p4")
    engine4.startGame("p1")
    assertEquals(2, engine4.collectiveEliminationThreshold, "Collective threshold for N=4 must be 2")
    players4.forEach { engine4.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players4.forEach {
        val view = engine4.createClientView(it)
        engine4.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // p1 correctly identifies Joker (1/2) -> threshold not reached
    val r1 = engine4.submitJokerIdentification("p1", "p4")
    assert(r1 is JokerIdentificationResult.Correct)
    assert(!engine4.players["p1"]!!.isEliminated)

    // p2 correctly identifies Joker (2/2) -> REACHES COLLECTIVE THRESHOLD ceil(4/2) = 2!
    val r2 = engine4.submitJokerIdentification("p2", "p4")
    assert(r2 is JokerIdentificationResult.Correct)

    // Both p1 and p2 must be atomically eliminated with COLLECTIVE_JOKER_IDENTIFICATION_PENALTY
    assert(engine4.players["p1"]!!.isEliminated, "p1 eliminated by collective penalty")
    assertEquals(EliminationReason.COLLECTIVE_JOKER_IDENTIFICATION_PENALTY, engine4.playerProgress["p1"]!!.eliminationReason)
    assert(engine4.players["p2"]!!.isEliminated, "p2 eliminated by collective penalty")
    assertEquals(EliminationReason.COLLECTIVE_JOKER_IDENTIFICATION_PENALTY, engine4.playerProgress["p2"]!!.eliminationReason)

    // p3 (uninvolved detective) and p4 (Joker) must NOT be eliminated
    assert(!engine4.players["p3"]!!.isEliminated, "p3 remains active")
    assert(!engine4.players["p4"]!!.isEliminated, "p4 Joker has permanent immunity")

    // Packages for p1 and p2 are now publicly revealed
    assert(engine4.publiclyRevealedPackages.any { it.eliminatedPlayerId == "p1" })
    assert(engine4.publiclyRevealedPackages.any { it.eliminatedPlayerId == "p2" })

    // 2. Test N = 6 (5 detectives + 1 Joker): collective threshold = ceil(6 / 2) = 3
    // In a 6-player game, 3 correct Joker accusations trigger the elimination of all players who submitted correct accusations.
    val engine6 = DetectiveGameEngine(roomPin = "6666", hostPlayerId = "p1", random = Random(123), lock = Lock.None)
    val players6 = (1..6).map { "p$it" } // N = 6 total players INCLUDING Joker
    players6.forEach { engine6.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine6.assignJoker("p6") // p6 is Joker
    engine6.startGame("p1")
    assertEquals(3, engine6.collectiveEliminationThreshold, "Collective threshold for N=6 must be ceil(6/2) = 3")
    players6.forEach { engine6.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players6.forEach {
        val view = engine6.createClientView(it)
        engine6.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // p1 correctly identifies Joker (1/3)
    val r6_1 = engine6.submitJokerIdentification("p1", "p6")
    assert(r6_1 is JokerIdentificationResult.Correct)
    assert(!engine6.players["p1"]!!.isEliminated)

    // p2 correctly identifies Joker (2/3)
    val r6_2 = engine6.submitJokerIdentification("p2", "p6")
    assert(r6_2 is JokerIdentificationResult.Correct)
    assert(!engine6.players["p2"]!!.isEliminated)

    // p3 correctly identifies Joker (3/3) -> REACHES COLLECTIVE THRESHOLD ceil(6/2) = 3!
    val r6_3 = engine6.submitJokerIdentification("p3", "p6")
    assert(r6_3 is JokerIdentificationResult.Correct)

    // All 3 players who submitted correct accusations (p1, p2, p3) are eliminated atomically!
    assert(engine6.players["p1"]!!.isEliminated, "p1 eliminated by collective penalty at threshold 3")
    assertEquals(EliminationReason.COLLECTIVE_JOKER_IDENTIFICATION_PENALTY, engine6.playerProgress["p1"]!!.eliminationReason)
    assert(engine6.players["p2"]!!.isEliminated, "p2 eliminated by collective penalty at threshold 3")
    assertEquals(EliminationReason.COLLECTIVE_JOKER_IDENTIFICATION_PENALTY, engine6.playerProgress["p2"]!!.eliminationReason)
    assert(engine6.players["p3"]!!.isEliminated, "p3 eliminated by collective penalty at threshold 3")
    assertEquals(EliminationReason.COLLECTIVE_JOKER_IDENTIFICATION_PENALTY, engine6.playerProgress["p3"]!!.eliminationReason)

    // Uninvolved detectives (p4, p5) and Joker (p6) remain active!
    assert(!engine6.players["p4"]!!.isEliminated, "p4 did not accuse, remains active")
    assert(!engine6.players["p5"]!!.isEliminated, "p5 did not accuse, remains active")
    assert(!engine6.players["p6"]!!.isEliminated, "p6 Joker remains active with permanent immunity")

    // Packages for p1, p2, p3 publicly revealed
    assertEquals(3, engine6.publiclyRevealedPackages.size)
}

/**
 * The collective penalty fires once per case, and then it is spent.
 *
 * The rule is a deterrent, not a tax. Half the table — counting the Joker — is
 * the size of the group that is punished, and the group that reaches it leaves
 * together. After that the punishment is spent: a detective who works the Joker
 * out later keeps their seat and their bonus.
 *
 * This was the owner's decision after playing: the first version fired once and
 * never again *by accident* (a cumulative counter compared against a threshold
 * that stayed true); a later version made every later group pay; the ruling is
 * that the wave happens exactly once and is then over.
 */
fun testCollectivePenaltyIsServedOnce() {
    val engine = DetectiveGameEngine(roomPin = "9191", hostPlayerId = "p1", random = Random(9191), lock = Lock.None)
    val players = (1..6).map { "p$it" }
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p6")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // Six seats, so half the table counting the Joker is three.
    assertEquals(3, engine.collectiveEliminationThreshold, "the wave is half of the table as dealt")
    assert(!engine.collectivePenaltyServed, "the wave is armed at the deal")

    engine.submitJokerIdentification("p1", "p6")
    engine.submitJokerIdentification("p2", "p6")
    assert(!engine.players["p1"]!!.isEliminated, "two accusers are not half the table")
    assert(!engine.collectivePenaltyServed, "and the wave is still armed")

    engine.submitJokerIdentification("p3", "p6")
    assert(engine.players["p1"]!!.isEliminated, "the third accuser completes the wave — p1 goes")
    assert(engine.players["p2"]!!.isEliminated, "p2 goes with them")
    assert(engine.players["p3"]!!.isEliminated, "p3 goes with them")
    assertEquals(
        EliminationReason.COLLECTIVE_JOKER_IDENTIFICATION_PENALTY,
        engine.playerProgress["p3"]!!.eliminationReason,
        "the wave has its own reason"
    )
    assertEquals(3, engine.eligibleEliminationCount, "the wave counts toward the Joker's target")
    assert(engine.collectivePenaltyServed, "the wave is spent")
    assert(engine.phase == GamePhase.INVESTIGATION, "three of a target of four does not end the case")

    // The punishment is over. Two detectives are left and one of them works him
    // out: a bonus, not a death sentence.
    engine.submitJokerIdentification("p4", "p6")
    assert(!engine.players["p4"]!!.isEliminated, "after the wave, being right is not punished")
    assert(engine.playerProgress["p4"]!!.hasCorrectlyIdentifiedJoker, "the accusation still counts as correct")
    assert(engine.playerProgress["p4"]!!.bonusMistakeAllowance > 0, "and it still pays the Golden Envelope")
    assertEquals(3, engine.eligibleEliminationCount, "the wave never fires twice")
    assertEquals(3, engine.collectiveEliminationThreshold, "the threshold does not follow the survivors")

    // The last detective too.
    engine.submitJokerIdentification("p5", "p6")
    assert(!engine.players["p5"]!!.isEliminated, "the second later accuser is safe as well")
    assert(!engine.players["p6"]!!.isEliminated, "the Joker is still immune")
}

/**
 * The Joker's number is public from the deal.
 *
 * Reported from play: players did not know how many eliminations the Joker needed,
 * so nothing stopped a table from voting him out by acclamation — which is exactly
 * what the wave punishes. The number (and how many eliminations are in) is now on
 * every player's view; only *who* the Joker is stays sealed.
 */
fun testJokerTargetIsPublicToEveryPlayer() {
    val engine = DetectiveGameEngine(roomPin = "6061", hostPlayerId = "p1", random = Random(6061), lock = Lock.None)
    val players = (1..6).map { "p$it" }
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p6")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    val detective = engine.createClientView("p1")
    assertEquals(4, detective.jokerTarget, "a detective sees how many eliminations the Joker needs")
    assertEquals(0, detective.eligibleEliminationCount, "and how many have happened")
    assert(!detective.collectivePenaltyServed, "and whether the wave is still armed")
    assert(!detective.isJoker, "without being told who the Joker is")

    val encoded = WireEncoding.encodeView(detective)
    assertEquals(4, encoded["jokerTarget"], "the number survives the wire's allowlist")
    assertEquals(0, encoded["eligibleEliminationCount"], "as does the running count")
    assertEquals(false, encoded["collectivePenaltyServed"], "as does the wave flag")
    assert(!encoded.containsKey("jokerCompleteDatabase"), "the dossier is still Joker-only")
    assert(!encoded.containsKey("jokerLetter"), "and so is the letter")
}

/**
 * "The Joker should know everything."
 *
 * The database is the Joker's compensation for having no mysteries of their own:
 * every question, every answer, and every package with both texts attached. A
 * version that shipped only the questions looked like a redacted dossier.
 */
fun testJokerDatabaseCarriesAnswers() {
    val engine = DetectiveGameEngine(roomPin = "9292", hostPlayerId = "p1", random = Random(9292), lock = Lock.None)
    // An even table: startGame rejects an odd player count, and a rejected start
    // is exactly the kind of silent no-op that hides a broken database.
    val players = (1..6).map { "p$it" }
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p6")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Answered by $it" })
    }

    val database = engine.jokerCompleteDatabase
    assert(database != null, "the Joker must receive a database")
    val db = database!!

    assertEquals(players.size * 3, db.allQuestions.size, "every question is in the database")
    assertEquals(players.size * 3, db.allAnswers.size, "every answer is in the database")
    assertEquals(players.size, db.allPackages.size, "every package is in the database")

    assert(db.allAnswers.all { it.text.isNotBlank() }, "no answer may arrive blank")
    assert(
        db.allPackages.all { it.answers.size == 3 && it.questions.size == 3 },
        "each package pairs all three questions with all three answers"
    )
    assert(
        db.allPackages.all { pkg -> pkg.answers.all { it.isNotBlank() } },
        "package answers must carry their texts"
    )
    assert(
        db.allPackages.all { it.authorId.isNotBlank() && it.answererId.isNotBlank() },
        "the Joker sees who wrote and who answered, not just the texts"
    )

    // And the answers are the real ones, not placeholders: a detective's own
    // answer text must appear in the package it belongs to.
    val author = "p1"
    val answeredBy = db.allPackages.first { it.authorId == author }.answererId
    assert(db.allAnswers.any { it.answererId == answeredBy && it.text == "Answered by $answeredBy" })
}

/**
 * A player must be able to remember what they wrote.
 *
 * A case runs for an evening across three rounds; by the second round nobody
 * remembers which three questions they wrote, or what they replied to the
 * stranger whose questions they answered — and the answering screen is gone by
 * then. The notebook hands both back from the engine.
 *
 * It must hand back **only their own** words: the answer to their own question
 * went into somebody else's sealed package, and printing it here would hand a
 * detective evidence they never earned.
 */
fun testNotebookHandsBackMyOwnPapers() {
    val engine = DetectiveGameEngine(roomPin = "3131", hostPlayerId = "p1", random = Random(3131), lock = Lock.None)
    val players = (1..6).map { "p$it" }
    players.forEach { engine.joinPlayer(Player(id = it, nickname = "Det $it", avatarId = "detective", isReady = true)) }
    engine.assignJoker("p6")
    engine.startGame("p1")

    val me = "p2"
    players.forEach { pId ->
        engine.submitQuestions(
            pId,
            listOf("$pId asks first?", "$pId asks second?", "$pId asks third?")
        )
    }
    players.forEach { pId ->
        val view = engine.createClientView(pId)
        engine.submitAnswers(pId, view.assignedQuestionsToAnswer.associate { it.id to "$pId replies here" })
    }

    val view = engine.createClientView(me)

    // Their own three questions, in their own words, and nobody else's.
    assertEquals(3, view.myQuestions.size, "a notebook holds the three questions I wrote")
    assertEquals(
        listOf("$me asks first?", "$me asks second?", "$me asks third?"),
        view.myQuestions.map { it.text },
        "the notebook holds my texts, not a neighbour's"
    )

    // The three they answered, each paired with the reply they gave.
    assertEquals(3, view.myAnswers.size, "a notebook holds the three answers I gave")
    assert(
        view.myAnswers.all { it.answerText == "$me replies here" },
        "every reply in my notebook is the one I wrote"
    )
    assert(
        view.myAnswers.none { it.questionText.startsWith("$me ") },
        "answering my own questions is not a thing this game does"
    )

    // The hard rule: no answer to my own questions anywhere in my projection.
    val wire = WireEncoding.encodeView(view)
    val notebook = wire["myQuestions"] as List<*>
    assert(notebook.isNotEmpty(), "the notebook reaches the wire")
    val leaked = WireEncoding.encodeView(view).values
        .filterIsInstance<List<*>>()
        .flatten()
        .filterIsInstance<Map<*, *>>()
        .any { row -> row.values.any { it == "someone else replies here" } }
    assert(!leaked, "an answer to my own question must never travel to me")
}

/**
 * A solved mystery remembers the name the detective guessed.
 *
 * Reported from play: "when they guess right, the name they guessed should appear
 * next to the solved mark". A tick answers *how many*, never *whom* — and a round
 * later the player cannot tell which of the four they already pinned on somebody.
 * The engine keeps their own claim; the solution itself stays in the engine.
 */
fun testSolvedMysteryRemembersTheNameGuessed() {
    val engine = DetectiveGameEngine(roomPin = "4141", hostPlayerId = "p1", random = Random(4141), lock = Lock.None)
    val players = (1..6).map { "p$it" }
    players.forEach { engine.joinPlayer(Player(id = it, nickname = "Nick$it", avatarId = "detective", isReady = true)) }
    engine.assignJoker("p6")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach { pId ->
        val view = engine.createClientView(pId)
        engine.submitAnswers(pId, view.assignedQuestionsToAnswer.associate { it.id to "A $pId" })
    }

    val me = "p1"
    val correct = MysteryValidator().deriveCorrectAnswers(me, engine.packages)
    val named = correct.q1AnswererOfMyQuestions
    val guess = engine.submitGuess(me, ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, named, null)
    assert(guess is GuessValidationResult.Correct, "the derived suspect is the right one")

    val view = engine.createClientView(me)
    assertEquals(
        "Nick$named",
        view.solvedSuspects[ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS.name],
        "the board must be able to print the name I guessed beside the solved mark"
    )

    // Their own claim, not a broadcast: nobody else learns whom I named.
    val other = players.first { it != me && it != "p6" }
    assert(
        engine.createClientView(other).solvedSuspects.isEmpty(),
        "my guess is my own note, not table knowledge"
    )

    // And it is not the solution: a wrong guess is never recorded as a name.
    // A name that is certainly not the answer to the second mystery.
    val q2Correct = correct.q2AuthorOfQuestionsIAnswered
    val wrong = players.first { it != me && it != "p6" && it != q2Correct }
    val rejected = engine.submitGuess(me, ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, wrong, null)
    assert(rejected is GuessValidationResult.Incorrect, "an unrelated name is a mistake")
    assert(
        ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER.name !in engine.createClientView(me).solvedSuspects,
        "a wrong guess does not enter the notebook as a solved name"
    )
}

/**
 * The role is dealt with a document, not with an empty screen.
 *
 * Reported from play: "the Joker doesn't get an official letter on becoming the
 * Joker". The commission must exist from the moment the role does, name the
 * player it is for, carry the Joker's own number, and be invisible to everyone
 * else — including after a restore, because a case is restored mid-investigation
 * and the letter is part of it.
 */
fun testJokerReceivesACommissionLetter() {
    val engine = DetectiveGameEngine(roomPin = "6060", hostPlayerId = "p1", random = Random(6060), lock = Lock.None)
    val players = (1..6).map { "p$it" }
    players.forEach { engine.joinPlayer(Player(id = it, nickname = "Det $it", avatarId = "detective", isReady = true)) }

    assertEquals(null, engine.jokerLetter, "no role, no commission")

    engine.assignJoker("p2")

    val letter = engine.jokerLetter
    assert(letter != null, "assigning the Joker must issue the commission")
    assertEquals("p2", letter!!.recipientId, "the letter is addressed to the Joker")
    assertEquals("Det p2", letter.recipientNickname, "and to their name, not their id")
    assertEquals("6060", letter.roomPin, "the letter names the case it belongs to")
    assertEquals(engine.jokerTarget, letter.jokerTarget, "the Joker's number is on their own letter")
    assert(letter.jokerTarget > 0, "a commission without a goal is not a commission")

    val jokerView = engine.createClientView("p2")
    assert(jokerView.jokerLetter != null, "the Joker must receive their letter")
    assert(engine.createClientView("p1").jokerLetter == null, "nobody else receives the Joker's letter")

    val restored = DetectiveGameEngine(roomPin = "0000", hostPlayerId = "other", lock = Lock.None)
    restored.restoreFromSnapshot(engine.createSnapshot())
    assertEquals(letter, restored.jokerLetter, "the letter is part of the saved case")
    assert(restored.createClientView("p2").jokerLetter != null, "and still reaches the Joker after a restore")
}

/**
 * Chat has one audience rule, whichever host is running.
 *
 * With no network there is no server to filter messages, so this rule is the
 * only thing standing between a private line and the next person holding the
 * phone. It is asserted here, in the canonical engine package, because both
 * hosts use it.
 */
fun testChatLogKeepsPrivateLinesPrivate() {
    val log = ChatLog()
    val public = log.post("c1", "p1", "Sara", "owl", null, "  the clock in the hall is wrong  ", 1L)
    assertEquals("the clock in the hall is wrong", public?.text, "a line is stored trimmed")
    assertEquals(null, log.post("c2", "p1", "Sara", "owl", null, "   ", 2L), "an empty line is refused")
    assertEquals(
        null,
        log.post("c3", "p1", "Sara", "owl", null, "x".repeat(ChatLog.MAX_LENGTH + 1), 3L),
        "an over-long line is refused"
    )
    assertEquals(null, log.post("c4", "p1", "Sara", "owl", "p1", "talking to myself", 4L), "no private line to yourself")

    assert(log.post("c5", "p1", "Sara", "owl", "p3", "meet me by the piano", 5L) != null, "a private line is accepted")

    assertEquals(listOf("c1", "c5"), log.visibleTo("p1").map { it.id }, "the sender keeps their own private line")
    assertEquals(listOf("c1", "c5"), log.visibleTo("p3").map { it.id }, "the recipient reads it")
    assertEquals(listOf("c1"), log.visibleTo("p2").map { it.id }, "a third detective never sees a private line")
    assertEquals(2, log.history.size, "the host still holds both lines")
}

fun testJokerVictoryByEliminationTarget() {
    // For N = 6, jokerTarget = (2*6 + 2)/3 = 4
    val engine = DetectiveGameEngine(roomPin = "8888", hostPlayerId = "p1", random = Random(789), lock = Lock.None)
    val players = (1..6).map { "p$it" }
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p6")
    engine.startGame("p1")
    assertEquals(4, engine.jokerTarget, "Target for N=6 is 4 eliminations")

    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // Eliminate p1, p2, p3
    engine.eliminateDetectiveAtomically("p1", EliminationReason.ORDINARY_MISTAKES)
    engine.eliminateDetectiveAtomically("p2", EliminationReason.ORDINARY_MISTAKES)
    engine.eliminateDetectiveAtomically("p3", EliminationReason.ORDINARY_MISTAKES)
    assertEquals(3, engine.eligibleEliminationCount)
    assertEquals(GamePhase.INVESTIGATION, engine.phase)

    // Eliminate p4 -> reaches target of 4!
    engine.eliminateDetectiveAtomically("p4", EliminationReason.ORDINARY_MISTAKES)
    assertEquals(4, engine.eligibleEliminationCount)

    // Joker wins!
    assertEquals(GamePhase.FINISHED, engine.phase)
    assertEquals(GameWinnerType.JOKER, engine.gameWinnerType)
    assertEquals("p6", engine.winnerPlayerId)
    assertEquals(JokerStatus.WON, engine.jokerStatus)
}

fun testJokerVictoryByRound3Timeout() {
    val engine = DetectiveGameEngine(roomPin = "9999", hostPlayerId = "p1", random = Random(999), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    val validator = MysteryValidator()
    val c1 = validator.deriveCorrectAnswers("p1", engine.packages)
    val c2 = validator.deriveCorrectAnswers("p2", engine.packages)

    // p1 and p2 solve 2 mysteries to qualify for Round 2
    engine.submitGuess("p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, c1.q1AnswererOfMyQuestions, null)
    engine.submitGuess("p1", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, c1.q2AuthorOfQuestionsIAnswered, null)
    engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, c2.q1AnswererOfMyQuestions, null)
    engine.submitGuess("p2", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, c2.q2AuthorOfQuestionsIAnswered, null)

    // Advance to Round 2 (p3 eliminated, but p1 and p2 survive, target 3 eliminations not reached)
    engine.evaluateRoundTimeout()
    assertEquals(GameRound.ROUND_2, engine.currentRound)

    // In Round 2, p1 solves 3rd mystery to qualify for Round 3
    engine.submitGuess("p1", ChallengeType.Q3_WHOSE_QUESTIONS_AM_I_HOLDING, c1.q3AuthorOfPackageIHeld, null)

    // Advance to Round 3 (p2 eliminated, p1 survives with 3/4)
    engine.evaluateRoundTimeout()
    assertEquals(GameRound.ROUND_3, engine.currentRound)

    // Round 3 times out with p1 having only 3/4 (nobody solved 4/4)
    engine.evaluateRoundTimeout()
    assertEquals(GamePhase.FINISHED, engine.phase)
    assertEquals(GameWinnerType.JOKER, engine.gameWinnerType)
    assertEquals("p4", engine.winnerPlayerId)
    assertEquals(JokerStatus.WON, engine.jokerStatus)
    assert(engine.gameEndReason!!.contains("Round 3 timeout"))
}

fun testWillSubmissionAndValidation() {
    val engine = DetectiveGameEngine(roomPin = "3003", hostPlayerId = "p1", random = Random(789), lock = Lock.None)
    val playerIds = listOf("p1", "p2", "p3", "p4")
    playerIds.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")

    playerIds.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    playerIds.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // Eliminate p2
    repeat(3) {
        engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "WRONG_ID", null)
    }
    assertEquals(WillStatus.PENDING, engine.playerWillStatus["p2"], "Eliminated player p2 must have PENDING will")

    // Active player cannot submit a will
    val invalidSubmit = engine.submitWill("p3", WillType.ACCUSATION, "p1", "I accuse p1")
    assert(invalidSubmit.isFailure, "Active player cannot submit a will")

    val accusationResult = engine.submitWill(
        playerId = "p2",
        willType = WillType.ACCUSATION,
        targetPlayerId = "p1",
        payloadText = "I suspect p1 is acting suspicious!"
    )
    assert(accusationResult.isSuccess, "Valid final accusation must succeed")
    val willRecord = accusationResult.getOrThrow()
    assertEquals(WillType.ACCUSATION, willRecord.willType)
    assertEquals("p1", willRecord.targetPlayerId)
    assertEquals(WillStatus.SUBMITTED, engine.playerWillStatus["p2"])
    assertEquals(1, engine.publishedWills.size)

    // Cannot submit will twice
    val secondSubmit = engine.submitWill("p2", WillType.REVELATION, null, "Double will")
    assert(secondSubmit.isFailure, "Cannot submit will twice")
}

fun testSnapshotAndRestoreWithNewRules() {
    val engine1 = DetectiveGameEngine(roomPin = "9999", hostPlayerId = "p1", random = Random(456), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine1.joinPlayer(Player(id = it, nickname = it, avatarId = "owl", isReady = true)) }
    engine1.assignJoker("p4")
    engine1.startGame("p1")
    players.forEach { engine1.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine1.createClientView(it)
        engine1.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // Eliminate p2 and make accusation
    repeat(3) {
        engine1.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "WRONG_ID", null)
    }
    engine1.submitJokerIdentification("p1", "p4")

    val snapshot = engine1.createSnapshot()
    assertEquals(4, snapshot.originalPlayerCount)
    assertEquals(GameRound.ROUND_1, snapshot.currentRound)
    // One revelation: p2's own package when the third wrong guess threw them out.
    // p1's correct accusation is not a wave — half of a four-seat table is two,
    // and the one-shot wave has not fired (see testCollectivePenaltyIsServedOnce).
    assertEquals(1, snapshot.publiclyRevealedPackages.size)
    assert(snapshot.correctJokerIdentifiers.contains("p1"))
    assert(!snapshot.collectivePenaltyServed, "arming state travels with the case")
    assert(!snapshot.playerProgress.getValue("p1").isEliminated, "p1 is still in the case")

    // Restore into fresh engine
    val engine2 = DetectiveGameEngine(roomPin = "0000", hostPlayerId = "other", lock = Lock.None)
    engine2.restoreFromSnapshot(snapshot)

    assertEquals(GamePhase.INVESTIGATION, engine2.phase)
    assertEquals(4, engine2.originalPlayerCount)
    assertEquals(GameRound.ROUND_1, engine2.currentRound)
    assertEquals(1, engine2.publiclyRevealedPackages.size)
    assert(engine2.correctJokerIdentifiers.contains("p1"))
    assert(!engine2.collectivePenaltyServed, "the wave is still armed after a restore")
    assert(!engine2.playerProgress["p1"]!!.isEliminated, "p1 stays in the case")
    assertEquals("p4", engine2.jokerPlayerId)
}

fun testDataPrivacySanitization() {
    val engine = DetectiveGameEngine(roomPin = "7777", hostPlayerId = "p1", random = Random(789), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "robot", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // Active detective view. The *stake* is public (how many eliminations he
    // needs, how many have happened, whether the one-shot wave is armed); the
    // Joker's identity material is not.
    val dView = engine.createClientView("p1")
    assertEquals(3, dView.jokerTarget, "every detective sees the Joker's number")
    assertEquals(0, dView.eligibleEliminationCount, "and how many eliminations have happened")
    assert(!dView.collectivePenaltyServed, "and whether the half-wave is still armed")
    assert(!dView.isJoker, "without being told who the Joker is")
    assert(dView.jokerReveal == null, "jokerReveal must be null before game end")
    assert(dView.jokerCompleteDatabase == null, "Detective must not receive Joker database")
    assert(dView.jokerLetter == null, "Detective must not receive the Joker's commission")
    assert(dView.receivedPackages.size == 1, "Detective only receives 1 package")

    // Joker view:
    val jView = engine.createClientView("p4")
    assert(jView.isJoker)
    assertEquals(3, jView.jokerTarget)
    assert(jView.jokerCompleteDatabase != null)
}

fun testSnapshotAndRestoreInAnsweringPhaseWithRawAssignments() {
    val engine = DetectiveGameEngine(roomPin = "1122", hostPlayerId = "p1", random = Random(42), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.startGame("p1")

    // Submit questions to enter ANSWERING phase
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    assertEquals(GamePhase.ANSWERING, engine.phase)

    // Capture snapshot during ANSWERING phase (cachedRawAssignments must be preserved)
    val snapshot = engine.createSnapshot()
    assert(snapshot.cachedRawAssignments != null, "cachedRawAssignments must not be null in ANSWERING snapshot")
    assertEquals(4, snapshot.cachedRawAssignments!!.size)

    // Restore into fresh engine
    val restoredEngine = DetectiveGameEngine(roomPin = "0000", hostPlayerId = "other", lock = Lock.None)
    restoredEngine.restoreFromSnapshot(snapshot)
    assertEquals(GamePhase.ANSWERING, restoredEngine.phase)

    // Submit all answers on restored engine
    players.forEach {
        val view = restoredEngine.createClientView(it)
        val ansMap = view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans for ${q.id}" }
        val res = restoredEngine.submitAnswers(it, ansMap)
        assert(res.isSuccess, "submitAnswers should succeed on restored engine: ${res.exceptionOrNull()?.message}")
    }

    // Must cleanly assemble packages and transition to INVESTIGATION
    assertEquals(GamePhase.INVESTIGATION, restoredEngine.phase)
    assertEquals(4, restoredEngine.packages.size)
    players.forEach {
        val view = restoredEngine.createClientView(it)
        assertEquals(1, view.receivedPackages.size)
    }
}

fun testStaleRoundTimeoutRejectionAndMonotonicClock() {
    val engine = DetectiveGameEngine(roomPin = "3344", hostPlayerId = "p1", random = Random(99), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    assertEquals(GameRound.ROUND_1, engine.currentRound)

    // Detectives qualify early in Round 1 (each solves 2 mysteries)
    val correctP1 = MysteryValidator().deriveCorrectAnswers("p1", engine.packages)
    val correctP2 = MysteryValidator().deriveCorrectAnswers("p2", engine.packages)
    val correctP3 = MysteryValidator().deriveCorrectAnswers("p3", engine.packages)

    engine.submitGuess("p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, correctP1.q1AnswererOfMyQuestions, null)
    engine.submitGuess("p1", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, correctP1.q2AuthorOfQuestionsIAnswered, null)
    engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, correctP2.q1AnswererOfMyQuestions, null)
    engine.submitGuess("p2", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, correctP2.q2AuthorOfQuestionsIAnswered, null)
    engine.submitGuess("p3", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, correctP3.q1AnswererOfMyQuestions, null)
    engine.submitGuess("p3", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, correctP3.q2AuthorOfQuestionsIAnswered, null)

    // Verify early advancement to Round 2
    assertEquals(GameRound.ROUND_2, engine.currentRound)

    // A stale timeout event from Round 1 arrives now:
    val staleResult = engine.evaluateRoundTimeout(GameRound.ROUND_1)
    assert(staleResult.isEmpty(), "Stale Round 1 timeout must be rejected when in Round 2")
    assertEquals(GameRound.ROUND_2, engine.currentRound, "Round must remain Round 2")
    assert(!engine.players["p1"]!!.isEliminated, "p1 must not be eliminated by stale timeout")
    assert(!engine.players["p2"]!!.isEliminated, "p2 must not be eliminated by stale timeout")
    assert(!engine.players["p3"]!!.isEliminated, "p3 must not be eliminated by stale timeout")

    // Verify monotonic clock check
    assert(!engine.isRoundTimedOut(Clock.System.now().toEpochMilliseconds() - 10000), "Round just started, should not be timed out")
    val deadline = engine.roundState!!.deadlineEpochMillis
    assert(engine.isRoundTimedOut(deadline + 5000), "Should report timed out after deadline")
}

fun testWillRejectionAfterMatchFinished() {
    val engine = DetectiveGameEngine(roomPin = "5566", hostPlayerId = "p1", random = Random(77), lock = Lock.None)
    val players = listOf("p1", "p2", "p3", "p4")
    players.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")
    engine.startGame("p1")
    players.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    players.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // p3 is eliminated with 3 mistakes -> Will status becomes PENDING
    repeat(3) {
        engine.submitGuess("p3", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "WRONG_GUESS", null)
    }
    assert(engine.players["p3"]!!.isEliminated, "p3 must be eliminated")
    assertEquals(WillStatus.PENDING, engine.playerWillStatus["p3"])

    // p1 now solves all 4 mysteries immediately -> Game finishes with detective victory!
    val correctP1 = MysteryValidator().deriveCorrectAnswers("p1", engine.packages)
    engine.submitGuess("p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, correctP1.q1AnswererOfMyQuestions, null)
    engine.submitGuess("p1", ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER, correctP1.q2AuthorOfQuestionsIAnswered, null)
    engine.submitGuess("p1", ChallengeType.Q3_WHOSE_QUESTIONS_AM_I_HOLDING, correctP1.q3AuthorOfPackageIHeld, null)
    engine.submitGuess("p1", ChallengeType.Q4_WHOSE_ANSWERS_AM_I_HOLDING, correctP1.q4AnswererOfPackageIHeld, null)

    assertEquals(GamePhase.FINISHED, engine.phase)
    assertEquals(GameWinnerType.REGULAR, engine.gameWinnerType)

    // p3 attempts to submit will AFTER match has ended:
    val willRes = engine.submitWill(
        playerId = "p3",
        willType = WillType.ACCUSATION,
        targetPlayerId = "p4",
        payloadText = "I accuse p4 after game end"
    )
    assert(willRes.isFailure, "Will submission after match finish must be rejected")
    assert(willRes.exceptionOrNull()?.message?.contains("ended") == true)

    // Answering will question after match finish must also be rejected
    val ansRes = engine.answerWillQuestion("p4", "will_id", "answer")
    assert(ansRes.isFailure, "Will answer after match finish must be rejected")
}

fun testDeterministicMatchSimulatorAcrossAllPlayerCounts() {
    val supportedPlayerCounts = listOf(4, 6, 8, 10, 12, 14, 16, 18, 20)
    var matchCount = 0
    var detectiveWins = 0
    var jokerWins = 0

    for (n in supportedPlayerCounts) {
        // Run 50 complete simulated matches per player count (450 matches)
        repeat(50) { matchIdx ->
            val seed = n * 1000 + matchIdx + 42
            val rand = Random(seed)
            val playerIds = (1..n).map { "p$it" }
            val hostId = "p1"
            val engine = DetectiveGameEngine(roomPin = "SIM-$n-$matchIdx", hostPlayerId = hostId, random = rand, lock = Lock.None)

            playerIds.forEach { engine.joinPlayer(Player(id = it, nickname = "Det_$it", avatarId = "avatar_$it", isReady = true)) }
            val jokerId = playerIds.random(rand)
            engine.assignJoker(jokerId)
            engine.startGame(hostId)

            playerIds.forEach {
                engine.submitQuestions(it, listOf("Q1 by $it?", "Q2 by $it?", "Q3 by $it?"))
            }

            playerIds.forEach {
                val view = engine.createClientView(it)
                val ans = view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans by $it" }
                engine.submitAnswers(it, ans)
            }

            assertEquals(GamePhase.INVESTIGATION, engine.phase)

            val validator = MysteryValidator()
            var step = 0
            while (engine.phase == GamePhase.INVESTIGATION && step < 150) {
                step++
                val activeDetectives = engine.players.values.filter { it.role == PlayerRole.DETECTIVE && !it.isEliminated }
                if (activeDetectives.isEmpty()) break

                val actor = activeDetectives.random(rand)
                val roll = rand.nextInt(100)

                when {
                    roll < 45 -> {
                        // Mystery deduction
                        val prog = engine.playerProgress[actor.id]!!
                        val unsolved = ChallengeType.entries.filter { !prog.solvedChallenges.contains(it) }
                        if (unsolved.isNotEmpty()) {
                            val challenge = unsolved.random(rand)
                            val correctAnswers = validator.deriveCorrectAnswers(actor.id, engine.packages)
                            val answer = when (challenge) {
                                ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS -> correctAnswers.q1AnswererOfMyQuestions
                                ChallengeType.Q2_WHOSE_QUESTIONS_DID_I_ANSWER -> correctAnswers.q2AuthorOfQuestionsIAnswered
                                ChallengeType.Q3_WHOSE_QUESTIONS_AM_I_HOLDING -> correctAnswers.q3AuthorOfPackageIHeld
                                ChallengeType.Q4_WHOSE_ANSWERS_AM_I_HOLDING -> correctAnswers.q4AnswererOfPackageIHeld
                            }
                            // 40% correct, 60% wrong
                            val guessSuspect = if (rand.nextInt(100) < 40) answer else "WRONG_SUSPECT_${rand.nextInt(100)}"
                            engine.submitGuess(actor.id, challenge, guessSuspect, null)
                        }
                    }
                    roll < 65 -> {
                        // Secret Joker Accusation
                        val prog = engine.playerProgress[actor.id]!!
                        if (!prog.hasCorrectlyIdentifiedJoker && prog.jokerIdentificationFailures < 2) {
                            // 35% correct, 65% wrong
                            val accused = if (rand.nextInt(100) < 35) jokerId else playerIds.filter { it != actor.id && it != jokerId }.random(rand)
                            engine.submitJokerIdentification(actor.id, accused)
                        }
                    }
                    roll < 80 -> {
                        // Check early advancement
                        engine.checkEarlyRoundAdvancement()
                    }
                    roll < 90 -> {
                        // Pending will submission
                        val pendingPlayer = engine.playerWillStatus.entries.find { it.value == WillStatus.PENDING }?.key
                        if (pendingPlayer != null) {
                            engine.submitWill(
                                playerId = pendingPlayer,
                                willType = WillType.REVELATION,
                                payloadText = "Simulated clue testament from $pendingPlayer"
                            )
                        }
                    }
                    else -> {
                        // Evaluate timeout for current round
                        engine.evaluateRoundTimeout(engine.currentRound)
                    }
                }

                // INVARIANT CHECK AT EVERY STEP:
                assert(!engine.players[jokerId]!!.isEliminated, "CRITICAL: Joker must never be eliminated (seed=$seed, step=$step)")
                assertEquals(jokerId, engine.jokerPlayerId)
            }

            // If match did not finish naturally, force round timeout to conclusion
            while (engine.phase == GamePhase.INVESTIGATION) {
                engine.evaluateRoundTimeout(engine.currentRound)
            }

            assertEquals(GamePhase.FINISHED, engine.phase, "Match must reach FINISHED (seed=$seed)")
            assert(engine.gameWinnerType != GameWinnerType.NONE, "Match must have a resolved winner (seed=$seed)")

            if (engine.gameWinnerType == GameWinnerType.REGULAR) {
                detectiveWins++
                val winnerProg = engine.playerProgress[engine.winnerPlayerId]!!
                assert(winnerProg.isComplete, "Winning detective must have completed all 4 mysteries")
            } else {
                jokerWins++
                assertEquals(jokerId, engine.winnerPlayerId, "Joker must be the winner when JOKER won")
                assert(
                    engine.eligibleEliminationCount >= engine.jokerTarget ||
                            engine.gameEndReason?.contains("timeout") == true ||
                            engine.gameEndReason?.contains("All detectives") == true,
                    "Joker victory must satisfy target or timeout or all eliminated (reason=${engine.gameEndReason})"
                )
            }
            matchCount++
        }
    }

    // Additional 50 adversarial stress matches with aggressive accusations & timeouts
    repeat(50) { stressIdx ->
        val seed = 9999000 + stressIdx
        val rand = Random(seed)
        val n = listOf(4, 6, 8, 12, 16, 20).random(rand)
        val playerIds = (1..n).map { "p$it" }
        val hostId = "p1"
        val engine = DetectiveGameEngine(roomPin = "STRESS-$stressIdx", hostPlayerId = hostId, random = rand, lock = Lock.None)

        playerIds.forEach { engine.joinPlayer(Player(id = it, nickname = "Det_$it", avatarId = "detective", isReady = true)) }
        val jokerId = playerIds.random(rand)
        engine.assignJoker(jokerId)
        engine.startGame(hostId)

        playerIds.forEach { engine.submitQuestions(it, listOf("Q1?", "Q2?", "Q3?")) }
        playerIds.forEach {
            val view = engine.createClientView(it)
            engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
        }

        // Stress: every detective aggressively accuses Joker to test collective penalty
        val activeDet = playerIds.filter { it != jokerId }
        for (det in activeDet) {
            if (engine.phase != GamePhase.INVESTIGATION) break
            engine.submitJokerIdentification(det, jokerId)
        }

        // Check collective penalty invariant:
        val threshold = engine.collectiveEliminationThreshold
        if (engine.correctJokerIdentifiers.size >= threshold) {
            // All correct accusers must be eliminated
            for (id in engine.correctJokerIdentifiers) {
                assert(engine.players[id]!!.isEliminated, "Accuser $id must be eliminated under collective penalty")
            }
        }

        assert(!engine.players[jokerId]!!.isEliminated, "Joker must never be eliminated in stress test")
        matchCount++
    }

    assertEquals(500, matchCount, "Total simulated matches must be exactly 500")
    println("  [Simulation Summary: Total Matches: $matchCount | Detective Wins: $detectiveWins | Joker Wins: $jokerWins]")
}

/**
 * The guess economy, table by table.
 *
 * A detective tolerates the table's share (ceil N/4) *plus one free mistake*, so at
 * four seats two wrong guesses are survivable and the third ends the case. The
 * threshold — the guess that kills — is one past that. Both numbers are asserted
 * here, from the rule functions and from the engine's own state, because a rule that
 * is right in `ValidationRules` and wrong in the engine is the bug that matters.
 */
fun testV2ProportionalWrongGuessAllowanceAcrossAllPlayerCounts() {
    val table = listOf(
        4 to 1,
        6 to 2,
        8 to 2,
        10 to 3,
        12 to 3,
        14 to 4,
        16 to 4,
        18 to 5,
        20 to 5
    )

    for ((n, expectedG) in table) {
        // 1. Verify formula output
        val calculatedG = ValidationRules.calculateBaseAllowedWrongGuesses(n, com.detectivegenius.gameengine.rules.RuleSetVersion.V2_PROPORTIONAL)
        assertEquals(expectedG, calculatedG, "Base allowed wrong guesses G for N=$n must be $expectedG")
        val expectedAllowance = expectedG + ValidationRules.FREE_ALLOWANCE
        assertEquals(
            expectedAllowance,
            ValidationRules.calculateInitialAllowance(n, com.detectivegenius.gameengine.rules.RuleSetVersion.V2_PROPORTIONAL),
            "Tolerated mistakes for N=$n must be G + free allowance = $expectedAllowance"
        )
        assertEquals(
            expectedAllowance + ValidationRules.JOKER_REWARD,
            ValidationRules.calculateMaximumAllowance(n, com.detectivegenius.gameengine.rules.RuleSetVersion.V2_PROPORTIONAL),
            "Ceiling for N=$n must be the allowance plus the flat Joker reward"
        )
        val expectedThreshold = expectedAllowance + 1
        val calculatedThreshold = ValidationRules.calculateEliminationMistakeThreshold(n, com.detectivegenius.gameengine.rules.RuleSetVersion.V2_PROPORTIONAL)
        assertEquals(expectedThreshold, calculatedThreshold, "Elimination threshold for N=$n must be $expectedThreshold")

        // 2. Verify state engine execution
        val engine = DetectiveGameEngine(
            roomPin = "V2-$n",
            hostPlayerId = "p1",
            ruleSetVersion = com.detectivegenius.gameengine.rules.RuleSetVersion.V2_PROPORTIONAL,
            random = Random(12345 + n)
        , lock = Lock.None
        )

        val playerIds = (1..n).map { "p$it" }
        playerIds.forEach { engine.joinPlayer(Player(id = it, nickname = "Det_$it", avatarId = "detective", isReady = true)) }

        val jokerId = "p$n"
        engine.assignJoker(jokerId)
        val startRes = engine.startGame("p1")
        assert(startRes.isSuccess, "Game should start: ${startRes.exceptionOrNull()?.message}")

        // Check initialized allowance: tolerated mistakes, not the fatal one.
        playerIds.forEach { pId ->
            val prog = engine.playerProgress[pId]!!
            assertEquals(expectedAllowance, prog.ordinaryMistakeAllowance, "Initial allowance for $pId in N=$n must be $expectedAllowance")
            assertEquals(expectedAllowance, prog.remainingMistakes, "A fresh seat has its whole allowance in N=$n")
            assert(!prog.jokerRewardGranted, "No reward before the Joker is named")
        }

        // Complete question crafting and answering
        playerIds.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
        playerIds.forEach {
            val view = engine.createClientView(it)
            engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
        }

        assertEquals(GamePhase.INVESTIGATION, engine.phase)

        // Test boundary guesses on p1
        val testPlayerId = "p1"
        assert(testPlayerId != jokerId)

        // Submit exactly the tolerated allowance of wrong guesses.
        repeat(expectedAllowance) { mistakeIdx ->
            val res = engine.submitGuess(testPlayerId, ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "WRONG_$mistakeIdx", null)
            assert(res is GuessValidationResult.Incorrect, "Must be Incorrect")
            val inc = res as GuessValidationResult.Incorrect
            assertEquals(mistakeIdx + 1, inc.currentMistakes)
            assert(!inc.isEliminated, "Player must NOT be eliminated at mistake ${mistakeIdx + 1} (tolerated = $expectedAllowance)")
            assert(!engine.players[testPlayerId]!!.isEliminated)
            assertEquals(
                expectedAllowance - (mistakeIdx + 1),
                engine.playerProgress[testPlayerId]!!.remainingMistakes,
                "Remaining mistakes must count down in N=$n"
            )
        }

        // Boundary state: everything spent, still seated, and told so.
        assertEquals(expectedAllowance, engine.playerProgress[testPlayerId]!!.ordinaryMistakesUsed)
        assert(!engine.players[testPlayerId]!!.isEliminated, "Player must still be active at the last tolerated mistake ($expectedAllowance)")
        assert(engine.playerProgress[testPlayerId]!!.isOnLastChance, "A spent allowance is last chance, not elimination")
        assertEquals(0, engine.createClientView(testPlayerId).remainingMistakes, "The projection must show nothing left")
        assertEquals(expectedAllowance, engine.createClientView(testPlayerId).maximumMistakeAllowance, "…out of what was dealt")

        // The (G + 2)-th wrong guess must trigger elimination
        val fatalRes = engine.submitGuess(testPlayerId, ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "WRONG_FATAL", null)
        assert(fatalRes is GuessValidationResult.Incorrect)
        val fatalInc = fatalRes as GuessValidationResult.Incorrect
        assertEquals(expectedThreshold, fatalInc.currentMistakes)
        assert(fatalInc.isEliminated, "Player MUST be eliminated on the $(expectedAllowance + 1)-th mistake for N=$n")
        assert(engine.players[testPlayerId]!!.isEliminated, "Player entity must be eliminated")
        assertEquals(EliminationReason.ORDINARY_MISTAKES, engine.playerProgress[testPlayerId]!!.eliminationReason)
        assert(engine.publiclyRevealedPackages.any { it.eliminatedPlayerId == testPlayerId }, "Eliminated player package must be revealed")
    }
}

/**
 * The Golden Envelope is +1, flat, once — at every table size.
 *
 * The engine used to scale it (1 at four seats, 2 in the middle, 3 at the top)
 * even though the canonical rules and OPEN_RULE_DECISIONS ORD-01 always described
 * a flat +1. This walks the whole table range so a reintroduced tier fails here
 * rather than in a balance report.
 */
fun testGuessEconomyFlatJokerRewardAcrossAllPlayerCounts() {
    for (n in listOf(4, 6, 8, 10, 12, 14, 16, 18, 20)) {
        val engine = DetectiveGameEngine(
            roomPin = "ECON-$n",
            hostPlayerId = "p1",
            random = Random(900 + n),
            lock = Lock.None
        )
        val ids = (1..n).map { "p$it" }
        ids.forEach { engine.joinPlayer(Player(id = it, nickname = "D_$it", avatarId = "detective", isReady = true)) }
        engine.assignJoker("p$n")
        assert(engine.startGame("p1").isSuccess)
        ids.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
        ids.forEach {
            val view = engine.createClientView(it)
            engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
        }
        assertEquals(GamePhase.INVESTIGATION, engine.phase, "Setup must reach investigation at N=$n")

        // Two accusers are only safe when the collective wave needs more than two.
        val accusers = if (engine.collectiveEliminationThreshold > 2) listOf("p1", "p2") else listOf("p1")
        for (pId in accusers) {
            val res = engine.submitJokerIdentification(pId, "p$n")
            assert(res is JokerIdentificationResult.Correct, "Correct identification must be Correct at N=$n")
            assertEquals(
                ValidationRules.JOKER_REWARD,
                (res as JokerIdentificationResult.Correct).bonusMistakesAwarded,
                "The reward must be flat +${ValidationRules.JOKER_REWARD} at N=$n, never tiered"
            )
            val prog = engine.playerProgress[pId]!!
            assertEquals(1, prog.bonusMistakeAllowance, "One envelope, not a stack, at N=$n")
            assert(prog.jokerRewardGranted, "The reward-once guard must be set at N=$n")
            assertEquals(
                ValidationRules.calculateInitialAllowance(n) + ValidationRules.JOKER_REWARD,
                prog.totalMistakeAllowance,
                "Tolerated total must be the deal plus the reward at N=$n"
            )
            val view = engine.createClientView(pId)
            assertEquals(prog.remainingMistakes, view.remainingMistakes, "The projection must not invent a number")
            assertEquals(prog.totalMistakeAllowance, view.maximumMistakeAllowance, "…nor a denominator")
            assert(view.jokerRewardGranted, "The seat may see that the envelope paid")
        }
    }
}

/**
 * The forfeiture path, and the fact that it cannot be reached after a success.
 *
 * The old engine "forfeited" the reward by zeroing `bonusMistakeAllowance`, which the
 * player could not tell apart from never having earned it. It is recorded now
 * (`forfeitedAllowance`) — but writing this test exposed something worth reporting: a
 * detective who names the Joker correctly is refused every later accusation
 * (`hasCorrectlyIdentifiedJoker`), and the reward is only ever granted on that same
 * correct identification. So the forfeiture branch can only fire with a forfeit of
 * zero. The penalty is vestigial unless the owner decides that a correct identifier
 * may keep accusing (see docs/gameplay/OPEN_RULE_DECISIONS.md ORD-11). Asserted as it
 * is rather than redesigned here.
 */
fun testGuessEconomyForfeitureIsRecordedAndNeedsARewardToBite() {
    val engine = DetectiveGameEngine(roomPin = "FORF", hostPlayerId = "p1", random = Random(4242), lock = Lock.None)
    val ids = listOf("p1", "p2", "p3", "p4")
    ids.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")
    assert(engine.startGame("p1").isSuccess)
    ids.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    ids.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    // 1. A detective with nothing earned: the accusation costs the first failure and
    //    nothing else. The ordinary allowance is untouched, as the rules require.
    val wrong = engine.submitJokerIdentification("p2", "p1")
    assert(wrong is JokerIdentificationResult.IncorrectFirst, "First wrong accusation is a first failure")
    assertEquals(0, (wrong as JokerIdentificationResult.IncorrectFirst).bonusForfeited, "Nothing to forfeit, nothing taken")
    val p2 = engine.playerProgress["p2"]!!
    assert(!p2.isEliminated, "One wrong accusation never eliminates")
    assertEquals(0, p2.forfeitedAllowance, "…and records no forfeiture")
    assertEquals(2, p2.totalMistakeAllowance, "The ordinary allowance is never touched")
    assertEquals(2, p2.ordinaryMistakeAllowance, "…still the four-seat allowance")

    // 2. Earning the envelope, then trying to accuse again: refused, ledger frozen.
    val earned = engine.submitJokerIdentification("p1", "p4")
    assert(earned is JokerIdentificationResult.Correct, "Naming the Joker is correct")
    assertEquals(1, engine.playerProgress["p1"]!!.bonusMistakeAllowance, "One flat reward")
    assertEquals(3, engine.playerProgress["p1"]!!.totalMistakeAllowance, "2 tolerated + 1 reward")
    val beforeRepeat = engine.playerProgress["p1"]!!
    val repeat = engine.submitJokerIdentification("p1", "p2")
    assert(repeat is JokerIdentificationResult.InvalidSubmission, "A correct identifier may not accuse again")
    assertEquals(beforeRepeat, engine.playerProgress["p1"], "…and keeps the reward")

    // 3. Two wrong accusations are survived, the third guess past the allowance kills.
    repeat(2) { i ->
        val res = engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "WRONG_$i", null)
        assert(res is GuessValidationResult.Incorrect)
        assert(!(res as GuessValidationResult.Incorrect).isEliminated, "Tolerated mistake ${i + 1} must not kill")
    }
    assert(engine.playerProgress["p2"]!!.isOnLastChance, "Two spent of two is last chance")
    val fatal = engine.submitGuess("p2", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "WRONG_FATAL", null)
    assert(fatal is GuessValidationResult.Incorrect)
    assert((fatal as GuessValidationResult.Incorrect).isEliminated, "The third mistake is fatal")
    assertEquals(EliminationReason.ORDINARY_MISTAKES, engine.playerProgress["p2"]!!.eliminationReason)
}

/**
 * A rejected submission costs nothing.
 *
 * Retries, blanks, wrong-phase packets, an eliminated seat and a re-solve of an
 * already solved mystery must all leave the ledger byte-identical — otherwise a
 * flaky network becomes a game rule.
 */
fun testGuessEconomyRejectionsCostNothing() {
    val engine = DetectiveGameEngine(roomPin = "FREE", hostPlayerId = "p1", random = Random(777), lock = Lock.None)
    val ids = listOf("p1", "p2", "p3", "p4")
    ids.forEach { engine.joinPlayer(Player(id = it, nickname = it, avatarId = "detective", isReady = true)) }
    engine.assignJoker("p4")

    // Before the case opens: wrong phase.
    val early = engine.submitGuess("p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "p2", null)
    assert(early is GuessValidationResult.InvalidSubmission, "A guess in the lobby is invalid")

    assert(engine.startGame("p1").isSuccess)
    ids.forEach { engine.submitQuestions(it, listOf("Q1 $it?", "Q2 $it?", "Q3 $it?")) }
    ids.forEach {
        val view = engine.createClientView(it)
        engine.submitAnswers(it, view.assignedQuestionsToAnswer.associate { q -> q.id to "Ans" })
    }

    val before = engine.playerProgress["p1"]!!
    val blank = engine.submitGuess("p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "  ", null)
    assert(blank is GuessValidationResult.InvalidSubmission, "A blank suspect is invalid")
    val ghost = engine.submitGuess("nobody", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "p2", null)
    assert(ghost is GuessValidationResult.InvalidSubmission, "An unknown seat is invalid")
    val jokerGuess = engine.submitGuess("p4", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "p2", null)
    assert(jokerGuess is GuessValidationResult.InvalidSubmission, "The Joker does not solve mysteries")
    assertEquals(before, engine.playerProgress["p1"], "Rejections must not move the ledger")

    // A correct guess, then the same mystery again: solved, not charged twice.
    val truth = MysteryValidator().deriveCorrectAnswers("p1", engine.packages)
    val solved = engine.submitGuess(
        "p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, truth.q1AnswererOfMyQuestions, null
    )
    assert(solved is GuessValidationResult.Correct, "The derived answer must be accepted")
    val afterSolve = engine.playerProgress["p1"]!!
    assertEquals(0, afterSolve.ordinaryMistakesUsed, "A correct guess costs nothing")
    val again = engine.submitGuess(
        "p1", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, truth.q1AnswererOfMyQuestions, null
    )
    assert(again is GuessValidationResult.AlreadySolved, "A re-solve is refused")
    assertEquals(afterSolve, engine.playerProgress["p1"], "…and costs nothing")

    // An eliminated seat cannot guess, and trying does not touch its record.
    engine.submitJokerIdentification("p3", "p1")
    engine.submitJokerIdentification("p3", "p2")
    val eliminated = engine.playerProgress["p3"]!!
    assert(eliminated.isEliminated, "Two wrong Joker IDs eliminate")
    val dead = engine.submitGuess("p3", ChallengeType.Q1_WHO_ANSWERED_MY_QUESTIONS, "p1", null)
    assert(dead is GuessValidationResult.PlayerEliminated, "An eliminated seat is refused")
    assertEquals(eliminated, engine.playerProgress["p3"], "…and its record is frozen")
}
