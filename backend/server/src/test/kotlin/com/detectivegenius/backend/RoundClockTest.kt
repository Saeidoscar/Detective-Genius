package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSettings
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.RateLimiter
import com.detectivegenius.backend.match.MatchEvents
import com.detectivegenius.backend.match.MatchFailure
import com.detectivegenius.backend.match.MatchRepository
import com.detectivegenius.backend.match.MatchService
import com.detectivegenius.backend.match.MatchSurface
import com.detectivegenius.backend.match.MatchUpdate
import com.detectivegenius.backend.match.SnapshotCodec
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
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.time.Duration
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * The round clock, without waiting for a round.
 *
 * A five-minute deadline is not testable by waiting, so the test does what an outage does: it takes
 * the newest snapshot, moves the round's absolute deadline into the past (re-checksummed, so the
 * restore path has to *verify* it rather than trust it), restores that snapshot in a fresh service,
 * and ticks. That is also the scenario `ONL-10` documents — a match restored after a long downtime
 * comes back with a round whose time already ran out.
 */
class RoundClockTest {

    private class RecordingEvents : MatchEvents {
        private val received = CopyOnWriteArrayList<MatchUpdate>()
        override fun published(update: MatchUpdate) {
            received += update
        }

        val updates: List<MatchUpdate> get() = received.toList()
    }

    private class Rig(database: Database, val events: RecordingEvents) {
        val auth = AuthService(database = database, settings = AuthSettings(), limiter = RateLimiter())
        val rooms = RoomService(database = database, policy = RoomPolicy(), limiter = RateLimiter())
        // `resumeGrace = ZERO`: this file is about what the clock does to a round whose time ran
        // out, so the outage forgiveness `ONL-10` added is switched off here and measured in
        // `MatchUpkeepTest`. Without that, an expired snapshot would be given time back on restore
        // and the clock would have nothing to resolve.
        val matches = MatchService(
            database = database,
            engineVersion = "test-build",
            events = events,
            resumeGrace = Duration.ZERO,
        )

    }

    private fun Application.mount(rig: Rig) {
        detectiveGeniusModule(
            testConfig(database = TestDatabase.configOrNull()),
            ServerDeps(
                readiness = ReadinessProbe { ProbeResult(true, "ok") },
                auth = AuthSurface(rig.auth),
                rooms = RoomSurface(rig.rooms, rig.auth),
                matches = MatchSurface(rig.matches, rig.auth),
            ),
        )
    }

    // --- HTTP helpers ---------------------------------------------------------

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
        assertEquals(
            HttpStatusCode.OK,
            patch("/api/v1/rooms/$code/me") {
                bearer(token)
                contentType(ContentType.Application.Json)
                setBody("""{"ready":true}""")
            }.status,
        )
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

    /**
     * Plays a four-seat match to `INVESTIGATION`: questions, then each seat answers the questions
     * the engine assigned it. Nine state versions: the start, four question sets, four answer sets.
     */
    private suspend fun HttpClient.investigation(host: String, code: String, others: List<String>): List<String> {
        val seats = listOf(host) + others
        seats.forEachIndexed { index, seat ->
            val response = intent(
                seat,
                code,
                """{"type":"SUBMIT_QUESTIONS","questions":["p $index a question","p $index b question","p $index c question"]}""",
            )
            assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        }
        seats.forEach { seat ->
            val view = json(match(seat, code).bodyAsText())["view"]!!.jsonObject
            val pending = view["assignedQuestionsToAnswer"] as List<*>
            assertEquals(3, pending.size)
            // These entries come from a JSON body, so their values are JsonElements — not the
            // Kotlin `Map<String, Any?>` the in-process tests read from `MatchView.body`.
            val answers = pending.joinToString(",") { entry ->
                val id = (entry as JsonObject)["id"]!!.jsonPrimitive.content
                "\"$id\":\"an answer to $id\""
            }
            val response = intent(seat, code, """{"type":"SUBMIT_ANSWERS","answers":{$answers}}""")
            assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        }
        assertEquals(
            "INVESTIGATION",
            json(match(host, code).bodyAsText())["view"]!!.jsonObject.text("phase"),
        )
        return seats
    }

    private suspend fun HttpClient.seatFour(host: String, code: String): List<String> {
        val others = (1..3).map { index ->
            val player = guest("player $index")
            join(player, code)
            player
        }
        (listOf(host) + others).forEach { ready(it, code) }
        assertEquals(HttpStatusCode.Created, start(host, code).status)
        return others
    }

    // --- the snapshot surgery -------------------------------------------------

    /**
     * Moves the newest snapshot's round deadline into the past, and — when [round] is given — makes
     * that the round it always was.
     *
     * The envelope's own checksum is recomputed as well as the row's, so what a restore verifies is
     * a *consistent* document that happens to describe an expired round: the point is to exercise
     * the clock, not the tamper check (that one has its own test).
     */
    private fun expireLatestSnapshot(database: Database, matchId: UUID, round: String? = null) {
        val repository = MatchRepository()
        database.withConnection { connection ->
            val row = repository.latestSnapshot(connection, matchId)
                ?: error("the match has no snapshot to doctor")
            val envelope = json(row.state)
            val state = envelope["state"] as? JsonObject
                ?: error("the snapshot envelope has no state object: ${envelope.keys}")
            val roundState = state["roundState"] as? JsonObject
                ?: error("the snapshot's state has no roundState object: ${state.keys}")

            val now = System.currentTimeMillis()
            val expired = JsonObject(
                roundState.toMutableMap().apply {
                    put("startedAtEpochMillis", JsonPrimitive(now - 3_600_000))
                    put("deadlineEpochMillis", JsonPrimitive(now - 1_800_000))
                    put("isResolved", JsonPrimitive(false))
                    round?.let { put("currentRound", JsonPrimitive(it)) }
                },
            )
            val doctoredState = JsonObject(
                state.toMutableMap().apply {
                    put("roundState", expired)
                    // The engine's own round, which `evaluateRoundTimeout(currentRound)` guards on.
                    round?.let { put("currentRound", JsonPrimitive(it)) }
                },
            )
            val unsigned = JsonObject(
                envelope.toMutableMap().apply {
                    remove("checksum")
                    put("state", doctoredState)
                },
            )
            val checksum = SnapshotCodec.checksumOf(unsigned)
            val signed = JsonObject(unsigned.toMutableMap().apply { put("checksum", JsonPrimitive(checksum)) })

            connection.prepareStatement(
                """
                UPDATE match_snapshots
                   SET engine_state = CAST(? AS jsonb), checksum = ?
                 WHERE match_id = ? AND state_version = ?
                """.trimIndent(),
            ).use { statement ->
                statement.setString(1, signed.toString())
                statement.setString(2, checksum)
                statement.setObject(3, matchId)
                statement.setLong(4, row.stateVersion)
                assertEquals(1, statement.executeUpdate(), "exactly one snapshot was doctored")
            }
        }
    }

    private fun matchIdOf(database: Database): UUID =
        UUID.fromString(assertNotNull(database.string("SELECT id FROM matches LIMIT 1")))

    // --- the tests ------------------------------------------------------------

    @Test
    fun `a tick with nothing expired writes nothing and tells nobody`() = testApplication {
        val (database, _) = TestDatabase.require()
        val events = RecordingEvents()
        val rig = Rig(database, events)
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seatFour(host, code)
        client.investigation(host, code, others)

        val before = database.scalarLong("SELECT state_version FROM matches LIMIT 1")
        val snapshotsBefore = database.scalarLong("SELECT count(*) FROM match_snapshots")
        assertEquals(9L, before, "the start plus four question sets plus four answer sets")
        // Eight accepted intents already published; a tick must add nothing to that.
        val publishedBefore = events.updates.size

        runBlocking {
            assertEquals(0, rig.matches.tick(), "a live round is not resolved by asking")
        }

        assertEquals(before, database.scalarLong("SELECT state_version FROM matches LIMIT 1"))
        assertEquals(snapshotsBefore, database.scalarLong("SELECT count(*) FROM match_snapshots"))
        assertEquals(publishedBefore, events.updates.size, "an idle tick must not wake a single socket")
    }

    @Test
    fun `an expired round is resolved exactly once, by a service that had to restore it`() = testApplication {
        val (database, _) = TestDatabase.require()
        val events = RecordingEvents()
        val rig = Rig(database, events)
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seatFour(host, code)
        client.investigation(host, code, others)
        val matchId = matchIdOf(database)
        val before = database.scalarLong("SELECT state_version FROM matches LIMIT 1")
        val publishedBefore = events.updates.size

        // The outage: the round's deadline passes while no process holds the match.
        expireLatestSnapshot(database, matchId)

        // A fresh service — the old one never saw the clock move — restores and ticks.
        val restarted = MatchService(
            database = database,
            engineVersion = "test-build",
            events = events,
            resumeGrace = Duration.ZERO,
        )
        runBlocking {
            val caller = rig.auth.authenticate(host)
            val restored = restarted.projection(caller, code)
            assertEquals(before, restored.stateVersion, "the restore did not invent a version")

            assertEquals(1, restarted.tick(), "one match was resolved")
            assertEquals(0, restarted.tick(), "and a resolved or restarted round is not resolved again")
        }

        assertEquals(before + 1, database.scalarLong("SELECT state_version FROM matches LIMIT 1"))
        assertEquals(before + 1, database.scalarLong("SELECT count(*) FROM match_snapshots"))
        assertEquals(publishedBefore + 1, events.updates.size, "one push, however many ticks asked")
        assertEquals(before + 1, events.updates.last().stateVersion)
    }

    @Test
    fun `a case the clock ends is finished, not abandoned`() = testApplication {
        val (database, _) = TestDatabase.require()
        val events = RecordingEvents()
        val rig = Rig(database, events)
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seatFour(host, code)
        client.investigation(host, code, others)
        val matchId = matchIdOf(database)

        // Round 3 expiring without a winner is the engine's own ending: the Joker wins.
        expireLatestSnapshot(database, matchId, round = "ROUND_3")

        val restarted = MatchService(
            database = database,
            engineVersion = "test-build",
            events = events,
            resumeGrace = Duration.ZERO,
        )
        runBlocking {
            val caller = rig.auth.authenticate(host)
            restarted.projection(caller, code)
            assertEquals(1, restarted.tick())
        }

        assertEquals("FINISHED", database.string("SELECT status FROM matches LIMIT 1"))
        val reason = assertNotNull(database.string("SELECT end_reason FROM matches LIMIT 1"))
        assertTrue(reason.contains("Round 3"), "the engine's sentence is kept, not paraphrased: $reason")
        assertEquals("FINISHED", database.string("SELECT status FROM rooms WHERE code = ?", code))
        assertEquals(
            1L,
            database.scalarLong("SELECT count(*) FROM audit_events WHERE event_type = 'match.finished'"),
        )
        assertTrue(events.updates.last().finished, "the socket is told the case is over")

        // And the HTTP read now refuses, because the match row ended with the engine.
        val refusal = runBlocking { runCatching { restarted.projection(rig.auth.authenticate(host), code) } }
        assertTrue(refusal.exceptionOrNull() is MatchFailure)
        assertEquals("MATCH_NOT_ACTIVE", (refusal.exceptionOrNull() as MatchFailure).code)
    }
}
