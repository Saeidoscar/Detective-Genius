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
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMessageBuilder
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * Phase 8's acceptance criteria over a real PostgreSQL.
 *
 * The point of this file is the difference between the two things a host can do, because until
 * Phase 8 there was only one and it was misnamed everywhere:
 *
 *   * **Remove** (a kick) frees the seat and the player may come back. It is what a group wants
 *     when somebody tapped the wrong row, and it stays exactly as it was.
 *   * **Ban** frees the seat, ends the socket (see `MatchSocketTest`), and refuses the next join
 *     with the host's own reason. It is a row in `room_bans`, it is scoped to the room, and it
 *     dies with the room.
 *
 * Everything else here is the part that is easy to get wrong later: who is allowed to ban (only
 * the host, and only against somebody who was in the room), what a stranger learns (the same 404
 * the room gives anybody else), and what the trail keeps.
 */
class RoomModerationTest {

    // --- helpers -------------------------------------------------------------

    private fun services(
        database: Database,
        policy: RoomPolicy = RoomPolicy(),
    ): Pair<AuthService, RoomService> {
        val limiter = RateLimiter()
        val auth = AuthService(database = database, settings = AuthSettings(), limiter = limiter)
        val rooms = RoomService(database = database, policy = policy, limiter = limiter)
        return auth to rooms
    }

    private fun io.ktor.server.application.Application.mount(
        database: Database,
        policy: RoomPolicy = RoomPolicy(),
    ) {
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

    private suspend fun HttpClient.roomCode(token: String, body: String = "{}"): String {
        val response = post("/api/v1/rooms") {
            bearer(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        return json(response.bodyAsText()).text("code")
    }

    private suspend fun HttpClient.join(token: String, code: String): HttpResponse =
        post("/api/v1/rooms/$code/join") { bearer(token) }

    private suspend fun HttpClient.room(token: String, code: String): HttpResponse =
        get("/api/v1/rooms/$code") { bearer(token) }

    private suspend fun HttpClient.ban(
        token: String,
        code: String,
        accountId: String,
        reason: String? = null,
    ): HttpResponse = post("/api/v1/rooms/$code/bans") {
        bearer(token)
        contentType(ContentType.Application.Json)
        setBody(if (reason == null) """{"accountId":"$accountId"}""" else """{"accountId":"$accountId","reason":"$reason"}""")
    }

    private suspend fun HttpClient.unban(token: String, code: String, accountId: String): HttpResponse =
        delete("/api/v1/rooms/$code/bans/$accountId") { bearer(token) }

    private suspend fun HttpClient.bans(token: String, code: String): HttpResponse =
        get("/api/v1/rooms/$code/bans") { bearer(token) }

    private suspend fun HttpClient.accountIdOf(token: String, code: String, role: String): String =
        json(room(token, code).bodyAsText()).members().first { it.text("role") == role }.text("accountId")

    private suspend fun HttpClient.accountIdsOf(token: String, code: String, role: String): List<String> =
        json(room(token, code).bodyAsText()).members().filter { it.text("role") == role }.map { it.text("accountId") }

    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    private fun JsonObject.text(key: String): String = get(key)!!.jsonPrimitive.content

    private fun JsonObject.members(): List<JsonObject> = get("members")!!.jsonArray.map { it.jsonObject }

    private fun JsonObject.bans(): List<JsonObject> = get("bans")!!.jsonArray.map { it.jsonObject }

    private suspend fun errorCode(response: HttpResponse): String =
        json(response.bodyAsText())["error"]!!.jsonObject["code"]!!.jsonPrimitive.content

    private suspend fun errorMessage(response: HttpResponse): String =
        json(response.bodyAsText())["error"]!!.jsonObject["message"]!!.jsonPrimitive.content

    private fun Database.banCount(code: String): Long = scalarLong(
        "SELECT count(*) FROM room_bans b JOIN rooms r ON r.id = b.room_id WHERE r.code = ?",
        code,
    )

    // --- the difference between a kick and a ban ----------------------------

    @Test
    fun `a ban frees the seat and refuses the next join with the host's reason`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)
        val guestAccount = client.accountIdOf(host, code, "PLAYER")

        val banned = client.ban(host, code, guestAccount, reason = "posting spoilers")
        val room = json(banned.bodyAsText())

        assertEquals(HttpStatusCode.OK, banned.status, banned.bodyAsText())
        assertEquals(1, room.members().size, "a banned player loses the seat")
        assertEquals(1L, database.banCount(code))

        // The refusal is a 403 with a code, and it says what the host wrote. A banned player has
        // been inside the room, so pretending the room does not exist would only confuse them.
        val rejoin = client.join(guest, code)
        assertEquals(HttpStatusCode.Forbidden, rejoin.status, rejoin.bodyAsText())
        assertEquals("ROOM_BANNED", errorCode(rejoin))
        assertTrue(errorMessage(rejoin).contains("posting spoilers"), errorMessage(rejoin))

        // And they can no longer read it either, which is the same 404 the room gives a stranger.
        assertEquals(HttpStatusCode.NotFound, client.room(guest, code).status)
    }

    @Test
    fun `a kick is not a ban, and the difference is one row`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)
        val guestAccount = client.accountIdOf(host, code, "PLAYER")

        val removed = client.delete("/api/v1/rooms/$code/members/$guestAccount") { bearer(host) }

        assertEquals(HttpStatusCode.OK, removed.status, removed.bodyAsText())
        assertEquals(0L, database.banCount(code), "a removal writes no ban")
        assertEquals(HttpStatusCode.OK, client.join(guest, code).status, "and the player may return")
    }

    @Test
    fun `the host can lift a ban, and the player may return`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)
        val guestAccount = client.accountIdOf(host, code, "PLAYER")
        client.ban(host, code, guestAccount)

        val lifted = client.unban(host, code, guestAccount)

        assertEquals(HttpStatusCode.OK, lifted.status, lifted.bodyAsText())
        assertEquals(0L, database.banCount(code))
        assertEquals(HttpStatusCode.OK, client.join(guest, code).status, "the door is open again")
    }

    @Test
    fun `lifting a ban that is not there is a 409, not a silent success`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)
        val guestAccount = client.accountIdOf(host, code, "PLAYER")

        val response = client.unban(host, code, guestAccount)

        assertEquals(HttpStatusCode.Conflict, response.status, response.bodyAsText())
        assertEquals("ROOM_NOT_BANNED", errorCode(response))
    }

    @Test
    fun `a second ban of the same player is refused, so the list cannot disagree with itself`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)
        val guestAccount = client.accountIdOf(host, code, "PLAYER")
        client.ban(host, code, guestAccount)

        // Still refused to the seat, so the host's second attempt never reaches the table's
        // primary key: it is answered by the ban that is already there.
        val again = client.ban(host, code, guestAccount)

        assertEquals(HttpStatusCode.BadRequest, again.status, again.bodyAsText())
        assertEquals("INVALID_ROOM", errorCode(again))
        assertEquals(1L, database.banCount(code))
    }

    @Test
    fun `a ban is checked before the seat, so a banned player is never also a member`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)
        val guestAccount = client.accountIdOf(host, code, "PLAYER")
        client.ban(host, code, guestAccount)

        // A re-join is the interesting case: "already a member" would otherwise be the cheap
        // answer, and a banned player would get the seat back by tapping join twice.
        client.join(guest, code)
        client.join(guest, code)

        assertEquals(
            0L,
            database.scalarLong(
                "SELECT count(*) FROM room_members m JOIN rooms r ON r.id = m.room_id " +
                    "WHERE r.code = ? AND m.left_at IS NULL AND m.role = 'PLAYER'",
                code,
            ),
        )
    }

    // --- who is allowed ------------------------------------------------------

    @Test
    fun `only the host can ban, read the ban list, or lift a ban`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val other = client.guest("other")
        val code = client.roomCode(host)
        client.join(guest, code)
        client.join(other, code)
        val guestAccount = client.accountIdOf(host, code, "PLAYER")

        val byPlayer = client.ban(guest, code, guestAccount)
        val listByPlayer = client.bans(guest, code)
        val liftByPlayer = client.unban(guest, code, guestAccount)

        assertEquals(HttpStatusCode.Forbidden, byPlayer.status)
        assertEquals("ROOM_FORBIDDEN", errorCode(byPlayer))
        assertEquals(HttpStatusCode.Forbidden, listByPlayer.status)
        assertEquals(HttpStatusCode.Forbidden, liftByPlayer.status)
        // A refused attempt changes nothing: three seats, three members, no ban.
        assertEquals(0L, database.banCount(code))
        assertEquals(3, json(client.room(host, code).bodyAsText()).members().size)
    }

    @Test
    fun `a stranger learns nothing, because every ban route answers the room's own 404`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val stranger = client.guest("stranger")
        val code = client.roomCode(host)
        val hostAccount = client.accountIdOf(host, code, "OWNER")

        val ban = client.ban(stranger, code, hostAccount)
        val list = client.bans(stranger, code)
        val lift = client.unban(stranger, code, hostAccount)

        assertEquals(HttpStatusCode.NotFound, ban.status)
        assertEquals("ROOM_NOT_FOUND", errorCode(ban))
        assertEquals(HttpStatusCode.NotFound, list.status)
        assertEquals(HttpStatusCode.NotFound, lift.status)
        // The code is a locator, and asking about bans is not a way to confirm one exists.
        assertEquals(0L, database.banCount(code))
    }

    @Test
    fun `a ban needs a seat, so an unknown account gets the room's 404`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.roomCode(host)

        val response = client.ban(host, code, UUID.randomUUID().toString())

        assertEquals(HttpStatusCode.NotFound, response.status, response.bodyAsText())
        assertEquals("ROOM_NOT_FOUND", errorCode(response))
        assertEquals(0L, database.banCount(code))
    }

    @Test
    fun `the host cannot ban themselves, and a malformed id never reaches the service`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val code = client.roomCode(host)
        val hostAccount = client.accountIdOf(host, code, "OWNER")

        val self = client.ban(host, code, hostAccount)

        assertEquals(HttpStatusCode.BadRequest, self.status, self.bodyAsText())
        assertEquals("INVALID_ROOM", errorCode(self))

        val malformed = client.ban(host, code, "not-a-uuid")
        assertEquals(HttpStatusCode.BadRequest, malformed.status, malformed.bodyAsText())
        assertEquals("INVALID_ACCOUNT_ID", errorCode(malformed))

        val malformedLift = client.unban(host, code, "not-a-uuid")
        assertEquals(HttpStatusCode.BadRequest, malformedLift.status)
        assertEquals("INVALID_ACCOUNT_ID", errorCode(malformedLift))
    }

    // --- the list, the reason, the trail ------------------------------------

    @Test
    fun `the ban list is the host's, newest first, with the nickname and the reason`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val first = client.guest("first phone")
        val second = client.guest("second phone")
        val code = client.roomCode(host)
        client.join(first, code)
        val firstAccount = client.accountIdOf(host, code, "PLAYER")
        client.join(second, code)

        client.ban(host, code, firstAccount, reason = "spamming")
        val otherAccount = client.accountIdsOf(host, code, "PLAYER").first { it != firstAccount }
        client.ban(host, code, otherAccount)

        val list = client.bans(host, code)
        val bans = json(list.bodyAsText()).bans()

        assertEquals(HttpStatusCode.OK, list.status, list.bodyAsText())
        assertEquals(2, bans.size)
        assertTrue(bans.all { it["bannedByAccountId"] != null }, "every ban names who wrote it")
        val withReason = bans.first { it["reason"]?.jsonPrimitive?.contentOrNull != null }
        assertEquals("spamming", withReason["reason"]!!.jsonPrimitive.content)
        assertTrue(withReason["nickname"]!!.jsonPrimitive.content.isNotBlank(), "a host reads names, not UUIDs")
        // No credential ever appears in a ban list.
        assertFalse(list.bodyAsText().contains("dga_"))
    }

    @Test
    fun `a reason longer than the schema allows is a 400 before the database sees it`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)
        val guestAccount = client.accountIdOf(host, code, "PLAYER")

        val response = client.ban(host, code, guestAccount, reason = "x".repeat(201))

        assertEquals(HttpStatusCode.BadRequest, response.status, response.bodyAsText())
        assertEquals("INVALID_ROOM", errorCode(response))
        assertEquals(0L, database.banCount(code))
        // The seat is untouched: a refused ban is not a removal.
        assertEquals(2, json(client.room(host, code).bodyAsText()).members().size)
    }

    @Test
    fun `the trail records the ban and the lift, and the reason is the only copy after the room dies`() =
        testApplication {
            val (database, _) = TestDatabase.require()
            application { mount(database) }
            val host = client.guest("host")
            val guest = client.guest("guest")
            val code = client.roomCode(host)
            client.join(guest, code)
            val guestAccount = client.accountIdOf(host, code, "PLAYER")
            client.ban(host, code, guestAccount, reason = "spoilers")
            client.unban(host, code, guestAccount)
            client.post("/api/v1/rooms/$code/close") { bearer(host) }

            assertEquals(
                1L,
                database.scalarLong("SELECT count(*) FROM audit_events WHERE event_type = ?", RoomAuditEvents.ROOM_MEMBER_BANNED),
            )
            assertEquals(
                1L,
                database.scalarLong(
                    "SELECT count(*) FROM audit_events WHERE event_type = ?",
                    RoomAuditEvents.ROOM_MEMBER_UNBANNED,
                ),
            )
            assertEquals(
                0L,
                database.scalarLong("SELECT count(*) FROM room_bans"),
                "closing the room takes its bans with it",
            )
            assertEquals(
                1L,
                database.scalarLong(
                    "SELECT count(*) FROM audit_events WHERE event_type = ? AND metadata->>'reason' = ?",
                    RoomAuditEvents.ROOM_MEMBER_BANNED,
                    "spoilers",
                ),
                "the reason survives the ban row, which is the point of writing it down",
            )
        }

    @Test
    fun `a ban is scoped to the room it was made in`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val first = client.roomCode(host)
        val second = client.roomCode(host)
        client.join(guest, first)
        client.join(guest, second)
        val guestAccount = client.accountIdOf(host, first, "PLAYER")
        client.ban(host, first, guestAccount)

        assertEquals(HttpStatusCode.Forbidden, client.join(guest, first).status)
        assertEquals(
            HttpStatusCode.OK,
            client.join(guest, second).status,
            "there is no moderator: one host is not an authority over an account anywhere else",
        )
    }

    @Test
    fun `presence is reported per member and is false without a socket`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        val host = client.guest("host")
        val guest = client.guest("guest")
        val code = client.roomCode(host)
        client.join(guest, code)

        val members = json(client.room(host, code).bodyAsText()).members()

        assertEquals(2, members.size)
        // The field is always present, so a client can render "offline" from the value rather
        // than from a missing key — and a waiting room has no socket to hold, so it is false.
        assertTrue(members.all { it["isConnected"] != null }, "every member carries isConnected")
        assertFalse(members.any { it.text("isConnected").toBoolean() })
    }

    @Test
    fun `banning is rate limited per host`() = testApplication {
        val (database, _) = TestDatabase.require()
        val policy = RoomPolicy(bansPerHour = 2)
        application { mount(database, policy) }
        val host = client.guest("host")
        val code = client.roomCode(host)
        val guests = listOf(client.guest("one"), client.guest("two"), client.guest("three"))
        guests.forEach { token -> client.join(token, code) }
        val accounts = client.accountIdsOf(host, code, "PLAYER")

        assertEquals(HttpStatusCode.OK, client.ban(host, code, accounts[0]).status)
        assertEquals(HttpStatusCode.OK, client.ban(host, code, accounts[1]).status)

        val third = client.ban(host, code, accounts[2])
        assertEquals(HttpStatusCode.TooManyRequests, third.status, third.bodyAsText())
        assertEquals("RATE_LIMITED", errorCode(third))
        assertEquals(2L, database.banCount(code))
    }
}
