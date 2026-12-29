package com.detectivegenius.backend.match

import com.detectivegenius.core.model.Answer
import com.detectivegenius.core.model.ChallengeType
import com.detectivegenius.core.model.EliminationReason
import com.detectivegenius.core.model.GamePhase
import com.detectivegenius.core.model.GameRound
import com.detectivegenius.core.model.GameWinnerType
import com.detectivegenius.core.model.JokerCompleteDatabase
import com.detectivegenius.core.model.JokerLetter
import com.detectivegenius.core.model.JokerStatus
import com.detectivegenius.core.model.Player
import com.detectivegenius.core.model.PlayerProgress
import com.detectivegenius.core.model.PlayerRole
import com.detectivegenius.core.model.PublicRevealedPackage
import com.detectivegenius.core.model.Question
import com.detectivegenius.core.model.QuestionPackage
import com.detectivegenius.core.model.RoundState
import com.detectivegenius.core.model.WillRecord
import com.detectivegenius.core.model.WillStatus
import com.detectivegenius.core.model.WillType
import com.detectivegenius.core.protocol.CURRENT_PROTOCOL_VERSION
import com.detectivegenius.gameengine.rules.ValidationRules
import com.detectivegenius.gameengine.assignment.RawAssignment
import com.detectivegenius.gameengine.state.GameSessionSnapshot
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.long
import java.security.MessageDigest

/** A snapshot that cannot be trusted: wrong schema, wrong engine, or a checksum that disagrees. */
class SnapshotRejected(message: String) : RuntimeException(message)

/**
 * `GameSessionSnapshot` <-> JSON, explicitly.
 *
 * There is no reflection and no `@Serializable` on the engine (it is `commonMain` with no
 * serialization dependency), so every field is named here, in one file, twice: encoded and
 * decoded. That is the point — a field added to the engine stays invisible to this codec until
 * somebody writes both halves, and a snapshot written by an older build fails on an unknown
 * schema instead of silently arriving with a default.
 *
 * The envelope carries the three versions a restore must agree with (`snapshotSchema`,
 * `protocolVersion`, `engineVersion`) and a checksum over the **canonical** form of everything
 * else. Canonical means keys sorted recursively: PostgreSQL's `jsonb` does not preserve
 * insertion order, so a checksum over `toString()` would only pass if nothing ever stored and
 * reloaded the value.
 *
 * This is a server-only surface: the state it carries includes the Joker's answer key.
 */
object SnapshotCodec {

    const val SCHEMA = 1

    private const val CHECKSUM = "checksum"

    /** The envelope, checksum included: what goes into `match_snapshots.engine_state`. */
    fun envelope(
        snapshot: GameSessionSnapshot,
        engineVersion: String,
        protocolVersion: Int = CURRENT_PROTOCOL_VERSION,
    ): JsonObject {
        val body = obj(
            "snapshotSchema" to int(SCHEMA),
            "engineVersion" to str(engineVersion),
            "protocolVersion" to int(protocolVersion),
            "state" to encodeSnapshot(snapshot),
        )
        return obj(
            "snapshotSchema" to int(SCHEMA),
            "engineVersion" to str(engineVersion),
            "protocolVersion" to int(protocolVersion),
            "state" to encodeSnapshot(snapshot),
            CHECKSUM to str(sha256(canonical(body))),
        )
    }

    fun checksumOf(envelope: JsonObject): String = sha256(canonical(envelope.withoutChecksum()))

    /**
     * Verifies and decodes, or refuses.
     *
     * Every refusal names its reason, because "cannot restore" without one is the kind of
     * message that turns a five-minute incident into an hour.
     */
    /**
     * [acceptOtherBuilds] is the resume policy, and it has no default on purpose: a caller must say
     * which trade it is making. `false` refuses a snapshot written by any other build; `true`
     * accepts one whose **schema and protocol version match**, which is what a deploy needs — see
     * `ONL-11` and `MatchService.resumeAcrossBuilds`. The gate that matters is above: a change to
     * the snapshot shape bumps [SCHEMA], a change to the rules bumps the protocol version.
     */
    fun decode(
        envelope: JsonObject,
        expectedEngineVersion: String,
        acceptOtherBuilds: Boolean,
    ): GameSessionSnapshot {
        val schema = envelope.longOr("snapshotSchema", -1L)
        if (schema != SCHEMA.toLong()) {
            throw SnapshotRejected("snapshot schema $schema is not supported (expected $SCHEMA)")
        }

        val protocol = envelope.longOr("protocolVersion", -1L)
        if (protocol != CURRENT_PROTOCOL_VERSION.toLong()) {
            throw SnapshotRejected("snapshot protocol $protocol is not supported (expected $CURRENT_PROTOCOL_VERSION)")
        }

        val engine = envelope.textOrNull("engineVersion")
        if (engine != expectedEngineVersion && !acceptOtherBuilds) {
            throw SnapshotRejected("snapshot was written by engine '$engine', this process is '$expectedEngineVersion'")
        }

        val written = envelope.textOrNull(CHECKSUM)
            ?: throw SnapshotRejected("snapshot has no checksum")
        val computed = checksumOf(envelope)
        if (!constantTimeEquals(written, computed)) {
            throw SnapshotRejected("snapshot checksum does not match its contents")
        }

        return decodeSnapshot(envelope.req("state").asObject("state"))
    }

    // --- canonical form and digest -------------------------------------------

    /**
     * A deterministic string for a JSON tree: object keys sorted, arrays in order. Two trees
     * with the same content produce the same string whatever their key order.
     */
    fun canonical(element: JsonElement): String = when (element) {
        is JsonObject -> element.entries
            .sortedBy { it.key }
            .joinToString(separator = ",", prefix = "{", postfix = "}") { (key, value) ->
                JsonPrimitive(key).toString() + ":" + canonical(value)
            }
        is JsonArray -> element.joinToString(separator = ",", prefix = "[", postfix = "]") { canonical(it) }
        else -> element.toString()
    }

    private fun sha256(text: String): String =
        MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8))
            .joinToString("") { byte -> "%02x".format(byte) }

    /** Not a security boundary in the cryptographic sense — a typo boundary. */
    private fun constantTimeEquals(left: String, right: String): Boolean {
        if (left.length != right.length) return false
        var difference = 0
        for (index in left.indices) {
            difference = difference or (left[index].code xor right[index].code)
        }
        return difference == 0
    }

    private fun JsonObject.withoutChecksum(): JsonObject =
        JsonObject(filterKeys { it != CHECKSUM })

    // --- the snapshot --------------------------------------------------------

    private fun encodeSnapshot(s: GameSessionSnapshot): JsonObject = obj(
        "phase" to str(s.phase.name),
        "roomPin" to str(s.roomPin),
        "hostPlayerId" to str(s.hostPlayerId),
        "originalPlayerCount" to int(s.originalPlayerCount),
        "currentRound" to str(s.currentRound.name),
        "roundState" to (s.roundState?.let { encodeRoundState(it) } ?: JsonNull),
        "players" to JsonArray(s.players.map { encodePlayer(it) }),
        "questions" to JsonArray(s.questions.map { encodeQuestion(it) }),
        "answers" to JsonArray(s.answers.map { encodeAnswer(it) }),
        "packages" to JsonArray(s.packages.map { encodePackage(it) }),
        "publiclyRevealedPackages" to JsonArray(s.publiclyRevealedPackages.map { encodeRevealedPackage(it) }),
        "playerProgress" to JsonObject(
            s.playerProgress.entries.sortedBy { it.key }
                .associate { (id, progress) -> id to encodeProgress(progress) },
        ),
        "assignedAnswererToAuthor" to JsonObject(
            s.assignedAnswererToAuthor.entries.sortedBy { it.key }
                .associate { (answerer, author) -> answerer to str(author) },
        ),
        "winnerPlayerId" to (s.winnerPlayerId?.let { str(it) } ?: JsonNull),
        "jokerPlayerId" to (s.jokerPlayerId?.let { str(it) } ?: JsonNull),
        "jokerTarget" to int(s.jokerTarget),
        "eligibleEliminationCount" to int(s.eligibleEliminationCount),
        "jokerStatus" to str(s.jokerStatus.name),
        "gameWinnerType" to str(s.gameWinnerType.name),
        "gameEndReason" to (s.gameEndReason?.let { str(it) } ?: JsonNull),
        "correctJokerIdentifiers" to JsonArray(s.correctJokerIdentifiers.sorted().map { str(it) }),
        "penalisedJokerIdentifiers" to JsonArray(s.penalisedJokerIdentifiers.sorted().map { str(it) }),
        "collectivePenaltyServed" to bool(s.collectivePenaltyServed),
        "playerWillStatus" to JsonObject(
            s.playerWillStatus.entries.sortedBy { it.key }
                .associate { (id, status) -> id to str(status.name) },
        ),
        "publishedWills" to JsonArray(s.publishedWills.map { encodeWill(it) }),
        "countedEliminations" to JsonArray(s.countedEliminations.sorted().map { str(it) }),
        "jokerCompleteDatabase" to (s.jokerCompleteDatabase?.let { encodeJokerDatabase(it) } ?: JsonNull),
        "jokerLetter" to (s.jokerLetter?.let { encodeJokerLetter(it) } ?: JsonNull),
        "cachedRawAssignments" to (s.cachedRawAssignments?.let { assignments ->
            JsonArray(assignments.map { encodeRawAssignment(it) })
        } ?: JsonNull),
    )

    private fun decodeSnapshot(o: JsonObject): GameSessionSnapshot = GameSessionSnapshot(
        phase = o.enum("phase", GamePhase.entries),
        roomPin = o.text("roomPin"),
        hostPlayerId = o.text("hostPlayerId"),
        originalPlayerCount = o.intOr("originalPlayerCount", 0),
        currentRound = o.enumOr("currentRound", GameRound.entries, GameRound.ROUND_1),
        roundState = o.objectOrNull("roundState")?.let { decodeRoundState(it) },
        players = o.items("players").map { decodePlayer(it) },
        questions = o.items("questions").map { decodeQuestion(it) },
        answers = o.items("answers").map { decodeAnswer(it) },
        packages = o.items("packages").map { decodePackage(it) },
        publiclyRevealedPackages = o.itemsOrEmpty("publiclyRevealedPackages").map { decodeRevealedPackage(it) },
        playerProgress = o.objectOr("playerProgress").entries
            .associate { (id, value) -> id to decodeProgress(value.asObject("playerProgress.$id")) },
        assignedAnswererToAuthor = o.objectOr("assignedAnswererToAuthor").entries
            .associate { (answerer, author) -> answerer to author.asString("assignedAnswererToAuthor.$answerer") },
        winnerPlayerId = o.textOrNull("winnerPlayerId"),
        jokerPlayerId = o.textOrNull("jokerPlayerId"),
        jokerTarget = o.intOr("jokerTarget", 0),
        eligibleEliminationCount = o.intOr("eligibleEliminationCount", 0),
        jokerStatus = o.enumOr("jokerStatus", JokerStatus.entries, JokerStatus.ACTIVE),
        gameWinnerType = o.enumOr("gameWinnerType", GameWinnerType.entries, GameWinnerType.NONE),
        gameEndReason = o.textOrNull("gameEndReason"),
        correctJokerIdentifiers = o.strings("correctJokerIdentifiers").toSet(),
        penalisedJokerIdentifiers = o.strings("penalisedJokerIdentifiers").toSet(),
        collectivePenaltyServed = o.boolOr("collectivePenaltyServed", false),
        playerWillStatus = o.objectOr("playerWillStatus").entries
            .associate { (id, value) ->
                val name = value.asString("playerWillStatus.$id")
                val status = WillStatus.entries.firstOrNull { it.name == name }
                    ?: throw SnapshotRejected("unknown will status '$name'")
                id to status
            },
        publishedWills = o.itemsOrEmpty("publishedWills").map { decodeWill(it) },
        countedEliminations = o.strings("countedEliminations").toSet(),
        jokerCompleteDatabase = o.objectOrNull("jokerCompleteDatabase")?.let { decodeJokerDatabase(it) },
        jokerLetter = o.objectOrNull("jokerLetter")?.let { decodeJokerLetter(it) },
        cachedRawAssignments = o.arrayOrNull("cachedRawAssignments")?.map { decodeRawAssignment(it.asObject("cachedRawAssignments[]")) },
    )

    // --- the pieces ----------------------------------------------------------

    private fun encodePlayer(p: Player): JsonObject = obj(
        "id" to str(p.id),
        "nickname" to str(p.nickname),
        "avatarId" to str(p.avatarId),
        "signatureStyleId" to str(p.signatureStyleId.orEmpty()),
        "role" to str(p.role.name),
        "isReady" to bool(p.isReady),
        "isConnected" to bool(p.isConnected),
        "isEliminated" to bool(p.isEliminated),
    )

    private fun decodePlayer(o: JsonObject): Player = Player(
        id = o.text("id"),
        nickname = o.text("nickname"),
        avatarId = o.text("avatarId"),
        signatureStyleId = o.textOrNull("signatureStyleId")?.takeIf { it.isNotEmpty() },
        role = o.enumOr("role", PlayerRole.entries, PlayerRole.DETECTIVE),
        isReady = o.boolOr("isReady", false),
        isConnected = o.boolOr("isConnected", true),
        isEliminated = o.boolOr("isEliminated", false),
    )

    private fun encodeQuestion(q: Question): JsonObject = obj(
        "id" to str(q.id),
        "authorId" to str(q.authorId),
        "text" to str(q.text),
    )

    private fun decodeQuestion(o: JsonObject): Question = Question(
        id = o.text("id"),
        authorId = o.text("authorId"),
        text = o.text("text"),
    )

    private fun encodeAnswer(a: Answer): JsonObject = obj(
        "id" to str(a.id),
        "questionId" to str(a.questionId),
        "answererId" to str(a.answererId),
        "text" to str(a.text),
    )

    private fun decodeAnswer(o: JsonObject): Answer = Answer(
        id = o.text("id"),
        questionId = o.text("questionId"),
        answererId = o.text("answererId"),
        text = o.text("text"),
    )

    private fun encodePackage(p: QuestionPackage): JsonObject = obj(
        "id" to str(p.id),
        "authorId" to str(p.authorId),
        "answererId" to str(p.answererId),
        "questionIds" to JsonArray(p.questionIds.map { str(it) }),
        "recipientIds" to JsonArray(p.recipientIds.sorted().map { str(it) }),
    )

    private fun decodePackage(o: JsonObject): QuestionPackage = QuestionPackage(
        id = o.text("id"),
        authorId = o.text("authorId"),
        answererId = o.text("answererId"),
        questionIds = o.strings("questionIds"),
        recipientIds = o.strings("recipientIds").toSet(),
    )

    private fun encodeRevealedPackage(p: PublicRevealedPackage): JsonObject = obj(
        "packageId" to str(p.packageId),
        "eliminatedPlayerId" to str(p.eliminatedPlayerId),
        "eliminatedPlayerNickname" to str(p.eliminatedPlayerNickname),
        "authorId" to str(p.authorId),
        "authorNickname" to str(p.authorNickname),
        "answererId" to str(p.answererId),
        "answererNickname" to str(p.answererNickname),
        "questions" to JsonArray(p.questions.map { str(it) }),
        "answers" to JsonArray(p.answers.map { str(it) }),
        "revealedAtEpochMillis" to long(p.revealedAtEpochMillis),
    )

    private fun decodeRevealedPackage(o: JsonObject): PublicRevealedPackage = PublicRevealedPackage(
        packageId = o.text("packageId"),
        eliminatedPlayerId = o.text("eliminatedPlayerId"),
        eliminatedPlayerNickname = o.text("eliminatedPlayerNickname"),
        authorId = o.text("authorId"),
        authorNickname = o.text("authorNickname"),
        answererId = o.text("answererId"),
        answererNickname = o.text("answererNickname"),
        questions = o.strings("questions"),
        answers = o.strings("answers"),
        revealedAtEpochMillis = o.longOr("revealedAtEpochMillis", 0L),
    )

    private fun encodeProgress(p: PlayerProgress): JsonObject = obj(
        "playerId" to str(p.playerId),
        "role" to str(p.role.name),
        "solvedChallenges" to JsonArray(p.solvedChallenges.map { it.name }.sorted().map { str(it) }),
        "solvedSuspects" to JsonObject(
            p.solvedSuspects.entries.sortedBy { it.key.name }
                .associate { (challenge, suspect) -> challenge.name to str(suspect) },
        ),
        "ordinaryMistakesUsed" to int(p.ordinaryMistakesUsed),
        "ordinaryMistakeAllowance" to int(p.ordinaryMistakeAllowance),
        "bonusMistakeAllowance" to int(p.bonusMistakeAllowance),
        "forfeitedAllowance" to int(p.forfeitedAllowance),
        "jokerIdentificationFailures" to int(p.jokerIdentificationFailures),
        "hasCorrectlyIdentifiedJoker" to bool(p.hasCorrectlyIdentifiedJoker),
        "jokerRewardGranted" to bool(p.jokerRewardGranted),
        "isEliminated" to bool(p.isEliminated),
        "eliminationReason" to (p.eliminationReason?.let { str(it.name) } ?: JsonNull),
        "evidencePackagePublic" to bool(p.evidencePackagePublic),
    )

    private fun decodeProgress(o: JsonObject): PlayerProgress = PlayerProgress(
        playerId = o.text("playerId"),
        role = o.enumOr("role", PlayerRole.entries, PlayerRole.DETECTIVE),
        solvedChallenges = o.strings("solvedChallenges").mapNotNull { name ->
            ChallengeType.entries.firstOrNull { it.name == name }
        }.toSet(),
        solvedSuspects = o.objectOr("solvedSuspects").entries.associate { (challenge, suspect) ->
            val type = ChallengeType.entries.firstOrNull { it.name == challenge }
                ?: throw SnapshotRejected("unknown challenge '$challenge'")
            type to suspect.asString("solvedSuspects.$challenge")
        },
        ordinaryMistakesUsed = o.intOr("ordinaryMistakesUsed", 0),
        ordinaryMistakeAllowance = o.intOr(
            "ordinaryMistakeAllowance",
            ValidationRules.calculateInitialAllowance(ValidationRules.MIN_PLAYERS)
        ),
        bonusMistakeAllowance = o.intOr("bonusMistakeAllowance", 0),
        forfeitedAllowance = o.intOr("forfeitedAllowance", 0),
        jokerIdentificationFailures = o.intOr("jokerIdentificationFailures", 0),
        hasCorrectlyIdentifiedJoker = o.boolOr("hasCorrectlyIdentifiedJoker", false),
        jokerRewardGranted = o.boolOr("jokerRewardGranted", false),
        isEliminated = o.boolOr("isEliminated", false),
        eliminationReason = o.textOrNull("eliminationReason")?.let { name ->
            EliminationReason.entries.firstOrNull { it.name == name }
                ?: throw SnapshotRejected("unknown elimination reason '$name'")
        },
        evidencePackagePublic = o.boolOr("evidencePackagePublic", false),
    )

    private fun encodeRoundState(r: RoundState): JsonObject = obj(
        "currentRound" to str(r.currentRound.name),
        "originalPlayerCount" to int(r.originalPlayerCount),
        "durationMinutes" to int(r.durationMinutes),
        "durationMillis" to long(r.durationMillis),
        "startedAtEpochMillis" to long(r.startedAtEpochMillis),
        "deadlineEpochMillis" to long(r.deadlineEpochMillis),
        "isResolved" to bool(r.isResolved),
    )

    private fun decodeRoundState(o: JsonObject): RoundState = RoundState(
        currentRound = o.enumOr("currentRound", GameRound.entries, GameRound.ROUND_1),
        originalPlayerCount = o.intOr("originalPlayerCount", 0),
        durationMinutes = o.intOr("durationMinutes", 0),
        durationMillis = o.longOr("durationMillis", 0L),
        startedAtEpochMillis = o.longOr("startedAtEpochMillis", 0L),
        deadlineEpochMillis = o.longOr("deadlineEpochMillis", 0L),
        isResolved = o.boolOr("isResolved", false),
    )

    private fun encodeWill(w: WillRecord): JsonObject = obj(
        "id" to str(w.id),
        "playerId" to str(w.playerId),
        "playerNickname" to str(w.playerNickname),
        "playerAvatarId" to str(w.playerAvatarId),
        "willType" to str(w.willType.name),
        "targetPlayerId" to (w.targetPlayerId?.let { str(it) } ?: JsonNull),
        "targetPlayerNickname" to (w.targetPlayerNickname?.let { str(it) } ?: JsonNull),
        "payloadText" to str(w.payloadText),
        "answerText" to (w.answerText?.let { str(it) } ?: JsonNull),
        "isSelfInference" to bool(w.isSelfInference),
        "submittedAt" to long(w.submittedAt),
    )

    private fun decodeWill(o: JsonObject): WillRecord = WillRecord(
        id = o.text("id"),
        playerId = o.text("playerId"),
        playerNickname = o.text("playerNickname"),
        playerAvatarId = o.text("playerAvatarId"),
        willType = o.enum("willType", WillType.entries),
        targetPlayerId = o.textOrNull("targetPlayerId"),
        targetPlayerNickname = o.textOrNull("targetPlayerNickname"),
        payloadText = o.text("payloadText"),
        answerText = o.textOrNull("answerText"),
        isSelfInference = o.boolOr("isSelfInference", false),
        submittedAt = o.longOr("submittedAt", 0L),
    )

    private fun encodeJokerLetter(l: JokerLetter): JsonObject = obj(
        "recipientId" to str(l.recipientId),
        "recipientNickname" to str(l.recipientNickname),
        "roomPin" to str(l.roomPin),
        "jokerTarget" to int(l.jokerTarget),
        "issuedAtEpochMillis" to long(l.issuedAtEpochMillis),
    )

    private fun decodeJokerLetter(o: JsonObject): JokerLetter = JokerLetter(
        recipientId = o.text("recipientId"),
        recipientNickname = o.text("recipientNickname"),
        roomPin = o.text("roomPin"),
        jokerTarget = o.intOr("jokerTarget", 0),
        issuedAtEpochMillis = o.longOr("issuedAtEpochMillis", 0L),
    )

    private fun encodeJokerDatabase(d: JokerCompleteDatabase): JsonObject = obj(
        "allQuestions" to JsonArray(
            d.allQuestions.map { entry ->
                obj(
                    "id" to str(entry.id),
                    "authorId" to str(entry.authorId),
                    "authorNickname" to str(entry.authorNickname),
                    "text" to str(entry.text),
                )
            },
        ),
        "allAnswers" to JsonArray(
            d.allAnswers.map { entry ->
                obj(
                    "id" to str(entry.id),
                    "questionId" to str(entry.questionId),
                    "answererId" to str(entry.answererId),
                    "answererNickname" to str(entry.answererNickname),
                    "text" to str(entry.text),
                )
            },
        ),
        "allPackages" to JsonArray(
            d.allPackages.map { entry ->
                obj(
                    "id" to str(entry.id),
                    "authorId" to str(entry.authorId),
                    "authorNickname" to str(entry.authorNickname),
                    "answererId" to str(entry.answererId),
                    "answererNickname" to str(entry.answererNickname),
                    "recipientIds" to JsonArray(entry.recipientIds.sorted().map { str(it) }),
                    "questions" to JsonArray(entry.questions.map { str(it) }),
                    "answers" to JsonArray(entry.answers.map { str(it) }),
                )
            },
        ),
    )

    private fun decodeJokerDatabase(o: JsonObject): JokerCompleteDatabase = JokerCompleteDatabase(
        allQuestions = o.itemsOrEmpty("allQuestions").map { entry ->
            JokerCompleteDatabase.QuestionSummary(
                id = entry.text("id"),
                authorId = entry.text("authorId"),
                authorNickname = entry.text("authorNickname"),
                text = entry.text("text"),
            )
        },
        allAnswers = o.itemsOrEmpty("allAnswers").map { entry ->
            JokerCompleteDatabase.AnswerSummary(
                id = entry.text("id"),
                questionId = entry.text("questionId"),
                answererId = entry.text("answererId"),
                answererNickname = entry.text("answererNickname"),
                text = entry.text("text"),
            )
        },
        allPackages = o.itemsOrEmpty("allPackages").map { entry ->
            JokerCompleteDatabase.PackageSummary(
                id = entry.text("id"),
                authorId = entry.text("authorId"),
                authorNickname = entry.text("authorNickname"),
                answererId = entry.text("answererId"),
                answererNickname = entry.text("answererNickname"),
                recipientIds = entry.strings("recipientIds").toSet(),
                questions = entry.strings("questions"),
                answers = entry.strings("answers"),
            )
        },
    )

    private fun encodeRawAssignment(a: RawAssignment): JsonObject = obj(
        "packageId" to str(a.packageId),
        "authorId" to str(a.authorId),
        "answererId" to str(a.answererId),
        "recipientId" to str(a.recipientId),
    )

    private fun decodeRawAssignment(o: JsonObject): RawAssignment = RawAssignment(
        packageId = o.text("packageId"),
        authorId = o.text("authorId"),
        answererId = o.text("answererId"),
        recipientId = o.text("recipientId"),
    )

    // --- primitives ----------------------------------------------------------

    private fun obj(vararg pairs: Pair<String, JsonElement>): JsonObject = JsonObject(linkedMapOf(*pairs))

    private fun str(value: String): JsonPrimitive = JsonPrimitive(value)

    private fun int(value: Int): JsonPrimitive = JsonPrimitive(value)

    private fun long(value: Long): JsonPrimitive = JsonPrimitive(value)

    private fun bool(value: Boolean): JsonPrimitive = JsonPrimitive(value)

    private fun JsonObject.req(key: String): JsonElement =
        get(key) ?: throw SnapshotRejected("snapshot is missing '$key'")

    private fun JsonObject.text(key: String): String = req(key).asString(key)

    private fun JsonObject.textOrNull(key: String): String? {
        val value = get(key) ?: return null
        return if (value is JsonNull) null else value.asString(key)
    }

    private fun JsonObject.intOr(key: String, default: Int): Int {
        val value = get(key) ?: return default
        if (value is JsonNull) return default
        return (value as? JsonPrimitive)?.long?.toInt()
            ?: throw SnapshotRejected("'$key' is not a number")
    }

    private fun JsonObject.longOr(key: String, default: Long): Long {
        val value = get(key) ?: return default
        if (value is JsonNull) return default
        return (value as? JsonPrimitive)?.long ?: throw SnapshotRejected("'$key' is not a number")
    }

    private fun JsonObject.boolOr(key: String, default: Boolean): Boolean {
        val value = get(key) ?: return default
        if (value is JsonNull) return default
        return (value as? JsonPrimitive)?.boolean ?: throw SnapshotRejected("'$key' is not a boolean")
    }

    private fun JsonObject.arrayOrNull(key: String): JsonArray? {
        val value = get(key) ?: return null
        if (value is JsonNull) return null
        return value as? JsonArray ?: throw SnapshotRejected("'$key' is not an array")
    }

    private fun JsonObject.objectOrNull(key: String): JsonObject? {
        val value = get(key) ?: return null
        if (value is JsonNull) return null
        return value as? JsonObject ?: throw SnapshotRejected("'$key' is not an object")
    }

    private fun JsonObject.objectOr(key: String): JsonObject = objectOrNull(key) ?: JsonObject(emptyMap())

    private fun JsonObject.items(key: String): List<JsonObject> = req(key).asArray(key).map { it.asObject(key) }

    private fun JsonObject.itemsOrEmpty(key: String): List<JsonObject> =
        arrayOrNull(key)?.map { it.asObject(key) } ?: emptyList()

    private fun JsonObject.strings(key: String): List<String> =
        arrayOrNull(key)?.map { it.asString(key) } ?: emptyList()

    private fun JsonElement.asString(context: String): String =
        (this as? JsonPrimitive)?.takeIf { it.isString }?.content
            ?: throw SnapshotRejected("'$context' is not a string")

    private fun JsonElement.asObject(context: String): JsonObject =
        this as? JsonObject ?: throw SnapshotRejected("'$context' is not an object")

    private fun JsonElement.asArray(context: String): JsonArray =
        this as? JsonArray ?: throw SnapshotRejected("'$context' is not an array")

    private fun <E : Enum<E>> JsonObject.enum(key: String, values: List<E>): E {
        val name = text(key)
        return values.firstOrNull { it.name == name }
            ?: throw SnapshotRejected("unknown value '$name' for '$key'")
    }

    private fun <E : Enum<E>> JsonObject.enumOr(key: String, values: List<E>, default: E): E {
        val name = textOrNull(key) ?: return default
        return values.firstOrNull { it.name == name }
            ?: throw SnapshotRejected("unknown value '$name' for '$key'")
    }
}
