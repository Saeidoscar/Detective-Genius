package com.detectivegenius.backend

import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCallPipeline
import io.ktor.server.application.call
import io.ktor.server.application.install
import io.ktor.server.plugins.callid.CallId
import io.ktor.server.plugins.callid.callId
// Ktor 2 spells this package `callloging`; the extra `g` is upstream's, not a typo here.
import io.ktor.server.plugins.callloging.CallLogging
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.plugins.cors.routing.CORS
import io.ktor.server.plugins.defaultheaders.DefaultHeaders
import com.detectivegenius.backend.ApiEnvelope
import io.ktor.server.plugins.statuspages.StatusPages
import io.ktor.server.websocket.WebSockets
import io.ktor.server.request.httpMethod
import io.ktor.server.request.path
import io.ktor.server.response.respond
import com.detectivegenius.backend.auth.AuthSurface
import com.detectivegenius.backend.auth.authRoutes
import com.detectivegenius.backend.match.MatchSurface
import com.detectivegenius.backend.match.matchRoutes
import com.detectivegenius.backend.realtime.RealtimeSurface
import com.detectivegenius.backend.realtime.realtimeRoutes
import com.detectivegenius.backend.room.RoomSurface
import com.detectivegenius.backend.room.roomRoutes
import io.ktor.server.routing.routing
import io.ktor.server.http.content.staticFiles
import kotlinx.serialization.json.Json
import org.slf4j.event.Level
import java.net.URI
import java.util.UUID

/**
 * Everything the module needs that is not configuration.
 *
 * [auth] is nullable on purpose: the health and meta surface is useful (and testable)
 * without a database, and a process started without one is honest about it — `meta`
 * reports `guestAccounts: false` rather than serving routes that would answer 500.
 */
data class ServerDeps(
    val readiness: ReadinessProbe,
    val auth: AuthSurface? = null,
    val rooms: RoomSurface? = null,
    val matches: MatchSurface? = null,
    /** The socket. Present only when matches are: it has nothing to say without them. */
    val realtime: RealtimeSurface? = null,
)

/**
 * The HTTP surface of the backend.
 *
 * Order matters here and is intentional: the call id exists before anything can
 * fail, so every log line and every error envelope can carry it; logging is
 * installed before routing so a 404 is logged like any other answer; and the
 * status pages translate *every* failure into the one error envelope, including
 * the ones Ktor raises itself.
 *
 * The one thing this module must not do is leak: `DefaultHeaders` advertises a
 * product name and not a version, the catch-all handler logs the exception and
 * returns a request id, and readiness reports a phrase rather than a DSN.
 */
fun Application.detectiveGeniusModule(config: AppConfig, deps: ServerDeps) {
    // The trust list reaches each call through the pipeline's own attribute map: `clientKey()` reads
    // `call.attributes`, so a route cannot find itself trusting a header nobody configured, and a
    // test that mounts the module without one trusts nothing.
    //
    // Per call rather than once on the application on purpose. `call.attributes` is the map the
    // request path is guaranteed to share; the application-level one is a different contract (and a
    // deprecated corner of Ktor 2.x), and CI showed the difference as a deployment that configured
    // its proxy and ignored it.
    intercept(ApplicationCallPipeline.Setup) {
        call.attributes.put(TrustedProxiesKey, config.trustedProxies)
    }

    install(CallId) {
        header(HttpHeaders.XRequestId)
        generate { UUID.randomUUID().toString() }
        verify { it.length in 8..64 }
    }

    install(CallLogging) {
        level = Level.valueOf(config.logLevel)
        // Liveness probes are frequent by design; logging them drowns real traffic.
        filter { call -> !call.request.path().startsWith("/api/v1/rooms") && call.request.path() != "/health/live" }
        format { call ->
            val status = call.response.status()?.value ?: "-"
            "${call.request.httpMethod.value} ${call.request.path()} $status requestId=${call.callId}"
        }
    }

    install(DefaultHeaders) {
        header(HttpHeaders.Server, "detective-genius-backend")
    }

    install(ContentNegotiation) {
        json(
            Json {
                encodeDefaults = true
                explicitNulls = false
                ignoreUnknownKeys = false
            },
        )
    }

    // Refuse a request body larger than the cap before anything parses it.
    //
    // The declared `Content-Length` is the cheap half of the check and the one that
    // stops a hostile client from making the server read a gigabyte. A chunked
    // request has no declared length, so Netty's own aggregator limit stays the
    // backstop, and every route in this phase is body-less anyway.
    //
    // This is an `intercept` rather than a plugin because `finish()` inside
    // `createApplicationPlugin`'s call handler is internal in Ktor 2.3; ending the
    // pipeline here is the documented way to stop a request that has been answered.
    intercept(ApplicationCallPipeline.Plugins) {
        val declared = call.request.headers[HttpHeaders.ContentLength]?.toLongOrNull()
        if (declared != null && declared > config.maxRequestBytes) {
            call.respond(
                HttpStatusCode.PayloadTooLarge,
                ErrorEnvelope(
                    ApiError(
                        ErrorCodes.PAYLOAD_TOO_LARGE,
                        "Request body exceeds ${config.maxRequestBytes} bytes.",
                    ),
                ),
            )
            finish()
        }
    }

    install(StatusPages) {
        exception<Throwable> { call, cause ->
            val requestId = call.callId ?: "unknown"
            call.application.environment.log.error("unhandled failure requestId=$requestId", cause)
            call.respond(
                HttpStatusCode.InternalServerError,
                ErrorEnvelope(
                    ApiError(ErrorCodes.INTERNAL, "The server could not complete that request. Reference: $requestId"),
                ),
            )
        }
        status(HttpStatusCode.NotFound) { call, _ ->
            // A route that refused deliberately has already decided its envelope, and this
            // handler runs after it responded — repeating that answer keeps "not your room"
            // (`ROOM_NOT_FOUND`) distinct from "no such route" (`NOT_FOUND`).
            val decided = if (call.attributes.contains(ApiEnvelope)) {
                call.attributes[ApiEnvelope]
            } else {
                ErrorEnvelope(ApiError(ErrorCodes.NOT_FOUND, "No such endpoint."))
            }
            call.respond(HttpStatusCode.NotFound, decided)
        }
        status(HttpStatusCode.PayloadTooLarge) { call, _ ->
            call.respond(
                HttpStatusCode.PayloadTooLarge,
                ErrorEnvelope(ApiError(ErrorCodes.PAYLOAD_TOO_LARGE, "Request body exceeds ${config.maxRequestBytes} bytes.")),
            )
        }
    }

    // The socket (Phase 6). Installed only when the realtime surface is wired, so a process
    // without a database answers `/api/v1/ws` with the ordinary 404 rather than upgrading a
    // connection it cannot authenticate.
    deps.realtime?.let { surface ->
        install(WebSockets) {
            // Ktor 2 speaks milliseconds here; the settings speak `java.time`, like the rest of
            // the backend, so the conversion happens exactly at this seam.
            pingPeriodMillis = surface.socket.settings.pingPeriod.toMillis()
            timeoutMillis = surface.socket.settings.timeout.toMillis()
            maxFrameSize = surface.socket.settings.maxFrameBytes
            // No masking on the server side: it is a client obligation, and enabling it here
            // would only cost CPU re-checking what Ktor already does not require of us.
            masking = false
        }
    }

    if (config.corsAllowedOrigins.isNotEmpty()) {
        install(CORS) {
            // TLS terminates at the tunnel, so the browser's HTTPS Origin differs
            // from the HTTP loopback origin seen by Ktor. Never allow a wildcard.
            allowOrigins { origin -> WindowsControl.publicOrigin == origin }
            config.corsAllowedOrigins.forEach { origin ->
                val uri = URI(origin)
                val scheme = uri.scheme ?: "https"
                val authority = uri.rawAuthority ?: return@forEach
                allowHost(authority, schemes = listOf(scheme))
            }
            allowMethod(HttpMethod.Get)
            allowMethod(HttpMethod.Post)
            allowMethod(HttpMethod.Patch)
            allowMethod(HttpMethod.Delete)
            allowHeader(HttpHeaders.ContentType)
            allowHeader(HttpHeaders.Authorization)
            allowHeader(HttpHeaders.XRequestId)
            // Credentials are carried in an Authorization header, never a cookie;
            // `allowCredentials` stays false so a wrong origin cannot replay them.
            maxAgeInSeconds = 600
        }
    }

    routing {
        System.getenv("DG_WEB_DIR")?.let { staticFiles("/", java.io.File(it)) }
        healthRoutes(deps)
        metaRoutes(config, deps)
        deps.auth?.let { surface -> authRoutes(surface) }
        deps.rooms?.let { surface ->
            roomRoutes(surface)
            salonRoutes(surface)
        }
        deps.matches?.let { surface -> matchRoutes(surface) }
        deps.realtime?.let { surface -> realtimeRoutes(surface) }
    }
}
