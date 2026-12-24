package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuditEvents
import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSettings
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.ProfileRules
import com.detectivegenius.backend.auth.ProfileUpdate
import com.detectivegenius.backend.auth.RateLimiter
import com.detectivegenius.backend.auth.Tokens
import io.ktor.client.HttpClient
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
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
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The Phase 2 acceptance criteria, as HTTP and as service calls over a real
 * PostgreSQL: two devices get distinct stable identities, identities survive a
 * restart because they are in the database, revoked and expired sessions are
 * refused, reuse revokes the family, and no token is written to a column or an error
 * body.
 *
 * Every test truncates the mutable tables first ([TestDatabase.require]), so order
 * does not matter and a failing test leaves no debris for the next one.
 */
class AuthHttpTest {

    // --- helpers -------------------------------------------------------------

    private fun service(
        database: Database,
        settings: AuthSettings = AuthSettings(),
        limiter: RateLimiter = RateLimiter(),
    ): AuthService = AuthService(database = database, settings = settings, limiter = limiter)

    private fun Application.mount(service: AuthService, config: AppConfig = testConfig()) {
        detectiveGeniusModule(
            config,
            ServerDeps(ReadinessProbe { ProbeResult(true, "ok") }, AuthSurface(service)),
        )
    }

    private suspend fun HttpClient.guest(body: String = "{}"): JsonObject {
        val response = post("/api/v1/auth/guest") {
            contentType(ContentType.Application.Json)
            setBody(body)
        }
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        return Json.parseToJsonElement(response.bodyAsText()).jsonObject
    }

    private suspend fun HttpClient.refresh(refreshToken: String) = post("/api/v1/auth/refresh") {
        contentType(ContentType.Application.Json)
        setBody("""{"refreshToken":"$refreshToken"}""")
    }

    private suspend fun HttpClient.me(accessToken: String) = get("/api/v1/me") {
        header(HttpHeaders.Authorization, "Bearer $accessToken")
    }

    private fun HttpMessageBuilder.bearer(token: String) {
        header(HttpHeaders.Authorization, "Bearer $token")
    }

    private fun JsonObject.text(key: String): String = get(key)!!.jsonPrimitive.content

    private fun JsonObject.profile(): JsonObject = get("profile")!!.jsonObject

    private fun errorCode(body: String): String =
        Json.parseToJsonElement(body).jsonObject["error"]!!.jsonObject["code"]!!.jsonPrimitive.content

    // --- identity ------------------------------------------------------------

    @Test
    fun `a guest gets an identity, a profile with safe defaults, and working tokens`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        val accountId = guest.text("accountId")

        assertTrue(guest.text("isGuest").toBoolean())
        assertEquals(accountId, UUID.fromString(accountId).toString(), "the account id is a UUID")
        val profile = guest.profile()
        assertTrue(profile.text("nickname").startsWith("Detective-"))
        assertEquals(ProfileRules.DEFAULT_AVATAR, profile.text("avatarId"))
        assertEquals(ProfileRules.DEFAULT_LOCALE, profile.text("locale"))
        assertNull(profile["frameId"])

        val me = client.me(guest.text("accessToken"))

        assertEquals(HttpStatusCode.OK, me.status)
        assertEquals(accountId, Json.parseToJsonElement(me.bodyAsText()).jsonObject.text("accountId"))
    }

    @Test
    fun `two devices get distinct, stable identities`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val phone = client.guest("""{"deviceLabel":"Pixel 7"}""")
        val laptop = client.guest("""{"deviceLabel":"Firefox on Linux"}""")

        assertTrue(phone.text("accountId") != laptop.text("accountId"))
        assertTrue(phone.text("sessionId") != laptop.text("sessionId"))
        assertTrue(phone.profile().text("nickname") != laptop.profile().text("nickname"))

        // Each token works for its own account and says so.
        val phoneMe = Json.parseToJsonElement(client.me(phone.text("accessToken")).bodyAsText()).jsonObject
        val laptopMe = Json.parseToJsonElement(client.me(laptop.text("accessToken")).bodyAsText()).jsonObject
        assertEquals(phone.text("accountId"), phoneMe.text("accountId"))
        assertEquals(laptop.text("accountId"), laptopMe.text("accountId"))
    }

    @Test
    fun `an identity survives a restart because it lives in the database`() {
        val (database, config) = TestDatabase.require()
        val before = runBlocking { service(database).bootstrapGuest("127.0.0.1", null, "Pixel 7", "en") }

        // A second process, modelled precisely: a new pool, a new rate limiter, a new
        // service. Nothing here can remember the token the first one minted.
        val restarted = Database(config)
        try {
            val session = runBlocking { service(restarted).authenticate(before.accessToken) }

            assertEquals(before.account.id, session.account.id)
            assertEquals(before.session.familyId, session.session.familyId)
            assertTrue(session.account.isGuest)
        } finally {
            restarted.close()
        }
    }

    @Test
    fun `a suspended account cannot use a token that was valid before`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        database.execute("UPDATE accounts SET status = 'suspended' WHERE id = ?", UUID.fromString(guest.text("accountId")))

        val me = client.me(guest.text("accessToken"))

        assertEquals(HttpStatusCode.Unauthorized, me.status)
        assertEquals("SESSION_INVALID", errorCode(me.bodyAsText()))
    }

    // --- tokens at rest ------------------------------------------------------

    @Test
    fun `tokens are stored only as hashes, and the plaintext appears in no column`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        val accessToken = guest.text("accessToken")
        val refreshToken = guest.text("refreshToken")

        val plaintextRows = database.scalarLong(
            "SELECT count(*) FROM auth_sessions WHERE refresh_token_hash = ? OR access_token_hash = ?",
            refreshToken,
            accessToken,
        )
        val hashedRows = database.scalarLong(
            "SELECT count(*) FROM auth_sessions WHERE refresh_token_hash = ? AND access_token_hash = ?",
            Tokens.hash(refreshToken),
            Tokens.hash(accessToken),
        )

        assertEquals(0, plaintextRows, "a token must never be stored as it was issued")
        assertEquals(1, hashedRows)
    }

    // --- rotation, reuse, revocation ----------------------------------------

    @Test
    fun `refresh rotates the pair and the old token stops working`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        val rotated = client.refresh(guest.text("refreshToken"))

        assertEquals(HttpStatusCode.OK, rotated.status, rotated.bodyAsText())
        val next = Json.parseToJsonElement(rotated.bodyAsText()).jsonObject
        assertTrue(next.text("refreshToken") != guest.text("refreshToken"))
        assertTrue(next.text("accessToken") != guest.text("accessToken"))
        assertEquals(guest.text("accountId"), next.text("accountId"))
        assertEquals(HttpStatusCode.OK, client.me(next.text("accessToken")).status)

        // The previous access token belonged to the rotated row.
        assertEquals(HttpStatusCode.Unauthorized, client.me(guest.text("accessToken")).status)
    }

    @Test
    fun `reuse of a rotated refresh token revokes the whole family`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        val rotated = client.refresh(guest.text("refreshToken"))
        val newest = Json.parseToJsonElement(rotated.bodyAsText()).jsonObject.text("refreshToken")

        // Presenting the consumed token again is reuse, not a retry.
        val reuse = client.refresh(guest.text("refreshToken"))

        assertEquals(HttpStatusCode.Unauthorized, reuse.status)
        assertEquals("SESSION_INVALID", errorCode(reuse.bodyAsText()))

        // And the token that *was* current is dead too: the family is gone.
        val afterRevocation = client.refresh(newest)
        assertEquals(HttpStatusCode.Unauthorized, afterRevocation.status)

        // Two presentations of a dead token, two events. Every attempt is recorded —
        // a stolen token being retried is exactly what this trail exists to show.
        assertEquals(
            2L,
            database.scalarLong(
                "SELECT count(*) FROM audit_events WHERE event_type = ?",
                AuditEvents.SESSION_REUSE_DETECTED,
            ),
            "each presentation of a dead token is an event",
        )

        // Still dead, still recorded.
        val third = client.refresh(guest.text("refreshToken"))
        assertEquals(HttpStatusCode.Unauthorized, third.status)
        assertEquals(
            3L,
            database.scalarLong(
                "SELECT count(*) FROM audit_events WHERE event_type = ?",
                AuditEvents.SESSION_REUSE_DETECTED,
            ),
        )
    }

    @Test
    fun `logout revokes the session for both token kinds`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        val logout = client.post("/api/v1/auth/logout") {
            header(HttpHeaders.Authorization, "Bearer ${guest.text("accessToken")}")
        }

        assertEquals(HttpStatusCode.NoContent, logout.status)
        assertEquals(HttpStatusCode.Unauthorized, client.me(guest.text("accessToken")).status)
        assertEquals(HttpStatusCode.Unauthorized, client.refresh(guest.text("refreshToken")).status)
    }

    @Test
    fun `an expired access token is refused without revoking the session`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        // Age the row rather than back-dating its expiry: the schema refuses a session
        // that expires before it was created (`auth_sessions_*_expiry_after_creation`),
        // which is a rule worth keeping — an expired token is an old one, not a born-dead one.
        database.execute(
            "UPDATE auth_sessions SET created_at = now() - interval '1 hour', access_expires_at = now() - interval '1 minute' WHERE account_id = ?",
            UUID.fromString(guest.text("accountId")),
        )

        val me = client.me(guest.text("accessToken"))

        assertEquals(HttpStatusCode.Unauthorized, me.status)
        assertEquals("SESSION_EXPIRED", errorCode(me.bodyAsText()))
        // The refresh token is untouched: expiring an access token is not a logout.
        assertEquals(HttpStatusCode.OK, client.refresh(guest.text("refreshToken")).status)
    }

    @Test
    fun `an expired refresh token is refused and marked expired`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        database.execute(
            """
            UPDATE auth_sessions SET
                created_at = now() - interval '40 days',
                access_expires_at = now() - interval '39 days',
                expires_at = now() - interval '1 minute'
            WHERE account_id = ?
            """.trimIndent(),
            UUID.fromString(guest.text("accountId")),
        )

        val refresh = client.refresh(guest.text("refreshToken"))

        assertEquals(HttpStatusCode.Unauthorized, refresh.status)
        assertEquals("SESSION_EXPIRED", errorCode(refresh.bodyAsText()))
        assertEquals(
            1L,
            database.scalarLong("SELECT count(*) FROM auth_sessions WHERE revoked_reason = 'expired'"),
        )
    }

    @Test
    fun `sessions are listed for their owner and the current one is marked`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest("""{"deviceLabel":"Pixel 7"}""")
        val response = client.get("/api/v1/auth/sessions") {
            header(HttpHeaders.Authorization, "Bearer ${guest.text("accessToken")}")
        }

        assertEquals(HttpStatusCode.OK, response.status)
        val sessions = Json.parseToJsonElement(response.bodyAsText()).jsonObject["sessions"]!!.jsonArray
        assertEquals(1, sessions.size)
        val only = sessions[0].jsonObject
        assertEquals(guest.text("sessionId"), only.text("id"))
        assertEquals("Pixel 7", only.text("deviceLabel"))
        assertTrue(only.text("current").toBoolean())
    }

    @Test
    fun `a session cannot be revoked by another account`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val owner = client.guest()
        val stranger = client.guest()

        val attempt = client.delete("/api/v1/auth/sessions/${owner.text("sessionId")}") {
            header(HttpHeaders.Authorization, "Bearer ${stranger.text("accessToken")}")
        }

        assertEquals(HttpStatusCode.NotFound, attempt.status, "not 403: a stranger cannot confirm it exists")
        assertEquals(HttpStatusCode.OK, client.me(owner.text("accessToken")).status)
    }

    @Test
    fun `revoking my own session signs me out`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        val revoke = client.delete("/api/v1/auth/sessions/${guest.text("sessionId")}") {
            header(HttpHeaders.Authorization, "Bearer ${guest.text("accessToken")}")
        }

        assertEquals(HttpStatusCode.NoContent, revoke.status)
        assertEquals(HttpStatusCode.Unauthorized, client.me(guest.text("accessToken")).status)
    }

    @Test
    fun `revoking one device leaves the other device signed in`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val phone = client.guest("""{"deviceLabel":"Pixel 7"}""")
        val laptop = client.guest("""{"deviceLabel":"Laptop"}""")

        client.delete("/api/v1/auth/sessions/${phone.text("sessionId")}") {
            header(HttpHeaders.Authorization, "Bearer ${phone.text("accessToken")}")
        }

        assertEquals(HttpStatusCode.Unauthorized, client.me(phone.text("accessToken")).status)
        assertEquals(HttpStatusCode.OK, client.me(laptop.text("accessToken")).status)
    }

    // --- authentication failures --------------------------------------------

    @Test
    fun `a missing bearer token is AUTH_REQUIRED, not a 500`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val response = client.get("/api/v1/me")

        assertEquals(HttpStatusCode.Unauthorized, response.status)
        assertEquals("AUTH_REQUIRED", errorCode(response.bodyAsText()))
    }

    @Test
    fun `a malformed or unknown bearer token is refused without detail`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        listOf("Token abc", "Bearer ", "Bearer ${"x".repeat(200)}", "Bearer dga_${"A".repeat(43)}").forEach { authorization ->
            val response = client.get("/api/v1/me") { header(HttpHeaders.Authorization, authorization) }
            assertEquals(HttpStatusCode.Unauthorized, response.status, authorization)
            assertFalse(response.bodyAsText().contains("A".repeat(20)), "the body echoed the token")
        }
    }

    @Test
    fun `the failure body never echoes a token`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        val reuse = client.refresh(guest.text("refreshToken")).bodyAsText()
        val anonymous = client.get("/api/v1/auth/sessions")
        val anonymousBody = anonymous.bodyAsText()

        listOf(reuse, anonymousBody).forEach { body ->
            assertFalse(body.contains(guest.text("refreshToken")), "a refresh token leaked into a body")
            assertFalse(body.contains(guest.text("accessToken")), "an access token leaked into a body")
        }
    }

    @Test
    fun `a body of the wrong shape is a 400, never a 500`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        val unknownField = client.patch("/api/v1/me/profile") {
            header(HttpHeaders.Authorization, "Bearer ${guest.text("accessToken")}")
            contentType(ContentType.Application.Json)
            setBody("""{"nickname":"Reem","role":"admin"}""")
        }

        assertEquals(HttpStatusCode.BadRequest, unknownField.status)
        assertEquals("INVALID_BODY", errorCode(unknownField.bodyAsText()))
    }

    // --- profile -------------------------------------------------------------

    @Test
    fun `a profile patch is validated, normalised and persisted`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        val update = client.patch("/api/v1/me/profile") {
            bearer(guest.text("accessToken"))
            contentType(ContentType.Application.Json)
            setBody("""{"nickname":"  Reem   Ann  ","avatarId":"owl","locale":"pt-BR","frameId":"frame_gold"}""")
        }

        assertEquals(HttpStatusCode.OK, update.status, update.bodyAsText())
        val profile = Json.parseToJsonElement(update.bodyAsText()).jsonObject
        assertEquals("Reem Ann", profile.text("nickname"))
        assertEquals("owl", profile.text("avatarId"))
        assertEquals("pt-BR", profile.text("locale"))
        assertEquals("frame_gold", profile.text("frameId"))

        // And it is in the database, not just in the response.
        val me = Json.parseToJsonElement(client.me(guest.text("accessToken")).bodyAsText()).jsonObject
        assertEquals("Reem Ann", me.profile().text("nickname"))

        // An empty string clears a cosmetic; absence leaves it alone.
        val cleared = client.patch("/api/v1/me/profile") {
            bearer(guest.text("accessToken"))
            contentType(ContentType.Application.Json)
            setBody("""{"frameId":""}""")
        }
        assertEquals(HttpStatusCode.OK, cleared.status)
        assertNull(Json.parseToJsonElement(cleared.bodyAsText()).jsonObject["frameId"])
        assertEquals("owl", Json.parseToJsonElement(cleared.bodyAsText()).jsonObject.text("avatarId"))
    }

    @Test
    fun `an unacceptable nickname or cosmetic is a 400 with a player-readable message`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()

        listOf(
            """{"nickname":"x"}""",
            """{"nickname":"   "}""",
            """{"nickname":"<script>alert(1)</script>"}""",
            """{"nickname":"${"n".repeat(25)}"}""",
            """{"avatarId":"OWL"}""",
            """{"avatarId":"../etc/passwd"}""",
            """{"locale":"english"}""",
            """{}""",
        ).forEach { body ->
            val response = client.patch("/api/v1/me/profile") {
                bearer(guest.text("accessToken"))
                contentType(ContentType.Application.Json)
                setBody(body)
            }
            assertEquals(HttpStatusCode.BadRequest, response.status, body)
            assertEquals("PROFILE_INVALID", errorCode(response.bodyAsText()), body)
        }
    }

    @Test
    fun `a nickname that looks like SQL is stored as a nickname`() {
        val (database, _) = TestDatabase.require()
        val authService = service(database)
        val outcome = runBlocking { authService.bootstrapGuest("127.0.0.1", null, null, null) }
        val caller = runBlocking { authService.authenticate(outcome.accessToken) }
        // 21 characters: a hostile string that still fits VARCHAR(24). The column
        // limit is the schema's own defence and is tested by the rule tests.
        val injection = "x'); DROP TABLE a;--"

        // Straight at the service, so the route's validation is not in the way: this
        // is the parameterisation test, not the input-rule test.
        val stored = runBlocking {
            authService.updateProfile(caller, "127.0.0.1", null, ProfileUpdate(nickname = injection))
        }

        assertEquals(injection, stored.nickname)
        assertEquals(1L, database.scalarLong("SELECT count(*) FROM accounts"))
        assertEquals(1L, database.scalarLong("SELECT count(*) FROM player_profiles WHERE nickname = ?", injection))
    }

    @Test
    fun `profile writes are rate limited per account`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database, AuthSettings(profileWritesPerMinute = 1))) }

        val guest = client.guest()

        val first = client.patch("/api/v1/me/profile") {
            bearer(guest.text("accessToken"))
            contentType(ContentType.Application.Json)
            setBody("""{"nickname":"First"}""")
        }
        val second = client.patch("/api/v1/me/profile") {
            bearer(guest.text("accessToken"))
            contentType(ContentType.Application.Json)
            setBody("""{"nickname":"Second"}""")
        }

        assertEquals(HttpStatusCode.OK, first.status)
        assertEquals(HttpStatusCode.TooManyRequests, second.status)
        assertEquals("RATE_LIMITED", errorCode(second.bodyAsText()))
        assertNotNull(second.headers[HttpHeaders.RetryAfter], "a refusal must say how long to wait")
    }

    // --- abuse limits and metadata ------------------------------------------

    @Test
    fun `guest creation is rate limited per client`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database, AuthSettings(guestPerHour = 2))) }

        client.guest()
        client.guest()
        val third = client.post("/api/v1/auth/guest") {
            contentType(ContentType.Application.Json)
            setBody("{}")
        }

        assertEquals(HttpStatusCode.TooManyRequests, third.status)
        assertEquals("RATE_LIMITED", errorCode(third.bodyAsText()))
        val retryAfter = third.headers[HttpHeaders.RetryAfter]
        assertNotNull(retryAfter)
        assertTrue(retryAfter.toLong() > 0)
    }

    @Test
    fun `refresh is rate limited per client`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database, AuthSettings(refreshPerHour = 1))) }

        val guest = client.guest()
        val first = client.refresh(guest.text("refreshToken"))
        assertEquals(HttpStatusCode.OK, first.status)
        val next = Json.parseToJsonElement(first.bodyAsText()).jsonObject.text("refreshToken")

        val second = client.refresh(next)

        assertEquals(HttpStatusCode.TooManyRequests, second.status)
        assertEquals("RATE_LIMITED", errorCode(second.bodyAsText()))
    }

    @Test
    fun `the audit trail records creation and reuse, without a token in it`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val guest = client.guest()
        client.refresh(guest.text("refreshToken"))
        client.refresh(guest.text("refreshToken")) // reuse

        assertEquals(1L, database.scalarLong("SELECT count(*) FROM audit_events WHERE event_type = ?", AuditEvents.ACCOUNT_GUEST_CREATED))
        assertEquals(1L, database.scalarLong("SELECT count(*) FROM audit_events WHERE event_type = ?", AuditEvents.SESSION_REFRESHED))
        assertEquals(1L, database.scalarLong("SELECT count(*) FROM audit_events WHERE event_type = ?", AuditEvents.SESSION_REUSE_DETECTED))

        val leaked = database.scalarLong(
            "SELECT count(*) FROM audit_events WHERE metadata::text LIKE ? OR metadata::text LIKE ?",
            "%${guest.text("refreshToken")}%",
            "%${guest.text("accessToken")}%",
        )
        assertEquals(0, leaked, "a token reached the audit trail")
    }

    @Test
    fun `meta reports guest accounts only when they are wired`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(service(database)) }

        val body = Json.parseToJsonElement(client.get("/api/v1/meta").bodyAsText()).jsonObject
        val features = body["features"]!!.jsonObject

        assertTrue(features["guestAccounts"]!!.jsonPrimitive.content.toBoolean())
        assertFalse(features["rooms"]!!.jsonPrimitive.content.toBoolean())
    }
}
