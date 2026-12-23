package com.detectivegenius.networking.tests

import com.detectivegenius.networking.server.DetectiveHostServer
import com.detectivegenius.networking.server.EmbeddedHttpServer
import com.detectivegenius.networking.server.HostHttpGateway
import com.detectivegenius.networking.server.MiniJson
import java.net.HttpURLConnection
import java.net.URL

/**
 * The V2 host over real HTTP.
 *
 * Until now the authoritative host (`DetectiveHostServer`) could only be reached
 * from inside the same JVM: the rules, sessions, rate limits and per-player
 * projections existed, but a phone on the Wi-Fi had no way in, and the HTTP
 * server V1 ships is a state relay with no authority at all. `HostHttpGateway`
 * is the wire, and this suite walks it the way a player does — join, ready,
 * start, questions, answers, investigation, guesses, chat — over sockets.
 *
 * What these tests are for, in order:
 *  - the wire is authoritative (the engine decides, the client is told);
 *  - the projection holds over HTTP (a detective's payload carries no Joker
 *    identity, no complete database, and no post-game reveal);
 *  - the session, not the request body, decides who you are;
 *  - failures are refusals, not silent 200s.
 */

private class Answer(val status: Int, val body: String) {
    fun json(): Map<String, Any?> = MiniJson.parseObject(body)
    @Suppress("UNCHECKED_CAST")
    fun view(): Map<String, Any?> = json()["view"] as Map<String, Any?>
    @Suppress("UNCHECKED_CAST")
    fun events(): List<Map<String, Any?>> = (json()["events"] as? List<*>)?.map { it as Map<String, Any?> } ?: emptyList()
}

private fun call(
    port: Int,
    path: String,
    method: String = "GET",
    body: String? = null,
    session: String? = null
): Answer {
    val connection = URL("http://127.0.0.1:$port$path").openConnection() as HttpURLConnection
    connection.requestMethod = method
    connection.connectTimeout = 3000
    connection.readTimeout = 5000
    if (session != null) connection.setRequestProperty("X-DG-Session", session)
    if (body != null) {
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
        connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
    }
    val status = connection.responseCode
    val stream = if (status in 200..299) connection.inputStream else connection.errorStream
    val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
    connection.disconnect()
    return Answer(status, text)
}

private fun fail(message: String): Nothing = throw AssertionError("ASSERTION FAILED: $message")

private fun expect(condition: Boolean, message: String) {
    if (!condition) fail(message)
}

private fun expectStatus(expected: Int, answer: Answer, what: String) {
    if (answer.status != expected) {
        fail("$what: expected HTTP $expected, got ${answer.status} — ${answer.body.take(300)}")
    }
}

private class Seat(val playerId: String, val session: String) {
    fun view(port: Int): Map<String, Any?> = call(port, "/api/v2/state", session = session).view()
}

private class Match(val port: Int, val server: EmbeddedHttpServer, val host: Seat, val others: List<Seat>) {
    val all: List<Seat> get() = listOf(host) + others
}

private fun join(port: Int, playerId: String, nickname: String): Seat {
    val answer = call(
        port, "/api/v2/join", "POST",
        """{"playerId":"$playerId","nickname":"$nickname","avatarId":"detective","pin":"1234"}"""
    )
    expectStatus(200, answer, "join $nickname")
    val session = answer.json()["session"] as? String ?: fail("join must return a session token")
    expect(session.length >= 8, "a session token must be opaque and non-trivial, got '$session'")
    expect(answer.json()["playerId"] == playerId, "the host must keep the requested player id")
    return Seat(playerId, session)
}

/** Starts a real server on an ephemeral port, with the gateway attached. */
private fun withMatch(playerCount: Int, block: (Match) -> Unit) {
    val host = DetectiveHostServer(roomPin = "1234", hostPlayerId = "p_host")
    host.start()
    val server = EmbeddedHttpServer(preferredPort = 0)
    server.hostGateway = HostHttpGateway(host)
    val port = server.start(roomId = "DG-HTTP", name = "HTTP Match", password = "1234", hostNick = "Host")
    try {
        val seats = (0 until playerCount).map { index ->
            val id = if (index == 0) "p_host" else "p_${index + 1}"
            join(port, id, if (index == 0) "Host" else "Player ${index + 1}")
        }
        // Seat 0 is the host: it joined like everyone else, because the host is a
        // player. There is no special wire path for it.
        block(Match(port, server, seats.first(), seats.drop(1)))
    } finally {
        server.stop()
        host.stop()
    }
}

// ---------------------------------------------------------------- the tests

/**
 * A lobby projection is a lobby projection: names, readiness, nothing else.
 * In particular it must not contain a single Joker field, because in the lobby
 * nobody — not even the host's client — needs to know who the Joker will be.
 */
private fun testJoinIssuesSessionsAndProjectsTheLobby() = withMatch(4) { match ->
    val first = call(match.port, "/api/v2/state", session = match.others.first().session).view()
    val players = first["players"] as List<*>
    expect(players.size == 4, "every player must see all four seats, saw ${players.size}")
    expect(first["phase"] == "QUESTION_CREATION" || first["phase"] == "LOBBY", "lobby phase on the wire")
    expect(first["roomPin"] == "1234", "the view carries the room pin")

    // Distinct seats, distinct tokens.
    val tokens = match.all.map { it.session }
    expect(tokens.toSet().size == tokens.size, "each player gets its own session token")

    // No Joker material for anybody before the game starts.
    for (seat in match.all) {
        val body = call(match.port, "/api/v2/state", session = seat.session).body
        expect(!body.contains("jokerCompleteDatabase"), "the lobby must not mention the Joker's database")
        expect(!body.contains("jokerReveal"), "the lobby must not carry a post-game reveal")
    }

    val health = call(match.port, "/api/v2/health").json()
    expect(health["phase"] != null, "health reports a phase")
    expect(health["players"] == 4.0, "health counts the seats, got ${health["players"]}")
}

/** No token, a stale token, or somebody else's id: all refused, nothing applied. */
private fun testSessionsAreRequiredAndBoundToThePlayer() = withMatch(3) { match ->
    expectStatus(401, call(match.port, "/api/v2/state"), "state without a session")
    expectStatus(401, call(match.port, "/api/v2/state", session = "not-a-real-token"), "state with a forged session")
    expectStatus(
        401,
        call(match.port, "/api/v2/intent", "POST", """{"type":"ready","isReady":true}"""),
        "intent without a session"
    )

    // The token says who you are; a body that claims otherwise is refused even
    // though the claimed player exists and is in the room.
    val victim = match.others.first()
    val impostor = match.others.last()
    val forged = call(
        match.port, "/api/v2/intent", "POST",
        """{"type":"ready","isReady":true,"playerId":"${victim.playerId}"}""",
        session = impostor.session
    )
    expectStatus(403, forged, "an intent that claims another player")

    val victimView = victim.view(match.port)
    val victimRow = (victimView["players"] as List<*>)
        .map { it as Map<*, *> }
        .first { it["id"] == victim.playerId }
    expect(victimRow["isReady"] != true, "the refused intent must not have made the victim ready")
}

/** Only the host starts the match, and a refusal changes no state. */
private fun testOnlyTheHostStartsTheMatch() = withMatch(4) { match ->
    match.all.forEach { seat ->
        expectStatus(200, call(match.port, "/api/v2/intent", "POST", """{"type":"ready","isReady":true}""", seat.session), "ready")
    }
    val guestStart = call(match.port, "/api/v2/intent", "POST", """{"type":"start"}""", match.others.first().session)
    expect(guestStart.status == 403 || guestStart.status == 409, "a guest cannot start the match, got ${guestStart.status}")
    expect(call(match.port, "/api/v2/health").json()["phase"] == "LOBBY", "a refused start leaves the lobby alone")

    expectStatus(200, call(match.port, "/api/v2/intent", "POST", """{"type":"start"}""", match.host.session), "host start")
    expect(call(match.port, "/api/v2/health").json()["phase"] == "QUESTION_CREATION", "the host's start moves the phase")
}

/**
 * The whole pre-game, over sockets: ready, start, three questions each, the
 * answers the host assigned to you, then a live investigation with exactly one
 * sealed package per player and a real deadline.
 */
private fun testAFullMatchReachesInvestigationOverHttp() = withMatch(4) { match ->
    match.all.forEach { seat -> call(match.port, "/api/v2/intent", "POST", """{"type":"ready","isReady":true}""", seat.session) }
    expectStatus(200, call(match.port, "/api/v2/intent", "POST", """{"type":"start"}""", match.host.session), "start")

    for (seat in match.all) {
        val body = """{"type":"questions","questions":["Q1 from ${seat.playerId}","Q2 from ${seat.playerId}","Q3 from ${seat.playerId}"]}"""
        expectStatus(200, call(match.port, "/api/v2/intent", "POST", body, seat.session), "questions from ${seat.playerId}")
    }
    expect(call(match.port, "/api/v2/health").json()["phase"] == "ANSWERING", "the last question set moves the phase to ANSWERING")

    for (seat in match.all) {
        val assigned = seat.view(match.port)["assignedQuestionsToAnswer"] as List<*>
        expect(assigned.size == 3, "${seat.playerId} must be given three questions to answer, got ${assigned.size}")
        val answers = assigned.associate { question ->
            val id = (question as Map<*, *>)["id"] as String
            id to "Answer from ${seat.playerId}"
        }
        // Built with the writer, not by hand: escaping a JSON envelope by string
        // concatenation is how test suites start lying about production.
        val body = MiniJson.write(mapOf("type" to "answers", "answers" to answers))
        expectStatus(200, call(match.port, "/api/v2/intent", "POST", body, seat.session), "answers from ${seat.playerId}")
    }

    expect(call(match.port, "/api/v2/health").json()["phase"] == "INVESTIGATION", "the last answer set opens the investigation")
    for (seat in match.all) {
        val view = seat.view(match.port)
        val packages = view["receivedPackages"] as List<*>
        expect(packages.size == 1, "${seat.playerId} must hold exactly one package, got ${packages.size}")
        val round = view["roundState"] as Map<*, *>
        expect(round["currentRound"] == "ROUND_1", "the investigation starts in round 1")
        expect((round["deadlineEpochMillis"] as Double) > 0.0, "the round carries an authoritative deadline")
        // A sealed package names nobody: no authorId, no answererId, ever.
        val packageJson = MiniJson.write(packages.first())
        expect(!packageJson.contains("authorId") && !packageJson.contains("answererId"), "a package must not name its author or answerer")
    }
}

/**
 * HOST-01 over the wire.
 *
 * Two disclosures are asserted together, because they pull in opposite
 * directions. The Joker's *identity* material — the dossier, the commission
 * letter, the post-game reveal — reaches exactly one player. The Joker's *stake* —
 * how many eliminations he needs, how many he has, whether the one-shot wave has
 * been spent — reaches everybody, because a table that cannot see the number
 * cannot be expected to stop voting him out by acclamation.
 */
private fun testOnlyTheJokerReceivesTheDatabase() = withMatch(4) { match ->
    match.all.forEach { seat -> call(match.port, "/api/v2/intent", "POST", """{"type":"ready","isReady":true}""", seat.session) }
    call(match.port, "/api/v2/intent", "POST", """{"type":"start"}""", match.host.session)

    var jokers = 0
    for (seat in match.all) {
        val body = call(match.port, "/api/v2/state", session = seat.session).body
        if (body.contains("\"isJoker\":true")) {
            jokers++
            expect(body.contains("jokerCompleteDatabase"), "the Joker must receive the complete database")
            expect(body.contains("jokerLetter"), "and their commission letter")
        } else {
            expect(!body.contains("jokerCompleteDatabase"), "a detective must never receive the Joker's database")
            expect(!body.contains("jokerLetter"), "nor the Joker's commission")
            expect(!body.contains("jokerReveal"), "nor the post-game reveal early")
        }
        // The stake is public: every seat sees the number and the count.
        expect(body.contains("\"jokerTarget\""), "every player must see how many eliminations the Joker needs")
        expect(body.contains("\"eligibleEliminationCount\""), "and how many have happened")
        expect(body.contains("\"collectivePenaltyServed\""), "and whether the half-wave is still armed")
    }
    expect(jokers == 1, "exactly one player is the Joker, found $jokers")
}

/**
 * A guess is evaluated by the host and reported honestly: a wrong guess costs a
 * mistake, and the client is told rather than left to infer it.
 */
private fun testGuessesAreEvaluatedByTheHost() = withMatch(4) { match ->
    match.all.forEach { seat -> call(match.port, "/api/v2/intent", "POST", """{"type":"ready","isReady":true}""", seat.session) }
    call(match.port, "/api/v2/intent", "POST", """{"type":"start"}""", match.host.session)
    for (seat in match.all) {
        val questions = listOf("Who answered ${seat.playerId}'s first question?", "Who answered the second?", "And the third?")
        expectStatus(
            200,
            call(match.port, "/api/v2/intent", "POST",
                MiniJson.write(mapOf("type" to "questions", "questions" to questions)), seat.session),
            "questions from ${seat.playerId}"
        )
    }
    for (seat in match.all) {
        val assigned = seat.view(match.port)["assignedQuestionsToAnswer"] as List<*>
        val answers = assigned.associate { q -> (q as Map<*, *>)["id"] as String to "answered" }
        expectStatus(
            200,
            call(match.port, "/api/v2/intent", "POST", MiniJson.write(mapOf("type" to "answers", "answers" to answers)), seat.session),
            "answers from ${seat.playerId}"
        )
    }

    // Which seat is the Joker is decided by the host, at random, at start. The
    // test must not assume it: pick a detective from what the host says.
    val jokerSeat = match.all.firstOrNull { seat ->
        (seat.view(match.port)["isJoker"] as? Boolean) == true
    } ?: fail("the host must assign exactly one Joker before the investigation")
    val guesser = match.all.first { it.playerId != jokerSeat.playerId }

    // The Joker does not solve mysteries. Asking anyway must be refused.
    val jokerGuess = call(
        match.port, "/api/v2/intent", "POST",
        """{"type":"guess","challengeType":"Q1_WHO_ANSWERED_MY_QUESTIONS","suspectId":"${match.host.playerId}"}""",
        jokerSeat.session
    )
    expect(jokerGuess.status in 400..499, "the Joker must not be allowed to solve mysteries, got ${jokerGuess.status}")

    // A suspect who is not in the room cannot be a valid answer: the host must
    // refuse it instead of quietly charging a mistake.
    val nonsense = call(
        match.port, "/api/v2/intent", "POST",
        """{"type":"guess","challengeType":"Q1_WHO_ANSWERED_MY_QUESTIONS","suspectId":"p_nobody"}""",
        guesser.session
    )
    expect(nonsense.status in 400..499, "an unknown suspect must be refused, got ${nonsense.status}")

    val before = guesser.view(match.port)["remainingMistakes"] as Double
    val real = call(
        match.port, "/api/v2/intent", "POST",
        """{"type":"guess","challengeType":"Q2_WHOSE_QUESTIONS_DID_I_ANSWER","suspectId":"${match.host.playerId}"}""",
        guesser.session
    )
    expectStatus(200, real, "a guess against a real seat")
    val result = real.json()["result"] as Map<*, *>
    val solved = result["isCorrect"] == true
    if (solved) {
        val view = guesser.view(match.port)
        expect((view["solvedChallenges"] as List<*>).contains("Q2_WHOSE_QUESTIONS_DID_I_ANSWER"), "a correct guess is recorded as solved")
    } else {
        expect(result["currentMistakes"] == 1.0, "a wrong guess costs exactly one mistake, got ${result["currentMistakes"]}")
        val after = guesser.view(match.port)["remainingMistakes"] as Double
        expect(after == before - 1, "the remaining allowance must drop by one ($before -> $after)")
    }
}

/** A retried action is applied once. A phone on a bad link retries; the game must not double it. */
private fun testRetriedIntentIsAppliedOnce() = withMatch(3) { match ->
    val seat = match.others.first()
    val messageId = "retry-" + System.nanoTime()
    val body = """{"type":"chat","text":"I am here","messageId":"$messageId"}"""
    expectStatus(200, call(match.port, "/api/v2/intent", "POST", body, seat.session), "first send")
    expectStatus(200, call(match.port, "/api/v2/intent", "POST", body, seat.session), "retried send")

    val otherSeat = match.others.last()
    // The chat arrives as an event on the next poll, not in the view. One poll
    // only: draining twice would prove nothing but the test's own haste.
    val chats = call(match.port, "/api/v2/state", session = otherSeat.session)
        .events().filter { e -> e["type"] == "chat" }
    expect(chats.size == 1, "the retried message must be delivered once, delivered ${chats.size}")
    expect(chats.first()["text"] == "I am here", "the message text must survive the wire")
}

/** A private message reaches its recipient and nobody else. */
private fun testPrivateChatIsDeliveredOnlyToItsRecipient() = withMatch(3) { match ->
    val sender = match.others.first()
    val recipient = match.others.last()
    val outsider = match.host
    val secret = "من فکر می‌کنم تو جواب سؤال من را دادی"
    expectStatus(
        200,
        call(match.port, "/api/v2/intent", "POST",
            """{"type":"chat","text":"$secret","to":"${recipient.playerId}"}""", sender.session),
        "private chat"
    )

    val recipientEvents = call(match.port, "/api/v2/state", session = recipient.session).events()
    expect(recipientEvents.any { it["type"] == "chat" && it["text"] == secret }, "the recipient must receive the message intact")

    val outsiderEvents = call(match.port, "/api/v2/state", session = outsider.session).events()
    expect(outsiderEvents.none { it["text"] == secret }, "a third player must never receive a private message")
}

/** Everything unknown is a refusal with a reason, never a 200. */
private fun testUnknownThingsFailClosed() = withMatch(3) { match ->
    expectStatus(404, call(match.port, "/api/v2/nope"), "an unknown endpoint")
    expectStatus(404, call(match.port, "/api/v2/join", "GET"), "the wrong method")

    val seat = match.others.first()
    val unknown = call(match.port, "/api/v2/intent", "POST", """{"type":"teleport"}""", seat.session)
    expectStatus(400, unknown, "an unknown intent")
    expect(unknown.json()["code"] == "UNKNOWN_INTENT", "the refusal names the reason")

    val malformed = call(match.port, "/api/v2/intent", "POST", """{"type":"ready",}""", seat.session)
    expectStatus(400, malformed, "malformed JSON")
    expect(malformed.json()["code"] == "MALFORMED_JSON", "malformed JSON is named as such")

    val wrongType = call(match.port, "/api/v2/intent", "POST", """{"type":"ready","isReady":"yes"}""", seat.session)
    expectStatus(400, wrongType, "a wrongly typed field")
}

/** V1's routes are untouched: the same server still relays for the frozen bundle. */
private fun testV1RoutesStillWorkAlongsideV2() = withMatch(3) { match ->
    expectStatus(200, call(match.port, "/api/ping"), "V1 ping")
    expectStatus(200, call(match.port, "/api/host-info"), "V1 host-info")
    val sync = call(match.port, "/api/sync", "POST", """{"roomId":"DG-HTTP"}""")
    expectStatus(200, sync, "V1 sync")
    expect(sync.json()["roomId"] == "DG-HTTP", "V1 sync still answers with the room id")
}

/** A gateway without a host says so instead of pretending. */
private fun testServerWithoutAGatewaySaysSo() {
    val server = EmbeddedHttpServer(preferredPort = 0)
    val port = server.start(roomId = "DG-RELAY")
    try {
        val answer = call(port, "/api/v2/state", session = "anything")
        expectStatus(404, answer, "no gateway attached")
        expect(answer.json()["code"] == "NO_HOST", "and it explains why")
    } finally {
        server.stop()
    }
}

/**
 * `HostMain` is the only way a human starts a host, so its argument handling is
 * tested too: a typo that silently hosts on the wrong port is a support ticket.
 */
private fun testHostMainParsesItsArguments() {
    val defaults = com.detectivegenius.networking.server.HostMain.parseArgs(emptyArray())
    expect(defaults.port == 8099, "the default port is 8099, got ${defaults.port}")
    expect(defaults.pin == null, "no pin means 'pick one', got ${defaults.pin}")

    val explicit = com.detectivegenius.networking.server.HostMain.parseArgs(
        arrayOf("--pin", "DG-1234", "--port", "0", "--nick", "Ana", "--room", "The Attic")
    )
    expect(explicit.pin == "DG-1234", "the pin must be kept verbatim")
    expect(explicit.port == 0, "port 0 means 'let the OS pick'")
    expect(explicit.hostNick == "Ana", "the host's name is theirs")
    expect(explicit.roomName == "The Attic", "the room name is theirs")

    expect(
        runCatching { com.detectivegenius.networking.server.HostMain.parseArgs(arrayOf("--port", "nope")) }.isFailure,
        "a non-numeric port is refused, not defaulted"
    )
    expect(
        runCatching { com.detectivegenius.networking.server.HostMain.parseArgs(arrayOf("--nonsense")) }.isFailure,
        "an unknown argument is refused"
    )
    expect(
        runCatching { com.detectivegenius.networking.server.HostMain.parseArgs(arrayOf("--pin")) }.isFailure,
        "a flag with no value is refused"
    )

    val pin = com.detectivegenius.networking.server.HostMain.randomPin()
    expect(Regex("^DG-[0-9]{4}$").matches(pin), "a generated pin looks like V1's, got $pin")
}

fun main() {
    println("=== STARTING V2 HOST-HTTP SUITE ===")

    testJoinIssuesSessionsAndProjectsTheLobby()
    println("✓ testJoinIssuesSessionsAndProjectsTheLobby passed")

    testSessionsAreRequiredAndBoundToThePlayer()
    println("✓ testSessionsAreRequiredAndBoundToThePlayer passed")

    testOnlyTheHostStartsTheMatch()
    println("✓ testOnlyTheHostStartsTheMatch passed")

    testAFullMatchReachesInvestigationOverHttp()
    println("✓ testAFullMatchReachesInvestigationOverHttp passed")

    testOnlyTheJokerReceivesTheDatabase()
    println("✓ testOnlyTheJokerReceivesTheDatabase passed")

    testGuessesAreEvaluatedByTheHost()
    println("✓ testGuessesAreEvaluatedByTheHost passed")

    testRetriedIntentIsAppliedOnce()
    println("✓ testRetriedIntentIsAppliedOnce passed")

    testPrivateChatIsDeliveredOnlyToItsRecipient()
    println("✓ testPrivateChatIsDeliveredOnlyToItsRecipient passed")

    testUnknownThingsFailClosed()
    println("✓ testUnknownThingsFailClosed passed")

    testV1RoutesStillWorkAlongsideV2()
    println("✓ testV1RoutesStillWorkAlongsideV2 passed")

    testServerWithoutAGatewaySaysSo()
    println("✓ testServerWithoutAGatewaySaysSo passed")

    testHostMainParsesItsArguments()
    println("✓ testHostMainParsesItsArguments passed")

    println("=== ALL V2 HOST-HTTP TESTS PASSED ===")
}
