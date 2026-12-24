package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSettings
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.RateLimiter
import com.detectivegenius.backend.match.MatchFailure
import com.detectivegenius.backend.match.MatchService
import com.detectivegenius.backend.match.MatchSurface
import com.detectivegenius.backend.room.RoomPolicy
import com.detectivegenius.backend.room.RoomService
import com.detectivegenius.backend.room.RoomSurface
import io.ktor.client.HttpClient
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
import io.ktor.server.testing.testApplication
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * Phase 4 over a real PostgreSQL and the real engine.
 *
 * The claims under test are the ones the phase is allowed to make: the engine decides whether a
 * table may start; a caller reads only their own projection; the Joker's material never reaches
 * a detective; and a match this process cannot hold is closed, not faked.
 */
class MatchHttpTest {

    private fun Application.mount(database: Database) {
        val limiter = RateLimiter()
        val auth = AuthService(database = database, settings = AuthSettings(), limiter = limiter)
        val rooms = RoomService(database = database, policy = RoomPolicy(), limiter = limiter)
        val matches = MatchService(database = database, engineVersion = "test-build")
        detectiveGeniusModule(
            testConfig(database = TestDatabase.configOrNull()),
            ServerDeps(
                readiness = ReadinessProbe { ProbeResult(true, "ok") },
                auth = AuthSurface(auth),
                rooms = RoomSurface(rooms, auth),
                matches = MatchSurface(matches, auth),
            ),
        )
    }

    // --- helpers -------------------------------------------------------------

    private fun HttpMessageBuilder.bearer(token: String) {
        header(HttpHeaders.Authorization, "Bearer $token")
    }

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

    private suspend fun HttpClient.join(token: String, code: String): HttpResponse =
        post("/api/v1/rooms/$code/join") { bearer(token) }

    private suspend fun HttpClient.ready(token: String, code: String): HttpResponse =
        patch("/api/v1/rooms/$code/me") {
            bearer(token)
            contentType(ContentType.Application.Json)
            setBody("""{"ready":true}""")
        }

    private suspend fun HttpClient.start(token: String, code: String): HttpResponse =
        post("/api/v1/rooms/$code/start") { bearer(token) }

    private suspend fun HttpClient.match(token: String, code: String): HttpResponse =
        get("/api/v1/rooms/$code/match") { bearer(token) }

    private suspend fun HttpClient.roomStatus(token: String, code: String): String =
        json(get("/api/v1/rooms/$code") { bearer(token) }.bodyAsText()).text("status")

    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    private fun JsonObject.text(key: String): String = get(key)!!.jsonPrimitive.content

    private suspend fun errorCode(response: HttpResponse): String =
        json(response.bodyAsText())["error"]!!.jsonObject["code"]!!.jsonPrimitive.content

    private suspend fun errorMessage(response: HttpResponse): String =
        json(response.bodyAsText())["error"]!!.jsonObject["message"]!!.jsonPrimitive.content

    /**
     * A room with four seated players: the host plus three. Returns the three others, and marks
     * [readyCount] of the four ready — four by default, which is the smallest table the engine
     * will start.
     */
    private suspend fun HttpClient.seatFour(code: String, host: String, readyCount: Int = 4): List<String> {
        val others = (1..3).map { index ->
            val player = guest("player $index")
            assertEquals(HttpStatusCode.OK, join(player, code).status, "join of player $index")
            player
        }
        (listOf(host) + others).take(readyCount).forEach { seat ->
            assertEquals(HttpStatusCode.OK, ready(seat, code).status, "ready")
        }
        return others
    }

    // --- who may start -------------------------------------------------------

    @Test
    fun `only the host may start, and the engine's own refusal is what a player reads`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.createRoom(host)
        client.join(guest, code)

        val byGuest = client.start(guest, code)
        assertEquals(HttpStatusCode.Forbidden, byGuest.status)
        assertEquals("MATCH_FORBIDDEN", errorCode(byGuest))

        // Two players, neither ready: the engine refuses, and its sentence is the answer.
        val tooSoon = client.start(host, code)
        assertEquals(HttpStatusCode.Conflict, tooSoon.status)
        assertEquals("MATCH_NOT_STARTABLE", errorCode(tooSoon))
        assertEquals("At least 4 players required.", errorMessage(tooSoon))

        // A refusal changes nothing.
        assertEquals("WAITING", client.roomStatus(host, code))
        assertEquals(0L, database.scalarLong("SELECT count(*) FROM matches"))
    }

    @Test
    fun `an unready table is refused with the readiness rule, not a generic refusal`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seatFour(code, host, readyCount = 3)

        val refused = client.start(host, code)

        assertEquals(HttpStatusCode.Conflict, refused.status)
        assertEquals("MATCH_NOT_STARTABLE", errorCode(refused))
        assertTrue(errorMessage(refused).contains("ready"), errorMessage(refused))
        assertEquals("WAITING", client.roomStatus(host, code))
    }

    // --- a started match -----------------------------------------------------

    @Test
    fun `four ready seats start a match, and the room records it`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seatFour(code, host)

        val started = client.start(host, code)

        assertEquals(HttpStatusCode.Created, started.status, started.bodyAsText())
        val body = json(started.bodyAsText())
        assertTrue(body.text("matchId").matches(Regex("^[0-9a-f-]{36}$")), body.text("matchId"))
        val view = body["view"]!!.jsonObject
        assertEquals("QUESTION_CREATION", view.text("phase"))
        assertEquals(4, view["players"]!!.jsonArray.size)

        // The room names its match; the row says which protocol and engine started it.
        assertEquals("IN_PROGRESS", client.roomStatus(host, code))
        assertEquals(
            2L,
            database.scalarLong(
                "SELECT protocol_version FROM matches WHERE room_id = (SELECT id FROM rooms WHERE code = ?)",
                code,
            ),
            "the engine's CURRENT_PROTOCOL_VERSION, not a number invented here",
        )
        assertEquals("test-build", database.string("SELECT engine_version FROM matches LIMIT 1"))
        assertEquals(
            1L,
            database.scalarLong("SELECT count(*) FROM rooms WHERE code = ? AND current_match_id IS NOT NULL", code),
        )

        // Starting twice is a conflict, not a second match.
        val again = client.start(host, code)
        assertEquals(HttpStatusCode.Conflict, again.status)
        assertEquals("MATCH_ALREADY_STARTED", errorCode(again))
        assertEquals(1L, database.scalarLong("SELECT count(*) FROM matches"))

        // And nobody joins a match in progress.
        val late = client.guest("late")
        val lateJoin = client.join(late, code)
        assertEquals(HttpStatusCode.Conflict, lateJoin.status)
        assertEquals("ROOM_NOT_ACTIVE", errorCode(lateJoin))
    }

    @Test
    fun `each player reads their own view, and no detective sees the joker's material`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seatFour(code, host)
        client.start(host, code)

        val seats = listOf(host) + others
        val bodies = seats.map { seat -> json(client.match(seat, code).bodyAsText()) }

        // Each caller sees their own player id — no route takes one.
        assertEquals(4, bodies.map { it.text("playerId") }.toSet().size)
        assertEquals(1, bodies.count { it["view"]!!.jsonObject.isJoker() })

        bodies.filterNot { it["view"]!!.jsonObject.isJoker() }.forEach { body ->
            val viewText = body["view"].toString()
            assertFalse(viewText.contains("jokerLetter"), "the commission must not be in a detective's view")
            assertFalse(viewText.contains("jokerCompleteDatabase"), "the answer key must not be in a detective's view")
            val roles = body["view"]!!.jsonObject["players"]!!.jsonArray.map {
                it.jsonObject["role"]!!.jsonPrimitive.content
            }
            assertTrue(roles.all { role -> role == "DETECTIVE" }, "roles stay hidden until the case ends: $roles")
        }

        // A signed-in stranger is not a member: the same 404 the room gives them.
        val stranger = client.guest("stranger")
        val outsider = client.match(stranger, code)
        assertEquals(HttpStatusCode.NotFound, outsider.status)
        assertEquals("ROOM_NOT_FOUND", errorCode(outsider))

        val anonymous = client.get("/api/v1/rooms/$code/match")
        assertEquals(HttpStatusCode.Unauthorized, anonymous.status)
        assertEquals("AUTH_REQUIRED", errorCode(anonymous))
    }

    private fun JsonObject.isJoker(): Boolean = this["isJoker"]!!.jsonPrimitive.content == "true"

    // --- endings, including the honest one -----------------------------------

    @Test
    fun `the host may end a match, and ending it finishes the room`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seatFour(code, host)
        client.start(host, code)

        val byPlayer = client.post("/api/v1/rooms/$code/match/abandon") { bearer(others.first()) }
        assertEquals(HttpStatusCode.Forbidden, byPlayer.status)
        assertEquals("MATCH_FORBIDDEN", errorCode(byPlayer))

        val ended = client.post("/api/v1/rooms/$code/match/abandon") { bearer(host) }
        assertEquals(HttpStatusCode.NoContent, ended.status)

        assertEquals(0L, database.scalarLong("SELECT count(*) FROM matches WHERE status = 'IN_PROGRESS'"))
        assertEquals(
            1L,
            database.scalarLong("SELECT count(*) FROM matches WHERE status = 'ABANDONED' AND end_reason = 'abandoned_by_host'"),
        )
        assertEquals("FINISHED", client.roomStatus(host, code))
        assertEquals("MATCH_NOT_ACTIVE", errorCode(client.match(host, code)))

        val second = client.post("/api/v1/rooms/$code/match/abandon") { bearer(host) }
        assertEquals(HttpStatusCode.Conflict, second.status)
        assertEquals("MATCH_NOT_ACTIVE", errorCode(second))
    }

    @Test
    fun `a match with nothing to restore from is ended, not faked`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seatFour(code, host)
        client.start(host, code)

        // Phase 5 restores from a snapshot; with the snapshot gone there is nothing trustworthy
        // to restore, so the match is closed rather than served from a guess. A match started by
        // a build that wrote no snapshots, or one whose rows were lost, takes this path.
        database.execute("DELETE FROM match_snapshots")

        val limiter = RateLimiter()
        val restartedAuth = AuthService(database = database, settings = AuthSettings(), limiter = limiter)
        val restarted = MatchService(database = database, engineVersion = "test-build")

        runBlocking {
            val caller = restartedAuth.authenticate(host)
            val refusal = runCatching { restarted.projection(caller, code) }.exceptionOrNull()
            assertNotNull(refusal, "a match with no snapshot must be refused")
            assertTrue(refusal is MatchFailure, "expected a match refusal, got $refusal")
            assertEquals("MATCH_UNAVAILABLE", (refusal as MatchFailure).code)
        }

        assertEquals(
            1L,
            database.scalarLong(
                "SELECT count(*) FROM matches WHERE status = 'ABANDONED' AND end_reason = 'server_restart_no_snapshot'",
            ),
        )
        assertEquals("FINISHED", client.roomStatus(host, code))
        assertEquals("MATCH_NOT_ACTIVE", errorCode(client.match(host, code)))
    }

    // --- the capability flag tells the truth ---------------------------------

    @Test
    fun `meta claims matches only when the surface is wired`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }

        val features = json(client.get("/api/v1/meta").bodyAsText())["features"]!!.jsonObject

        assertTrue(features["matches"]!!.jsonPrimitive.content.toBoolean())
        assertTrue(features["rooms"]!!.jsonPrimitive.content.toBoolean())
        assertFalse(features["realtime"]!!.jsonPrimitive.content.toBoolean())
    }
}
