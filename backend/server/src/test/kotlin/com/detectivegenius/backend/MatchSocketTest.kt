package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSettings
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.RateLimiter
import com.detectivegenius.backend.match.MatchService
import com.detectivegenius.backend.match.MatchSurface
import com.detectivegenius.backend.realtime.MatchHub
import com.detectivegenius.backend.realtime.MatchSocket
import com.detectivegenius.backend.realtime.RealtimeSettings
import com.detectivegenius.backend.realtime.RealtimeSurface
import com.detectivegenius.backend.realtime.RoundClock
import com.detectivegenius.backend.room.RoomPolicy
import com.detectivegenius.backend.room.RoomService
import com.detectivegenius.backend.room.RoomSurface
import io.ktor.client.HttpClient
import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMessageBuilder
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.application.Application
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.coroutines.withTimeoutOrNull
import java.time.Duration
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * The socket, over a real PostgreSQL and the real engine.
 *
 * The claims: a connection is anonymous until it proves otherwise and is closed if it does not; a
 * subscriber is a seat and sees only its own projection; an intent sent either way moves the match
 * for everyone watching; chat reaches the table and is written nowhere; and every limit a frame can
 * hit is a limit that was tested here.
 */
class MatchSocketTest {

    /** How long any single frame is worth waiting for. Five seconds is a lifetime on localhost. */
    private val FRAME_WAIT_MS = 5_000L

    /**
     * One app's worth of wiring, held by the test so it can also drive the service directly.
     *
     * `clockInterval` stays null: the round clock is exercised by `RoundClockTest` with an explicit
     * tick, because a test that waits for a five-minute round is a test nobody runs.
     */
    private class Rig(database: Database, val settings: RealtimeSettings) {
        val auth = AuthService(database = database, settings = AuthSettings(), limiter = RateLimiter())
        val hub = MatchHub()
        // The hub is the presence registry: a room asks it who is connected and ends a socket when
        // the host removes or bans somebody (Phase 8).
        val rooms = RoomService(database = database, policy = RoomPolicy(), limiter = RateLimiter(), presence = hub)
        val matches = MatchService(database = database, engineVersion = "test-build", events = hub)
        val socket = MatchSocket(
            auth = auth,
            matches = matches,
            hub = hub,
            limiter = RateLimiter(),
            settings = settings,
        )

    }

    /** The app under test. An extension, so `application { mount(rig) }` reads as one sentence. */
    private fun Application.mount(rig: Rig) {
        detectiveGeniusModule(
            testConfig(database = TestDatabase.configOrNull()),
            ServerDeps(
                readiness = ReadinessProbe { ProbeResult(true, "ok") },
                auth = AuthSurface(rig.auth),
                rooms = RoomSurface(rig.rooms, rig.auth),
                matches = MatchSurface(rig.matches, rig.auth),
                realtime = RealtimeSurface(rig.socket, RoundClock(rig.matches, rig.settings)),
            ),
        )
    }

    private fun settings(
        authTimeout: Duration = Duration.ofMillis(400),
        messagesPerWindow: Int = 120,
        maxFrameChars: Int = 64 * 1024,
    ) = RealtimeSettings(
        authTimeout = authTimeout,
        maxFrameChars = maxFrameChars,
        messagesPerWindow = messagesPerWindow,
        // Ktor's own ceiling stays generous here: these tests are about the handler's limits.
        maxFrameBytes = 1024L * 1024,
    )

    // --- HTTP helpers, the same doors a player uses ---------------------------

    private suspend fun HttpClient.guest(label: String): String {
        val response = post("/api/v1/auth/guest") {
            contentType(ContentType.Application.Json)
            setBody("""{"deviceLabel":"$label"}""")
        }
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        return json(response.bodyAsText()).text("accessToken")
    }

    private suspend fun HttpClient.createRoom(token: String): String {
        val response = post("/api/v1/rooms") {
            bearer(token)
            contentType(ContentType.Application.Json)
            setBody("{}")
        }
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        return json(response.bodyAsText()).text("code")
    }

    private suspend fun HttpClient.join(token: String, code: String) {
        assertEquals(HttpStatusCode.OK, post("/api/v1/rooms/$code/join") { bearer(token) }.status)
    }

    private suspend fun HttpClient.ready(token: String, code: String) {
        val response = patch("/api/v1/rooms/$code/me") {
            bearer(token)
            contentType(ContentType.Application.Json)
            setBody("""{"ready":true}""")
        }
        assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
    }

    private suspend fun HttpClient.members(token: String, code: String): List<JsonObject> =
        json(get("/api/v1/rooms/$code") { bearer(token) }.bodyAsText())["members"]!!
            .jsonArray.map { it.jsonObject }

    private suspend fun HttpClient.start(token: String, code: String): HttpResponse =
        post("/api/v1/rooms/$code/start") { bearer(token) }

    private suspend fun HttpClient.intent(token: String, code: String, body: String): HttpResponse =
        post("/api/v1/rooms/$code/match/intents") {
            bearer(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private suspend fun HttpClient.abandon(token: String, code: String): HttpResponse =
        post("/api/v1/rooms/$code/match/abandon") { bearer(token) }

    private fun HttpMessageBuilder.bearer(token: String) {
        header(HttpHeaders.Authorization, "Bearer $token")
    }

    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    private fun JsonObject.text(key: String): String = get(key)!!.jsonPrimitive.content

    /** Four ready seats with a started match; returns the three players who are not the host. */
    private suspend fun HttpClient.seated(host: String, code: String): List<String> {
        val others = (1..3).map { index ->
            val player = guest("player $index")
            join(player, code)
            player
        }
        (listOf(host) + others).forEach { ready(it, code) }
        val started = start(host, code)
        assertEquals(HttpStatusCode.Created, started.status, started.bodyAsText())
        return others
    }

    private fun questions(prefix: String): String =
        """{"type":"SUBMIT_QUESTIONS","questions":["${prefix}a is a question","${prefix}b is a question","${prefix}c is a question"]}"""

    // --- socket helpers -------------------------------------------------------

    /** A second client with the WebSocket plugin: `client` is the HTTP one. */
    private fun ApplicationTestBuilder.wsClient(): HttpClient = createClient { install(WebSockets) }

    private suspend fun DefaultClientWebSocketSession.sendFrame(body: String) = send(Frame.Text(body))

    /**
     * The next frame, or null when the connection is gone — never a forever-wait.
     *
     * The timeout is the point: a socket test that expects a frame which never arrives would
     * otherwise hang until CI's job timeout, which is a 40-minute way of saying "no CLOSED frame".
     * With it, silence becomes an assertion failure that names the frames that *did* arrive.
     */
    private suspend fun DefaultClientWebSocketSession.nextFrame(): JsonObject? {
        val frame = withTimeoutOrNull(FRAME_WAIT_MS) { incoming.receiveCatching() }?.getOrNull() ?: return null
        return (frame as? Frame.Text)?.let { json(it.readText()) }
    }

    private suspend fun DefaultClientWebSocketSession.nextOfType(type: String, where: String = ""): JsonObject {
        val seen = mutableListOf<String>()
        var guard = 0
        while (guard++ < 20) {
            val frame = nextFrame() ?: break
            seen += frame.text("type")
            if (frame.text("type") == type) return frame
        }
        throw AssertionError("$where: no '$type' frame; saw $seen")
    }

    /**
     * Waits for the connection to be gone.
     *
     * The *reason* is asserted on the `CLOSED` frame, because a WebSocket close code is
     * best-effort by specification — the ordered frame stream is the part a client can rely on.
     * What is left to assert here is the thing the socket owes regardless: it ends.
     */
    private suspend fun DefaultClientWebSocketSession.awaitGone(where: String) {
        var guard = 0
        while (guard++ < 20) {
            val frame = withTimeoutOrNull(FRAME_WAIT_MS) { incoming.receiveCatching() }
                ?: throw AssertionError("$where: the socket was still open ${FRAME_WAIT_MS}ms later")
            if (frame.isClosed || frame.getOrNull() is Frame.Close) return
        }
        throw AssertionError("$where: the socket was still open after 20 frames")
    }

    private suspend fun DefaultClientWebSocketSession.authenticate(token: String): JsonObject {
        sendFrame("""{"type":"AUTH","accessToken":"$token"}""")
        return nextOfType("AUTHENTICATED", "handshake")
    }

    private suspend fun DefaultClientWebSocketSession.subscribe(code: String): JsonObject {
        sendFrame("""{"type":"SUBSCRIBE","code":"$code"}""")
        return nextOfType("SUBSCRIBED", "subscribe")
    }

    // --- the connection itself ------------------------------------------------

    @Test
    fun `a connection that never authenticates is closed instead of waiting forever`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings(authTimeout = Duration.ofMillis(300)))
        application { mount(rig) }

        wsClient().webSocket("/api/v1/ws") {
            assertEquals("AUTH_REQUIRED", nextOfType("ERROR", "auth timeout").text("code"))
            assertEquals("auth_required", nextOfType("CLOSED", "auth timeout").text("reason"))
            awaitGone("auth timeout")
        }
    }

    @Test
    fun `a token that is not a session is refused, and the reason is the HTTP one`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings())
        application { mount(rig) }

        wsClient().webSocket("/api/v1/ws") {
            sendFrame("""{"type":"AUTH","accessToken":"nope"}""")

            assertEquals(
                "SESSION_INVALID",
                nextOfType("ERROR", "bad token").text("code"),
                "the socket reuses the HTTP refusal, not a new one",
            )
            assertEquals("auth_failed", nextOfType("CLOSED", "bad token").text("reason"))
            awaitGone("bad token")
        }
    }

    @Test
    fun `authenticating is not subscribing, and a stranger cannot subscribe`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings())
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seated(host, code)
        val stranger = client.guest("stranger")

        wsClient().webSocket("/api/v1/ws") {
            val authenticated = authenticate(stranger)
            assertEquals("2", authenticated.text("protocolVersion"))

            // Not a member: the socket gives the room's own 404, the same answer HTTP gives.
            sendFrame("""{"type":"SUBSCRIBE","code":"$code"}""")
            assertEquals("ROOM_NOT_FOUND", nextOfType("ERROR", "stranger subscribe").text("code"))

            // And an intent without a subscription is refused rather than guessed at.
            sendFrame("""{"type":"INTENT","intent":${questions("stranger")}}""")
            assertEquals("NOT_SUBSCRIBED", nextOfType("ERROR", "intent before subscribe").text("code"))
        }
    }

    @Test
    fun `a subscriber sees its own state, and its intent moves the match`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings())
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seated(host, code)

        wsClient().webSocket("/api/v1/ws") {
            authenticate(host)
            val subscribed = subscribe(code)
            val matchId = subscribed.text("matchId")
            assertEquals("1", subscribed.text("stateVersion"))

            val initial = nextOfType("STATE", "subscriber")
            val view = initial["view"]!!.jsonObject
            assertEquals("QUESTION_CREATION", view.text("phase"))
            // Roles are per player, and a live match shows every seat as a detective: the
            // engine's own blinding, not a transport filter.
            val seats = view["players"] as List<*>
            assertEquals(4, seats.size)
            // JSON, so each entry is a JsonObject: compare the primitive, not the element.
            assertTrue(
                seats.all { (it as JsonObject)["role"]!!.jsonPrimitive.content == "DETECTIVE" },
                "a live match shows every seat as a detective",
            )

            sendFrame("""{"type":"INTENT","intent":${questions("host over the socket")}}""")
            val afterIntent = nextOfType("STATE", "socket intent")
            assertEquals("2", afterIntent.text("stateVersion"))
            assertEquals("questions_submitted", afterIntent.text("outcome"))
            assertEquals("false", afterIntent.text("finished"))

            // The actor also receives the hub's publish for the same version: same number, so a
            // client that keys on `stateVersion` sees one state, not two.
            val published = nextOfType("STATE", "socket publish")
            assertEquals("2", published.text("stateVersion"))

            assertEquals(
                2L,
                database.scalarLong("SELECT state_version FROM matches WHERE id = CAST(? AS uuid)", matchId),
            )
        }
    }

    @Test
    fun `an intent sent over HTTP wakes the sockets watching that match`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings())
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seated(host, code)
        val watcher = others.first()

        wsClient().webSocket("/api/v1/ws") {
            authenticate(watcher)
            subscribe(code)
            assertEquals("QUESTION_CREATION", nextOfType("STATE", "watcher")["view"]!!.jsonObject.text("phase"))

            // Somebody else acts, over the other transport entirely.
            assertEquals(HttpStatusCode.OK, client.intent(host, code, questions("host over http")).status)

            val pushed = nextOfType("STATE", "watcher push")
            assertEquals("2", pushed.text("stateVersion"))
            // The watcher's own view, not the actor's: it has written nothing yet.
            assertEquals(0, (pushed["view"]!!.jsonObject["myQuestions"] as List<*>).size)
        }
    }

    @Test
    fun `chat reaches the table and is written nowhere`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings())
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seated(host, code)
        val speaker = others.first()
        val listener = others[1]

        // Two sockets, because a broadcast to one connection proves nothing.
        wsClient().webSocket("/api/v1/ws") {
            val speakerSession = this
            authenticate(speaker)
            subscribe(code)
            val speakerView = nextOfType("STATE", "speaker")["view"]!!.jsonObject

            wsClient().webSocket("/api/v1/ws") {
                authenticate(listener)
                subscribe(code)
                nextOfType("STATE", "listener")

                speakerSession.sendFrame("""{"type":"CHAT","text":"  the butler did it  "}""")

                val heard = nextOfType("CHAT", "chat")
                assertEquals("the butler did it", heard.text("text"), "the line is trimmed, not echoed raw")
                assertEquals(speakerView.text("playerId"), heard.text("playerId"))
                assertTrue(heard.text("nickname").isNotEmpty(), "a chat line carries the seat's name")
            }
        }

        // Ephemeral means ephemeral: no table, no audit event, nothing to grep for.
        assertEquals(
            0L,
            database.scalarLong(
                "SELECT count(*) FROM audit_events WHERE metadata::text LIKE '%the butler did it%'",
            ),
        )
    }

    @Test
    fun `a frame flood is answered with the reason and then a close`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings(messagesPerWindow = 3))
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seated(host, code)

        wsClient().webSocket("/api/v1/ws") {
            authenticate(host)
            repeat(3) {
                sendFrame("""{"type":"PING"}""")
                assertEquals("PONG", nextOfType("PONG", "flood").text("type"))
            }

            sendFrame("""{"type":"PING"}""")
            assertEquals("RATE_LIMITED", nextOfType("ERROR", "flood").text("code"))
            assertEquals("rate_limited", nextOfType("CLOSED", "flood").text("reason"))
            awaitGone("flood")
        }
    }

    @Test
    fun `a frame over the character cap is refused before it is parsed`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings(maxFrameChars = 64))
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seated(host, code)

        wsClient().webSocket("/api/v1/ws") {
            authenticate(host)
            sendFrame("""{"type":"PING","text":"${"x".repeat(200)}"}""")

            assertEquals("FRAME_TOO_LARGE", nextOfType("ERROR", "oversized").text("code"))
            assertEquals("FRAME_TOO_LARGE", nextOfType("CLOSED", "oversized").text("reason"))
            awaitGone("oversized")
        }
    }

    @Test
    fun `a match that ends is pushed as final and then the socket closes`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings())
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seated(host, code)

        wsClient().webSocket("/api/v1/ws") {
            authenticate(host)
            subscribe(code)
            nextOfType("STATE", "speaker")

            // The host ends it over HTTP; the socket must say so rather than going quiet.
            assertEquals(HttpStatusCode.NoContent, client.abandon(host, code).status)

            val final = nextOfType("STATE", "match over")
            assertEquals("true", final.text("finished"))

            assertEquals("match_over", nextOfType("CLOSED", "match over").text("reason"))
        }
    }

    // --- moderation: the socket is the seat (Phase 8) ---

    /** Presence as the HTTP room view reports it, keyed by account id. */
    private fun connected(members: List<JsonObject>): Map<String, Boolean> =
        members.associate { member -> member.text("accountId") to member.text("isConnected").toBoolean() }

    /**
     * A guest's token *and* account id.
     *
     * Moderation tests need both: the token opens a socket, the account id is what the host bans
     * or removes. A nickname would not do — it is a display name the engine chose, not an identity.
     */
    private suspend fun HttpClient.guestPair(label: String): Pair<String, String> {
        val response = post("/api/v1/auth/guest") {
            contentType(ContentType.Application.Json)
            setBody("""{"deviceLabel":"$label"}""")
        }
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        val body = json(response.bodyAsText())
        return body.text("accessToken") to body.text("accountId")
    }

    /** Four ready seats and a started match; returns the three player tokens and account ids. */
    private suspend fun HttpClient.seatedWithIds(host: String, code: String): List<Pair<String, String>> {
        val others = (1..3).map { index -> guestPair("player $index").also { (token, _) -> join(token, code) } }
        (listOf(host) + others.map { it.first }).forEach { ready(it, code) }
        val started = start(host, code)
        assertEquals(HttpStatusCode.Created, started.status, started.bodyAsText())
        return others
    }

    @Test
    fun `a kicked player's socket is told why and ends, and presence follows`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings())
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val players = client.seatedWithIds(host, code)
        val (kickedToken, kickedAccount) = players.first()
        val idleAccounts = players.drop(1).map { it.second }
        val hostAccount = client.members(host, code).first { member -> member.text("role") == "OWNER" }
            .text("accountId")

        // The player who will be kicked, watching the match.
        wsClient().webSocket("/api/v1/ws") {
            authenticate(kickedToken)
            val subscribed = subscribe(code)
            nextOfType("STATE", "kicked player's first state")

            // The host, watching too. Both are nested so both sockets are live at once.
            wsClient().webSocket("/api/v1/ws") {
                authenticate(host)
                subscribe(code)
                nextOfType("STATE", "host's first state")

                // Presence is a socket, so exactly the two seats holding one are connected — the
                // other two members are in the room with no connection, and say so. Before Phase 8
                // the room could not answer this at all (ONL-13).
                val before = connected(client.members(host, code))
                assertEquals(4, before.size)
                assertEquals(
                    setOf(kickedAccount, hostAccount),
                    before.filterValues { it }.keys,
                    "two sockets, two connected seats: $before",
                )
                idleAccounts.forEach { account -> assertEquals(false, before[account], "idle seat $account: $before") }

                val removed = client.delete("/api/v1/rooms/$code/members/$kickedAccount") { bearer(host) }
                assertEquals(HttpStatusCode.OK, removed.status, removed.bodyAsText())

                // Presence drops the instant the host acts, not when the close handshake finishes,
                // and the host's own socket is untouched.
                val after = connected(client.members(host, code))
                assertFalse(kickedAccount in after, "a kicked player is no longer a seat: $after")
                assertEquals(true, after[hostAccount], "the host is still watching: $after")
                assertFalse(rig.hub.isConnected(UUID.fromString(subscribed.text("matchId")), UUID.fromString(kickedAccount)))
            }

            // The kicked connection learns the reason from the frame, then the socket ends. Read
            // after the host's session has closed, because this is the socket that gets the frame.
            assertEquals("removed", nextOfType("CLOSED", "kick").text("reason"))
            awaitGone("kick")
        }
    }

    @Test
    fun `a banned player's socket is told the reason, and the door stays shut`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings())
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val players = client.seatedWithIds(host, code)
        val (bannedToken, bannedAccount) = players.first()

        wsClient().webSocket("/api/v1/ws") {
            authenticate(bannedToken)
            subscribe(code)
            nextOfType("STATE", "banned player's first state")

            wsClient().webSocket("/api/v1/ws") {
                authenticate(host)
                subscribe(code)
                nextOfType("STATE", "host's first state")

                val response = client.post("/api/v1/rooms/$code/bans") {
                    bearer(host)
                    contentType(ContentType.Application.Json)
                    setBody("""{"accountId":"$bannedAccount","reason":"spoilers"}""")
                }
                assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
            }

            // `banned` is a different sentence from `removed`, and the client must see which one it
            // was: one of them may be retried by asking the host, the other never may.
            assertEquals("banned", nextOfType("CLOSED", "ban").text("reason"))
            awaitGone("ban")
        }

        // A fresh connection is refused at the door, with the same 404 a stranger gets: the socket
        // is not a way around the room's ban list.
        wsClient().webSocket("/api/v1/ws") {
            authenticate(bannedToken)
            sendFrame("""{"type":"SUBSCRIBE","code":"$code"}""")
            assertEquals("ROOM_NOT_FOUND", nextOfType("ERROR", "banned subscribe").text("code"))
        }
    }

    @Test
    fun `a player who leaves loses the socket, with a reason that says so`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, settings())
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val players = client.seated(host, code)
        val leaving = players.first()

        wsClient().webSocket("/api/v1/ws") {
            authenticate(leaving)
            subscribe(code)
            nextOfType("STATE", "leaver's first state")

            // Their own choice, so a different sentence from a removal — and still terminal,
            // because the seat they were subscribed as no longer exists.
            assertEquals(
                HttpStatusCode.NoContent,
                client.post("/api/v1/rooms/$code/leave") { bearer(leaving) }.status,
            )

            assertEquals("left", nextOfType("CLOSED", "leave").text("reason"))
            awaitGone("leave")
        }
    }
}
