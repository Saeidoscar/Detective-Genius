package com.detectivegenius.backend.match

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.fail
import com.detectivegenius.backend.handleFailures
import com.detectivegenius.backend.requireSession
import com.detectivegenius.backend.room.RoomFailure
import com.detectivegenius.backend.room.RoomFailureCode
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.plugins.callid.callId
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

/**
 * The match API: start, read your own view, end it.
 *
 * There is no route that takes a player id. A caller's player id is their account's, taken
 * from the session, which is what makes "cannot submit an intent for another player" true by
 * construction rather than by a check somebody could forget.
 */
data class MatchSurface(val service: MatchService, val auth: AuthService)

@Serializable
data class MatchDto(
    val matchId: String,
    val playerId: String,
    /** `WireEncoding.encodeView`'s allowlist, converted to JSON verbatim. */
    val view: JsonObject,
)

fun Route.matchRoutes(surface: MatchSurface) {
    route("/api/v1/rooms/{code}") {
        post("/start") {
            val caller = call.requireSession(surface.auth) ?: return@post
            val code = call.parameters["code"] ?: return@post call.fail(
                HttpStatusCode.BadRequest,
                RoomFailureCode.INVALID_CODE,
                RoomFailure.invalidCode().message,
            )
            call.handleFailures {
                val projection = surface.service.start(caller, code, call.callId)
                call.respond(HttpStatusCode.Created, projection.toDto())
            }
        }

        get("/match") {
            val caller = call.requireSession(surface.auth) ?: return@get
            val code = call.parameters["code"] ?: return@get call.fail(
                HttpStatusCode.BadRequest,
                RoomFailureCode.INVALID_CODE,
                RoomFailure.invalidCode().message,
            )
            call.handleFailures {
                call.respond(HttpStatusCode.OK, surface.service.projection(caller, code).toDto())
            }
        }

        post("/match/abandon") {
            val caller = call.requireSession(surface.auth) ?: return@post
            val code = call.parameters["code"] ?: return@post call.fail(
                HttpStatusCode.BadRequest,
                RoomFailureCode.INVALID_CODE,
                RoomFailure.invalidCode().message,
            )
            call.handleFailures {
                surface.service.abandon(caller, code, call.callId)
                call.respond(HttpStatusCode.NoContent)
            }
        }
    }
}

private fun MatchProjection.toDto(): MatchDto = MatchDto(
    matchId = matchId.toString(),
    playerId = playerId,
    view = JsonMapWriter.write(body) as JsonObject,
)
