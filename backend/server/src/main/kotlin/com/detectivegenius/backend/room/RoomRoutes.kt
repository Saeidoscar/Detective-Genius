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

fun Route.roomRoutes(surface: RoomSurface) {
    val service = surface.service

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
                    "A room code is six characters, like ABC-DEF.",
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
                    "A room code is six characters, like ABC-DEF.",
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
                    "A room code is six characters, like ABC-DEF.",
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
                    "A room code is six characters, like ABC-DEF.",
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
                    "A room code is six characters, like ABC-DEF.",
                )
                val body = call.receiveOrNull<ReadyRequest>()
                    ?: return@patch call.fail(HttpStatusCode.BadRequest, "INVALID_BODY", "Say whether you are ready.")
                call.handleFailures {
                    call.respond(service.setReady(caller, code, body.ready).toDto())
                }
            }

            delete("/members/{accountId}") {
                val caller = call.requireSession(surface.auth) ?: return@delete
                val code = call.parameters["code"] ?: return@delete call.fail(
                    HttpStatusCode.BadRequest,
                    RoomFailureCode.INVALID_CODE,
                    "A room code is six characters, like ABC-DEF.",
                )
                val target = call.parameters["accountId"]?.let { raw ->
                    runCatching { UUID.fromString(raw) }.getOrNull()
                } ?: return@delete call.fail(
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
        )
    },
)
