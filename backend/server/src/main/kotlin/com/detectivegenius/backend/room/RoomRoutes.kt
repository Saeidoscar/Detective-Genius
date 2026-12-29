package com.detectivegenius.backend.room

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.clientKey
import com.detectivegenius.backend.fail
import com.detectivegenius.backend.handleFailures
import com.detectivegenius.backend.receiveOrNull
import com.detectivegenius.backend.requireSession
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.plugins.callid.callId
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable
import java.util.UUID

/**
 * The room API.
 *
 * Every route here resolves the caller through [requireSession] first, so there is no path
 * into a room without an authenticated account — the code is a locator, and this file is
 * where that distinction is enforced rather than described.
 */
data class RoomSurface(val service: RoomService, val auth: AuthService)

@Serializable
data class CreateRoomRequest(
    val capacity: Int? = null,
    val visibility: String? = null,
)

@Serializable
data class RoomMemberDto(
    val accountId: String,
    val playerId: String,
    val nickname: String,
    val avatarId: String,
    val role: String,
    val ready: Boolean,
    val joinedAt: String,
    /**
     * Presence, as far as this server can honestly see it: a socket on this room's current match,
     * in the process answering. Always `false` before the match starts, and always present (never
     * omitted) so a client can render "offline" from absence of a socket rather than from absence
     * of a field.
     */
    val isConnected: Boolean = false,
    /** Profile cosmetics, projected so the lobby can render the saved look. Absent = default. */
    val frameId: String? = null,
    val backdropId: String? = null,
    val titleId: String? = null,
    val signatureStyleId: String? = null,
)

@Serializable
data class RoomDto(
    val id: String,
    val code: String,
    val status: String,
    val visibility: String,
    val capacity: Int,
    val protocolVersion: Int,
    val ownerAccountId: String,
    val createdAt: String,
    val updatedAt: String,
    val expiresAt: String,
    val members: List<RoomMemberDto>,
)

@Serializable
data class RoomsResponse(val rooms: List<RoomDto>)

@Serializable
data class ReadyRequest(val ready: Boolean)

/** A ban, as the host reads it back. `reason` is the host's own sentence, if they wrote one. */
@Serializable
data class RoomBanDto(
    val accountId: String,
    val nickname: String? = null,
    val bannedByAccountId: String,
    val reason: String? = null,
    val createdAt: String,
)

@Serializable
data class BansResponse(val bans: List<RoomBanDto>)

@Serializable
data class BanRequest(val accountId: String, val reason: String? = null)

fun Route.roomRoutes(surface: RoomSurface) {
    val service = surface.service

    route("/api/v1/desk") {
        get {
            call.handleFailures { call.respond(service.directory(call.clientKey())) }
        }
        post("/{action}") {
            val caller = call.requireSession(surface.auth) ?: return@post
            val body = call.receiveOrNull<DeskRequest>() ?: return@post call.fail(
                HttpStatusCode.BadRequest, "INVALID_REQUEST", "Invalid lobby request.")
            call.handleFailures {
                val key = call.clientKey()
                val room = when (call.parameters["action"]) {
                    "create" -> service.create(caller, key, call.callId, body.capacity, "CODE", body)
                    "quick" -> service.quick(caller, key, call.callId, body.language)
                    "join" -> service.join(caller, body.code, key, call.callId, body.password)
                    else -> throw RoomFailure.invalid("Unknown lobby action.")
                }
                if (room == null) call.respond(HttpStatusCode.NoContent) else call.respond(room.toDto())
            }
        }
    }

    route("/api/v1/rooms") {
        post {
            val caller = call.requireSession(surface.auth) ?: return@post
            val body = call.receiveOrNull<CreateRoomRequest>() ?: CreateRoomRequest()
            call.handleFailures {
                val view = service.create(
                    caller = caller,
                    clientKey = call.clientKey(),
                    requestId = call.callId,
                    capacity = body.capacity,
                    visibility = body.visibility,
                )
                call.respond(HttpStatusCode.Created, view.toDto())
            }
        }

        get {
            val caller = call.requireSession(surface.auth) ?: return@get
            call.handleFailures {
                call.respond(RoomsResponse(service.list(caller).map { it.toDto() }))
            }
        }

        route("/{code}") {
            get {
                val caller = call.requireSession(surface.auth) ?: return@get
                val code = call.parameters["code"] ?: return@get call.fail(
                    HttpStatusCode.BadRequest,
                    RoomFailureCode.INVALID_CODE,
                    RoomFailure.invalidCode().message,
                )
                call.handleFailures {
                    call.respond(service.view(caller, code).toDto())
                }
            }

            post("/join") {
                val caller = call.requireSession(surface.auth) ?: return@post
                val code = call.parameters["code"] ?: return@post call.fail(
                    HttpStatusCode.BadRequest,
                    RoomFailureCode.INVALID_CODE,
                    RoomFailure.invalidCode().message,
                )
                call.handleFailures {
                    val view = service.join(caller, code, call.clientKey(), call.callId)
                    call.respond(HttpStatusCode.OK, view.toDto())
                }
            }

            post("/leave") {
                val caller = call.requireSession(surface.auth) ?: return@post
                val code = call.parameters["code"] ?: return@post call.fail(
                    HttpStatusCode.BadRequest,
                    RoomFailureCode.INVALID_CODE,
                    RoomFailure.invalidCode().message,
                )
                call.handleFailures {
                    service.leave(caller, code, call.callId)
                    call.respond(HttpStatusCode.NoContent)
                }
            }

            post("/close") {
                val caller = call.requireSession(surface.auth) ?: return@post
                val code = call.parameters["code"] ?: return@post call.fail(
                    HttpStatusCode.BadRequest,
                    RoomFailureCode.INVALID_CODE,
                    RoomFailure.invalidCode().message,
                )
                call.handleFailures {
                    service.cancel(caller, code, call.callId)
                    call.respond(HttpStatusCode.NoContent)
                }
            }

            patch("/me") {
                val caller = call.requireSession(surface.auth) ?: return@patch
                val code = call.parameters["code"] ?: return@patch call.fail(
                    HttpStatusCode.BadRequest,
                    RoomFailureCode.INVALID_CODE,
                    RoomFailure.invalidCode().message,
                )
                val body = call.receiveOrNull<ReadyRequest>()
                    ?: return@patch call.fail(HttpStatusCode.BadRequest, "INVALID_BODY", "Say whether you are ready.")
                call.handleFailures {
                    call.respond(service.setReady(caller, code, body.ready).toDto())
                }
            }

            post("/bans") {
                val caller = call.requireSession(surface.auth) ?: return@post
                val code = call.parameters["code"] ?: return@post call.fail(
                    HttpStatusCode.BadRequest,
                    RoomFailureCode.INVALID_CODE,
                    RoomFailure.invalidCode().message,
                )
                val body = call.receiveOrNull<BanRequest>()
                    ?: return@post call.fail(HttpStatusCode.BadRequest, "INVALID_BODY", "Say which account to ban.")
                val target = body.accountId.asAccountId()
                    ?: return@post call.fail(
                        HttpStatusCode.BadRequest,
                        "INVALID_ACCOUNT_ID",
                        "That is not an account id.",
                    )
                call.handleFailures {
                    val view = service.banMember(caller, code, target, body.reason, call.callId)
                    call.respond(HttpStatusCode.OK, view.toDto())
                }
            }

            get("/bans") {
                val caller = call.requireSession(surface.auth) ?: return@get
                val code = call.parameters["code"] ?: return@get call.fail(
                    HttpStatusCode.BadRequest,
                    RoomFailureCode.INVALID_CODE,
                    RoomFailure.invalidCode().message,
                )
                call.handleFailures {
                    call.respond(BansResponse(service.bans(caller, code).map { it.toDto() }))
                }
            }

            delete("/bans/{accountId}") {
                val caller = call.requireSession(surface.auth) ?: return@delete
                val code = call.parameters["code"] ?: return@delete call.fail(
                    HttpStatusCode.BadRequest,
                    RoomFailureCode.INVALID_CODE,
                    RoomFailure.invalidCode().message,
                )
                val target = call.parameters["accountId"]?.asAccountId()
                    ?: return@delete call.fail(
                        HttpStatusCode.BadRequest,
                        "INVALID_ACCOUNT_ID",
                        "That is not an account id.",
                    )
                call.handleFailures {
                    call.respond(service.unbanMember(caller, code, target, call.callId).toDto())
                }
            }

            delete("/members/{accountId}") {
                val caller = call.requireSession(surface.auth) ?: return@delete
                val code = call.parameters["code"] ?: return@delete call.fail(
                    HttpStatusCode.BadRequest,
                    RoomFailureCode.INVALID_CODE,
                    RoomFailure.invalidCode().message,
                )
                val target = call.parameters["accountId"]?.asAccountId()
                    ?: return@delete call.fail(
                    HttpStatusCode.BadRequest,
                    "INVALID_ACCOUNT_ID",
                    "That is not an account id.",
                )
                call.handleFailures {
                    call.respond(service.removeMember(caller, code, target, call.callId).toDto())
                }
            }
        }
    }
}

private fun RoomView.toDto(): RoomDto = RoomDto(
    id = room.id.toString(),
    code = room.code,
    status = room.status.name,
    visibility = room.visibility.name,
    capacity = room.capacity,
    protocolVersion = room.protocolVersion,
    ownerAccountId = room.ownerAccountId.toString(),
    createdAt = room.createdAt.toString(),
    updatedAt = room.updatedAt.toString(),
    expiresAt = room.expiresAt.toString(),
    members = members.map { member ->
        RoomMemberDto(
            accountId = member.accountId.toString(),
            playerId = member.playerId.toString(),
            nickname = member.nickname,
            avatarId = member.avatarId,
            role = member.role.name,
            ready = member.ready,
            joinedAt = member.joinedAt.toString(),
            isConnected = member.isConnected,
            frameId = member.frameId,
            backdropId = member.backdropId,
            titleId = member.titleId,
            signatureStyleId = member.signatureStyleId,
        )
    },
)

private fun RoomBanView.toDto(): RoomBanDto = RoomBanDto(
    accountId = accountId.toString(),
    nickname = nickname,
    bannedByAccountId = bannedByAccountId.toString(),
    reason = reason,
    createdAt = createdAt.toString(),
)

/**
 * A path segment as an account id.
 *
 * One helper for the three routes that take one, because the answer to "not a UUID" must be the
 * same 400 everywhere: `DELETE /members/../bans` and a typo should not be able to look different
 * from each other, and neither should ever reach the service as a string.
 */
private fun String.asAccountId(): UUID? = runCatching { UUID.fromString(this) }.getOrNull()
