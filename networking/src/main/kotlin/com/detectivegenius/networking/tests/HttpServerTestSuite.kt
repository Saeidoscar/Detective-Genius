package com.detectivegenius.networking.tests

import com.detectivegenius.networking.server.EmbeddedHttpServer
import java.net.HttpURLConnection
import java.net.Socket
import java.net.URL

/**
 * The `EmbeddedHttpServer` had no tests at all: it was written, shipped in the
 * APK, and never exercised by anything but a human with a phone. The M4
 * prototype found its real behaviour, and register item ENG-2 came straight out
 * of that — `/api/join` ignored the client's id and every unknown action
 * answered 200 and changed nothing.
 *
 * These tests start the real server on an ephemeral port and talk to it over
 * real HTTP, because the defect was in the wire contract and a unit test of a
 * function would not have caught it.
 */

private fun check(condition: Boolean, message: String) {
    if (!condition) throw AssertionError("ASSERTION FAILED: $message")
}

private fun checkEquals(expected: Any?, actual: Any?, message: String) {
    if (expected != actual) {
        throw AssertionError("ASSERTION FAILED: expected '$expected', got '$actual'. $message")
    }
}

private class HttpResult(
    val status: Int,
    val body: String,
    private val headers: Map<String, String> = emptyMap(),
) {
    fun header(name: String): String? = headers[name.lowercase()]
}

private fun request(
    port: Int,
    path: String,
    method: String,
    body: String? = null,
    requestHeaders: Map<String, String> = emptyMap(),
): HttpResult {
    val connection = URL("http://127.0.0.1:$port$path").openConnection() as HttpURLConnection
    connection.requestMethod = method
    connection.connectTimeout = 3000
    connection.readTimeout = 3000
    for ((name, value) in requestHeaders) connection.setRequestProperty(name, value)
    if (body != null) {
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", "application/json")
        connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
    }
    val status = connection.responseCode
    val stream = if (status in 200..299) connection.inputStream else connection.errorStream
    val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
    val headers = connection.headerFields
        .filterKeys { it != null }
        .mapKeys { it.key.lowercase() }
        .mapValues { it.value.joinToString(", ") }
    connection.disconnect()
    return HttpResult(status, text, headers)
}

private fun requestWithOrigin(port: Int, origin: String, body: String): Int {
    val bodyBytes = body.toByteArray(Charsets.UTF_8)
    return Socket("127.0.0.1", port).use { socket ->
        socket.soTimeout = 3000
        val output = socket.getOutputStream()
        val headers = "POST /api/action HTTP/1.1\r\n" +
            "Host: 127.0.0.1:$port\r\n" +
            "Origin: $origin\r\n" +
            "Content-Type: application/json\r\n" +
            "Content-Length: ${bodyBytes.size}\r\n" +
            "Connection: close\r\n\r\n"
        output.write(headers.toByteArray(Charsets.ISO_8859_1))
        output.write(bodyBytes)
        output.flush()
        socket.getInputStream().bufferedReader(Charsets.ISO_8859_1).readLine()
            .split(" ").getOrNull(1)?.toIntOrNull() ?: error("invalid HTTP status line")
    }
}

private fun field(json: String, name: String): String =
    Regex("\"$name\"\\s*:\\s*\"([^\"]*)\"").find(json)?.groupValues?.get(1) ?: ""

fun main() {
    println("=== STARTING EMBEDDED HTTP SERVER TEST SUITE ===")

    testJoinHonoursTheClientsPlayerId()
    println("✓ testJoinHonoursTheClientsPlayerId passed")

    testJoinAssignsWhenNoUsableIdIsSupplied()
    println("✓ testJoinAssignsWhenNoUsableIdIsSupplied passed")

    testUnknownPlayerIsReportedInsteadOfSilentlyAccepted()
    println("✓ testUnknownPlayerIsReportedInsteadOfSilentlyAccepted passed")

    testPayloadLimitStillHolds()
    println("✓ testPayloadLimitStillHolds passed")

    testRefusingAHugeBodyDoesNotWaitForIt()
    println("✓ testRefusingAHugeBodyDoesNotWaitForIt passed")

    testPersianBodiesAreReadByTheirByteLength()
    println("✓ testPersianBodiesAreReadByTheirByteLength passed")

    testGuestsOnlyEverSeeThePublicProjection()
    println("✓ testGuestsOnlyEverSeeThePublicProjection passed")

    testPollIsConditionalOnTheStateFingerprint()
    println("✓ testPollIsConditionalOnTheStateFingerprint passed")

    println("=== ALL HTTP SERVER TESTS PASSED SUCCESSFULLY! ===")
}

private fun withServer(block: (EmbeddedHttpServer, Int) -> Unit) {
    val server = EmbeddedHttpServer(preferredPort = 0)
    val port = server.start(roomId = "DG-TEST", name = "Test Room", initialRoomStateJson = """{"phase":"lobby"}""")
    try {
        block(server, port)
    } finally {
        server.stop()
    }
}

private fun testJoinHonoursTheClientsPlayerId() = withServer { _, port ->
    val first = request(port, "/api/join", "POST", """{"playerId":"p_seat1","nickname":"A"}""")
    checkEquals(200, first.status, "join should succeed")
    checkEquals("p_seat1", field(first.body, "playerId"), "the server must honour the client's id")

    val token = field(first.body, "sessionToken")
    check(token.length >= 40, "join must issue a cryptographically random session token")
    val stolenIdentity = request(port, "/api/join", "POST", """{"playerId":"p_seat1","nickname":"Impersonator"}""")
    check(field(stolenIdentity.body, "playerId") != "p_seat1", "another client must not claim an occupied id")

    val again = request(
        port,
        "/api/join",
        "POST",
        """{"playerId":"p_seat1","nickname":"A"}""",
        mapOf("Authorization" to "Bearer $token"),
    )
    checkEquals("p_seat1", field(again.body, "playerId"), "the session token must reclaim the same seat")
    checkEquals(token, field(again.body, "sessionToken"), "rejoin must preserve the session token")

    // V1 sends `id` inside its player block; it must keep working.
    val legacy = request(port, "/api/join", "POST", """{"player":{"id":"p_v1seat","nickname":"V1"}}""")
    checkEquals("p_v1seat", field(legacy.body, "playerId"), "V1's id field must still be honoured")
}

private fun testJoinAssignsWhenNoUsableIdIsSupplied() = withServer { _, port ->
    val anonymous = request(port, "/api/join", "POST", """{"nickname":"B"}""")
    checkEquals(200, anonymous.status, "a join without an id must still succeed")
    val assigned = field(anonymous.body, "playerId")
    check(assigned.startsWith("p_"), "the server must assign an id, got '$assigned'")

    // An id is echoed into a JSON response, so it may not carry quotes or spaces.
    val hostile = request(port, "/api/join", "POST", """{"playerId":"p1\" , \"x\":\"y","nickname":"C"}""")
    checkEquals(200, hostile.status, "a malformed id is replaced, not fatal")
    val safe = field(hostile.body, "playerId")
    check(!safe.contains("\"") && !safe.contains(" "), "assigned id must be safe to echo, got '$safe'")
    check(safe != "p1", "a malformed id must not be adopted verbatim")
}

private fun testUnknownPlayerIsReportedInsteadOfSilentlyAccepted() = withServer { server, port ->
    val join = request(port, "/api/join", "POST", """{"playerId":"p_known","nickname":"A"}""")
    val token = field(join.body, "sessionToken")

    val known = request(
        port,
        "/api/action",
        "POST",
        """{"playerId":"p_known","type":"ready"}""",
        mapOf("Authorization" to "Bearer $token"),
    )
    checkEquals(200, known.status, "an action from a known player must be accepted")
    server.drainPendingActions()

    val unknown = request(port, "/api/action", "POST", """{"playerId":"p_stranger","type":"ready"}""")
    checkEquals(409, unknown.status, "an action from an unknown player must not answer 200")
    check(unknown.body.contains("UNKNOWN_PLAYER"), "the answer must name the reason: ${unknown.body}")
    check(unknown.body.contains("\"applied\":false"), "an unknown action must not be queued")
    check(!server.drainPendingActions().contains("p_stranger"), "unknown actions must never reach the host")

    val missing = request(port, "/api/action", "POST", """{"type":"CHAT","text":"unauthenticated"}""")
    checkEquals(409, missing.status, "an action with no player id must be rejected")

    val missingToken = request(port, "/api/action", "POST", """{"playerId":"p_known","type":"CHAT","text":"spoof"}""")
    checkEquals(409, missingToken.status, "a known player id alone must not authorize an action")
    val invalidToken = request(
        port,
        "/api/action",
        "POST",
        """{"playerId":"p_known","type":"CHAT"}""",
        mapOf("Authorization" to "Bearer not-a-token"),
    )
    checkEquals(409, invalidToken.status, "an invalid token must not authorize an action")
    check(server.drainPendingActions() == "[]", "rejected requests must not reach the host queue")
    val unauthedPoll = request(port, "/api/poll?playerId=p_known&sessionToken=$token", "GET")
    checkEquals(409, unauthedPoll.status, "a known player id alone must not authorize polling")
    val authenticatedPoll = request(
        port,
        "/api/poll?playerId=p_known",
        "GET",
        requestHeaders = mapOf("Authorization" to "Bearer $token"),
    )
    checkEquals(200, authenticatedPoll.status, "poll tokens must be read from Authorization, not the URL")
    val deniedOrigin = requestWithOrigin(
        port,
        "https://attacker.example",
        """{"playerId":"p_known","type":"ready"}""",
    )
    checkEquals(403, deniedOrigin, "browser requests from arbitrary origins must be denied")
    val preflight = Socket("127.0.0.1", port).use { socket ->
        socket.soTimeout = 3000
        val request = "OPTIONS /api/poll HTTP/1.1\r\n" +
            "Host: 127.0.0.1:$port\r\n" +
            "Origin: http://localhost:5173\r\n" +
            "Access-Control-Request-Headers: authorization,content-type\r\n" +
            "Connection: close\r\n\r\n"
        socket.getOutputStream().write(request.toByteArray(Charsets.ISO_8859_1))
        socket.getOutputStream().flush()
        socket.getInputStream().bufferedReader(Charsets.ISO_8859_1).use { it.readText() }
    }
    check(preflight.startsWith("HTTP/1.1 204"), "an allowed browser origin must pass preflight: $preflight")
    check(
        Regex("(?im)^Access-Control-Allow-Headers:.*Authorization").containsMatchIn(preflight),
        "preflight must explicitly allow the Authorization header: $preflight",
    )
    val hostAction = request(port, "/api/host/action", "POST", """{"playerId":"p_host","type":"host-only"}""")
    checkEquals(200, hostAction.status, "loopback host actions must use the separate host-only route")
}

private fun testPayloadLimitStillHolds() = withServer { _, port ->
    val huge = """{"nickname":"""" + "x".repeat(1024 * 1024 + 64) + """"}"""
    // Repeated on purpose. The server used to answer 413 and close the socket
    // while the client was still uploading, so the client got a reset in the
    // middle of its write — an intermittent "Error writing to server" that made
    // this job red on CI but green on a fast laptop. It now drains the rest of
    // the body (up to a cap) before closing, so every one of these must end with
    // our 413 rather than a broken connection.
    repeat(3) { attempt ->
        val rejected = request(port, "/api/join", "POST", huge)
        checkEquals(413, rejected.status, "a body over 1 MB must be refused (attempt ${attempt + 1})")
        check(rejected.body.contains("PAYLOAD_TOO_LARGE"), "and say why: ${rejected.body}")
    }

    // ...and refusing a body must not take the server down with it.
    val after = request(port, "/api/ping", "GET")
    checkEquals(200, after.status, "the server must keep answering after a refused upload")
}

/**
 * A refusal must not wait for a body that will never arrive: `Content-Length`
 * is the client's claim, and a hostile client can claim 10 MB and send nothing.
 * The drain is capped and bounded by a short socket timeout.
 */
private fun testRefusingAHugeBodyDoesNotWaitForIt() = withServer { _, port ->
    java.net.Socket("127.0.0.1", port).use { socket ->
        socket.soTimeout = 6000
        val started = System.currentTimeMillis()
        val out = socket.getOutputStream()
        out.write("POST /api/join HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 10485760\r\n\r\n".toByteArray(Charsets.US_ASCII))
        out.flush()
        val answer = socket.getInputStream().bufferedReader().use { it.readText() }
        val elapsed = System.currentTimeMillis() - started
        check(answer.contains("413"), "a refused body must answer 413, got: ${answer.take(80)}")
        check(elapsed < 5000, "and must not wait for a body that is not coming (${elapsed} ms)")
    }
}

/**
 * Persian is the app's default language, so almost every string a player sends
 * is multi-byte UTF-8 — in the nickname, the chat, the deduction. The body used
 * to be read with a `Reader` over the socket, which counts *characters* while
 * `Content-Length` counts *bytes*: after two bytes per letter the server waited
 * for characters that would never arrive, sat on its 8 s socket timeout, and
 * dropped the request with no response at all. On a phone that looks like
 * "joining takes forever, then the lobby never updates".
 */
private fun testPersianBodiesAreReadByTheirByteLength() {
    val server = EmbeddedHttpServer(preferredPort = 0)
    val port = server.start(
        roomId = "DG-TEST",
        name = "اتاق کارآگاهان",
        initialRoomStateJson = """{"phase":"lobby"}"""
    )
    try {
        val nickname = "سارا"
        val started = System.currentTimeMillis()
        val join = request(port, "/api/join", "POST", """{"playerId":"p_fa","roomId":"DG-TEST","nickname":"$nickname"}""")
        val elapsed = System.currentTimeMillis() - started
        checkEquals(200, join.status, "a Persian join must be answered, not dropped")
        check(elapsed < 2000, "and answered at once, not after a socket timeout ($elapsed ms)")
        checkEquals(nickname, field(join.body, "nickname").ifEmpty { field(server.drainPendingJoins(), "nickname") },
            "the nickname must survive the wire intact")

        val chat = "سلام، من کارآگاهم"
        val token = field(join.body, "sessionToken")
        val action = request(
            port,
            "/api/action",
            "POST",
            """{"playerId":"p_fa","type":"CHAT","text":"$chat"}""",
            mapOf("Authorization" to "Bearer $token"),
        )
        checkEquals(200, action.status, "a Persian chat must be accepted")
        check(server.drainPendingActions().contains(chat), "and reach the host unspoiled")
    } finally {
        server.stop()
    }
}

/**
 * HOST-01: every guest used to receive the host's whole state, including
 * `jokerPlayerId` — so every player's bundle knew who the Joker was.
 *
 * The server now has a notion of a guest-visible projection. These tests are the
 * boundary: once a projection is published, the private state must be
 * unreachable from every endpoint a guest can call, including after the host
 * syncs again.
 */
private fun testGuestsOnlyEverSeeThePublicProjection() = withServer { _, port ->
    val privateState = """{"phase":"investigation","jokerPlayerId":"p_joker","realPlayers":[{"id":"p1","nickname":"A"}]}"""
    val publicState = """{"phase":"investigation","jokerPlayerId":"","publicView":true,"realPlayers":[{"id":"p1","nickname":"A"}]}"""

    // Fail closed: with no public projection, guest endpoints must never see
    // the private host state.
    request(port, "/api/sync", "POST", """{"roomId":"DG-TEST","gameState":$privateState}""")
    val join = request(port, "/api/join", "POST", """{"playerId":"p1"}""")
    val token = field(join.body, "sessionToken")
    val legacy = request(port, "/api/poll?playerId=p1&sessionToken=$token", "GET")
    check(!legacy.body.contains("p_joker"), "before a projection exists, private state must not be served")
    checkEquals(409, legacy.status, "a query-string token must no longer authorize a poll")

    val published = request(port, "/api/sync/public", "POST", publicState)
    checkEquals(200, published.status, "publishing a projection must succeed")

    val polled = request(
        port,
        "/api/poll?playerId=p1",
        "GET",
        requestHeaders = mapOf("Authorization" to "Bearer $token"),
    )
    check(!polled.body.contains("p_joker"), "a guest poll must never carry the Joker id: ${polled.body}")
    check(polled.body.contains("publicView"), "a guest poll must carry the projection")

    // A later private sync must not put the leak back in front of guests.
    request(port, "/api/sync", "POST", """{"roomId":"DG-TEST","gameState":$privateState}""")
    val after = request(
        port,
        "/api/poll?playerId=p1",
        "GET",
        requestHeaders = mapOf("Authorization" to "Bearer $token"),
    )
    check(!after.body.contains("p_joker"), "the private state must not reappear after a sync")

    // Join and action responses go to guests too, so they get the projection.
    val joined = request(port, "/api/join", "POST", """{"playerId":"p2","nickname":"B"}""")
    check(!joined.body.contains("p_joker"), "a join response must not carry the Joker id")
    val joinToken = field(joined.body, "sessionToken")
    val acted = request(
        port,
        "/api/action",
        "POST",
        """{"playerId":"p2","type":"ready"}""",
        mapOf("Authorization" to "Bearer $joinToken"),
    )
    check(!acted.body.contains("p_joker"), "an action response must not carry the Joker id")

    // An empty projection is refused rather than silently clearing the boundary.
    val empty = request(port, "/api/sync/public", "POST", "")
    checkEquals(400, empty.status, "an empty projection must be rejected")
    val still = request(
        port,
        "/api/poll?playerId=p1",
        "GET",
        requestHeaders = mapOf("Authorization" to "Bearer $token"),
    )
    check(!still.body.contains("p_joker"), "and the boundary must survive the rejected call")
}

/**
 * V-6, server half: an unchanged state can be answered with 304 instead of
 * repeating the whole board. It is opt-in, so V1 keeps receiving full responses.
 */
private fun testPollIsConditionalOnTheStateFingerprint() = withServer { _, port ->
    val join = request(port, "/api/join", "POST", """{"playerId":"p1"}""")
    val token = field(join.body, "sessionToken")
    val state = """{"phase":"lobby","realPlayers":[{"id":"p1","nickname":"A"}]}"""
    request(port, "/api/sync/public", "POST", state)

    // A caller that does not send If-None-Match always gets the body.
    val auth = mapOf("Authorization" to "Bearer $token")
    val plain = request(port, "/api/poll?playerId=p1", "GET", requestHeaders = auth)
    checkEquals(200, plain.status, "a plain poll is a 200")
    val etag = plain.header("ETag")
    check(etag != null && etag.startsWith("\"s-"), "a poll must carry a state ETag, got $etag")

    // The same state with a matching ETag is a 304 with no body.
    val conditional = request(
        port,
        "/api/poll?playerId=p1",
        "GET",
        requestHeaders = auth + ("If-None-Match" to etag!!),
    )
    checkEquals(304, conditional.status, "an unchanged state must answer 304")
    checkEquals("", conditional.body, "a 304 must carry no body")
    checkEquals(etag, conditional.header("ETag"), "a 304 must repeat the ETag")

    // A changed state invalidates it.
    val changed = """{"phase":"investigation","realPlayers":[{"id":"p1","nickname":"A"}]}"""
    request(port, "/api/sync/public", "POST", changed)
    val fresh = request(
        port,
        "/api/poll?playerId=p1",
        "GET",
        requestHeaders = auth + ("If-None-Match" to etag),
    )
    checkEquals(200, fresh.status, "a changed state must answer 200")
    check(fresh.header("ETag") != etag, "a changed state must carry a new ETag")
}
