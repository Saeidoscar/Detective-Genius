package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSettings
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.RateLimiter
import com.detectivegenius.backend.room.RoomAuditEvents
import com.detectivegenius.backend.room.RoomPolicy
import com.detectivegenius.backend.room.RoomService
import com.detectivegenius.backend.room.RoomSurface
import io.ktor.client.HttpClient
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
 * Phase 3's acceptance criteria over a real PostgreSQL: two authenticated clients create and
 * join the same room, a code alone grants nothing, membership survives a restart, and
 * duplicate or invalid joins are handled without inventing a second seat.
 *
 * Each test starts from empty tables ([TestDatabase.require]) and builds its own service
 * graph, so one test's rate limits cannot leak into another's.
 */
class RoomHttpTest {

    // --- helpers -------------------------------------------------------------

    private fun services(database: Database, policy: RoomPolicy = RoomPolicy()): Pair<AuthService, RoomService> {
        val limiter = RateLimiter()
        val auth = AuthService(database = database, settings = AuthSettings(), limiter = limiter)
        val rooms = RoomService(database = database, policy = policy, limiter = limiter)
        return auth to rooms
    }

    private fun Application.mount(database: Database, policy: RoomPolicy = RoomPolicy()) {
        val (auth, rooms) = services(database, policy)
        detectiveGeniusModule(
            testConfig(database = TestDatabase.configOrNull()),
            ServerDeps(
                readiness = ReadinessProbe { ProbeResult(true, "ok") },
                auth = AuthSurface(auth),
                rooms = RoomSurface(rooms, auth),
            ),
        )
    }

    private fun HttpMessageBuilder.bearer(token: String) {
        header(HttpHeaders.Authorization, "Bearer $token")
    }

    private suspend fun HttpClient.guest(label: String = "test device"): String {
        val response = post("/api/v1/auth/guest") {
            contentType(ContentType.Application.Json)
            setBody("""{"deviceLabel":"$label"}""")
        }
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        return json(response.bodyAsText()).text("accessToken")
    }

    private suspend fun HttpClient.createRoom(token: String, body: String = "{}"): HttpResponse =
        post("/api/v1/rooms") {
            bearer(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private suspend fun HttpClient.join(token: String, code: String): HttpResponse =
        post("/api/v1/rooms/$code/join") { bearer(token) }

    private suspend fun HttpClient.room(token: String, code: String): HttpResponse =
        get("/api/v1/rooms/$code") { bearer(token) }

    private suspend fun HttpClient.rooms(token: String): HttpResponse =
        get("/api/v1/rooms") { bearer(token) }

    /** The code of a freshly created room, asserting the creation succeeded. */
    private suspend fun HttpClient.roomCode(token: String, body: String = "{}"): String {
        val response = createRoom(token, body)
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        return json(response.bodyAsText()).text("code")
    }

    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    private fun JsonObject.text(key: String): String = get(key)!!.jsonPrimitive.content

    private fun JsonObject.members(): List<JsonObject> = get("members")!!.jsonArray.map { it.jsonObject }

    private suspend fun errorCode(response: HttpResponse): String =
        json(response.bodyAsText())["error"]!!.jsonObject["code"]!!.jsonPrimitive.content

    private fun Database.roomStatus(code: String): String? = withConnection { connection ->
        connection.prepareStatement("SELECT status FROM rooms WHERE code = ?").use { statement ->
            statement.setString(1, code)
            statement.executeQuery().use { rows -> if (rows.next()) rows.getString(1) else null }
        }
    }

    // --- creation ------------------------------------------------------------

    @Test
    fun `creating a room returns a readable code and an owner membership`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val owner = client.guest("host phone")

        val response = client.createRoom(owner)
        val raw = response.bodyAsText()
        val room = json(raw)

        assertEquals(HttpStatusCode.Created, response.status)
        assertTrue(Regex("^[A-Z2-9]{6}$").matches(room.text("code")), room.text("code"))
        assertEquals("WAITING", room.text("status"))
        assertEquals("CODE", room.text("visibility"))
        assertEquals("6", room.text("capacity"))
        assertEquals("1", room.text("protocolVersion"))
        val members = room.members()
        assertEquals(1, members.size)
        assertEquals("OWNER", members.first().text("role"))
        assertFalse(members.first().text("ready").toBoolean())
        assertTrue(room.text("expiresAt") > room.text("createdAt"))
        // Nothing in the body is a credential: a code is a locator.
        assertFalse(raw.contains("dga_"))
        assertFalse(raw.contains("dgr_"))
    }

    @Test
    fun `two authenticated clients meet in one room`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)

        val joined = client.join(guest, code)
        val room = json(joined.bodyAsText())

        assertEquals(HttpStatusCode.OK, joined.status)
        assertEquals(2, room.members().size)
        assertEquals(1, room.members().count { it.text("role") == "OWNER" })
        assertEquals(1, room.members().count { it.text("role") == "PLAYER" })

        val hostView = json(client.room(host, code).bodyAsText())
        assertEquals(2, hostView.members().size)
        assertEquals(room.text("id"), hostView.text("id"))
        assertEquals(room.text("code"), hostView.text("code"))
    }

    @Test
    fun `a code alone grants nothing`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.roomCode(host)

        val anonymousJoin = client.post("/api/v1/rooms/$code/join")
        val anonymousView = client.get("/api/v1/rooms/$code")
        val anonymousCreate = client.post("/api/v1/rooms")

        assertEquals(HttpStatusCode.Unauthorized, anonymousJoin.status)
        assertEquals("AUTH_REQUIRED", errorCode(anonymousJoin))
        assertEquals(HttpStatusCode.Unauthorized, anonymousView.status)
        assertEquals(HttpStatusCode.Unauthorized, anonymousCreate.status)
        // Nobody joined by knowing the code: one seated member, the owner.
        assertEquals(1L, database.scalarLong("SELECT count(*) FROM room_members WHERE left_at IS NULL"))
    }

    @Test
    fun `a stranger gets the same 404 as an unknown code, so a code cannot be confirmed`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val stranger = client.guest("stranger")
        val code = client.roomCode(host)

        val existing = client.room(stranger, code)
        val unknown = client.room(stranger, "ZZZZZZ")
        val joinUnknown = client.join(stranger, "ZZZZZZ")

        assertEquals(HttpStatusCode.NotFound, existing.status)
        assertEquals(HttpStatusCode.NotFound, unknown.status)
        assertEquals("ROOM_NOT_FOUND", errorCode(existing))
        assertEquals("ROOM_NOT_FOUND", errorCode(unknown))
        assertEquals(HttpStatusCode.NotFound, joinUnknown.status)
    }

    // --- joining -------------------------------------------------------------

    @Test
    fun `joining twice keeps one seat`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)

        val first = client.join(guest, code)
        val second = client.join(guest, code)

        assertEquals(HttpStatusCode.OK, first.status)
        assertEquals(HttpStatusCode.OK, second.status)
        assertEquals(2, json(second.bodyAsText()).members().size)
        assertEquals(
            2L,
            database.scalarLong(
                "SELECT count(*) FROM room_members m JOIN rooms r ON r.id = m.room_id WHERE r.code = ? AND m.left_at IS NULL",
                code,
            ),
        )
    }

    @Test
    fun `a code typed in lower case with a dash still finds the room`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        val typed = (code.substring(0, 3) + "-" + code.substring(3)).lowercase()

        val response = client.join(guest, typed)

        assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        assertEquals(code, json(response.bodyAsText()).text("code"))
    }

    @Test
    fun `a malformed code is a 400 and an unknown one is a 404`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val guest = client.guest("guest")

        val malformed = client.join(guest, "ABC")
        val lookAlike = client.join(guest, "ABCDE0")
        val unknown = client.join(guest, "ZZZZZZ")

        assertEquals(HttpStatusCode.BadRequest, malformed.status)
        assertEquals("INVALID_ROOM_CODE", errorCode(malformed))
        assertEquals(HttpStatusCode.BadRequest, lookAlike.status)
        assertEquals(HttpStatusCode.NotFound, unknown.status)
    }

    @Test
    fun `a full room refuses the next player`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.roomCode(host, """{"capacity":4}""")

        repeat(3) { index ->
            val player = client.guest("player $index")
            assertEquals(HttpStatusCode.OK, client.join(player, code).status)
        }
        val late = client.guest("late")

        val response = client.join(late, code)

        assertEquals(HttpStatusCode.Conflict, response.status)
        assertEquals("ROOM_FULL", errorCode(response))
        assertEquals(
            4L,
            database.scalarLong(
                "SELECT count(*) FROM room_members m JOIN rooms r ON r.id = m.room_id WHERE r.code = ? AND m.left_at IS NULL",
                code,
            ),
        )
    }

    @Test
    fun `a closed room accepts nobody`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val late = client.guest("late")
        val code = client.roomCode(host)
        assertEquals(HttpStatusCode.NoContent, client.post("/api/v1/rooms/$code/close") { bearer(host) }.status)

        val response = client.join(late, code)

        assertEquals(HttpStatusCode.Conflict, response.status)
        assertEquals("ROOM_NOT_ACTIVE", errorCode(response))
    }

    // --- creation rules ------------------------------------------------------

    @Test
    fun `capacity and visibility are validated against what exists`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")

        listOf("""{"capacity":3}""", """{"capacity":21}""", """{"visibility":"SECRET"}""").forEach { body ->
            val response = client.createRoom(host, body)
            assertEquals(HttpStatusCode.BadRequest, response.status, body)
        }

        // PUBLIC is a setting the schema has and this phase cannot honour: refused, not
        // silently downgraded to CODE.
        val public = client.createRoom(host, """{"visibility":"PUBLIC"}""")
        assertEquals(HttpStatusCode.BadRequest, public.status)
        assertEquals("UNSUPPORTED", errorCode(public))
    }

    @Test
    fun `one account cannot squat on rooms`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")

        repeat(3) { assertEquals(HttpStatusCode.Created, client.createRoom(host).status) }
        val fourth = client.createRoom(host)

        assertEquals(HttpStatusCode.Conflict, fourth.status)
        assertEquals("TOO_MANY_ROOMS", errorCode(fourth))
    }

    // --- readiness, leaving, closing ----------------------------------------

    @Test
    fun `readiness is persisted and visible to the host`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)

        val ready = client.patch("/api/v1/rooms/$code/me") {
            bearer(guest)
            contentType(ContentType.Application.Json)
            setBody("""{"ready":true}""")
        }

        assertEquals(HttpStatusCode.OK, ready.status, ready.bodyAsText())
        val guestMember = json(ready.bodyAsText()).members().first { it.text("role") == "PLAYER" }
        assertTrue(guestMember.text("ready").toBoolean())
        // And it survives the round trip through the database.
        val hostView = json(client.room(host, code).bodyAsText())
        assertTrue(hostView.members().first { it.text("role") == "PLAYER" }.text("ready").toBoolean())
    }

    @Test
    fun `a player who leaves loses the room and may return`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)

        val left = client.post("/api/v1/rooms/$code/leave") { bearer(guest) }

        assertEquals(HttpStatusCode.NoContent, left.status)
        assertEquals(HttpStatusCode.NotFound, client.room(guest, code).status)
        assertEquals(1, json(client.room(host, code).bodyAsText()).members().size)
        // Leaving is not a ban.
        assertEquals(HttpStatusCode.OK, client.join(guest, code).status)
    }

    @Test
    fun `the host leaving closes the room`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)

        val left = client.post("/api/v1/rooms/$code/leave") { bearer(host) }

        assertEquals(HttpStatusCode.NoContent, left.status)
        assertEquals("CANCELLED", database.roomStatus(code))
        // Nobody is inside a closed room, including the guest who never asked to leave.
        assertEquals(0L, database.scalarLong("SELECT count(*) FROM room_members WHERE left_at IS NULL"))
        assertEquals(HttpStatusCode.NotFound, client.room(guest, code).status)
    }

    @Test
    fun `only the host can close the room, and only once`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)

        val byGuest = client.post("/api/v1/rooms/$code/close") { bearer(guest) }
        assertEquals(HttpStatusCode.Forbidden, byGuest.status)
        assertEquals("ROOM_FORBIDDEN", errorCode(byGuest))

        assertEquals(HttpStatusCode.NoContent, client.post("/api/v1/rooms/$code/close") { bearer(host) }.status)
        val twice = client.post("/api/v1/rooms/$code/close") { bearer(host) }
        assertEquals(HttpStatusCode.Conflict, twice.status)
        assertEquals("ROOM_NOT_ACTIVE", errorCode(twice))
    }

    @Test
    fun `the host can remove a player, who may return`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        val guestAccount = json(client.join(guest, code).bodyAsText())
            .members()
            .first { it.text("role") == "PLAYER" }
            .text("accountId")

        val removed = client.delete("/api/v1/rooms/$code/members/$guestAccount") { bearer(host) }

        assertEquals(HttpStatusCode.OK, removed.status, removed.bodyAsText())
        assertEquals(1, json(removed.bodyAsText()).members().size)
        assertEquals(HttpStatusCode.NotFound, client.room(guest, code).status)
        assertEquals(HttpStatusCode.OK, client.join(guest, code).status)
    }

    @Test
    fun `a player cannot remove anyone, and the host cannot remove themselves this way`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        val hostAccount = json(client.room(host, code).bodyAsText())
            .members()
            .first { it.text("role") == "OWNER" }
            .text("accountId")
        client.join(guest, code)
        val guestAccount = json(client.room(host, code).bodyAsText())
            .members()
            .first { it.text("role") == "PLAYER" }
            .text("accountId")

        val byPlayer = client.delete("/api/v1/rooms/$code/members/$guestAccount") { bearer(guest) }
        val self = client.delete("/api/v1/rooms/$code/members/$hostAccount") { bearer(host) }

        assertEquals(HttpStatusCode.Forbidden, byPlayer.status)
        assertEquals("ROOM_FORBIDDEN", errorCode(byPlayer))
        assertEquals(HttpStatusCode.BadRequest, self.status)
        assertEquals("INVALID_ROOM", errorCode(self))
        // And the room is untouched by either refusal.
        assertEquals(2, json(client.room(host, code).bodyAsText()).members().size)
    }

    // --- listing, expiry, restart -------------------------------------------

    @Test
    fun `an account lists only the rooms it is in`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val outsider = client.guest("outsider")
        val first = client.roomCode(host)
        val second = client.roomCode(host)

        val mine = client.rooms(host)
        val theirs = client.rooms(outsider)

        assertEquals(HttpStatusCode.OK, mine.status)
        val codes = json(mine.bodyAsText())["rooms"]!!.jsonArray.map { it.jsonObject.text("code") }.toSet()
        assertEquals(setOf(first, second), codes)
        assertEquals(0, json(theirs.bodyAsText())["rooms"]!!.jsonArray.size)
    }

    @Test
    fun `a waiting room past its expiry is closed on the next request`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val late = client.guest("late")
        val code = client.roomCode(host)

        // Age the row: the schema refuses an expiry that precedes its own creation.
        database.execute(
            """
            UPDATE rooms SET created_at = now() - interval '3 hours', expires_at = now() - interval '1 minute'
            WHERE code = ?
            """.trimIndent(),
            code,
        )

        val join = client.join(late, code)
        assertEquals(HttpStatusCode.Conflict, join.status)
        assertEquals("ROOM_NOT_ACTIVE", errorCode(join))

        // The host can still see what happened, because they were a member: the seat rows
        // are kept on expiry so the answer is "expired", not "unknown".
        val view = client.room(host, code)
        assertEquals(HttpStatusCode.OK, view.status)
        assertEquals("EXPIRED", json(view.bodyAsText()).text("status"))
        assertEquals("EXPIRED", database.roomStatus(code))
        // But an expired room is not a room you are "in": it leaves the resume list, so it
        // cannot count against the per-account limits either.
        assertEquals(0, json(client.rooms(host).bodyAsText())["rooms"]!!.jsonArray.size)
    }

    @Test
    fun `membership survives a restart`() {
        val (database, config) = TestDatabase.require()
        val (auth, rooms) = services(database)
        var hostToken = ""
        var guestToken = ""
        var code = ""

        runBlocking {
            val hostGuest = auth.bootstrapGuest("127.0.0.1", null, "host", null)
            val otherGuest = auth.bootstrapGuest("127.0.0.1", null, "guest", null)
            hostToken = hostGuest.accessToken
            guestToken = otherGuest.accessToken
            val created = rooms.create(auth.authenticate(hostToken), "127.0.0.1", null, 6, null)
            code = created.room.code
            rooms.join(auth.authenticate(guestToken), code, "127.0.0.1", null)
        }

        // A genuinely new object graph: new pool, new rate limiter, new services. The
        // tokens still work because a session is a database row, not process memory — and
        // the membership is a row for the same reason.
        val restarted = Database(config)
        try {
            val (freshAuth, freshRooms) = services(restarted)
            runBlocking {
                val hostCaller = freshAuth.authenticate(hostToken)
                val hostView = freshRooms.view(hostCaller, code)
                assertEquals(2, hostView.members.size)
                assertEquals(hostCaller.account.id, hostView.room.ownerAccountId)

                val guestView = freshRooms.view(freshAuth.authenticate(guestToken), code)
                assertEquals(2, guestView.members.size)
            }
        } finally {
            restarted.close()
        }
    }

    // --- abuse limits and the trail -----------------------------------------

    @Test
    fun `joining is rate limited per account`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database, RoomPolicy(joinPerMinute = 2)) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)
        client.join(guest, code)

        val third = client.join(guest, code)

        assertEquals(HttpStatusCode.TooManyRequests, third.status)
        assertEquals("RATE_LIMITED", errorCode(third))
        assertNotNull(third.headers[HttpHeaders.RetryAfter])
    }

    @Test
    fun `creating rooms is rate limited per account`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database, RoomPolicy(createPerHour = 1)) }
        val host = client.guest("host")
        assertEquals(HttpStatusCode.Created, client.createRoom(host).status)

        val second = client.createRoom(host)

        assertEquals(HttpStatusCode.TooManyRequests, second.status)
        assertEquals("RATE_LIMITED", errorCode(second))
    }

    @Test
    fun `the trail records creation, joining and closing`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)
        client.post("/api/v1/rooms/$code/close") { bearer(host) }

        listOf(
            RoomAuditEvents.ROOM_CREATED,
            RoomAuditEvents.ROOM_JOINED,
            RoomAuditEvents.ROOM_CANCELLED,
        ).forEach { event ->
            assertEquals(1L, database.scalarLong("SELECT count(*) FROM audit_events WHERE event_type = ?", event), event)
        }
        assertEquals(
            0L,
            database.scalarLong(
                "SELECT count(*) FROM audit_events WHERE metadata::text LIKE '%dga_%' OR metadata::text LIKE '%dgr_%'",
            ),
            "metadata describes the action, never a credential",
        )
    }

    @Test
    fun `meta claims rooms only when the surface is wired`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }

        val features = json(client.get("/api/v1/meta").bodyAsText())["features"]!!.jsonObject

        assertTrue(features["rooms"]!!.jsonPrimitive.content.toBoolean())
        assertTrue(features["guestAccounts"]!!.jsonPrimitive.content.toBoolean())
        assertFalse(features["realtime"]!!.jsonPrimitive.content.toBoolean())
    }

    @Test
    fun `a member id that is not a uuid is a 400`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.roomCode(host)

        val response = client.delete("/api/v1/rooms/$code/members/not-a-uuid") { bearer(host) }

        assertEquals(HttpStatusCode.BadRequest, response.status)
        assertEquals("INVALID_ACCOUNT_ID", errorCode(response))
    }
}
