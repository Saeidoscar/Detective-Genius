package com.detectivegenius.backend

import com.detectivegenius.core.protocol.CURRENT_PROTOCOL_VERSION
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import kotlinx.serialization.Serializable

@Serializable
data class LivenessResponse(val status: String)

@Serializable
data class ReadinessResponse(val status: String, val checks: Map<String, String>)

/**
 * Liveness and readiness, and the difference the plan cares about.
 *
 * `/health/live` answers without touching the database: it says the process is
 * running, nothing more, so a transient database outage cannot make an orchestrator
 * kill a healthy process. `/health/ready` is the opposite: it answers whether this
 * process can accept work, which in this phase means "the database is reachable and
 * its migrations are applied and clean". Neither response names a host, a DSN, a
 * environment variable or a build path.
 */
fun Route.healthRoutes(deps: ServerDeps) {
    get("/health/live") {
        call.respond(LivenessResponse("alive"))
    }

    get("/health/ready") {
        val probe = try {
            deps.readiness.check()
        } catch (e: Exception) {
            // A probe that throws is a probe that is not ready; it is not a 500.
            ProbeResult(false, "probe-failed")
        }
        val status = if (probe.ready) HttpStatusCode.OK else HttpStatusCode.ServiceUnavailable
        call.respond(
            status,
            ReadinessResponse(
                status = if (probe.ready) "ready" else "not-ready",
                checks = mapOf("database" to probe.detail),
            ),
        )
    }
}

@Serializable
data class MetaResponse(
    val service: String,
    val apiVersion: String,
    val protocolVersions: List<Int>,
    val buildVersion: String,
    /**
     * What this build can actually do. A flag is true only where a route exists, so a
     * client can tell an unimplemented capability from a broken one; the plan forbids
     * claiming a system that has not been built (§17 rule 6).
     */
    val features: Map<String, Boolean>,
)

/**
 * `/api/v1/meta` — version and capability metadata, and nothing else.
 *
 * The internet API lives under `/api/v1/` on purpose: the LAN host's `/api/v2/...`
 * routes keep their meaning, and a client is never asked to guess which contract it
 * is talking to (plan §4.3). No environment name, no hostname, no build path.
 */
fun Route.metaRoutes(config: AppConfig, deps: ServerDeps) {
    get("/api/v1/meta") {
        call.respond(
            MetaResponse(
                service = "detective-genius-backend",
                apiVersion = "v1",
                // The engine's wire protocol, not the HTTP path: a `view` this server sends is
                // `CURRENT_PROTOCOL_VERSION`'s shape, and a client that renders one must check
                // this number rather than discover a difference from a field that failed to
                // parse. Phase 6 moved it to 2 (the socket and the clock); before that it was 1.
                protocolVersions = listOf(CURRENT_PROTOCOL_VERSION),
                buildVersion = config.buildVersion,
                // True only where a route really exists: identity, rooms, matches and the
                // socket are wired when a database is, and history is not built yet (§17
                // rule 6). Phase 6 built the socket and left this flag at false; a client
                // reading meta to decide whether to open one would have been told no.
                features = mapOf(
                    "guestAccounts" to (deps.auth != null),
                    "rooms" to (deps.rooms != null),
                    "matches" to (deps.matches != null),
                    "realtime" to (deps.realtime != null),
                    "matchHistory" to false,
                    /**
                     * Not a capability a client uses: an operator's answer to "is this instance
                     * behind a proxy it trusts?". Without it, `ONL-6` — every client sharing one
                     * rate-limit bucket — is visible only as inexplicable 429s.
                     */
                    "proxyHeaders" to config.trustedProxies.isConfigured,
                ),
            ),
        )
    }
}
