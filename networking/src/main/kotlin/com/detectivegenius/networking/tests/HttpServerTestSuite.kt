package com.detectivegenius.networking.tests

import com.detectivegenius.networking.server.EmbeddedHttpServer
import java.net.HttpURLConnection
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

private class HttpResult(val status: Int, val body: String)

private fun request(port: Int, path: String, method: String, body: String? = null): HttpResult {
    val connection = URL("http://127.0.0.1:$port$path").openConnection() as HttpURLConnection
    connection.requestMethod = method
    connection.connectTimeout = 3000
    connection.readTimeout = 3000
    if (body != null) {
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", "application/json")
        connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
    }
    val status = connection.responseCode
    val stream = if (status in 200..299) connection.inputStream else connection.errorStream
    val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
    connection.disconnect()
    return HttpResult(status, text)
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

    println("=== ALL HTTP SERVER TESTS PASSED SUCCESSFULLY! ===")
}

private fun withServer(block: (Int) -> Unit) {
    val server = EmbeddedHttpServer(preferredPort = 0)
    val port = server.start(roomId = "DG-TEST", name = "Test Room", initialRoomStateJson = """{"phase":"lobby"}""")
    try {
        block(port)
    } finally {
        server.stop()
    }
}

private fun testJoinHonoursTheClientsPlayerId() = withServer { port ->
    // A V2 client keeps its own id so that a restart can reclaim its seat.
    val first = request(port, "/api/join", "POST", """{"playerId":"p_seat1","nickname":"A"}""")
    checkEquals(200, first.status, "join should succeed")
    checkEquals("p_seat1", field(first.body, "playerId"), "the server must honour the client's id")

    // Joining again with the same id is idempotent: that is what rejoin-after-kill
    // relies on (CLI-2).
    val again = request(port, "/api/join", "POST", """{"playerId":"p_seat1","nickname":"A"}""")
    checkEquals("p_seat1", field(again.body, "playerId"), "rejoin must keep the same seat")

    // V1 sends `id` inside its player block; it must keep working.
    val legacy = request(port, "/api/join", "POST", """{"player":{"id":"p_v1seat","nickname":"V1"}}""")
    checkEquals("p_v1seat", field(legacy.body, "playerId"), "V1's id field must still be honoured")
}

private fun testJoinAssignsWhenNoUsableIdIsSupplied() = withServer { port ->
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

private fun testUnknownPlayerIsReportedInsteadOfSilentlyAccepted() = withServer { port ->
    request(port, "/api/join", "POST", """{"playerId":"p_known","nickname":"A"}""")

    val known = request(port, "/api/action", "POST", """{"playerId":"p_known","type":"ready"}""")
    checkEquals(200, known.status, "an action from a known player must be accepted")

    val unknown = request(port, "/api/action", "POST", """{"playerId":"p_stranger","type":"ready"}""")
    checkEquals(409, unknown.status, "an action from an unknown player must not answer 200")
    check(unknown.body.contains("UNKNOWN_PLAYER"), "the answer must name the reason: ${unknown.body}")
    check(unknown.body.contains("\"applied\":true"), "and must say whether it was queued anyway")

    // Polling is what registers a player who has not joined (V1's host device does
    // exactly this), so the same action must then be accepted.
    request(port, "/api/poll?playerId=p_selfregistered", "GET")
    val afterPoll = request(port, "/api/action", "POST", """{"playerId":"p_selfregistered","type":"ready"}""")
    checkEquals(200, afterPoll.status, "a player who has polled is known")
}

private fun testPayloadLimitStillHolds() = withServer { port ->
    val huge = """{"nickname":"""" + "x".repeat(1024 * 1024 + 64) + """"}"""
    val rejected = request(port, "/api/join", "POST", huge)
    checkEquals(413, rejected.status, "a body over 1 MB must be refused")
    check(rejected.body.contains("PAYLOAD_TOO_LARGE"), "and say why: ${rejected.body}")
}
