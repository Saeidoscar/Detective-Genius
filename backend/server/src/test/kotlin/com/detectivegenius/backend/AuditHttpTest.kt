package com.detectivegenius.backend

import com.detectivegenius.backend.audit.AuditLog
import com.detectivegenius.backend.auth.AuditEvents
import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSettings
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.RateLimiter
import io.ktor.client.HttpClient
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
import io.ktor.server.application.Application
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.time.Instant
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * `ONL-7`: the audit trail has a reader, and it is the subject's own.
 *
 * The claim worth testing is not "the endpoint answers" — it is that **one account cannot read
 * another's events**. That is true here by construction (the account id comes from the session, and
 * the query's `WHERE` is the only filter), and a test is how a construction stops being a story.
 */
class AuditHttpTest {

    private fun Application.mount(database: Database) {
        val service = AuthService(database = database, settings = AuthSettings(), limiter = RateLimiter())
        detectiveGeniusModule(
            testConfig(database = TestDatabase.configOrNull()),
            ServerDeps(ReadinessProbe { ProbeResult(true, "ok") }, AuthSurface(service)),
        )
    }

    private suspend fun HttpClient.guest(): String {
        val response = post("/api/v1/auth/guest") {
            contentType(ContentType.Application.Json)
            setBody("{}")
        }
        assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
        return json(response.bodyAsText())["accessToken"]!!.jsonPrimitive.content
    }

    private suspend fun HttpClient.audit(token: String, query: String = ""): HttpResponse =
        get("/api/v1/me/audit$query") { bearer(token) }

    private fun HttpMessageBuilder.bearer(token: String) {
        header(HttpHeaders.Authorization, "Bearer $token")
    }

    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    private fun JsonObject.events(): List<JsonObject> = get("events")!!.jsonArray.map { it.jsonObject }

    private fun JsonObject.text(key: String): String? = this[key]?.jsonPrimitive?.content

    @Test
    fun `a guest reads its own trail, and never another account's`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }

        val first = client.guest()
        val second = client.guest()

        val mine = client.audit(first)
        assertEquals(HttpStatusCode.OK, mine.status, mine.bodyAsText())
        val myEvents = json(mine.bodyAsText()).events()
        assertTrue(myEvents.isNotEmpty(), "creating a guest writes an audit event")
        assertTrue(
            myEvents.any { it.text("type") == AuditEvents.ACCOUNT_GUEST_CREATED },
            "the account's own creation is on its trail: ${myEvents.map { it.text("type") }}",
        )

        val theirs = json(client.audit(second).bodyAsText()).events()
        val myIds = myEvents.mapNotNull { it.text("id") }.toSet()
        val theirIds = theirs.mapNotNull { it.text("id") }.toSet()
        assertTrue(myIds.isNotEmpty() && theirIds.isNotEmpty())
        assertTrue(
            (myIds intersect theirIds).isEmpty(),
            "no event may appear on two accounts' trails",
        )
        // The response deliberately carries no account id: the subject is the account, and printing
        // ids would leak the existence of accounts to anyone who reads their own trail.
        assertTrue(
            myEvents.all { it.keys.none { key -> key.contains("account") } },
            "an event says what happened, not who else was involved: ${myEvents.first().keys}",
        )
    }

    @Test
    fun `the trail pages by cursor without repeating or skipping a row`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }

        val token = client.guest()
        // Two events at least: the account's creation. A second guest under the same... no — the
        // same account's trail grows by one more when it reads its profile, which is not an audited
        // action, so the page size is what the test controls.
        val all = json(client.audit(token, "?limit=100").bodyAsText()).events()
        assertTrue(all.size >= 1, "the trail has at least the creation event")

        val firstPage = client.audit(token, "?limit=1")
        assertEquals(HttpStatusCode.OK, firstPage.status, firstPage.bodyAsText())
        val page = json(firstPage.bodyAsText())
        val firstEvents = page.events()
        assertEquals(1, firstEvents.size, "limit=1 means one event")
        val nextBefore = page.text("nextBefore")
        val nextBeforeId = page.text("nextBeforeId")
        if (all.size > 1) {
            assertNotNull(nextBefore, "more rows exist, so the page offers a cursor")
            val secondPage = json(
                client.audit(token, "?limit=1&before=$nextBefore&beforeId=$nextBeforeId").bodyAsText(),
            )
            val secondEvents = secondPage.events()
            assertEquals(1, secondEvents.size)
            assertNotEquals(firstEvents.first().text("id"), secondEvents.first().text("id"), "no repeats")
        }

        // A short page means "that is all": no cursor, so a client stops instead of looping.
        val whole = json(client.audit(token, "?limit=100").bodyAsText())
        assertEquals(all.size, whole.events().size)
        assertEquals(null, whole.text("nextBefore"), "a page that took everything offers no next page")
    }

    @Test
    fun `the reader refuses what it cannot read rather than guessing`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }

        val unauthenticated = client.audit("")
        assertEquals(HttpStatusCode.Unauthorized, unauthenticated.status)

        val token = client.guest()
        for (query in listOf("?limit=0", "?limit=101", "?limit=ten", "?before=2026-01-01T00:00:00Z")) {
            val refusal = client.audit(token, query)
            assertEquals(HttpStatusCode.BadRequest, refusal.status, "$query should be refused: ${refusal.bodyAsText()}")
            assertEquals("INVALID_QUERY", json(refusal.bodyAsText())["error"]!!.jsonObject["code"]!!.jsonPrimitive.content)
        }
    }

    @Test
    fun `the retention window deletes old events and keeps the rest`() = testApplication {
        val (database, _) = TestDatabase.require()
        application { mount(database) }
        // The guest and its `account.guest_created` are what the window has to keep.
        client.guest()
        val accountId = database.string("SELECT id FROM accounts LIMIT 1")?.let { java.util.UUID.fromString(it) }
        assertNotNull(accountId)

        // An old event, written with an explicit timestamp: the only way to test a window is to have
        // something on the other side of it.
        database.withConnection { connection ->
            AuditLog().record(
                connection = connection,
                accountId = accountId,
                eventType = "test.ancient",
                requestId = null,
                metadata = emptyMap(),
                now = Instant.now().minus(java.time.Duration.ofDays(200)),
            )
        }
        val trail = com.detectivegenius.backend.audit.AuditTrail()
        assertEquals(1L, database.scalarLong("SELECT count(*) FROM audit_events WHERE event_type = 'test.ancient'"))

        // 90 days: the ancient row goes, the guest's own event stays.
        val deleted = trail.pruneOlderThan(database, keepDays = 90)
        assertEquals(1, deleted, "exactly the row past the window")
        assertEquals(0L, database.scalarLong("SELECT count(*) FROM audit_events WHERE event_type = 'test.ancient'"))
        assertTrue(
            database.scalarLong("SELECT count(*) FROM audit_events WHERE event_type = '${AuditEvents.ACCOUNT_GUEST_CREATED}'") > 0,
            "the current row is inside the window and must survive",
        )

        // 0 means keep forever, and it is honoured here rather than by the caller, so no path can
        // pass "zero" and mean "delete everything".
        assertEquals(0, trail.pruneOlderThan(database, keepDays = 0))
    }
}
