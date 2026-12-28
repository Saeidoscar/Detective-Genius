package com.detectivegenius.gameengine.state

import com.detectivegenius.core.model.*
import com.detectivegenius.core.protocol.*
import com.detectivegenius.gameengine.assignment.AssignmentSolver
import com.detectivegenius.gameengine.assignment.RawAssignment
import com.detectivegenius.gameengine.rules.MysteryValidator
import com.detectivegenius.gameengine.rules.ValidationRules
import kotlin.random.Random
import com.detectivegenius.platform.Lock
import com.detectivegenius.platform.locked
import kotlin.math.ceil
import kotlin.time.TimeMark
import kotlin.time.TimeSource
import kotlin.time.Clock

data class GameSessionSnapshot(
    val phase: GamePhase,
    val roomPin: String,
    val hostPlayerId: String,
    val originalPlayerCount: Int = 0,
    val currentRound: GameRound = GameRound.ROUND_1,
    val roundState: RoundState? = null,
    val players: List<Player>,
    val questions: List<Question>,
    val answers: List<Answer>,
    val packages: List<QuestionPackage>,
    val publiclyRevealedPackages: List<PublicRevealedPackage> = emptyList(),
    val playerProgress: Map<String, PlayerProgress>,
    val assignedAnswererToAuthor: Map<String, String>, // answererId -> authorId
    val winnerPlayerId: String?,
    val jokerPlayerId: String? = null,
    val jokerTarget: Int = 0,
    val eligibleEliminationCount: Int = 0,
    val jokerStatus: JokerStatus = JokerStatus.ACTIVE,
    val gameWinnerType: GameWinnerType = GameWinnerType.NONE,
    val gameEndReason: String? = null,
    val correctJokerIdentifiers: Set<String> = emptySet(),
    /** Detectives who have already served the collective accusation penalty. */
    val penalisedJokerIdentifiers: Set<String> = emptySet(),
    /** True once the collective accusation wave has fired. It fires once per case. */
    val collectivePenaltyServed: Boolean = false,
    val playerWillStatus: Map<String, WillStatus> = emptyMap(),
    val publishedWills: List<WillRecord> = emptyList(),
    val countedEliminations: Set<String> = emptySet(),
    val jokerCompleteDatabase: JokerCompleteDatabase? = null,
    /** The commission handed to the Joker when the role was dealt. */
    val jokerLetter: JokerLetter? = null,
    val cachedRawAssignments: List<RawAssignment>? = null
)

class DetectiveGameEngine(
    var roomPin: String,
    var hostPlayerId: String,
    /**
     * Which allowance rule this case is dealt under.
     *
     * It defaulted to `V1_CLASSIC` and nothing ever passed the other value — the JS
     * bridge, the LAN host and the online server all construct the engine without
     * this argument. So every match shipped the V1 rule: a flat two tolerated
     * mistakes at every table size, the "fixed three guesses" the gameplay upgrade
     * complains about, while `testV2ProportionalWrongGuessAllowanceAcrossAllPlayerCounts`
     * proved the proportional formula on a path no player ever took. V2 is the
     * default now, and V1 survives only as an explicit opt-in.
     */
    val ruleSetVersion: com.detectivegenius.gameengine.rules.RuleSetVersion = com.detectivegenius.gameengine.rules.RuleSetVersion.V2_PROPORTIONAL,
    private val random: Random = Random.Default,
    private val assignmentSolver: AssignmentSolver = AssignmentSolver(),
    private val mysteryValidator: MysteryValidator = MysteryValidator(),
    private val lock: Lock
) {

    var phase: GamePhase = GamePhase.LOBBY
        private set

    var originalPlayerCount: Int = 0
        private set

    var currentRound: GameRound = GameRound.ROUND_1
        private set

    var roundState: RoundState? = null
        private set

    private val _players = mutableMapOf<String, Player>()
    val players: Map<String, Player> get() = lock.locked { _players.toMap() }

    private val _questions = mutableListOf<Question>()
    val questions: List<Question> get() = lock.locked { _questions.toList() }

    private val _answers = mutableListOf<Answer>()
    val answers: List<Answer> get() = lock.locked { _answers.toList() }

    private val _packages = mutableListOf<QuestionPackage>()
    val packages: List<QuestionPackage> get() = lock.locked { _packages.toList() }

    private val _publiclyRevealedPackages = mutableListOf<PublicRevealedPackage>()
    val publiclyRevealedPackages: List<PublicRevealedPackage> get() = lock.locked { _publiclyRevealedPackages.toList() }

    private val _playerProgress = mutableMapOf<String, PlayerProgress>()
    val playerProgress: Map<String, PlayerProgress> get() = lock.locked { _playerProgress.toMap() }

    // Map of answererId -> authorId whose questions this answerer must answer
    private val _assignedAnswererToAuthor = mutableMapOf<String, String>()

    var winnerPlayerId: String? = null
        private set

    // --- JOKER STATE ---
    var jokerPlayerId: String? = null
        private set
    var jokerTarget: Int = 0
        private set
    var eligibleEliminationCount: Int = 0
        private set
    var jokerStatus: JokerStatus = JokerStatus.ACTIVE
        private set
    var gameWinnerType: GameWinnerType = GameWinnerType.NONE
        private set
    var gameEndReason: String? = null
        private set

    // Host-only secret tracking of correct Joker identifiers
    private val _correctJokerIdentifiers = mutableSetOf<String>()
    val correctJokerIdentifiers: Set<String> get() = lock.locked { _correctJokerIdentifiers.toSet() }

    /** Detectives who have already served the collective accusation penalty. */
    val penalisedJokerIdentifiers: Set<String> get() = lock.locked { _penalisedJokerIdentifiers.toSet() }

    /**
     * Collective elimination threshold: half of the table as it was dealt,
     * counting the Joker — five detectives at a six-seat table need three.
     *
     * The rule is that naming the Joker is contagious: when enough detectives
     * point at him at the same time, everyone who pointed is thrown out together.
     * The threshold is fixed for the case, deliberately: it is the size of the
     * group that is punished, not a moving target that follows the survivors.
     *
     * The wave fires **once**. After that the punishment is spent and a later
     * correct accusation is just a correct accusation — bonus mistake allowance,
     * no elimination. That is the owner's design decision (2026-12-17): the wave
     * exists to deter a table from voting the Joker out by acclamation, not to
     * keep punishing every detective who works him out afterwards.
     */
    val collectiveEliminationThreshold: Int
        get() {
            val count = if (originalPlayerCount > 0) originalPlayerCount else _players.size
            return maxOf(1, ValidationRules.calculateCollectiveWaveSize(count))
        }

    // Complete read-only database generated for the Joker
    private var _jokerCompleteDatabase: JokerCompleteDatabase? = null
    val jokerCompleteDatabase: JokerCompleteDatabase? get() = lock.locked { _jokerCompleteDatabase }

    /**
     * The Joker's commission, sealed when the role is dealt.
     *
     * A letter is not a game fact, but *having* one is: the Joker used to learn
     * the role only from a database appearing on screen. Writing it here means
     * both hosts hand over the same document, and a restored case keeps the
     * letter it was dealt.
     */
    private var _jokerLetter: JokerLetter? = null
    val jokerLetter: JokerLetter? get() = lock.locked { _jokerLetter }

    // --- WILL STATE ---
    private val _playerWillStatus = mutableMapOf<String, WillStatus>()
    val playerWillStatus: Map<String, WillStatus> get() = lock.locked { _playerWillStatus.toMap() }

    private val _publishedWills = mutableListOf<WillRecord>()
    val publishedWills: List<WillRecord> get() = lock.locked { _publishedWills.toList() }

    /** Detectives who have already been eliminated by the collective penalty. */
    private val _penalisedJokerIdentifiers = mutableSetOf<String>()

    /** True once the wave has fired. One wave per case, by design. */
    private var _collectivePenaltyServed = false
    val collectivePenaltyServed: Boolean get() = lock.locked { _collectivePenaltyServed }

    private val _countedEliminations = mutableSetOf<String>()
    val countedEliminations: Set<String> get() = lock.locked { _countedEliminations.toSet() }

    fun assignJoker(playerId: String, target: Int? = null) = lock.locked {
        jokerPlayerId = playerId
        val count = if (originalPlayerCount > 0) originalPlayerCount else _players.size
        jokerTarget = target ?: ValidationRules.calculateJokerTarget(count)
        // Mark player role
        _players[playerId]?.let { _players[playerId] = it.copy(role = PlayerRole.JOKER) }
        _playerProgress[playerId]?.let { _playerProgress[playerId] = it.copy(role = PlayerRole.JOKER) }

        // Seal the commission. This is the only moment the Joker becomes the
        // Joker, so it is the only moment the letter can be issued.
        _jokerLetter = JokerLetter(
            recipientId = playerId,
            recipientNickname = _players[playerId]?.nickname ?: playerId,
            roomPin = roomPin,
            jokerTarget = jokerTarget,
            issuedAtEpochMillis = Clock.System.now().toEpochMilliseconds()
        )
    }

    fun joinPlayer(player: Player): Result<Unit> = lock.locked {
        if (phase != GamePhase.LOBBY) {
            return Result.failure(IllegalStateException("Cannot join game in phase $phase"))
        }
        if (_players.size >= ValidationRules.MAX_PLAYERS) {
            return Result.failure(IllegalStateException("Room is full (max ${ValidationRules.MAX_PLAYERS})"))
        }
        _players[player.id] = player
        _playerProgress[player.id] = PlayerProgress(playerId = player.id, role = PlayerRole.DETECTIVE)
        Result.success(Unit)
    }

    fun removePlayer(playerId: String): Unit = lock.locked {
        if (phase == GamePhase.LOBBY) {
            _players.remove(playerId)
            _playerProgress.remove(playerId)
        } else {
            _players[playerId]?.let {
                _players[playerId] = it.copy(isConnected = false)
            }
        }
    }

    fun reconnectPlayer(playerId: String): Result<Unit> = lock.locked {
        val p = _players[playerId] ?: return Result.failure(IllegalArgumentException("Player $playerId not found in match"))
        _players[playerId] = p.copy(isConnected = true)
        Result.success(Unit)
    }

    fun setPlayerReady(playerId: String, isReady: Boolean): Result<Unit> = lock.locked {
        if (phase != GamePhase.LOBBY) {
            return Result.failure(IllegalStateException("Cannot change ready status outside lobby"))
        }
        val p = _players[playerId] ?: return Result.failure(IllegalArgumentException("Player not found"))
        _players[playerId] = p.copy(isReady = isReady)
        Result.success(Unit)
    }

    fun startGame(requestingPlayerId: String): Result<Unit> = lock.locked {
        if (requestingPlayerId != hostPlayerId) {
            return Result.failure(IllegalStateException("Only the host can start the investigation"))
        }
        if (phase != GamePhase.LOBBY) {
            return Result.failure(IllegalStateException("Game is already in progress"))
        }
        val (canStart, reason) = ValidationRules.canStartGame(
            playerCount = _players.size,
            allReady = _players.values.all { it.isReady }
        )
        if (!canStart) {
            return Result.failure(IllegalStateException(reason ?: "Cannot start game"))
        }

        originalPlayerCount = _players.size

        /*
         * The guess economy is seeded once, here, from the original table size.
         *
         * What is stored is the count a detective may *survive*: the table's share
         * (ceil N/4) plus the free allowance. Nothing recalculates it later — not a
         * round boundary, not an elimination — because a table that shrinks must not
         * hand the survivors a different rule mid-case.
         */
        val initialAllowance = ValidationRules.calculateInitialAllowance(originalPlayerCount, ruleSetVersion)

        _players.keys.forEach { pId ->
            val existing = _playerProgress[pId]
            if (existing != null) {
                _playerProgress[pId] = existing.copy(
                    ordinaryMistakeAllowance = initialAllowance,
                    bonusMistakeAllowance = 0,
                    forfeitedAllowance = 0,
                    jokerRewardGranted = false
                )
            }
        }

        // Randomly select exactly one Joker from the original players if not already set
        if (jokerPlayerId == null && _players.isNotEmpty()) {
            val playerIds = _players.keys.toList()
            val chosenJoker = playerIds.random(random)
            assignJoker(chosenJoker)
        }

        phase = GamePhase.QUESTION_CREATION
        Result.success(Unit)
    }

    fun submitQuestions(playerId: String, questionTexts: List<String>): Result<Unit> = lock.locked {
        if (phase != GamePhase.QUESTION_CREATION) {
            return Result.failure(IllegalStateException("Not in question creation phase"))
        }
        val p = _players[playerId] ?: return Result.failure(IllegalArgumentException("Player not found"))
        val validation = ValidationRules.validateQuestions(questionTexts)
        if (validation is ValidationRules.QuestionValidationResult.Error) {
            return Result.failure(IllegalArgumentException(validation.message))
        }

        if (_questions.any { it.authorId == playerId }) {
            return Result.failure(IllegalStateException("Questions already submitted for this author"))
        }

        questionTexts.forEachIndexed { idx, text ->
            _questions.add(
                Question(
                    id = "q_${playerId}_$idx",
                    authorId = playerId,
                    text = text.trim()
                )
            )
        }

        val authorsCount = _questions.map { it.authorId }.distinct().size
        if (authorsCount == _players.size) {
            setupAnsweringPhase()
        }

        Result.success(Unit)
    }

    private fun setupAnsweringPhase() {
        val playerIds = _players.keys.toList()
        val rawAssignments = assignmentSolver.solve(playerIds, random)
            ?: throw IllegalStateException("Failed to find valid assignment for ${playerIds.size} players")

        this.cachedRawAssignments = rawAssignments

        for (ra in rawAssignments) {
            _assignedAnswererToAuthor[ra.answererId] = ra.authorId
        }

        phase = GamePhase.ANSWERING
    }

    private var cachedRawAssignments: List<RawAssignment>? = null

    fun submitAnswers(playerId: String, answersMap: Map<String, String>): Result<Unit> = lock.locked {
        if (phase != GamePhase.ANSWERING) {
            return Result.failure(IllegalStateException("Not in answering phase"))
        }
        val authorIdWhoseQuestionsIAnswer = _assignedAnswererToAuthor[playerId]
            ?: return Result.failure(IllegalStateException("No questions assigned to player $playerId"))

        val expectedQuestions = _questions.filter { it.authorId == authorIdWhoseQuestionsIAnswer }
        val expectedQIds = expectedQuestions.map { it.id }

        val validation = ValidationRules.validateAnswers(answersMap, expectedQIds)
        if (validation is ValidationRules.AnswerValidationResult.Error) {
            return Result.failure(IllegalArgumentException(validation.message))
        }

        if (_answers.any { it.answererId == playerId }) {
            return Result.failure(IllegalStateException("Answers already submitted for this player"))
        }

        expectedQIds.forEachIndexed { idx, qId ->
            _answers.add(
                Answer(
                    id = "ans_${playerId}_$idx",
                    questionId = qId,
                    answererId = playerId,
                    text = answersMap[qId]!!.trim()
                )
            )
        }

        val answerersCount = _answers.map { it.answererId }.distinct().size
        if (answerersCount == _players.size) {
            assembleAndDistributePackages()
        }

        Result.success(Unit)
    }

    private fun assembleAndDistributePackages() {
        val rawAssignments = cachedRawAssignments
            ?: throw IllegalStateException("Cached assignments missing during package distribution")

        for (ra in rawAssignments) {
            val qIds = _questions.filter { it.authorId == ra.authorId }.map { it.id }
            val pkg = QuestionPackage(
                id = ra.packageId,
                authorId = ra.authorId,
                answererId = ra.answererId,
                questionIds = qIds,
                recipientIds = ra.recipientIds
            )
            _packages.add(pkg)
        }

        phase = GamePhase.DISTRIBUTION

        // Generate complete read-only database strictly for the Joker
        generateJokerDatabase()

        // Transition to INVESTIGATION and start ROUND_1
        phase = GamePhase.INVESTIGATION
        startRound(GameRound.ROUND_1)
    }

    private fun generateJokerDatabase() {
        val qSummaries = _questions.map { q ->
            val authorNick = _players[q.authorId]?.nickname ?: q.authorId
            JokerCompleteDatabase.QuestionSummary(
                id = q.id,
                authorId = q.authorId,
                authorNickname = authorNick,
                text = q.text
            )
        }
        val aSummaries = _answers.map { a ->
            val ansNick = _players[a.answererId]?.nickname ?: a.answererId
            JokerCompleteDatabase.AnswerSummary(
                id = a.id,
                questionId = a.questionId,
                answererId = a.answererId,
                answererNickname = ansNick,
                text = a.text
            )
        }
        val pSummaries = _packages.map { p ->
            val authorNick = _players[p.authorId]?.nickname ?: p.authorId
            val ansNick = _players[p.answererId]?.nickname ?: p.answererId
            val qTexts = p.questionIds.mapNotNull { qId -> _questions.find { it.id == qId }?.text }
            val aTexts = p.questionIds.mapNotNull { qId -> _answers.find { it.questionId == qId }?.text }
            JokerCompleteDatabase.PackageSummary(
                id = p.id,
                authorId = p.authorId,
                authorNickname = authorNick,
                answererId = p.answererId,
                answererNickname = ansNick,
                recipientIds = p.recipientIds,
                questions = qTexts,
                answers = aTexts
            )
        }
        _jokerCompleteDatabase = JokerCompleteDatabase(
            allQuestions = qSummaries,
            allAnswers = aSummaries,
            allPackages = pSummaries
        )
    }

    private var roundStartMark: TimeMark? = null

    /**
     * Starts a new round with duration: originalPlayerCount * 5 minutes.
     */
    private fun startRound(round: GameRound) {
        currentRound = round
        roundStartMark = TimeSource.Monotonic.markNow()
        val durationMinutes = originalPlayerCount * 5
        val durationMillis = durationMinutes * 60 * 1000L
        val now = Clock.System.now().toEpochMilliseconds()
        roundState = RoundState(
            currentRound = round,
            originalPlayerCount = originalPlayerCount,
            durationMinutes = durationMinutes,
            durationMillis = durationMillis,
            startedAtEpochMillis = now,
            deadlineEpochMillis = now + durationMillis,
            isResolved = false
        )
    }

    /**
     * Monotonic and epoch clock check for round timeout.
     */
    fun isRoundTimedOut(currentEpochMillis: Long = Clock.System.now().toEpochMilliseconds()): Boolean = lock.locked {
        val rs = roundState ?: return false
        if (phase != GamePhase.INVESTIGATION || rs.isResolved) return false
        val monotonicElapsedMillis = roundStartMark?.elapsedNow()?.inWholeMilliseconds
            ?: (currentEpochMillis - rs.startedAtEpochMillis)
        return monotonicElapsedMillis >= rs.durationMillis || currentEpochMillis >= rs.deadlineEpochMillis
    }

    /**
     * Authoritative, atomic detective elimination helper.
     * CENTRAL ELIMINATION GUARD:
     * - The Joker is permanently immune to elimination.
     * - Every eliminated detective has their evidence package permanently revealed to all players.
     * - Atomically updates Joker-eligible elimination accounting.
     * - Evaluates Joker victory target.
     */
    fun eliminateDetectiveAtomically(playerId: String, reason: EliminationReason): Boolean = lock.locked {
        if (phase != GamePhase.INVESTIGATION && phase != GamePhase.FINISHED) {
            return false
        }

        // STRICT INVARIANT 1: Joker is permanently immune to elimination
        if (playerId == jokerPlayerId) {
            return false
        }

        val progress = _playerProgress[playerId] ?: return false

        // STRICT INVARIANT 2: Only ordinary detectives can be eliminated
        if (progress.role != PlayerRole.DETECTIVE) {
            return false
        }

        // Idempotency: return safely if already eliminated
        if (progress.isEliminated) {
            return false
        }

        // Mark detective eliminated
        val updatedProgress = progress.copy(
            isEliminated = true,
            eliminationReason = reason,
            evidencePackagePublic = true
        )
        _playerProgress[playerId] = updatedProgress

        _players[playerId]?.let {
            _players[playerId] = it.copy(isEliminated = true)
        }

        // Reveal the detective's held evidence package to all players permanently
        revealHeldPackageForEliminatedDetective(playerId)

        // Increment eligible elimination count exactly once
        if (_countedEliminations.add(playerId)) {
            eligibleEliminationCount++
        }

        // Evaluate Joker Victory Objective:
        if (eligibleEliminationCount >= jokerTarget && gameWinnerType == GameWinnerType.NONE && jokerStatus == JokerStatus.ACTIVE) {
            winnerPlayerId = jokerPlayerId
            gameWinnerType = GameWinnerType.JOKER
            jokerStatus = JokerStatus.WON
            phase = GamePhase.FINISHED
            gameEndReason = "Joker reached elimination target ($eligibleEliminationCount / $jokerTarget)"
        }

        // Will availability if game has not ended
        if (phase != GamePhase.FINISHED) {
            _playerWillStatus[playerId] = WillStatus.PENDING
        } else {
            _playerWillStatus[playerId] = WillStatus.UNAVAILABLE
        }

        // Check if all ordinary detectives are eliminated
        val activeDetectives = _playerProgress.values.filter { it.role == PlayerRole.DETECTIVE && !it.isEliminated }
        if (activeDetectives.isEmpty() && phase != GamePhase.FINISHED) {
            winnerPlayerId = jokerPlayerId
            gameWinnerType = GameWinnerType.JOKER
            jokerStatus = JokerStatus.WON
            phase = GamePhase.FINISHED
            gameEndReason = "All detectives eliminated"
        }

        return true
    }

    private fun revealHeldPackageForEliminatedDetective(playerId: String) {
        val heldPkg = _packages.find { it.recipientIds.contains(playerId) } ?: return
        if (_publiclyRevealedPackages.any { it.packageId == heldPkg.id }) {
            return
        }

        val victimNick = _players[playerId]?.nickname ?: playerId
        val authorNick = _players[heldPkg.authorId]?.nickname ?: heldPkg.authorId
        val ansNick = _players[heldPkg.answererId]?.nickname ?: heldPkg.answererId
        val qTexts = heldPkg.questionIds.mapNotNull { qId -> _questions.find { it.id == qId }?.text }
        val aTexts = heldPkg.questionIds.mapNotNull { qId -> _answers.find { it.questionId == qId }?.text }

        val revealed = PublicRevealedPackage(
            packageId = heldPkg.id,
            eliminatedPlayerId = playerId,
            eliminatedPlayerNickname = victimNick,
            authorId = heldPkg.authorId,
            authorNickname = authorNick,
            answererId = heldPkg.answererId,
            answererNickname = ansNick,
            questions = qTexts,
            answers = aTexts,
            revealedAtEpochMillis = Clock.System.now().toEpochMilliseconds()
        )
        _publiclyRevealedPackages.add(revealed)
    }

    /**
     * Submits a mystery guess for an active detective.
     * The Joker cannot submit mystery deductions.
     */
    fun submitGuess(
        playerId: String,
        challengeType: ChallengeType,
        singleSuspectId: String?,
        suspectPair: Set<String>?
    ): GuessValidationResult = lock.locked {
        if (phase != GamePhase.INVESTIGATION) {
            return GuessValidationResult.InvalidSubmission("Investigation is not currently active")
        }

        // Joker does not solve mysteries
        if (playerId == jokerPlayerId) {
            return GuessValidationResult.InvalidSubmission("The Joker does not solve mystery challenges")
        }

        val currentProgress = _playerProgress[playerId]
            ?: return GuessValidationResult.InvalidSubmission("Player not found")

        if (currentProgress.isEliminated) {
            return GuessValidationResult.PlayerEliminated
        }

        if (currentProgress.solvedChallenges.contains(challengeType)) {
            return GuessValidationResult.AlreadySolved(challengeType)
        }

        val correctAnswers = mysteryValidator.deriveCorrectAnswers(playerId, _packages)

        val result = mysteryValidator.evaluateGuess(
            currentProgress = currentProgress,
            challengeType = challengeType,
            singleSuspectId = singleSuspectId,
            suspectPair = suspectPair,
            correctAnswers = correctAnswers
        )

        when (result) {
            is GuessValidationResult.Correct -> {
                val updatedSolved = currentProgress.solvedChallenges + challengeType
                // Remember the name they gave. The board prints it beside the
                // solved mark for the rest of the case; it never leaves this seat.
                val named = singleSuspectId ?: suspectPair?.firstOrNull()
                val namedNickname = named?.let { id -> _players[id]?.nickname }
                val updatedProgress = currentProgress.copy(
                    solvedChallenges = updatedSolved,
                    solvedSuspects = if (namedNickname == null) {
                        currentProgress.solvedSuspects
                    } else {
                        currentProgress.solvedSuspects + (challengeType to namedNickname)
                    }
                )
                _playerProgress[playerId] = updatedProgress

                // Check Immediate Detective Victory (all 4 challenges solved in any round)
                if (updatedProgress.isComplete && winnerPlayerId == null) {
                    winnerPlayerId = playerId
                    gameWinnerType = GameWinnerType.REGULAR
                    gameEndReason = "Player $playerId solved all 4 mystery challenges"
                    jokerStatus = JokerStatus.LOST
                    phase = GamePhase.FINISHED
                } else {
                    // Check early round advancement if all active detectives qualified
                    checkEarlyRoundAdvancement()
                }
            }
            is GuessValidationResult.Incorrect -> {
                val updatedProgress = currentProgress.copy(
                    ordinaryMistakesUsed = result.currentMistakes
                )
                _playerProgress[playerId] = updatedProgress

                if (result.isEliminated) {
                    eliminateDetectiveAtomically(playerId, EliminationReason.ORDINARY_MISTAKES)
                }
            }
            else -> Unit
        }

        result
    }

    /**
     * Secret Joker Identification Action.
     * Ordinary detectives only. Joker cannot accuse.
     */
    fun submitJokerIdentification(playerId: String, accusedPlayerId: String): JokerIdentificationResult = lock.locked {
        if (phase != GamePhase.INVESTIGATION) {
            return JokerIdentificationResult.InvalidSubmission("Investigation is not currently active")
        }

        if (playerId == jokerPlayerId) {
            return JokerIdentificationResult.InvalidSubmission("The Joker cannot participate in Joker identification")
        }

        val detective = _playerProgress[playerId]
            ?: return JokerIdentificationResult.InvalidSubmission("Player not found")

        if (detective.isEliminated) {
            return JokerIdentificationResult.InvalidSubmission("Eliminated detectives cannot accuse the Joker")
        }

        if (detective.hasCorrectlyIdentifiedJoker) {
            return JokerIdentificationResult.InvalidSubmission("You have already correctly identified the Joker")
        }

        if (accusedPlayerId == playerId) {
            return JokerIdentificationResult.InvalidSubmission("You cannot accuse yourself of being the Joker")
        }

        if (!_players.containsKey(accusedPlayerId)) {
            return JokerIdentificationResult.InvalidSubmission("Suspect player not found in this match")
        }

        if (accusedPlayerId == jokerPlayerId) {
            // Correct identification!
            _correctJokerIdentifiers.add(playerId)
            /*
             * One flat reward, once per detective per match — the +1 the canonical
             * rules always described (OPEN_RULE_DECISIONS ORD-01). The old tiered
             * 1/2/3 reward was never approved and is gone; the guard makes "once"
             * enforceable instead of merely intended, so a repeat correct ID (by a
             * replayed intent, say) cannot mint a second envelope.
             */
            val bonusMistakes = if (detective.jokerRewardGranted) 0 else ValidationRules.JOKER_REWARD
            val updated = detective.copy(
                hasCorrectlyIdentifiedJoker = true,
                bonusMistakeAllowance = detective.bonusMistakeAllowance + bonusMistakes,
                jokerRewardGranted = true
            )
            _playerProgress[playerId] = updated

            /*
             * The wave fires once per case, not once per accusation group.
             *
             * Every detective who has named the Joker correctly and is still in
             * the case is one group. When that group reaches half the table, the
             * whole group leaves together — and the punishment is then spent. A
             * detective who names him afterwards keeps the bonus and keeps their
             * seat: the wave is a deterrent against voting him out by acclamation,
             * not a tax on being right late.
             */
            if (!_collectivePenaltyServed) {
                val wave = _correctJokerIdentifiers.filter { id ->
                    _playerProgress[id]?.isEliminated == false
                }
                if (wave.size >= collectiveEliminationThreshold) {
                    // Served first: an elimination that ends the case must not
                    // leave the flag behind, or a restore would fire the wave twice.
                    _collectivePenaltyServed = true
                    _penalisedJokerIdentifiers.addAll(wave)
                    for (id in wave) {
                        eliminateDetectiveAtomically(id, EliminationReason.COLLECTIVE_JOKER_IDENTIFICATION_PENALTY)
                    }
                }
            }

            return JokerIdentificationResult.Correct(bonusMistakes)
        } else {
            // Incorrect identification
            val newFailures = detective.jokerIdentificationFailures + 1
            if (newFailures == 1) {
                // First wrong identification: forfeit the reward, ordinary allowance
                // untouched. The forfeiture is *recorded*, not just zeroed, so the seat
                // can be told what it lost rather than silently showing one fewer.
                val forfeited = detective.bonusMistakeAllowance - detective.forfeitedAllowance
                val updated = detective.copy(
                    jokerIdentificationFailures = 1,
                    forfeitedAllowance = detective.forfeitedAllowance + maxOf(0, forfeited)
                )
                _playerProgress[playerId] = updated
                return JokerIdentificationResult.IncorrectFirst(forfeited)
            } else {
                // Second wrong identification: detective eliminated immediately!
                val updated = detective.copy(
                    jokerIdentificationFailures = newFailures,
                    forfeitedAllowance = maxOf(
                        detective.forfeitedAllowance,
                        detective.bonusMistakeAllowance
                    )
                )
                _playerProgress[playerId] = updated
                eliminateDetectiveAtomically(playerId, EliminationReason.SECOND_WRONG_JOKER_IDENTIFICATION)
                return JokerIdentificationResult.IncorrectSecondEliminated
            }
        }
    }

    /**
     * Checks if all active ordinary detectives have met the cumulative target for the current round.
     * If so, advance immediately to the next round with a fresh timer.
     */
    fun checkEarlyRoundAdvancement(): Boolean = lock.locked {
        if (phase != GamePhase.INVESTIGATION) return false

        val activeDetectives = _playerProgress.values.filter {
            it.role == PlayerRole.DETECTIVE && !it.isEliminated
        }
        if (activeDetectives.isEmpty()) return false

        val target = currentRound.cumulativeMysteryThreshold
        val allMet = activeDetectives.all { it.solvedChallenges.size >= target }

        if (allMet) {
            val nextRound = currentRound.next()
            if (nextRound != null) {
                startRound(nextRound)
                return true
            }
        }
        return false
    }

    /**
     * Evaluates round timeout when the round timer expires.
     * Guarded by targetRound to reject stale timer callbacks from earlier rounds.
     * Round 1: active detectives with < 2 solved mysteries are eliminated.
     * Round 2: active detectives with < 3 solved mysteries are eliminated.
     * Round 3: if no detective solved 4, Joker wins!
     */
    fun evaluateRoundTimeout(targetRound: GameRound? = null): List<String> = lock.locked {
        if (phase != GamePhase.INVESTIGATION) return emptyList()

        // Reject stale timeout from an earlier or mismatched round
        if (targetRound != null && targetRound != currentRound) {
            return emptyList()
        }

        val rs = roundState
        if (rs != null && rs.isResolved) {
            return emptyList()
        }
        roundState = rs?.copy(isResolved = true)

        val eliminatedIds = mutableListOf<String>()
        val target = currentRound.cumulativeMysteryThreshold

        when (currentRound) {
            GameRound.ROUND_1 -> {
                val toEliminate = _playerProgress.values.filter {
                    it.role == PlayerRole.DETECTIVE && !it.isEliminated && it.solvedChallenges.size < target
                }.map { it.playerId }

                for (id in toEliminate) {
                    if (eliminateDetectiveAtomically(id, EliminationReason.ROUND_1_QUALIFICATION_FAILED)) {
                        eliminatedIds.add(id)
                    }
                }

                if (phase != GamePhase.FINISHED) {
                    startRound(GameRound.ROUND_2)
                }
            }
            GameRound.ROUND_2 -> {
                val toEliminate = _playerProgress.values.filter {
                    it.role == PlayerRole.DETECTIVE && !it.isEliminated && it.solvedChallenges.size < target
                }.map { it.playerId }

                for (id in toEliminate) {
                    if (eliminateDetectiveAtomically(id, EliminationReason.ROUND_2_QUALIFICATION_FAILED)) {
                        eliminatedIds.add(id)
                    }
                }

                if (phase != GamePhase.FINISHED) {
                    startRound(GameRound.ROUND_3)
                }
            }
            GameRound.ROUND_3 -> {
                // Round 3 expired without detective victory -> Joker wins!
                if (gameWinnerType == GameWinnerType.NONE && phase != GamePhase.FINISHED) {
                    winnerPlayerId = jokerPlayerId
                    gameWinnerType = GameWinnerType.JOKER
                    jokerStatus = JokerStatus.WON
                    phase = GamePhase.FINISHED
                    gameEndReason = "Round 3 timeout without detective solving all 4 mysteries"
                }
            }
        }

        eliminatedIds
    }

    // --- WILL SUBMISSION & MANAGEMENT ---

    fun submitWill(
        playerId: String,
        willType: WillType,
        targetPlayerId: String? = null,
        payloadText: String,
        isSelfInference: Boolean = false
    ): Result<WillRecord> = lock.locked {
        if (phase == GamePhase.FINISHED) {
            return Result.failure(IllegalStateException("Match has already ended; will submission rejected"))
        }

        val status = _playerWillStatus[playerId]
        if (status != WillStatus.PENDING) {
            return Result.failure(IllegalStateException("Will submission is not pending for player $playerId"))
        }

        if (payloadText.isBlank()) {
            return Result.failure(IllegalArgumentException("Will payload text cannot be blank"))
        }

        val player = _players[playerId] ?: return Result.failure(IllegalArgumentException("Player not found"))

        val targetNickname = targetPlayerId?.let { _players[it]?.nickname }

        val record = WillRecord(
            id = "will_${playerId}_${Clock.System.now().toEpochMilliseconds()}",
            playerId = playerId,
            playerNickname = player.nickname,
            playerAvatarId = player.avatarId,
            willType = willType,
            targetPlayerId = targetPlayerId,
            targetPlayerNickname = targetNickname,
            payloadText = payloadText.trim(),
            isSelfInference = isSelfInference,
            submittedAt = Clock.System.now().toEpochMilliseconds()
        )

        _publishedWills.add(record)
        _playerWillStatus[playerId] = WillStatus.SUBMITTED

        Result.success(record)
    }

    fun answerWillQuestion(
        playerId: String,
        willId: String,
        answerText: String
    ): Result<WillRecord> = lock.locked {
        if (phase == GamePhase.FINISHED) {
            return Result.failure(IllegalStateException("Match has already ended; will answer rejected"))
        }

        val idx = _publishedWills.indexOfFirst { it.id == willId }
        if (idx == -1) {
            return Result.failure(IllegalArgumentException("Will not found: $willId"))
        }
        val will = _publishedWills[idx]
        if (will.willType != WillType.QUESTION) {
            return Result.failure(IllegalStateException("Will is not a question"))
        }
        if (will.targetPlayerId != playerId) {
            return Result.failure(IllegalStateException("Only target player can answer this question"))
        }
        if (answerText.isBlank()) {
            return Result.failure(IllegalArgumentException("Answer cannot be blank"))
        }

        val updated = will.copy(answerText = answerText.trim())
        _publishedWills[idx] = updated
        Result.success(updated)
    }

    fun skipWill(playerId: String): Result<Unit> = lock.locked {
        val status = _playerWillStatus[playerId]
        if (status != WillStatus.PENDING) {
            return Result.failure(IllegalStateException("Will is not pending for player $playerId"))
        }
        _playerWillStatus[playerId] = WillStatus.SKIPPED
        Result.success(Unit)
    }

    fun expireWill(playerId: String): Result<Unit> = lock.locked {
        val status = _playerWillStatus[playerId]
        if (status == WillStatus.PENDING) {
            _playerWillStatus[playerId] = WillStatus.EXPIRED
        }
        Result.success(Unit)
    }

    /**
     * Sanitizes game state for a specific player view.
     * ZERO AUTHOR / ANSWERER IDS LEAKED FOR ACTIVE DETECTIVES.
     * ZERO JOKER IDENTITY LEAKED BEFORE GAME END.
     * Complete database provided ONLY to authenticated Joker.
     * Public revealed packages provided to ALL players.
     */
    fun createClientView(playerId: String): ClientPlayerViewDto = lock.locked {
        val playerSummaries = _players.values.map { p ->
            val prog = _playerProgress[p.id]
            PlayerSummaryDto(
                id = p.id,
                nickname = p.nickname,
                avatarId = p.avatarId,
                isReady = p.isReady,
                isConnected = p.isConnected,
                isEliminated = p.isEliminated,
                solvedChallengesCount = prog?.solvedChallenges?.size ?: 0,
                mistakes = prog?.ordinaryMistakesUsed ?: 0,
                role = if (phase == GamePhase.FINISHED) p.role else PlayerRole.DETECTIVE,
                eliminationReason = prog?.eliminationReason,
                hasPublicPackage = _publiclyRevealedPackages.any { it.eliminatedPlayerId == p.id }
            )
        }

        val assignedQuestions = if (phase == GamePhase.ANSWERING) {
            val authorId = _assignedAnswererToAuthor[playerId]
            if (authorId != null) {
                _questions.filter { it.authorId == authorId }.map {
                    AssignedQuestionDto(id = it.id, text = it.text)
                }
            } else emptyList()
        } else emptyList()

        val receivedPackages = if (phase == GamePhase.DISTRIBUTION || phase == GamePhase.INVESTIGATION || phase == GamePhase.FINISHED) {
            _packages.filter { it.recipientIds.contains(playerId) }.map { pkg ->
                val qTexts = pkg.questionIds.mapNotNull { qId -> _questions.find { it.id == qId }?.text }
                val aTexts = pkg.questionIds.mapNotNull { qId -> _answers.find { it.questionId == qId }?.text }
                ClientPackageDto(
                    id = pkg.id,
                    questions = qTexts,
                    answers = aTexts
                )
            }
        } else emptyList()

        // The player's own papers. Their questions are their words; their answers
        // are the replies they wrote to somebody else's questions. Neither card
        // carries the answer to *their own* questions — that answer travels in
        // another detective's sealed package, and copying it here would leak it.
        val myQuestions = _questions
            .filter { it.authorId == playerId }
            .map { MyQuestionDto(text = it.text) }
        val myAnswers = _answers
            .filter { it.answererId == playerId }
            .mapNotNull { answer ->
                val question = _questions.find { it.id == answer.questionId } ?: return@mapNotNull null
                MyAnswerDto(questionText = question.text, answerText = answer.text)
            }

        val progress = _playerProgress[playerId]
        val isCurrentJoker = (playerId == jokerPlayerId)

        // Joker reveal strictly at game end (FINISHED)
        val jokerRevealDto = if (phase == GamePhase.FINISHED) {
            JokerRevealDto(
                jokerPlayerId = jokerPlayerId ?: "",
                jokerTarget = jokerTarget,
                eligibleEliminationCount = eligibleEliminationCount,
                jokerWon = (gameWinnerType == GameWinnerType.JOKER)
            )
        } else null

        val pendingWillDto = if (_playerWillStatus[playerId] == WillStatus.PENDING && phase != GamePhase.FINISHED) {
            PendingWillDto(playerId = playerId, deadlineSeconds = 45)
        } else null

        val publishedWillsDto = _publishedWills.map { w ->
            WillRecordDto(
                id = w.id,
                playerId = w.playerId,
                playerNickname = w.playerNickname,
                playerAvatarId = w.playerAvatarId,
                willType = w.willType.name,
                targetPlayerId = w.targetPlayerId,
                targetPlayerNickname = w.targetPlayerNickname,
                payloadText = w.payloadText,
                answerText = w.answerText,
                isSelfInference = w.isSelfInference,
                timestamp = w.submittedAt
            )
        }

        ClientPlayerViewDto(
            playerId = playerId,
            role = if (isCurrentJoker) PlayerRole.JOKER else PlayerRole.DETECTIVE,
            phase = phase,
            players = playerSummaries,
            roundState = roundState,
            assignedQuestionsToAnswer = assignedQuestions,
            myQuestions = myQuestions,
            myAnswers = myAnswers,
            solvedSuspects = progress?.solvedSuspects?.mapKeys { it.key.name } ?: emptyMap(),
            receivedPackages = receivedPackages,
            publiclyRevealedPackages = _publiclyRevealedPackages.toList(),
            solvedChallenges = progress?.solvedChallenges ?: emptySet(),
            mistakes = progress?.ordinaryMistakesUsed ?: 0,
            ordinaryMistakesUsed = progress?.ordinaryMistakesUsed ?: 0,
            // Straight off the ledger: the denominator is everything this seat may
            // still survive, and the numerator is what is left of it. A spectator
            // sees a fair fraction instead of a bare number with no scale.
            baseMistakeAllowance = progress?.ordinaryMistakeAllowance
                ?: ValidationRules.calculateInitialAllowance(
                    originalPlayerCount.coerceAtLeast(ValidationRules.MIN_PLAYERS),
                    ruleSetVersion
                ),
            bonusMistakeAllowance = progress?.bonusMistakeAllowance ?: 0,
            forfeitedAllowance = progress?.forfeitedAllowance ?: 0,
            remainingMistakes = progress?.remainingMistakes ?: 0,
            maximumMistakeAllowance = progress?.totalMistakeAllowance
                ?: ValidationRules.calculateInitialAllowance(
                    originalPlayerCount.coerceAtLeast(ValidationRules.MIN_PLAYERS),
                    ruleSetVersion
                ),
            jokerRewardGranted = progress?.jokerRewardGranted ?: false,
            isOnLastChance = progress?.isOnLastChance ?: false,
            hasCorrectlyIdentifiedJoker = progress?.hasCorrectlyIdentifiedJoker ?: false,
            isEliminated = progress?.isEliminated ?: false,
            eliminationReason = progress?.eliminationReason,
            winnerPlayerId = winnerPlayerId,
            roomPin = roomPin,
            hostPlayerId = hostPlayerId,
            isJoker = isCurrentJoker,
            jokerCompleteDatabase = if (isCurrentJoker) _jokerCompleteDatabase else null,
            jokerLetter = if (isCurrentJoker) _jokerLetter else null,
            // The stake is public: a number every player can plan against. What
            // stays private is *who* the Joker is, never how many eliminations he
            // needs. Hiding the number only meant nobody knew why mass-accusing
            // was suicidal, which is exactly the mistake the wave punishes.
            jokerTarget = jokerTarget,
            eligibleEliminationCount = eligibleEliminationCount,
            collectivePenaltyServed = _collectivePenaltyServed,
            jokerStatus = jokerStatus.name,
            gameWinnerType = gameWinnerType.name,
            gameEndReason = gameEndReason,
            jokerReveal = jokerRevealDto,
            pendingWill = pendingWillDto,
            publishedWills = publishedWillsDto
        )
    }

    fun createSnapshot(): GameSessionSnapshot = lock.locked {
        GameSessionSnapshot(
            phase = phase,
            roomPin = roomPin,
            hostPlayerId = hostPlayerId,
            originalPlayerCount = originalPlayerCount,
            currentRound = currentRound,
            roundState = roundState,
            players = _players.values.toList(),
            questions = _questions.toList(),
            answers = _answers.toList(),
            packages = _packages.toList(),
            publiclyRevealedPackages = _publiclyRevealedPackages.toList(),
            playerProgress = _playerProgress.toMap(),
            assignedAnswererToAuthor = _assignedAnswererToAuthor.toMap(),
            winnerPlayerId = winnerPlayerId,
            jokerPlayerId = jokerPlayerId,
            jokerTarget = jokerTarget,
            eligibleEliminationCount = eligibleEliminationCount,
            jokerStatus = jokerStatus,
            gameWinnerType = gameWinnerType,
            gameEndReason = gameEndReason,
            correctJokerIdentifiers = _correctJokerIdentifiers.toSet(),
            penalisedJokerIdentifiers = _penalisedJokerIdentifiers.toSet(),
            collectivePenaltyServed = _collectivePenaltyServed,
            playerWillStatus = _playerWillStatus.toMap(),
            publishedWills = _publishedWills.toList(),
            countedEliminations = _countedEliminations.toSet(),
            jokerCompleteDatabase = _jokerCompleteDatabase,
            jokerLetter = _jokerLetter,
            cachedRawAssignments = cachedRawAssignments
        )
    }

    fun restoreFromSnapshot(snapshot: GameSessionSnapshot) = lock.locked {
        phase = snapshot.phase
        roomPin = snapshot.roomPin
        hostPlayerId = snapshot.hostPlayerId
        originalPlayerCount = snapshot.originalPlayerCount
        currentRound = snapshot.currentRound
        roundState = snapshot.roundState
        _players.clear()
        snapshot.players.forEach { _players[it.id] = it }
        _questions.clear()
        _questions.addAll(snapshot.questions)
        _answers.clear()
        _answers.addAll(snapshot.answers)
        _packages.clear()
        _packages.addAll(snapshot.packages)
        _publiclyRevealedPackages.clear()
        _publiclyRevealedPackages.addAll(snapshot.publiclyRevealedPackages)
        _playerProgress.clear()
        _playerProgress.putAll(snapshot.playerProgress)
        _assignedAnswererToAuthor.clear()
        _assignedAnswererToAuthor.putAll(snapshot.assignedAnswererToAuthor)
        winnerPlayerId = snapshot.winnerPlayerId
        jokerPlayerId = snapshot.jokerPlayerId
        jokerTarget = snapshot.jokerTarget
        eligibleEliminationCount = snapshot.eligibleEliminationCount
        jokerStatus = snapshot.jokerStatus
        gameWinnerType = snapshot.gameWinnerType
        gameEndReason = snapshot.gameEndReason
        _correctJokerIdentifiers.clear()
        _correctJokerIdentifiers.addAll(snapshot.correctJokerIdentifiers)
        _penalisedJokerIdentifiers.clear()
        _penalisedJokerIdentifiers.addAll(snapshot.penalisedJokerIdentifiers)
        _collectivePenaltyServed = snapshot.collectivePenaltyServed
        _playerWillStatus.clear()
        _playerWillStatus.putAll(snapshot.playerWillStatus)
        _publishedWills.clear()
        _publishedWills.addAll(snapshot.publishedWills)
        _countedEliminations.clear()
        _countedEliminations.addAll(snapshot.countedEliminations)
        _jokerCompleteDatabase = snapshot.jokerCompleteDatabase
        _jokerLetter = snapshot.jokerLetter
        cachedRawAssignments = snapshot.cachedRawAssignments
    }
}
