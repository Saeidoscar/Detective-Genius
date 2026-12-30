package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSettings
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.RateLimiter
import com.detectivegenius.backend.match.MatchIntent
import com.detectivegenius.backend.match.MatchService
import com.detectivegenius.backend.match.MatchSurface
import com.detectivegenius.backend.match.MatchView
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
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Phase 5 over HTTP: intents, state versions, and the restart that no longer ends a match.
 *
 * The claim this file exists for: a match survives a backend restart with its state intact, and
 * carries on. Everything else here — refusals, versioning, the snapshot trail — is what makes
 * that claim checkable rather than hoped for.
 */
class MatchIntentHttpTest {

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
        val response = post("/api/v1/rooms/$code/join") { bearer(token) }
        assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
    }

    private suspend fun HttpClient.ready(token: String, code: String) {
        val response = patch("/api/v1/rooms/$code/me") {
            bearer(token)
            contentType(ContentType.Application.Json)
            setBody("""{"ready":true}""")
        }
        assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
    }

    private suspend fun HttpClient.start(token: String, code: String): HttpResponse =
        post("/api/v1/rooms/$code/start") { bearer(token) }

    private suspend fun HttpClient.match(token: String, code: String): HttpResponse =
        get("/api/v1/rooms/$code/match") { bearer(token) }

    private suspend fun HttpClient.intent(token: String, code: String, body: String): HttpResponse =
        post("/api/v1/rooms/$code/match/intents") {
            bearer(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private fun HttpMessageBuilder.bearer(token: String) {
        header(HttpHeaders.Authorization, "Bearer $token")
    }

    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    private fun JsonObject.text(key: String): String = get(key)!!.jsonPrimitive.content

    private fun JsonObject.view(): JsonObject = this["view"]!!.jsonObject

    private suspend fun errorCode(response: HttpResponse): String =
        json(response.bodyAsText())["error"]!!.jsonObject["code"]!!.jsonPrimitive.content

    private suspend fun errorMessage(response: HttpResponse): String =
        json(response.bodyAsText())["error"]!!.jsonObject["message"]!!.jsonPrimitive.content

    /** Four ready seats with a started match. Returns the three players who are not the host. */
    private suspend fun HttpClient.seated(host: String, code: String): List<String> {
        val others = (1..3).map { index ->
            val player = guest("player $index")
            join(player, code)
            player
        }
        (listOf(host) + others).forEach { seat -> ready(seat, code) }
        val started = start(host, code)
        assertEquals(HttpStatusCode.Created, started.status, started.bodyAsText())
        return others
    }

    private fun questions(prefix: String): String =
        """{"type":"SUBMIT_QUESTIONS","questions":["${prefix}a is a question","${prefix}b is a question","${prefix}c is a question"]}"""

    // --- intents -------------------------------------------------------------

    @Test
    fun `questions move the match to answering, and each intent is a new state version`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seated(host, code)
        val matchId = json(client.match(host, code).bodyAsText()).text("matchId")

        var expectedVersion = 2L
        (listOf(host) + others).forEachIndexed { index, seat ->
            val response = client.intent(seat, code, questions("player $index question"))
            assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
            val body = json(response.bodyAsText())
            assertEquals(expectedVersion, body.text("stateVersion").toLong(), "one version per intent")
            assertEquals("questions_submitted", body.text("outcome"))
            // The phase moves only when the last author submits.
            assertEquals(if (index == 3) "ANSWERING" else "QUESTION_CREATION", body.view().text("phase"))

            if (index == 0) {
                // A second set for the same author is the engine's refusal, in the engine's
                // words — and it writes nothing: still the same version, still the same trail.
                val again = client.intent(seat, code, questions("host again question"))
                assertEquals(HttpStatusCode.Conflict, again.status, again.bodyAsText())
                assertEquals("MATCH_REJECTED", errorCode(again))
                assertTrue(errorMessage(again).contains("already"), errorMessage(again))
                assertEquals(expectedVersion, json(client.match(host, code).bodyAsText()).text("stateVersion").toLong())
            }
            expectedVersion += 1
        }

        // The version is the database's too, and every version has its own snapshot.
        assertEquals(
            expectedVersion - 1,
            database.scalarLong("SELECT state_version FROM matches WHERE id = CAST(? AS uuid)", matchId),
        )
        assertEquals(
            expectedVersion - 1,
            database.scalarLong("SELECT count(*) FROM match_snapshots WHERE match_id = CAST(? AS uuid)", matchId),
            "a snapshot per version, starting with the start's",
        )
        assertEquals(
            1L,
            database.scalarLong("SELECT min(state_version) FROM match_snapshots WHERE match_id = CAST(? AS uuid)", matchId),
        )

        // Now that the phase has moved, a question set is refused for that reason instead.
        val afterPhase = client.intent(host, code, questions("too late question"))
        assertEquals(HttpStatusCode.Conflict, afterPhase.status)
        assertTrue(errorMessage(afterPhase).contains("question creation"), errorMessage(afterPhase))
    }

    @Test
    fun `an intent is refused by the engine, by its shape, and by a stale version`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seated(host, code)

        // Two questions is not a package: the engine's rule, in the engine's words.
        val tooFew = client.intent(host, code, """{"type":"SUBMIT_QUESTIONS","questions":["one","two"]}""")
        assertEquals(HttpStatusCode.Conflict, tooFew.status)
        assertEquals("MATCH_REJECTED", errorCode(tooFew))
        assertTrue(errorMessage(tooFew).contains("3"), errorMessage(tooFew))

        // A guess before the investigation is a phase refusal, not a crash.
        val earlyGuess = client.intent(
            host,
            code,
            """{"type":"SUBMIT_GUESS","challengeType":"Q1_WHO_ANSWERED_MY_QUESTIONS","singleSuspectId":"nobody"}""",
        )
        assertEquals(HttpStatusCode.Conflict, earlyGuess.status)
        assertEquals("MATCH_REJECTED", errorCode(earlyGuess))
        assertTrue(errorMessage(earlyGuess).contains("Investigation"), errorMessage(earlyGuess))

        // A missing field is the request's fault, and it says which intent needed what.
        val missing = client.intent(host, code, """{"type":"SUBMIT_ANSWERS"}""")
        assertEquals(HttpStatusCode.BadRequest, missing.status)
        assertEquals("INVALID_INTENT", errorCode(missing))

        val unknown = client.intent(host, code, """{"type":"TELEPORT"}""")
        assertEquals(HttpStatusCode.BadRequest, unknown.status)
        assertEquals("INVALID_INTENT", errorCode(unknown))

        // An unknown field is refused by the body parser, so `playerId` cannot be smuggled in.
        val smuggled = client.intent(host, code, """{"type":"SKIP_WILL","playerId":"someone-else"}""")
        assertEquals(HttpStatusCode.BadRequest, smuggled.status)
        assertEquals("INVALID_BODY", errorCode(smuggled))

        // A version guard that disagrees with the state is a conflict, not a silent overwrite.
        // 99 is a version this match never had; the refusal names both numbers.
        val stale = client.intent(
            host,
            code,
            """{"type":"SUBMIT_QUESTIONS","questions":["a question","b question","c question"],"expectedVersion":99}""",
        )
        assertEquals(HttpStatusCode.Conflict, stale.status)
        assertEquals("MATCH_STALE_STATE", errorCode(stale))
        assertTrue(errorMessage(stale).contains("99") && errorMessage(stale).contains("version 1"), errorMessage(stale))

        // None of the refusals wrote anything: still the start's version, still one snapshot.
        assertEquals(1L, database.scalarLong("SELECT state_version FROM matches LIMIT 1"))
        assertEquals(1L, database.scalarLong("SELECT count(*) FROM match_snapshots"))
    }

    @Test
    fun `a stranger cannot send an intent, an anonymous caller cannot, and a player cannot end a round`() =
        testApplication {
            val (database, _) = TestDatabase.require()
            application { mount(database) }
            val host = client.guest("host")
            val code = client.createRoom(host)
            val others = client.seated(host, code)
            val stranger = client.guest("stranger")

            val outsider = client.intent(stranger, code, questions("stranger question"))
            assertEquals(HttpStatusCode.NotFound, outsider.status)
            assertEquals("ROOM_NOT_FOUND", errorCode(outsider))

            val anonymous = client.post("/api/v1/rooms/$code/match/intents") {
                contentType(ContentType.Application.Json)
                setBody(questions("anonymous question"))
            }
            assertEquals(HttpStatusCode.Unauthorized, anonymous.status)
            assertEquals("AUTH_REQUIRED", errorCode(anonymous))

            // A player must not be able to end a round they are losing.
            val byPlayer = client.intent(others.first(), code, """{"type":"ADVANCE_TIMEOUTS"}""")
            assertEquals(HttpStatusCode.Forbidden, byPlayer.status)
            assertEquals("MATCH_FORBIDDEN", errorCode(byPlayer))
        }

    @Test
    fun `a match survives a restart with its state and can keep playing`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seated(host, code)
        val seats = listOf(host) + others

        seats.forEachIndexed { index, seat ->
            assertEquals(HttpStatusCode.OK, client.intent(seat, code, questions("player $index q")).status)
        }
        val beforeRestart = json(client.match(host, code).bodyAsText())
        assertEquals("ANSWERING", beforeRestart.view().text("phase"))
        val versionBefore = beforeRestart.text("stateVersion").toLong()

        // A second, independent service graph. The engine state existed only in the first one,
        // so everything below is the restore path rather than the live path.
        val limiter = RateLimiter()
        val restartedAuth = AuthService(database = database, settings = AuthSettings(), limiter = limiter)
        val restarted = MatchService(database = database, engineVersion = "test-build")

        runBlocking {
            val hostCaller = restartedAuth.authenticate(host)
            val restored: MatchView = restarted.projection(hostCaller, code)
            assertEquals(versionBefore, restored.stateVersion)
            assertEquals("ANSWERING", restored.body["phase"], "the phase came back from the snapshot")
            assertEquals(3, (restored.body["myQuestions"] as List<*>).size, "the host's own papers survived")

            // And the match keeps playing: every seat answers the questions the restored state
            // still knows it was assigned.
            seats.forEach { seat ->
                val caller = restartedAuth.authenticate(seat)
                val view = restarted.projection(caller, code)
                val pending = view.body["assignedQuestionsToAnswer"] as List<*>
                assertEquals(3, pending.size, "the assignment survived the restart")
                val answers = pending.associate { entry ->
                    val questionId = (entry as Map<*, *>)["id"] as String
                    questionId to "an answer to $questionId"
                }
                val response = restarted.intent(caller, code, MatchIntent(type = "SUBMIT_ANSWERS", answers = answers), null)
                assertEquals("answers_submitted", response.outcome)
            }

            val finished = restarted.projection(hostCaller, code)
            assertEquals("INVESTIGATION", finished.body["phase"], "distribution ran on the restored state")
            assertEquals(versionBefore + seats.size, finished.stateVersion)
        }

        // The restart did not end the match, and the snapshot trail is the version history.
        assertEquals("IN_PROGRESS", client.roomStatus(host, code))
        assertEquals(
            versionBefore + seats.size,
            database.scalarLong("SELECT max(state_version) FROM match_snapshots"),
        )
        assertEquals(0L, database.scalarLong("SELECT count(*) FROM matches WHERE status = 'ABANDONED'"))
    }

    @Test
    fun `exchange grants survive restart without forwarding or restoring unsigned offers`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        val tokens = listOf(host) + client.seated(host, code)
        tokens.forEachIndexed { index, token ->
            assertEquals(HttpStatusCode.OK, client.intent(token, code, questions("player $index q").dropLast(1) + ""","hand":"sig-roman"}""").status)
        }
        val auth = AuthService(database = database, settings = AuthSettings(), limiter = RateLimiter())
        val hub = com.detectivegenius.backend.realtime.MatchHub()
        fun service() = MatchService(database = database, engineVersion = "test-build", events = hub)
        val game = service()
        val seats = tokens.map { auth.authenticate(it) }
        val matchId = game.projection(seats.first(), code).matchId
        for (seat in seats) {
            hub.subscribe(com.detectivegenius.backend.realtime.MatchHub.Subscription(
                java.util.UUID.randomUUID(), matchId, seat.account.id, code, "test"))
            val pending = game.projection(seat, code).body["assignedQuestionsToAnswer"] as List<*>
            val answers = pending.associate { item ->
                val key = (item as Map<*, *>)["id"] as String
                key to "an answer to $key"
            }
            game.intent(seat, code, MatchIntent("SUBMIT_ANSWERS", answers = answers, hand = "sig-poster"), null)
        }
        fun MatchView.rows(key: String) = (body["exchange"] as Map<*, *>)[key] as List<*>
        fun MatchView.original() = (body["receivedPackages"] as List<*>).single() as Map<*, *>
        val initial = seats.map { game.projection(it, code) }
        val joker = initial.indexOfFirst { it.body["isJoker"] == true }
        assertTrue(joker >= 0)
        val other = (joker + 1) % seats.size
        val third = (joker + 2) % seats.size
        suspend fun act(a: Int, b: Int, action: String, id: String? = null): MatchView {
            val current = game.projection(seats[a], code)
            return game.intent(seats[a], code, MatchIntent("EXCHANGE", action = action,
                targetPlayerId = seats[b].account.id.toString(), exchangeMatch = matchId.toString(),
                expectedVersion = current.stateVersion, exchangeId = id), null)
        }
        val proposal = act(joker, other, "offer")
        val id = (proposal.rows("offers").single() as Map<*, *>)["id"] as String
        assertTrue(proposal.rows("files").isEmpty())
        assertTrue(game.projection(seats[other], code).rows("files").isEmpty())
        assertTrue(game.projection(seats[third], code).rows("offers").isEmpty())
        kotlin.test.assertFailsWith<com.detectivegenius.backend.match.MatchFailure> {
            act(third, joker, "accept", id)
        }
        val granted = act(other, joker, "accept", id)
        val file = granted.rows("files").single() as Map<*, *>
        assertEquals(setOf("peer", "questions", "answers"), file.keys.map { it.toString() }.toSet())
        assertEquals(initial[joker].original()["answers"], file["answers"])
        assertEquals(initial[other].original(), granted.original())
        assertEquals(null, granted.body["jokerCompleteDatabase"])
        val hands = granted.body["hands"] as Map<*, *>
        assertEquals(2, hands.size)
        assertEquals(listOf("sig-roman", "sig-poster"), hands["shared:${seats[joker].account.id}"])
        assertEquals(1, (game.projection(seats[third], code).body["hands"] as Map<*, *>).size)
        val second = act(other, third, "offer")
        val nextId = (second.rows("offers").single() as Map<*, *>)["id"] as String
        val next = act(third, other, "accept", nextId)
        assertEquals(initial[other].original()["answers"], (next.rows("files").single() as Map<*, *>)["answers"])
        act(joker, third, "offer")
        val restarted = service()
        val restored = restarted.projection(seats[joker], code)
        assertTrue(restored.rows("offers").isEmpty())
        assertEquals(listOf("sig-roman", "sig-poster"),
            (restored.body["hands"] as Map<*, *>)["shared:${seats[other].account.id}"])
        assertEquals(initial[other].original()["questions"], (restored.rows("files").single() as Map<*, *>)["questions"])
        assertEquals(2, restarted.projection(seats[other], code).rows("files").size)
    }

    @Test
    fun `the snapshot route describes the trail and never carries the state`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seated(host, code)
        client.intent(others.first(), code, questions("one question set"))

        val response = client.get("/api/v1/rooms/$code/match/snapshot") { bearer(host) }
        assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        val meta = json(response.bodyAsText())

        assertEquals("2", meta.text("stateVersion"))
        assertEquals("1", meta.text("schemaVersion"))
        assertEquals("3", meta.text("protocolVersion"), "the engine's own protocol, not a module constant")
        assertEquals("test-build", meta.text("engineVersion"))
        assertEquals("2", meta.text("snapshots"), "the start's snapshot and one intent's")
        // The one thing this route must never do: hand back the engine's state.
        assertTrue(meta["engineState"] == null && meta["state"] == null, "metadata only, never the state")

        // A player may read it too: it is metadata, not a secret.
        assertEquals(HttpStatusCode.OK, client.get("/api/v1/rooms/$code/match/snapshot") { bearer(others[1]) }.status)
        // A stranger may not.
        val stranger = client.guest("stranger")
        assertEquals(HttpStatusCode.NotFound, client.get("/api/v1/rooms/$code/match/snapshot") { bearer(stranger) }.status)
    }

    private suspend fun HttpClient.roomStatus(token: String, code: String): String =
        json(get("/api/v1/rooms/$code") { bearer(token) }.bodyAsText()).text("status")

    @Test
    fun `an ended match takes no intents`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seated(host, code)
        assertEquals(
            HttpStatusCode.NoContent,
            client.post("/api/v1/rooms/$code/match/abandon") { bearer(host) }.status,
        )

        val response = client.intent(host, code, questions("too late question"))

        assertEquals(HttpStatusCode.Conflict, response.status)
        assertEquals("MATCH_NOT_ACTIVE", errorCode(response))
        // Nothing was written after the end: one snapshot, from the start.
        assertEquals(1L, database.scalarLong("SELECT count(*) FROM match_snapshots"))
        assertEquals(0L, database.scalarLong("SELECT count(*) FROM matches WHERE status = 'IN_PROGRESS'"))
    }
}
