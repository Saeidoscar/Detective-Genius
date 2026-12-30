package com.detectivegenius.backend.match

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.fail
import com.detectivegenius.backend.handleFailures
import com.detectivegenius.backend.receiveOrNull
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
    /** The state this view reflects; send it back as `expectedVersion` to guard an intent. */
    val stateVersion: Long,
    /** What an intent did (`correct`, `round_advanced`, …), or null when this is a plain read. */
    val outcome: String? = null,
    /** The case is over: this view is final and no further intent will be accepted. */
    val finished: Boolean = false,
    /** `WireEncoding.encodeView`'s allowlist, converted to JSON verbatim. */
    val view: JsonObject,
)

/**
 * The intent body. Unknown fields are refused by the JSON configuration, so a client that sends
 * `playerId` learns immediately that it is not a thing this API accepts.
 */
@Serializable
data class IntentRequest(
    val type: String,
    val questions: List<String>? = null,
    val answers: Map<String, String>? = null,
    val challengeType: String? = null,
    val singleSuspectId: String? = null,
    val suspectPair: List<String>? = null,
    val accusedPlayerId: String? = null,
    val willType: String? = null,
    val targetPlayerId: String? = null,
    val payloadText: String? = null,
    val isSelfInference: Boolean = false,
    val willId: String? = null,
    val answerText: String? = null,
    val expectedVersion: Long? = null,
    val hand: String? = null,
    val exchangeMatch: String? = null,
    val exchangeId: String? = null,
    val action: String? = null,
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

        get("/match/snapshot") {
            val caller = call.requireSession(surface.auth) ?: return@get
            val code = call.parameters["code"] ?: return@get call.fail(
                HttpStatusCode.BadRequest,
                RoomFailureCode.INVALID_CODE,
                RoomFailure.invalidCode().message,
            )
            call.handleFailures {
                call.respond(HttpStatusCode.OK, surface.service.snapshotMeta(caller, code).toDto())
            }
        }

        post("/match/intents") {
            val caller = call.requireSession(surface.auth) ?: return@post
            val code = call.parameters["code"] ?: return@post call.fail(
                HttpStatusCode.BadRequest,
                RoomFailureCode.INVALID_CODE,
                RoomFailure.invalidCode().message,
            )
            val body = call.receiveOrNull<IntentRequest>()
                ?: return@post call.fail(
                    HttpStatusCode.BadRequest,
                    "INVALID_BODY",
                    "An intent needs a \"type\" and its fields.",
                )
            call.handleFailures {
                val view = surface.service.intent(caller, code, body.toIntent(), call.callId)
                call.respond(HttpStatusCode.OK, view.toDto())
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

@Serializable
data class SnapshotMetaDto(
    val matchId: String,
    val stateVersion: Long,
    val protocolVersion: Int,
    val engineVersion: String,
    val schemaVersion: Int,
    val snapshots: Long,
)

private fun SnapshotMeta.toDto(): SnapshotMetaDto = SnapshotMetaDto(
    matchId = matchId.toString(),
    stateVersion = stateVersion,
    protocolVersion = protocolVersion,
    engineVersion = engineVersion,
    schemaVersion = schemaVersion,
    snapshots = snapshots,
)

/** The socket accepts the same body; one conversion, so the two surfaces cannot drift. */
internal fun IntentRequest.toIntent(): MatchIntent = MatchIntent(
    type = type,
    questions = questions,
    answers = answers,
    challengeType = challengeType,
    singleSuspectId = singleSuspectId,
    suspectPair = suspectPair?.toSet(),
    accusedPlayerId = accusedPlayerId,
    willType = willType,
    targetPlayerId = targetPlayerId,
    payloadText = payloadText,
    isSelfInference = isSelfInference,
    willId = willId,
    answerText = answerText,
    expectedVersion = expectedVersion,
    hand = hand,
    exchangeMatch = exchangeMatch,
    exchangeId = exchangeId,
    action = action,
)

private fun MatchView.toDto(): MatchDto = MatchDto(
    matchId = matchId.toString(),
    playerId = playerId,
    stateVersion = stateVersion,
    outcome = outcome,
    finished = finished,
    view = JsonMapWriter.write(body) as JsonObject,
)
