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
import io.ktor.client.engine.okhttp.OkHttp
import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.options
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.engine.EmbeddedServer
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.netty.NettyApplicationEngine
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.net.ServerSocket
import kotlin.test.Test
import kotlin.test.assertEquals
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
 *  2. a browser origin gets a CORS answer it can act on, including the preflight the browser sends
 *     before a `POST` with an `Authorization` header;
 *  3. the WebSocket **upgrade** completes over the network — `101` and a session — which is the part
 *     `testApplication` skips entirely.
 *
 * What it does not show: that `main()` assembled the same surfaces (that is `Main`, covered by the
 * production-startup step in CI and by the meta assertions here), or that the process survives a
 * real network. The point is the transport, not the deployment.
 */
class LocalServerTest {

    /** The origin the Vite dev server serves from, and the one `deploy/.env.example` documents. */
    private val browserOrigin = "http://localhost:5173"

    /**
     * One process's worth of wiring, assembled the way `Main` assembles it.
     *
     * Duplicated rather than shared with `main()` on purpose: a test that imported the
     * production entry point would start a second copy of it inside the test JVM. Keeping the two
     * side by side is the cost of `main()` staying a plain `fun main()`.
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
     * Starts a server on a free port and returns it with a client that can talk to it.
     *
     * The port is taken by binding and releasing it rather than by asking Ktor what it settled
     * on: `resolvedConnectors` is a suspend call on an engine that has to be running already, and
     * a race for a port that nothing else on a CI runner wants is not a race worth the API.
     */
    private fun start(corsAllowedOrigins: List<String> = listOf(browserOrigin)): Running {
        val (database, databaseConfig) = TestDatabase.require()
        val config = testConfig(database = databaseConfig, corsAllowedOrigins = corsAllowedOrigins)
        val port = ServerSocket(0).use { it.localPort }
        val engine: EmbeddedServer<NettyApplicationEngine, NettyApplicationEngine.Configuration> =
            embeddedServer(Netty, host = "127.0.0.1", port = port) {
                detectiveGeniusModule(config, assemble(database, config))
            }
        engine.start(wait = false)
        return Running(engine, port, HttpClient(OkHttp) { install(WebSockets) })
    }

    private class Running(
        private val engine: EmbeddedServer<NettyApplicationEngine, NettyApplicationEngine.Configuration>,
        val port: Int,
        val client: HttpClient,
    ) : AutoCloseable {
        val baseUrl: String get() = "http://127.0.0.1:$port"

        override fun close() {
            client.close()
            engine.stop(200, 1_500)
        }
    }

    // --- helpers mirroring what the web client sends --------------------------

    private suspend fun HttpClient.guest(label: String): String {
        val response = post("$base/api/v1/auth/guest") {
            contentType(ContentType.Application.Json)
            setBody("""{"deviceLabel":"$label","locale":"en"}""")
        }
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        return json(response.bodyAsText()).text("accessToken")
    }

    /**
     * The base URL of the server this test booted.
     *
     * A field rather than a parameter so the helpers read like the HTTP calls they make; JUnit
     * builds a fresh instance per test method, so two servers never share one.
     */
    private var base: String = ""

    private suspend fun HttpClient.createRoom(token: String): String {
        val response = post("$base/api/v1/rooms") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody("{}")
        }
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        return json(response.bodyAsText()).text("code")
    }

    private suspend fun HttpClient.join(token: String, code: String) {
        val response = post("$base/api/v1/rooms/$code/join") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }
        assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
    }

    private suspend fun HttpClient.ready(token: String, code: String) {
        val response = patch("$base/api/v1/rooms/$code/me") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody("""{"ready":true}""")
        }
        assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
    }

    private suspend fun HttpClient.start(token: String, code: String): HttpResponse =
        post("$base/api/v1/rooms/$code/start") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }

    private suspend fun HttpClient.intent(token: String, code: String, body: String): HttpResponse =
        post("$base/api/v1/rooms/$code/match/intents") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    private fun JsonObject.text(key: String): String = get(key)!!.jsonPrimitive.content

    private suspend fun DefaultClientWebSocketSession.nextOfType(type: String, where: String): JsonObject {
        val seen = mutableListOf<String>()
        var guard = 0
        while (guard++ < 20) {
            val frame = incoming.receiveCatching().getOrNull() ?: break
            val body = (frame as? Frame.Text)?.let { json(it.readText()) } ?: continue
            seen += body.text("type")
            if (body.text("type") == type) return body
        }
        throw AssertionError("$where: no '$type' frame; saw $seen")
    }

    // --- the tests -----------------------------------------------------------

    @Test
    fun `a browser origin is allowed through CORS, preflight included`() = runBlocking {
        start().use { running ->
            base = running.baseUrl

            // The preflight a browser sends before `POST /rooms` with an Authorization header:
            // without this answer the request is never made, whatever the server would have said.
            val preflight = running.client.options("$base/api/v1/rooms") {
                header(HttpHeaders.Origin, browserOrigin)
                header(HttpHeaders.AccessControlRequestMethod, "POST")
                header(HttpHeaders.AccessControlRequestHeaders, "authorization,content-type")
            }
            assertEquals(browserOrigin, preflight.headers[HttpHeaders.AccessControlAllowOrigin])
            assertTrue(
                preflight.headers[HttpHeaders.AccessControlAllowHeaders]?.contains("Authorization", ignoreCase = true) == true,
                "the browser must be told an Authorization header is allowed",
            )

            // And the answer itself carries the header, not just the preflight.
            val meta = running.client.get("$base/api/v1/meta") { header(HttpHeaders.Origin, browserOrigin) }
            assertEquals(browserOrigin, meta.headers[HttpHeaders.AccessControlAllowOrigin])

            val body = json(meta.bodyAsText())
            assertEquals("v1", body.text("apiVersion"))
            // A client deciding whether to open a socket reads this flag, so it has to be true
            // exactly when the socket exists.
            assertEquals("true", body["features"]!!.jsonObject["realtime"]!!.jsonPrimitive.content)
            assertEquals("2", body["protocolVersions"]!!.jsonArray.single().jsonPrimitive.content)
        }
    }

    @Test
    fun `four seats sign in, open a room and play over one real socket`() = runBlocking {
        start().use { running ->
            base = running.baseUrl
            val client = running.client

            val host = client.guest("host")
            val code = client.createRoom(host)
            val others = (1..3).map { index ->
                val player = client.guest("player $index")
                client.join(player, code)
                player
            }
            (listOf(host) + others).forEach { client.ready(it, code) }
            val started = client.start(host, code)
            assertEquals(HttpStatusCode.Created, started.status, started.bodyAsText())

            // The upgrade over TCP, which in-process tests never perform.
            client.webSocket(method = HttpMethod.Get, host = "127.0.0.1", port = running.port, path = "/api/v1/ws") {
                send(Frame.Text("""{"type":"AUTH","accessToken":"$host"}"""))
                val authenticated = nextOfType("AUTHENTICATED", "handshake")
                assertEquals("2", authenticated.text("protocolVersion"))

                send(Frame.Text("""{"type":"SUBSCRIBE","code":"$code"}"""))
                val subscribed = nextOfType("SUBSCRIBED", "subscribe")
                assertEquals("1", subscribed.text("stateVersion"))
                assertEquals("QUESTION_CREATION", nextOfType("STATE", "first state")["view"]!!.jsonObject.text("phase"))

                // An intent over HTTP, pushed to the socket: the two doors are one match.
                val intent = client.intent(
                    host,
                    code,
                    """{"type":"SUBMIT_QUESTIONS","questions":["q one","q two","q three"]}""",
                )
                assertEquals(HttpStatusCode.OK, intent.status, intent.bodyAsText())

                val pushed = nextOfType("STATE", "after intent")
                assertEquals("2", pushed.text("stateVersion"))
                assertEquals("questions_submitted", pushed.text("outcome"))
            }
        }
    }
}
