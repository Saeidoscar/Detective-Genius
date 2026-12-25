package com.detectivegenius.backend

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.Application
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * The HTTP contract of Phase 1: liveness does not touch dependencies, readiness
 * tells the truth in both directions, meta describes the build without describing
 * the environment, an unknown route is an envelope rather than Ktor's HTML, and an
 * oversized body is refused before routing.
 */
class ServerHttpTest {

    private val ready = ServerDeps(ReadinessProbe { ProbeResult(true, "ok") })
    private val notReady = ServerDeps(ReadinessProbe { ProbeResult(false, "unreachable") })

    private fun Application.installModule(deps: ServerDeps, config: AppConfig = testConfig()) {
        detectiveGeniusModule(config, deps)
    }

    @Test
    fun `liveness answers even when the database is not ready`() = testApplication {
        application { installModule(notReady) }

        val response = client.get("/health/live")

        assertEquals(HttpStatusCode.OK, response.status)
        assertEquals("""{"status":"alive"}""", response.bodyAsText())
    }

    @Test
    fun `readiness is 200 when the probe is ready`() = testApplication {
        application { installModule(ready) }

        val response = client.get("/health/ready")
        val body = Json.parseToJsonElement(response.bodyAsText()).jsonObject

        assertEquals(HttpStatusCode.OK, response.status)
        assertEquals("ready", body["status"]!!.jsonPrimitive.content)
        assertEquals("ok", body["checks"]!!.jsonObject["database"]!!.jsonPrimitive.content)
    }

    @Test
    fun `readiness is 503 when the probe is not ready, and still a JSON envelope`() = testApplication {
        application { installModule(notReady) }

        val response = client.get("/health/ready")
        val body = Json.parseToJsonElement(response.bodyAsText()).jsonObject

        assertEquals(HttpStatusCode.ServiceUnavailable, response.status)
        assertEquals("not-ready", body["status"]!!.jsonPrimitive.content)
        assertEquals("unreachable", body["checks"]!!.jsonObject["database"]!!.jsonPrimitive.content)
    }

    @Test
    fun `a readiness probe that throws is not a 500`() = testApplication {
        application { installModule(ServerDeps(ReadinessProbe { error("the pool is gone") })) }

        val response = client.get("/health/ready")
        val body = Json.parseToJsonElement(response.bodyAsText()).jsonObject

        assertEquals(HttpStatusCode.ServiceUnavailable, response.status)
        assertEquals("probe-failed", body["checks"]!!.jsonObject["database"]!!.jsonPrimitive.content)
        assertFalse(response.bodyAsText().contains("the pool is gone"))
    }

    @Test
    fun `meta names the API version and claims no capability it does not have`() = testApplication {
        application { installModule(ready) }

        val response = client.get("/api/v1/meta")
        val body = Json.parseToJsonElement(response.bodyAsText()).jsonObject

        assertEquals(HttpStatusCode.OK, response.status)
        assertEquals("detective-genius-backend", body["service"]!!.jsonPrimitive.content)
        assertEquals("v1", body["apiVersion"]!!.jsonPrimitive.content)
        // The engine's wire protocol, which Phase 6 moved to 2. A client that renders `view`
        // has to be able to check the number it renders against.
        assertEquals(listOf("2"), body["protocolVersions"]!!.jsonArray.map { it.jsonPrimitive.content })

        val features = body["features"]!!.jsonObject
        features.forEach { (name, value) ->
            // This app has no surfaces at all, so every flag is false — including realtime,
            // which is why the flag is now derived from the deps instead of hard-coded.
            assertFalse(value.jsonPrimitive.content.toBoolean(), "$name must not be claimed without a surface")
        }
    }

    @Test
    fun `meta does not leak the environment it runs in`() = testApplication {
        val config = testConfig(
            database = DatabaseConfig("jdbc:postgresql://db:5432/dg", "dg", "hunter2-do-not-print", 1, 4),
        )
        application { installModule(ready, config) }

        val body = client.get("/api/v1/meta").bodyAsText()

        listOf("hunter2", "jdbc:postgresql", "DATABASE_URL", "development", "localhost:5432").forEach { secret ->
            assertFalse(body.contains(secret), "meta leaked '$secret'")
        }
    }

    @Test
    fun `an unknown route is the error envelope, not Ktor's html`() = testApplication {
        application { installModule(ready) }

        val response = client.get("/api/v1/nothing-here")

        assertEquals(HttpStatusCode.NotFound, response.status)
        val body = Json.parseToJsonElement(response.bodyAsText()).jsonObject
        assertEquals(ErrorCodes.NOT_FOUND, body["error"]!!.jsonObject["code"]!!.jsonPrimitive.content)
    }

    @Test
    fun `a body over the cap is refused before it reaches a route`() = testApplication {
        val config = testConfig(maxRequestBytes = 16)
        application { installModule(ready, config) }

        val response = client.post("/api/v1/meta") { setBody("x".repeat(64)) }

        assertEquals(HttpStatusCode.PayloadTooLarge, response.status)
        val body = Json.parseToJsonElement(response.bodyAsText()).jsonObject
        assertEquals(ErrorCodes.PAYLOAD_TOO_LARGE, body["error"]!!.jsonObject["code"]!!.jsonPrimitive.content)
    }

    @Test
    fun `a body under the cap is not the limiter's business`() = testApplication {
        val config = testConfig(maxRequestBytes = 1024)
        application { installModule(ready, config) }

        // The route itself does not accept POST, so the answer comes from routing —
        // which proves the limiter did not swallow the request. Ktor answers 405 for
        // a known path with the wrong method; the run that established that is the
        // first CI run this test ever had, so the expectation is the observed one.
        val response = client.post("/api/v1/meta") { setBody("{}") }

        assertEquals(HttpStatusCode.MethodNotAllowed, response.status)
    }

    @Test
    fun `a supplied request id is echoed back so a log line can be found`() = testApplication {
        application { installModule(ready) }

        val response = client.get("/health/ready") { header(HttpHeaders.XRequestId, "trace-able-1234") }

        assertEquals("trace-able-1234", response.headers[HttpHeaders.XRequestId])
    }

    @Test
    fun `server banner names the product, not the version`() = testApplication {
        application { installModule(ready) }

        val banner = client.get("/health/live").headers[HttpHeaders.Server]

        assertEquals("detective-genius-backend", banner)
        assertTrue(banner.orEmpty().none { it.isDigit() })
    }
}

internal fun testConfig(
    maxRequestBytes: Long = AppConfig.DEFAULT_MAX_REQUEST_BYTES,
    database: DatabaseConfig? = null,
    corsAllowedOrigins: List<String> = emptyList(),
    trustedProxies: ProxyTrust = ProxyTrust.NONE,
): AppConfig = AppConfig(
    environment = AppConfig.Environment.TEST,
    host = "127.0.0.1",
    port = 0,
    publicBaseUrl = "http://localhost:8080",
    database = database,
    migrateOnStart = false,
    corsAllowedOrigins = corsAllowedOrigins,
    logLevel = "INFO",
    maxRequestBytes = maxRequestBytes,
    buildVersion = "test",
    trustedProxies = trustedProxies,
)
