package com.detectivegenius.backend.match

import com.detectivegenius.backend.ApiFailure
import com.detectivegenius.backend.room.RoomMemberView
import io.ktor.http.HttpStatusCode
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.time.Instant
import java.util.UUID

/**
 * A match, as this service keeps it.
 *
 * The engine owns the rules and the state; this type owns only what survives the process —
 * which room, which seats, which protocol and engine version, and how it ended. Anything
 * else would be a second copy of the engine's state that could disagree with it.
 */
enum class MatchStatus {
    IN_PROGRESS,
    FINISHED,
    ABANDONED,
    ;

    val active: Boolean get() = this == IN_PROGRESS
}

data class MatchRecord(
    val id: UUID,
    val roomId: UUID,
    val status: MatchStatus,
    val protocolVersion: Int,
    val engineVersion: String,
    val seats: Map<UUID, UUID>,
    val startedAt: Instant,
    val endedAt: Instant? = null,
    val endReason: String? = null,
)

/**
 * One player's projection of the live match.
 *
 * [body] is exactly what `WireEncoding.encodeView` produced — the engine's allowlist, not a
 * DTO written here. The route's only job is to turn it into JSON, so a field the engine
 * refuses to disclose cannot be added back by the transport.
 */
data class MatchProjection(
    val matchId: UUID,
    val playerId: String,
    val body: Map<String, Any?>,
)

/** The seat map, in the shape the column expects. */
fun seatsJson(seats: List<RoomMemberView>): JsonObject =
    JsonObject(seats.associate { it.accountId.toString() to JsonPrimitive(it.playerId.toString()) })

object MatchAuditEvents {
    const val MATCH_STARTED = "match.started"
    const val MATCH_ABANDONED = "match.abandoned"
}

object MatchFailureCode {
    const val NOT_FOUND = "MATCH_NOT_FOUND"
    const val ALREADY_STARTED = "MATCH_ALREADY_STARTED"
    const val NOT_STARTABLE = "MATCH_NOT_STARTABLE"
    const val NOT_ACTIVE = "MATCH_NOT_ACTIVE"
    const val UNAVAILABLE = "MATCH_UNAVAILABLE"
    const val FORBIDDEN = "MATCH_FORBIDDEN"
}

/**
 * A match refusal.
 *
 * `NOT_STARTABLE` carries the **engine's own sentence** ("At least 4 players required.",
 * "All players must mark themselves ready."), because the rules are the engine's: paraphrasing
 * them here would be a second rule set that can drift from the one that actually decides.
 */
class MatchFailure(
    override val code: String,
    override val message: String,
    override val status: HttpStatusCode,
) : RuntimeException(message), ApiFailure {

    override val retryAfterSeconds: Long? get() = null

    companion object {
        fun notFound() = MatchFailure(
            MatchFailureCode.NOT_FOUND,
            "No match has started in that room.",
            HttpStatusCode.NotFound,
        )

        fun alreadyStarted() = MatchFailure(
            MatchFailureCode.ALREADY_STARTED,
            "That match has already started.",
            HttpStatusCode.Conflict,
        )

        /** [engineMessage] is the engine's refusal, passed through unchanged. */
        fun notStartable(engineMessage: String) = MatchFailure(
            MatchFailureCode.NOT_STARTABLE,
            engineMessage,
            HttpStatusCode.Conflict,
        )

        fun notActive() = MatchFailure(
            MatchFailureCode.NOT_ACTIVE,
            "That match is over.",
            HttpStatusCode.Conflict,
        )

        fun unavailable() = MatchFailure(
            MatchFailureCode.UNAVAILABLE,
            "That match cannot be resumed: the server restarted and this phase keeps no snapshots.",
            HttpStatusCode.Conflict,
        )

        fun forbidden(message: String) = MatchFailure(MatchFailureCode.FORBIDDEN, message, HttpStatusCode.Forbidden)
    }
}
