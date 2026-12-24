package com.detectivegenius.backend.auth

import com.detectivegenius.backend.ApiError
import com.detectivegenius.backend.ErrorEnvelope
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import io.ktor.server.plugins.callid.callId
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import java.util.UUID

/**
 * The auth surface of the API.
 *
 * Four rules shape every handler here:
 *
 *  1. **The body never identifies the caller.** Protected routes take identity from
 *     the bearer token; the body carries only what is being changed.
 *  2. **A failure says what the client can do**, never what the server knows: no
 *     "user not found", no echo of the token, no distinction between "expired" and
 *     "unknown" for anything but the two public codes the plan names.
 *  3. **Tokens leave exactly once**, in the response that minted them.
 *  4. **Routing order does not matter for safety**, because every protected handler
 *     resolves its own session through [requireSession] rather than trusting a
 *     middleware flag.
 */

@Serializable
data class ProfileDto(
    val nickname: String,
    val avatarId: String,
    val frameId: String? = null,
    val backdropId: String? = null,
    val locale: String,
)

@Serializable
data class AuthResponse(
    val accountId: String,
    val isGuest: Boolean,
    val profile: ProfileDto,
    val accessToken: String,
    val accessExpiresAt: String,
    val refreshToken: String,
    val refreshExpiresAt: String,
    val sessionId: String,
)

@Serializable
data class GuestRequest(val deviceLabel: String? = null, val locale: String? = null)

@Serializable
data class RefreshRequest(val refreshToken: String)

@Serializable
data class MeResponse(
    val accountId: String,
    val isGuest: Boolean,
    val createdAt: String,
    val profile: ProfileDto,
)

@Serializable
data class SessionDto(
    val id: String,
    val deviceLabel: String? = null,
    val createdAt: String,
    val lastUsedAt: String? = null,
    val expiresAt: String,
    val current: Boolean,
)

@Serializable
data class SessionsResponse(val sessions: List<SessionDto>)

@Serializable
data class ProfilePatch(
    val nickname: String? = null,
    val avatarId: String? = null,
    val frameId: String? = null,
    val backdropId: String? = null,
    val locale: String? = null,
)

/** Routes exist only when a database is configured; `Main` wires this from `Database`. */
data class AuthSurface(val service: AuthService)

fun Route.authRoutes(surface: AuthSurface) {
    val service = surface.service

    route("/api/v1/auth") {
        post("/guest") {
            val body = call.receiveOrNull<GuestRequest>() ?: GuestRequest()
            handle(call) {
                val outcome = service.bootstrapGuest(
                    clientKey = call.clientKey(),
                    requestId = call.callId,
                    deviceLabel = body.deviceLabel,
                    locale = body.locale,
                )
                call.respond(HttpStatusCode.Created, outcome.toResponse())
            }
        }

        post("/refresh") {
            val body = call.receiveOrNull<RefreshRequest>()
                ?: return@post call.fail(HttpStatusCode.BadRequest, "INVALID_BODY", "A refresh token is required.")
            handle(call) {
                val outcome = service.refresh(
                    clientKey = call.clientKey(),
                    requestId = call.callId,
                    refreshToken = body.refreshToken,
                )
                call.respond(HttpStatusCode.OK, outcome.toResponse())
            }
        }

        post("/logout") {
            val caller = call.requireSession(service) ?: return@post
            handle(call) {
                service.logout(caller, call.callId)
                call.respond(HttpStatusCode.NoContent)
            }
        }

        get("/sessions") {
            val caller = call.requireSession(service) ?: return@get
            handle(call) {
                val sessions = service.sessionsOf(caller)
                call.respond(
                    SessionsResponse(
                        sessions = sessions.map { session ->
                            SessionDto(
                                id = session.id.toString(),
                                deviceLabel = session.deviceLabel,
                                createdAt = session.createdAt.toString(),
                                lastUsedAt = session.lastUsedAt?.toString(),
                                expiresAt = session.expiresAt.toString(),
                                current = session.id == caller.session.id,
                            )
                        },
                    ),
                )
            }
        }

        delete("/sessions/{id}") {
            val caller = call.requireSession(service) ?: return@delete
            val target = call.parameters["id"]?.let { raw ->
                runCatching { UUID.fromString(raw) }.getOrNull()
            }
            if (target == null) {
                return@delete call.fail(HttpStatusCode.BadRequest, "INVALID_SESSION_ID", "That is not a session id.")
            }
            handle(call) {
                if (service.revokeSession(caller, target, call.callId)) {
                    call.respond(HttpStatusCode.NoContent)
                } else {
                    // Same answer whether it never existed or belongs to somebody
                    // else: a 404/403 split would let a caller probe other accounts.
                    call.fail(HttpStatusCode.NotFound, "NOT_FOUND", "No such session.")
                }
            }
        }
    }

    get("/api/v1/me") {
        val caller = call.requireSession(service) ?: return@get
        handle(call) {
            val profile = service.profileOf(caller)
            call.respond(
                MeResponse(
                    accountId = caller.account.id.toString(),
                    isGuest = caller.account.isGuest,
                    createdAt = caller.account.createdAt.toString(),
                    profile = profile.toDto(),
                ),
            )
        }
    }

    patch("/api/v1/me/profile") {
        val caller = call.requireSession(service) ?: return@patch
        val body = call.receiveOrNull<ProfilePatch>()
            ?: return@patch call.fail(HttpStatusCode.BadRequest, "INVALID_BODY", "The request body could not be read.")
        handle(call) {
            val patch = validate(body)
            val profile = service.updateProfile(
                caller = caller,
                clientKey = call.clientKey(),
                requestId = call.callId,
                patch = patch,
            )
            call.respond(profile.toDto())
        }
    }
}

/** Rules first, then the service: a malformed nickname is a 400, not a rate-limit hit. */
private fun validate(body: ProfilePatch): ProfileUpdate {
    val nickname = body.nickname?.let { raw ->
        ProfileRules.nicknameProblem(raw)?.let { throw AuthFailure(AuthFailureCode.PROFILE_INVALID, it) }
        ProfileRules.normalizeNickname(raw)
    }
    val avatarId = body.avatarId?.let { raw ->
        ProfileRules.cosmeticProblem(raw, "avatarId")?.let { throw AuthFailure(AuthFailureCode.PROFILE_INVALID, it) }
        raw
    }
    val locale = body.locale?.let { raw ->
        ProfileRules.localeProblem(raw.trim())?.let { throw AuthFailure(AuthFailureCode.PROFILE_INVALID, it) }
        raw.trim()
    }

    // An empty string clears; a present value sets. Absent (`null`) leaves it alone.
    val frameRaw = body.frameId?.trim()
    val backdropRaw = body.backdropId?.trim()
    if (frameRaw != null && frameRaw.isNotEmpty()) {
        ProfileRules.cosmeticProblem(frameRaw, "frameId")?.let { throw AuthFailure(AuthFailureCode.PROFILE_INVALID, it) }
    }
    if (backdropRaw != null && backdropRaw.isNotEmpty()) {
        ProfileRules.cosmeticProblem(backdropRaw, "backdropId")?.let { throw AuthFailure(AuthFailureCode.PROFILE_INVALID, it) }
    }

    return ProfileUpdate(
        nickname = nickname,
        avatarId = avatarId,
        locale = locale,
        frameId = frameRaw?.takeUnless { it.isEmpty() },
        clearFrame = frameRaw != null && frameRaw.isEmpty(),
        backdropId = backdropRaw?.takeUnless { it.isEmpty() },
        clearBackdrop = backdropRaw != null && backdropRaw.isEmpty(),
    )
}

private fun AuthOutcome.toResponse(): AuthResponse = AuthResponse(
    accountId = account.id.toString(),
    isGuest = account.isGuest,
    profile = profile.toDto(),
    accessToken = accessToken,
    accessExpiresAt = session.accessExpiresAt.toString(),
    refreshToken = refreshToken,
    refreshExpiresAt = session.expiresAt.toString(),
    sessionId = session.id.toString(),
)

private fun ProfileRecord.toDto(): ProfileDto = ProfileDto(
    nickname = nickname,
    avatarId = avatarId,
    frameId = frameId,
    backdropId = backdropId,
    locale = locale,
)

/**
 * The one place an `AuthFailure` becomes an HTTP answer. Codes map to statuses here
 * and nowhere else, and `Retry-After` is set only for a rate limit.
 */
private suspend fun handle(call: ApplicationCall, block: suspend () -> Unit) {
    try {
        block()
    } catch (failure: AuthFailure) {
        val status = when (failure.code) {
            AuthFailureCode.RATE_LIMITED -> HttpStatusCode.TooManyRequests
            AuthFailureCode.PROFILE_INVALID -> HttpStatusCode.BadRequest
            AuthFailureCode.AUTH_REQUIRED -> HttpStatusCode.Unauthorized
            else -> HttpStatusCode.Unauthorized
        }
        failure.retryAfterSeconds?.let { seconds -> call.response.header(HttpHeaders.RetryAfter, seconds.toString()) }
        call.fail(status, failure.code, failure.message ?: "That request could not be completed.")
    }
}

private suspend fun ApplicationCall.fail(status: HttpStatusCode, code: String, message: String) {
    respond(status, ErrorEnvelope(ApiError(code, message)))
}

// `inline` + `reified` because Ktor's `receive` is itself reified; the two `catch`
// clauses exist because "no body" and "wrong shape" arrive as different exceptions and
// both mean "the client sent something this route cannot read".
private suspend inline fun <reified T : Any> ApplicationCall.receiveOrNull(): T? = try {
    receive<T>()
} catch (_: SerializationException) {
    null
} catch (_: Exception) {
    // Ktor surfaces "no body" and "wrong shape" differently; both mean the same
    // thing to a client, and neither should become a 500.
    null
}

private fun ApplicationCall.bearerToken(): String? {
    val raw = request.headers[HttpHeaders.Authorization]?.trim() ?: return null
    if (!raw.startsWith("Bearer ", ignoreCase = true)) return null
    val token = raw.substring("Bearer ".length).trim()
    return token.takeIf { it.isNotEmpty() && it.length <= 128 }
}

/**
 * Resolve the caller, or answer 401 and return null. Every protected route calls
 * this and returns early when it is null, which is why no route can accidentally
 * inherit someone else's identity.
 */
private suspend fun ApplicationCall.requireSession(service: AuthService): AuthenticatedSession? {
    val token = bearerToken()
    if (token == null) {
        fail(
            HttpStatusCode.Unauthorized,
            AuthFailureCode.AUTH_REQUIRED,
            "Sign in to continue.",
        )
        return null
    }
    return try {
        service.authenticate(token)
    } catch (failure: AuthFailure) {
        fail(HttpStatusCode.Unauthorized, failure.code, failure.message ?: "That session is no longer valid.")
        null
    }
}

/**
 * The rate-limit key for an unauthenticated request.
 *
 * Deliberately the remote address only: behind a proxy this must become the trusted
 * forwarded address, and that is a Phase 9 concern with a proxy to configure. Trusting
 * `X-Forwarded-For` before there is a proxy would let any client choose its own bucket.
 */
private fun ApplicationCall.clientKey(): String = request.local.remoteHost
