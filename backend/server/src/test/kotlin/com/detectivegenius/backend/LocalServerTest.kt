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
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import io.ktor.server.application.call
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.net.ServerSocket
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.net.http.WebSocket
import java.time.Duration
import java.util.concurrent.CompletionStage
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * The server as a developer runs it: a real Netty process on a real port.
 *
 * Every other backend test drives `testApplication`, which never binds a socket — it calls the
 * pipeline in-process and hands the WebSocket handler a session that was never negotiated. That is
 * the right tool for behaviour, and the wrong one for the claim Phase 7 makes: *start it on your
 * laptop and the web client can reach it*. Three things only a real listener can show:
 *
 *  1. the configured port actually binds and answers HTTP on TCP;
 *  2. a browser origin gets a CORS answer it can act on, including the preflight a browser sends
 *     before a `POST` with an `Authorization` header;
 *  3. the WebSocket **upgrade** completes over the network — `101`, a session, and frames — which is
 *     the part `testApplication` skips entirely.
 *
 * The client here is the JDK's own (`java.net.http`), not a Ktor one: it adds no dependency to the
 * build, and an HTTP stack that has nothing in common with the server under test is a slightly more
 * honest witness than a sibling from the same library family.
 *
 * What it does not show: that `main()` assembled the same surfaces (that is `Main`, covered by the
 * production-startup step in CI and by the meta assertions here), or that the process survives a
 * real network. The point is the transport, not the deployment.
 */
class LocalServerTest {

    /** The origin the Vite dev server serves from, and the one `deploy/.env.example` documents. */
    private val browserOrigin = "http://localhost:5173"

    private val http: HttpClient = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(10))
        // HTTP/1.1 only. The default negotiates an h2c upgrade on its *first* request, which makes
        // that one request unlike every other — and one of the tests here counts requests against a
        // rate-limit bucket, where "unlike every other" is the difference between 10 and 11.
        .version(HttpClient.Version.HTTP_1_1)
        .build()

    /**
     * One process's worth of wiring, assembled the way `Main` assembles it.
     *
     * Duplicated rather than shared with `main()` on purpose: a test that imported the production
     * entry point would start a second copy of it inside the test JVM. Keeping the two side by side
     * is the cost of `main()` staying a plain `fun main()`.
     */
    private fun assemble(database: Database, config: AppConfig): ServerDeps {
        val limiter = RateLimiter()
        val auth = AuthService(database = database, settings = AuthSettings(), limiter = limiter)
        val rooms = RoomService(database = database, policy = RoomPolicy(), limiter = limiter)
        val hub = MatchHub()
        val settings = RealtimeSettings()
        val matches = MatchService(database = database, engineVersion = config.buildVersion, events = hub)

        return ServerDeps(
            readiness = ReadinessProbe { database.probe() },
            auth = AuthSurface(auth),
            rooms = RoomSurface(rooms, auth),
            matches = MatchSurface(matches, auth),
            realtime = RealtimeSurface(
                socket = MatchSocket(
                    auth = auth,
                    matches = matches,
                    hub = hub,
                    // Its own limiter: a socket budget must not spend the guest-sign-in budget.
                    limiter = RateLimiter(),
                    settings = settings,
                ),
                roundClock = RoundClock(matches, settings),
            ),
        )
    }

    /**
     * Starts a server on a free port and returns it with the base URL to talk to it.
     *
     * The port is taken by binding and releasing it rather than by asking Ktor what it settled on:
     * `resolvedConnectors` is a suspend call on an engine that has to be running already, and a race
     * for a port that nothing else on a CI runner wants is not a race worth the API.
     */
    private fun start(
        corsAllowedOrigins: List<String> = listOf(browserOrigin),
        trustedProxies: ProxyTrust = ProxyTrust.NONE,
    ): Running {
        val (database, databaseConfig) = TestDatabase.require()
        val config = testConfig(
            database = databaseConfig,
            corsAllowedOrigins = corsAllowedOrigins,
            trustedProxies = trustedProxies,
        )
        val port = ServerSocket(0).use { it.localPort }
        // The engine's type is inferred rather than named: `EmbeddedServer` is not on this module's
        // test classpath (only `embeddedServer` is, through `ktor-server-netty`), and naming a type
        // the compiler cannot see is a compile error with nothing to do with the thing under test.
        val engine = embeddedServer(Netty, host = "127.0.0.1", port = port) {
            detectiveGeniusModule(config, assemble(database, config))
            // A read-only window onto the one private decision the proxy tests are about: the key
            // the server would rate-limit this request by. Asserting the key directly is a better
            // test than inferring it from "how many got through", and it is the only way to see
            // *why* a count came out wrong. Not part of the product surface: the module does not
            // define it, this test does.
            routing {
                get("/test/client-key") {
                    // The key, plus what the server saw when it computed it: when a key is not what
                    // a test expected, the assertion message should be the answer, not a puzzle.
                    call.respondText(
                        listOf(
                            call.clientKey(),
                            call.request.local.remoteAddress,
                            call.request.local.remoteHost,
                            call.request.headers.getAll("X-Forwarded-For").orEmpty().joinToString(";"),
                        ).joinToString("|"),
                    )
                }
            }
        }
        engine.start(wait = false)
        val running = Running(port) { engine.stop(200, 1_500) }
        running.waitUntilUp()
        return running
    }

    private class Running(
        val port: Int,
        private val stop: () -> Unit,
    ) : AutoCloseable {
        val baseUrl: String get() = "http://127.0.0.1:$port"
        val socketUri: URI get() = URI.create("ws://127.0.0.1:$port/api/v1/ws")

        /**
         * Waits for the listener to answer, rather than assuming `start(wait = false)` has finished
         * binding. It has usually finished; "usually" is what makes a suite flaky on a loaded
         * runner, and a second of polling is cheaper than a mystery.
         */
        fun waitUntilUp() {
            val deadline = System.nanoTime() + Duration.ofSeconds(20).toNanos()
            var last: Exception? = null
            while (System.nanoTime() < deadline) {
                try {
                    val response = client.send(
                        HttpRequest.newBuilder(URI.create("$baseUrl/health/live")).build(),
                        HttpResponse.BodyHandlers.ofString(),
                    )
                    if (response.statusCode() == 200) return
                } catch (e: Exception) {
                    last = e
                }
                Thread.sleep(100)
            }
            throw AssertionError("the server never answered on $baseUrl", last)
        }

        private val client: HttpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build()

        override fun close() {
            // The assertions have already run by the time this is called. A shutdown that throws
            // is a teardown problem, not a claim about the server, so it must not turn a green test
            // red — but it is worth a line in the log.
            runCatching { stop() }.onFailure { println("stopping the local server failed: $it") }
        }
    }

    // --- helpers mirroring what the web client sends --------------------------

    private fun request(url: String, method: String, body: String?, token: String?, origin: String?): HttpResponse<String> {
        val builder = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10))
        if (origin != null) builder.header("Origin", origin)
        if (token != null) builder.header("Authorization", "Bearer $token")
        when {
            body != null -> builder.header("Content-Type", "application/json").method(method, HttpRequest.BodyPublishers.ofString(body))
            method == "GET" -> builder.GET()
            else -> builder.method(method, HttpRequest.BodyPublishers.noBody())
        }
        return http.send(builder.build(), HttpResponse.BodyHandlers.ofString())
    }

    private fun guest(baseUrl: String, label: String): String {
        val response = request("$baseUrl/api/v1/auth/guest", "POST", """{"deviceLabel":"$label","locale":"en"}""", null, null)
        assertEquals(201, response.statusCode(), response.body())
        return json(response.body()).text("accessToken")
    }

    private fun createRoom(baseUrl: String, token: String): String {
        val response = request("$baseUrl/api/v1/rooms", "POST", "{}", token, null)
        assertEquals(201, response.statusCode(), response.body())
        return json(response.body()).text("code")
    }

    private fun join(baseUrl: String, token: String, code: String) {
        val response = request("$baseUrl/api/v1/rooms/$code/join", "POST", null, token, null)
        assertEquals(200, response.statusCode(), response.body())
    }

    private fun ready(baseUrl: String, token: String, code: String) {
        val response = request("$baseUrl/api/v1/rooms/$code/me", "PATCH", """{"ready":true}""", token, null)
        assertEquals(200, response.statusCode(), response.body())
    }

    /**
     * A guest sign-in with a `X-Forwarded-For` header, returning the status.
     *
     * The header is written by anybody who can open a socket, so what it is *worth* is exactly what
     * these two tests measure, over a real TCP peer (`127.0.0.1`).
     */
    private fun guestBehindProxy(baseUrl: String, forwarded: String, label: String): Int {
        val builder = HttpRequest.newBuilder(URI.create("$baseUrl/api/v1/auth/guest"))
            .timeout(Duration.ofSeconds(10))
            .header("Content-Type", "application/json")
            .header("X-Forwarded-For", forwarded)
            .POST(HttpRequest.BodyPublishers.ofString("""{"deviceLabel":"$label","locale":"en"}"""))
        return http.send(builder.build(), HttpResponse.BodyHandlers.ofString()).statusCode()
    }

    /**
     * Signs guests in from [forwarded] until the limiter refuses, and returns how many got through.
     *
     * Counting rather than asserting "the eleventh fails" makes the test say what it means: the
     * number of guests one forwarded address may create is the bucket, and the bucket is the thing
     * ONL-6 is about.
     */
    /**
     * A guest from a throwaway forwarded address, so a *trusted* listener is measured at steady state.
     *
     * Only meaningful when the header is believed: the warm-up then spends its own budget
     * (`203.0.113.250`) and nothing else's. Without trust every request shares the peer's bucket, so
     * a warm-up would cost the measurement one guest instead of priming it — which is why the
     * untrusted test does not call this.
     */
    private fun warmUp(baseUrl: String) {
        assertEquals(201, guestBehindProxy(baseUrl, "203.0.113.250", "warm-up"))
    }

    private fun guestsUntilRefused(baseUrl: String, forwarded: String): Int {
        val statuses = mutableListOf<Int>()
        while (statuses.size < 100) {
            val status = guestBehindProxy(baseUrl, forwarded, "guest ${statuses.size}")
            statuses += status
            if (status == 429) break
            assertEquals(201, status, "guest creation answered $status for $forwarded after $statuses")
        }
        // The whole sequence in the message: a count that disagrees with the configured budget is
        // otherwise indistinguishable from a test that asked the wrong number of times.
        assertEquals(
            1,
            statuses.count { it == 429 },
            "the run must end on exactly one refusal, not on the safety limit: $statuses",
        )
        return statuses.count { it == 201 }
    }

    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    /**
     * A frame field, or a failure that names what was missing.
     *
     * `get(key)!!` reports a bare `NullPointerException` in the JUnit report, which says nothing
     * about which frame or key was wrong — and CI is the only place this test runs.
     */
    private fun JsonObject.text(key: String): String =
        get(key)?.jsonPrimitive?.content ?: throw AssertionError("no '$key' in ${keys.sorted()}")

    /**
     * A socket that collects text frames on a queue, so a test can wait for one instead of polling.
     *
     * `onText` is called with `last = false` for a fragmented message; nothing here is large enough
     * to fragment, but appending is cheaper than an assumption.
     */
    private class Collector : WebSocket.Listener {
        val frames = LinkedBlockingQueue<String>()
        private val partial = StringBuilder()

        override fun onOpen(webSocket: WebSocket) {
            webSocket.request(1)
        }

        override fun onText(webSocket: WebSocket, data: CharSequence, last: Boolean): CompletionStage<*>? {
            partial.append(data)
            if (last) {
                frames.put(partial.toString())
                partial.setLength(0)
            }
            webSocket.request(1)
            return null
        }

        fun next(): JsonObject? {
            val frame = frames.poll(10, TimeUnit.SECONDS) ?: return null
            return json(frame)
        }

        fun nextOfType(type: String, where: String): JsonObject {
            val seen = mutableListOf<String>()
            repeat(20) {
                val frame = next() ?: throw AssertionError("$where: the socket went quiet; saw $seen")
                val actual = frame["type"]?.jsonPrimitive?.content ?: ""
                seen += actual
                if (actual == type) return frame
            }
            throw AssertionError("$where: no '$type' frame; saw $seen")
        }

        private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject
    }

    // --- the tests -----------------------------------------------------------

    @Test
    fun `a browser origin is allowed through CORS, preflight included`() {
        start().use { running ->
            val baseUrl = running.baseUrl

            // The preflight a browser sends before `POST /rooms` with an Authorization header:
            // without this answer the request is never made, whatever the server would have said.
            val preflight = HttpRequest.newBuilder(URI.create("$baseUrl/api/v1/rooms"))
                .header("Origin", browserOrigin)
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "authorization,content-type")
                .method("OPTIONS", HttpRequest.BodyPublishers.noBody())
                .build()
            val preflightAnswer = http.send(preflight, HttpResponse.BodyHandlers.ofString())

            val allowedOrigin = preflightAnswer.headers().firstValue("access-control-allow-origin")
            assertEquals(browserOrigin, allowedOrigin.orElse(null))
            val allowedHeaders = preflightAnswer.headers().firstValue("access-control-allow-headers").orElse("")
            assertTrue(
                allowedHeaders.contains("authorization", ignoreCase = true),
                "the browser must be told an Authorization header is allowed, got '$allowedHeaders'",
            )

            // And the answer itself carries the header, not just the preflight.
            val meta = request("$baseUrl/api/v1/meta", "GET", null, null, browserOrigin)
            assertEquals(200, meta.statusCode(), meta.body())
            assertEquals(browserOrigin, meta.headers().firstValue("access-control-allow-origin").orElse(null))

            val body = json(meta.body())
            assertEquals("v1", body.text("apiVersion"))
            // A client deciding whether to open a socket reads this flag, so it has to be true
            // exactly when the socket exists.
            assertEquals("true", body["features"]!!.jsonObject["realtime"]!!.jsonPrimitive.content)
            assertEquals("3", body["protocolVersions"]!!.jsonArray.single().jsonPrimitive.content)
        }
    }

    @Test
    fun `four seats sign in, open a room and play over one real socket`() {
        // A failure inside this test has to say *where*: CI is the only place it runs, and a bare
        // exception in a 150-case suite is a round trip per guess.
        var stage = "start the server"
        try {
            playARealRound { stage = it }
        } catch (e: Throwable) {
            throw AssertionError("while attempting to $stage", e)
        }
    }

    @Test
    fun `two rooms reject foreign reads and invalid actions and restore a private seat`() {
        start().use { running ->
            val base = running.baseUrl
            val seats = (1..4).map { guest(base, "seat $it") }
            val code = createRoom(base, seats.first())
            val outsider = guest(base, "visitor")
            val other = createRoom(base, outsider)
            seats.drop(1).forEach { join(base, it, code) }
            seats.forEach { ready(base, it, code) }
            val room = "$base/api/v1/rooms/$code"
            assertEquals(201, request("$room/start", "POST", null, seats.first(), null).statusCode())
            assertEquals(404, request("$room/match", "GET", null, outsider, null).statusCode())
            assertEquals(404, request("$base/api/v1/rooms/$other", "GET", null, seats.last(), null).statusCode())
            val invalid = request("$room/match/intents", "POST", """{"type":"DECLARE_WINNER"}""", seats.last(), null)
            assertTrue(invalid.statusCode() in 400..499)
            val sockets = mutableListOf<WebSocket>()
            fun attach(token: String): String {
                val collector = Collector()
                val ws = http.newWebSocketBuilder().buildAsync(running.socketUri, collector).get(10, TimeUnit.SECONDS)
                sockets.add(ws)
                ws.sendText("""{"type":"AUTH","accessToken":"$token"}""", true).get(10, TimeUnit.SECONDS)
                collector.nextOfType("AUTHENTICATED", "login")
                ws.sendText("""{"type":"SUBSCRIBE","code":"$code"}""", true).get(10, TimeUnit.SECONDS)
                collector.nextOfType("SUBSCRIBED", "join")
                val view = collector.nextOfType("STATE", "private state")["view"]!!.jsonObject
                val expected = json(request("$room/match", "GET", null, token, null).body())
                assertEquals(expected["view"]!!.jsonObject.text("playerId"), view.text("playerId"))
                return view.text("playerId")
            }
            try {
                val players = seats.map { attach(it) }
                assertEquals(4, players.toSet().size)
                sockets.last().abort()
                assertEquals(players.last(), attach(seats.last()))
            } finally {
                sockets.forEach { it.abort() }
            }
        }
    }

    private fun playARealRound(stage: (String) -> Unit) {
        start().use { running ->
            val baseUrl = running.baseUrl

            stage("sign in as the host")
            val host = guest(baseUrl, "host")
            stage("open a room")
            val code = createRoom(baseUrl, host)
            stage("seat three more guests")
            val others = (1..3).map { index ->
                val player = guest(baseUrl, "player $index")
                join(baseUrl, player, code)
                player
            }
            stage("ready every seat")
            (listOf(host) + others).forEach { ready(baseUrl, it, code) }
            stage("start the match")
            val started = request("$baseUrl/api/v1/rooms/$code/start", "POST", null, host, null)
            assertEquals(201, started.statusCode(), started.body())

            // The upgrade over TCP, which in-process tests never perform.
            stage("upgrade to a WebSocket")
            val collector = Collector()
            val socket = http.newWebSocketBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .buildAsync(running.socketUri, collector)
                .get(10, TimeUnit.SECONDS)
            try {
                stage("authenticate on the socket")
                socket.sendText("""{"type":"AUTH","accessToken":"$host"}""", true).get(10, TimeUnit.SECONDS)
                val authenticated = collector.nextOfType("AUTHENTICATED", "handshake")
                assertEquals("3", authenticated.text("protocolVersion"))

                stage("subscribe to the match")
                socket.sendText("""{"type":"SUBSCRIBE","code":"$code"}""", true).get(10, TimeUnit.SECONDS)
                val subscribed = collector.nextOfType("SUBSCRIBED", "subscribe")
                assertEquals("1", subscribed.text("stateVersion"))
                val first = collector.nextOfType("STATE", "first state")
                assertEquals("QUESTION_CREATION", first["view"]!!.jsonObject.text("phase"))

                // An intent over HTTP, pushed to the socket: the two doors are one match.
                stage("send an intent over HTTP")
                val intent = request(
                    "$baseUrl/api/v1/rooms/$code/match/intents",
                    "POST",
                    """{"type":"SUBMIT_QUESTIONS","questions":["q one","q two","q three"]}""",
                    host,
                    null,
                )
                assertEquals(200, intent.statusCode(), intent.body())

                stage("receive the pushed state")
                val pushed = collector.nextOfType("STATE", "after intent")
                assertEquals("2", pushed.text("stateVersion"))
                // A pushed state is a *projection*, not the answer to a request: `outcome` belongs
                // to the caller who sent the intent (over HTTP here), so the frame carries the new
                // version and no outcome at all. Phase 7 found this by asserting the opposite; the
                // client never reads it, and the absence is the honest contract.
                assertTrue(
                    "outcome" !in pushed,
                    "a pushed state carried an outcome: ${pushed["outcome"]}",
                )
            } finally {
                socket.abort()
            }

            // And what the socket said is what the database now holds.
            stage("read the projection back over HTTP")
            val snapshot = request("$baseUrl/api/v1/rooms/$code/match", "GET", null, host, null)
            assertEquals(200, snapshot.statusCode(), snapshot.body())
            val projection = json(snapshot.body())
            assertEquals("2", projection.text("stateVersion"))
            assertNotNull(projection["view"], "the read must carry the caller's own projection")
        }
    }

    // --- behind a proxy (Phase 9) --------------------------------------------

    /** What the server would rate-limit a request by, and the peer it saw when it decided. */
    private data class KeyProbe(
        val key: String,
        val remoteAddress: String,
        val remoteHost: String,
        val forwardedSeen: String,
    ) {
        override fun toString(): String =
            "key=$key remoteAddress=$remoteAddress remoteHost=$remoteHost forwarded=$forwardedSeen"
    }

    private fun clientKeyOf(baseUrl: String, forwarded: String?): KeyProbe {
        val builder = HttpRequest.newBuilder(URI.create("$baseUrl/test/client-key"))
            .timeout(Duration.ofSeconds(10))
        forwarded?.let { builder.header("X-Forwarded-For", it) }
        val response = http.send(builder.GET().build(), HttpResponse.BodyHandlers.ofString())
        assertEquals(200, response.statusCode(), response.body())
        val parts = response.body().split('|')
        return KeyProbe(
            key = parts.getOrElse(0) { "" },
            remoteAddress = parts.getOrElse(1) { "" },
            remoteHost = parts.getOrElse(2) { "" },
            forwardedSeen = parts.getOrElse(3) { "" },
        )
    }

    @Test
    fun `the trust list decides the key, and an untrusted header is not part of it`() {
        // 127.0.0.1 *and* ::1: this listener reports its loopback peer as the name "localhost", and
        // which address that resolves to is the machine's business, not this test's.
        start(trustedProxies = ProxyTrust.parse("127.0.0.1, ::1").getOrThrow()).use { running ->
            // Behind a proxy we configured: the forwarded address *is* the client.
            val single = clientKeyOf(running.baseUrl, "203.0.113.1")
            assertEquals("203.0.113.1", single.key, "$single")
            // Read from the right: the left-hand entry is whatever the client typed.
            val chain = clientKeyOf(running.baseUrl, "1.2.3.4, 198.51.100.7")
            assertEquals("198.51.100.7", chain.key, "$chain")
            // Two spellings of one address are one bucket.
            val mapped = clientKeyOf(running.baseUrl, "::ffff:203.0.113.9")
            assertEquals("203.0.113.9", mapped.key, "$mapped")
        }

        start().use { running ->
            // No configured proxy: the header is ignored, and the key is exactly what it is
            // without the header. This is the property the whole phase turns on.
            val withoutHeader = clientKeyOf(running.baseUrl, null)
            val withHeader = clientKeyOf(running.baseUrl, "203.0.113.1")
            assertEquals(withoutHeader.key, withHeader.key, "without=$withoutHeader with=$withHeader")
        }
    }

    @Test
    fun `behind a trusted proxy the forwarded address is the rate-limit bucket`() {
        // 127.0.0.1 is the peer here *and* the proxy we say we are behind. In a real deployment
        // this is Caddy's address or its compose subnet.
        start(trustedProxies = ProxyTrust.parse("127.0.0.1, ::1").getOrThrow()).use { running ->
            warmUp(running.baseUrl)
            val first = guestsUntilRefused(running.baseUrl, "203.0.113.1")

            // The default guest budget, pinned: `AuthSettings().guestPerHour`. That the limiter
            // allows exactly this many is `RateLimiterTest`; here the same number arrives through a
            // real socket.
            assertEquals(
                AuthSettings().guestPerHour,
                first,
                "the bucket for 203.0.113.1 should be exactly the default limit",
            )

            // A different forwarded address is a different client, so it has its own budget. This
            // is the whole point of trusting the header: without this, ten guests behind a proxy
            // would lock out every player on the internet (ONL-6).
            assertEquals(
                201,
                guestBehindProxy(running.baseUrl, "203.0.113.2", "somebody else"),
                "a second client behind the same proxy must not inherit the first one's refusal",
            )
            // And the first address is still refused, because its own window is spent.
            assertEquals(429, guestBehindProxy(running.baseUrl, "203.0.113.1", "again"))
        }
    }

    @Test
    fun `without trust the same header changes nothing, which is why it is opt-in`() {
        start().use { running ->
            // No warm-up: with no proxy configured, the warm-up would spend a guest from the same
            // bucket this measures.
            val first = guestsUntilRefused(running.baseUrl, "203.0.113.1")
            assertEquals(AuthSettings().guestPerHour, first)

            // The header is a client's wish when the peer is not a configured proxy. A caller who
            // could choose their own bucket would have no rate limit at all.
            assertEquals(
                429,
                guestBehindProxy(running.baseUrl, "203.0.113.2", "same bucket"),
                "an untrusted header must not buy a new budget",
            )
        }
    }

    @Test
    fun `meta tells an operator whether forwarded headers are trusted`() {
        start().use { running ->
            val features = json(request("${running.baseUrl}/api/v1/meta", "GET", null, null, null).body())
                .get("features")!!
                .jsonObject
            assertEquals("false", features["proxyHeaders"]!!.jsonPrimitive.content)
        }
        start(trustedProxies = ProxyTrust.parse("127.0.0.1").getOrThrow()).use { running ->
            val features = json(request("${running.baseUrl}/api/v1/meta", "GET", null, null, null).body())
                .get("features")!!
                .jsonObject
            assertEquals("true", features["proxyHeaders"]!!.jsonPrimitive.content)
        }
    }
}
