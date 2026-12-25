package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSettings
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.RateLimiter
import com.detectivegenius.backend.match.MatchRepository
import com.detectivegenius.backend.match.MatchService
import com.detectivegenius.backend.match.MatchSurface
import com.detectivegenius.backend.match.ResumeClock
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
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * What a server that has been running for a month looks like, and what a restart costs.
 *
 * Three claims, all of them about the operator rather than the rules: the snapshot trail is bounded
 * (`ONL-9`), a running match is picked back up without a player having to open the board (`ONL-16`),
 * a round does not come back already expired (`ONL-10`), and one player cannot spend an unlimited
 * budget of intents (`ONL-12`).
 */
class MatchUpkeepTest {

    private class Rig(
        database: Database,
        retention: Int = 32,
        grace: Duration = ResumeClock.GRACE,
        intentLimit: Int = 120,
        intentWindow: Duration = Duration.ofMinutes(1),
        engineVersion: String = "test-build",
        resumeAcrossBuilds: Boolean = true,
    ) {
        val auth = AuthService(database = database, settings = AuthSettings(), limiter = RateLimiter())
        val rooms = RoomService(database = database, policy = RoomPolicy(), limiter = RateLimiter())
        val matches = MatchService(
            database = database,
            engineVersion = engineVersion,
            snapshotRetention = retention,
            resumeGrace = grace,
            intentLimit = intentLimit,
            intentWindow = intentWindow,
            resumeAcrossBuilds = resumeAcrossBuilds,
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

    private suspend fun HttpClient.start(token: String, code: String): String {
        val response = post("/api/v1/rooms/$code/start") { bearer(token) }
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        return json(response.bodyAsText()).text("matchId")
    }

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

    private fun questions(prefix: String): String =
        """{"type":"SUBMIT_QUESTIONS","questions":["${prefix}a is a question","${prefix}b is a question","${prefix}c is a question"]}"""

    /**
     * Plays four seats to `INVESTIGATION`: a question set each, then each seat answers the questions
     * the engine assigned it. Nine versions — the start, four sets, four answer sets.
     *
     * The round clock (and therefore `ONL-10`) only exists from here: `roundState` is null until the
     * engine starts the first round, so a doctored deadline means nothing before this point.
     */
    private suspend fun HttpClient.investigation(host: String, code: String, others: List<String>): Unit {
        val seats = listOf(host) + others
        seats.forEachIndexed { index, seat ->
            val response = intent(seat, code, questions("p$index"))
            assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        }
        seats.forEach { seat ->
            val view = json(match(seat, code).bodyAsText()).view()
            val pending = view["assignedQuestionsToAnswer"] as List<*>
            assertEquals(3, pending.size, "the engine assigns three questions per seat")
            val answers = pending.joinToString(",") { entry ->
                val id = (entry as JsonObject)["id"]!!.jsonPrimitive.content
                "\"$id\":\"an answer to $id\""
            }
            val response = intent(seat, code, """{"type":"SUBMIT_ANSWERS","answers":{$answers}}""")
            assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        }
    }

    /** A seat of four, with a started match: host plus three others. */
    private suspend fun HttpClient.seat(host: String, code: String): List<String> {
        val others = (1..3).map { index ->
            val player = guest("player $index")
            join(player, code)
            player
        }
        (listOf(host) + others).forEach { ready(it, code) }
        return others
    }

    /**
     * Moves the newest snapshot's round deadline into the past, re-checksummed.
     *
     * The envelope's checksum is recomputed, so the restore path sees a *consistent* document that
     * happens to describe a round that is over — the tamper check has its own test, and this one is
     * about the clock.
     */
    private fun expireLatestSnapshot(database: Database, matchId: UUID) {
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
                },
            )
            val doctoredState = JsonObject(state.toMutableMap().apply { put("roundState", expired) })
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
                statement.executeUpdate()
            }
        }
    }

    // --- ONL-9 ---------------------------------------------------------------

    @Test
    fun `the snapshot trail is bounded, and the newest snapshot still restores the match`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, retention = 3)
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seat(host, code)
        val matchId = client.start(host, code)

        // Four question sets: the start wrote version 1, so the trail would hold five rows.
        (listOf(host) + others).forEachIndexed { index, seat ->
            val response = client.intent(seat, code, questions("player $index question"))
            assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        }

        val version = json(client.match(host, code).bodyAsText()).text("stateVersion").toLong()
        assertEquals(5, version, "one version per accepted intent, plus the start's")

        val id = "CAST(? AS uuid)"
        assertEquals(
            3,
            database.scalarLong("SELECT count(*) FROM match_snapshots WHERE match_id = $id", matchId),
            "the trail is kept to the retention bound, not to the whole history",
        )
        assertEquals(
            version - 2,
            database.scalarLong("SELECT min(state_version) FROM match_snapshots WHERE match_id = $id", matchId),
            "the *newest* rows are kept: the oldest three are the ones dropped",
        )
        assertEquals(
            version,
            database.scalarLong(
                "SELECT state_version FROM match_snapshots WHERE match_id = $id ORDER BY state_version DESC LIMIT 1",
                matchId,
            ),
            "the row a restore would read is still there",
        )

        // And a process that starts now restores from what survived the prune.
        val restarted = Rig(database)
        assertEquals(1, restarted.matches.warmUp(), "the pruned match is still restorable")
    }

    // --- ONL-16 and ONL-10 ---------------------------------------------------

    @Test
    fun `a restart picks the match up itself, and a round does not come back expired`() = testApplication {
        val (database, _) = TestDatabase.require()
        val first = Rig(database)
        application { mount(first) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seat(host, code)
        val matchId = client.start(host, code)

        // Play to INVESTIGATION, which is where the engine starts a round and gives it a clock.
        client.investigation(host, code, others)

        // The machine is off long enough for the round's clock to run out while it is off.
        expireLatestSnapshot(database, UUID.fromString(matchId))

        // A new process — nothing in memory, and nobody has read the match.
        val second = Rig(database)
        assertEquals(1, second.matches.warmUp(), "the running match is restored without a player reading it")
        assertEquals(0, second.matches.warmUp(), "a second pass has nothing left to do")

        // The clock is running here now, so this is the tick that used to eliminate the table.
        assertEquals(0, second.matches.tick(), "a round that expired during an outage is not resolved on resume")

        // ...and the round the players see has time left on it, not a deadline in the past. Read
        // through the restored service, because that is the memory the question is about.
        runBlocking {
            val view = second.matches.projection(second.auth.authenticate(host), code)
            val round = view.body["roundState"] as? Map<*, *>
            val deadline = (round?.get("deadlineEpochMillis") as? Number)?.toLong()
            assertNotNull(deadline, "the projection carries the round's clock: ${view.body.keys}")
            assertTrue(
                deadline > System.currentTimeMillis(),
                "the restored round must have time left on it, not a deadline in the past ($deadline)",
            )
        }
    }

    @Test
    fun `without a grace the same restart still expires the round, which is what the grace changes`() = testApplication {
        val (database, _) = TestDatabase.require()
        val first = Rig(database)
        application { mount(first) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seat(host, code)
        val matchId = client.start(host, code)
        client.investigation(host, code, others)
        expireLatestSnapshot(database, UUID.fromString(matchId))

        // `resumeGrace = ZERO` is the pre-fix behaviour, kept here so the fix is a measured
        // difference rather than an assertion about intent.
        val second = Rig(database, grace = Duration.ZERO)
        assertEquals(1, second.matches.warmUp())
        assertEquals(1, second.matches.tick(), "with no grace, the restored round is already over")
    }

    // --- ONL-11 --------------------------------------------------------------

    @Test
    fun `a deploy resumes the live table, and only a snapshot the build cannot read ends one`() = testApplication {
        val (database, _) = TestDatabase.require()
        val first = Rig(database)
        application { mount(first) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        val others = client.seat(host, code)
        val matchId = client.start(host, code)
        client.investigation(host, code, others)

        val id = "CAST(? AS uuid)"

        // The deploy: same snapshot schema, same protocol version, different build — which is every
        // ordinary release, because the engine version is the commit.
        val deployed = Rig(database, engineVersion = "next-build")
        assertEquals(1, deployed.matches.warmUp(), "a new build resumes the table instead of ending it")
        assertEquals(
            "IN_PROGRESS",
            database.string("SELECT status FROM matches WHERE id = $id", matchId),
            "the match row is untouched by a deploy",
        )

        // The policy this replaces: a strict build ends the match, with a reason that says why.
        // Pinned here so the difference is a measurement, not a claim.
        val strict = Rig(database, engineVersion = "third-build", resumeAcrossBuilds = false)
        assertEquals(0, strict.matches.warmUp(), "a strict build restores nothing")
        assertEquals(
            "ABANDONED",
            database.string("SELECT status FROM matches WHERE id = $id", matchId),
        )
        val reason = database.string("SELECT end_reason FROM matches WHERE id = $id", matchId)
        assertNotNull(reason)
        assertTrue(reason.startsWith("snapshot_rejected"), reason)
    }

    // --- ONL-12 --------------------------------------------------------------

    @Test
    fun `one player's intents are bounded, and a refused one changes nothing`() = testApplication {
        val (database, _) = TestDatabase.require()
        val rig = Rig(database, intentLimit = 3, intentWindow = Duration.ofHours(1))
        application { mount(rig) }

        val host = client.guest("host")
        val code = client.createRoom(host)
        client.seat(host, code)
        client.start(host, code)

        // Three intents are the budget. The first is accepted; the next two are the engine
        // refusing a second question set from the same author — which still costs one each.
        val first = client.intent(host, code, questions("first"))
        assertEquals(HttpStatusCode.OK, first.status, first.bodyAsText())
        val afterFirst = json(first.bodyAsText()).text("stateVersion").toLong()
        repeat(2) { attempt ->
            val refused = client.intent(host, code, questions("again $attempt"))
            assertTrue(
                refused.status != HttpStatusCode.TooManyRequests,
                "attempt ${attempt + 2} is inside the budget (${refused.status})",
            )
        }

        val overBudget = client.intent(host, code, questions("one too many"))
        assertEquals(HttpStatusCode.TooManyRequests, overBudget.status, overBudget.bodyAsText())
        assertEquals(
            "RATE_LIMITED",
            json(overBudget.bodyAsText())["error"]!!.jsonObject["code"]!!.jsonPrimitive.content,
        )
        val retryAfter = overBudget.headers[HttpHeaders.RetryAfter]
        assertNotNull(retryAfter, "a refusal without Retry-After invites an immediate retry")
        assertTrue(retryAfter.toLong() > 0)

        assertEquals(
            afterFirst,
            json(client.match(host, code).bodyAsText()).text("stateVersion").toLong(),
            "a refused intent writes nothing",
        )
    }
}
