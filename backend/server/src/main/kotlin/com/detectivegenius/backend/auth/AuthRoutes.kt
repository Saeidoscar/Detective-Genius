package com.detectivegenius.backend.auth

import com.detectivegenius.backend.ApiError
import com.detectivegenius.backend.ErrorEnvelope
import com.detectivegenius.backend.clientKey
import com.detectivegenius.backend.fail
import com.detectivegenius.backend.handleFailures
import com.detectivegenius.backend.receiveOrNull
import com.detectivegenius.backend.requireSession
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.request.uri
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
    val titleId: String? = null,
    val signatureStyleId: String? = null,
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

/** One audit event, as the subject may see it: no account id, because the subject is the account. */
@Serializable
data class AuditEventDto(
    val id: String,
    val type: String,
    val requestId: String? = null,
    val createdAt: String,
    /** The writer's JSON, verbatim — reading it back must not depend on this file knowing the type. */
    val metadata: String,
)

@Serializable
data class AuditPageDto(
    val events: List<AuditEventDto>,
    val nextBefore: String? = null,
    val nextBeforeId: String? = null,
)

/** A page's ceiling: the trail is evidence, not a bulk export (the operator has `psql`). */
const val MAX_AUDIT_PAGE = 100
const val DEFAULT_AUDIT_PAGE = 50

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
    val titleId: String? = null,
    val signatureStyleId: String? = null,
    val locale: String? = null,
)

/** Routes exist only when a database is configured; `Main` wires this from `Database`. */
data class AuthSurface(val service: AuthService)

fun Route.authRoutes(surface: AuthSurface) {
    val service = surface.service

    route("/api/v1/auth") {
        post("/guest") {
            val body = call.receiveOrNull<GuestRequest>() ?: GuestRequest()
            call.handleFailures {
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
            call.handleFailures {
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
            call.handleFailures {
                service.logout(caller, call.callId)
                call.respond(HttpStatusCode.NoContent)
            }
        }

        get("/sessions") {
            val caller = call.requireSession(service) ?: return@get
            call.handleFailures {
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
            call.handleFailures {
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

    /**
     * The caller's own audit trail (`ONL-7`).
     *
     * Paged by `(before, beforeId)` rather than by an offset: events keep arriving, and an offset
     * would skip or repeat rows while a reader pages through their own activity. `before` without
     * `beforeId` is refused rather than guessed at, because the pair is one cursor.
     */
    get("/api/v1/me/audit") {
        val caller = call.requireSession(service) ?: return@get
        // Parsed from the raw query rather than through a Ktor accessor: this needs exactly the
        // four values below, and `parseQueryString` is the one part of that API that has not moved
        // between Ktor majors.
        val query = io.ktor.http.parseQueryString(call.request.uri.substringAfter('?', "").substringBefore('#'))
        val limit = query["limit"]?.let { raw ->
            raw.toIntOrNull()?.takeIf { it in 1..MAX_AUDIT_PAGE }
                ?: return@get call.fail(
                    HttpStatusCode.BadRequest,
                    "INVALID_QUERY",
                    "limit must be a whole number between 1 and $MAX_AUDIT_PAGE.",
                )
        } ?: DEFAULT_AUDIT_PAGE
        val beforeRaw = query["before"]
        val beforeIdRaw = query["beforeId"]
        if ((beforeRaw == null) != (beforeIdRaw == null)) {
            return@get call.fail(
                HttpStatusCode.BadRequest,
                "INVALID_QUERY",
                "before and beforeId are one cursor; send both or neither.",
            )
        }
        val before = beforeRaw?.let { raw ->
            runCatching { java.time.Instant.parse(raw) }.getOrNull()
                ?: return@get call.fail(HttpStatusCode.BadRequest, "INVALID_QUERY", "before must be an ISO-8601 instant.")
        }
        val beforeId = beforeIdRaw?.let { raw ->
            runCatching { UUID.fromString(raw) }.getOrNull()
                ?: return@get call.fail(HttpStatusCode.BadRequest, "INVALID_QUERY", "beforeId must be a UUID.")
        }
        val eventType = query["type"]?.trim()?.takeUnless { it.isEmpty() }

        call.handleFailures {
            val events = service.myAudit(
                caller = caller,
                limit = limit,
                before = before,
                beforeId = beforeId,
                eventType = eventType,
            )
            val last = events.lastOrNull()
            call.respond(
                AuditPageDto(
                    events = events.map { row ->
                        AuditEventDto(
                            id = row.id.toString(),
                            type = row.eventType,
                            requestId = row.requestId,
                            createdAt = row.createdAt.toString(),
                            metadata = row.metadata,
                        )
                    },
                    // Null means "there is no next page to ask for"; a short page says the same.
                    nextBefore = last?.takeIf { events.size == limit }?.createdAt?.toString(),
                    nextBeforeId = last?.takeIf { events.size == limit }?.id?.toString(),
                ),
            )
        }
    }

    get("/api/v1/me") {
        val caller = call.requireSession(service) ?: return@get
        call.handleFailures {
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
        call.handleFailures {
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
    val titleRaw = body.titleId?.trim()
    val signatureStyleRaw = body.signatureStyleId?.trim()
    if (frameRaw != null && frameRaw.isNotEmpty()) {
        ProfileRules.cosmeticProblem(frameRaw, "frameId")?.let { throw AuthFailure(AuthFailureCode.PROFILE_INVALID, it) }
    }
    if (backdropRaw != null && backdropRaw.isNotEmpty()) {
        ProfileRules.cosmeticProblem(backdropRaw, "backdropId")?.let { throw AuthFailure(AuthFailureCode.PROFILE_INVALID, it) }
    }
    if (titleRaw != null && titleRaw.isNotEmpty()) {
        ProfileRules.cosmeticProblem(titleRaw, "titleId")?.let { throw AuthFailure(AuthFailureCode.PROFILE_INVALID, it) }
    }
    if (signatureStyleRaw != null && signatureStyleRaw.isNotEmpty()) {
        ProfileRules.cosmeticProblem(signatureStyleRaw, "signatureStyleId")?.let { throw AuthFailure(AuthFailureCode.PROFILE_INVALID, it) }
    }

    return ProfileUpdate(
        nickname = nickname,
        avatarId = avatarId,
        locale = locale,
        frameId = frameRaw?.takeUnless { it.isEmpty() },
        clearFrame = frameRaw != null && frameRaw.isEmpty(),
        backdropId = backdropRaw?.takeUnless { it.isEmpty() },
        clearBackdrop = backdropRaw != null && backdropRaw.isEmpty(),
        titleId = titleRaw?.takeUnless { it.isEmpty() },
        clearTitle = titleRaw != null && titleRaw.isEmpty(),
        signatureStyleId = signatureStyleRaw?.takeUnless { it.isEmpty() },
        clearSignatureStyle = signatureStyleRaw != null && signatureStyleRaw.isEmpty(),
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
    titleId = titleId,
    signatureStyleId = signatureStyleId,
    locale = locale,
)
