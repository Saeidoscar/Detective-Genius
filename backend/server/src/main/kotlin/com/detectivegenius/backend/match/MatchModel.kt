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
    /** The state the newest verified snapshot holds. Bumped by every accepted intent. */
    val stateVersion: Long,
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
 *
 * [stateVersion] is the version this projection reflects, and [outcome] describes what an
 * intent did (`"correct"`, `"round_advanced"`, …) when this view answered one.
 */
data class MatchView(
    val matchId: UUID,
    val playerId: String,
    val stateVersion: Long,
    val outcome: String?,
    val body: Map<String, Any?>,
    /**
     * The case is over — the match row ended, or the engine finished and the row is about to.
     *
     * Read by the socket so it can send the final state and close, instead of leaving a client
     * waiting for a round that will never move.
     */
    val finished: Boolean = false,
)

/**
 * Something accepted changed a match's state.
 *
 * The service calls this *after* the transaction committed, so a subscriber is never told about a
 * version that could still roll back. Delivery is the subscriber's business: this is a nudge, not
 * a payload, and the payload a player receives is always their own fresh projection.
 */
data class MatchUpdate(
    val matchId: UUID,
    val stateVersion: Long,
    val finished: Boolean,
)

fun interface MatchEvents {
    fun connections(matchId: UUID): Map<String, String> = emptyMap()
    fun published(update: MatchUpdate)

    companion object {
        /** The default: nobody is listening (HTTP only, and every test that does not care). */
        val NONE: MatchEvents = MatchEvents { }
    }
}

/**
 * What the snapshot trail looks like, without the trail.
 *
 * Deliberately metadata only: `engine_state` holds the Joker's answer key, and a route that
 * returned it "for debugging" would be a permanent hole. This is what a client needs to know
 * whether it can resume — the version it may act from, and the build that wrote it.
 */
data class SnapshotMeta(
    val matchId: UUID,
    val stateVersion: Long,
    val protocolVersion: Int,
    val engineVersion: String,
    val schemaVersion: Int,
    val snapshots: Long,
)

/**
 * One intent, as the service sees it.
 *
 * Every field is optional because the intent *type* decides which are required; the service
 * says which one is missing rather than trusting a client to have sent a complete body. Note
 * what is absent: there is no player id. The actor is the session's account, always.
 */
data class MatchIntent(
    val type: String,
    val questions: List<String>? = null,
    val answers: Map<String, String>? = null,
    val challengeType: String? = null,
    val singleSuspectId: String? = null,
    val suspectPair: Set<String>? = null,
    val accusedPlayerId: String? = null,
    val willType: String? = null,
    val targetPlayerId: String? = null,
    val payloadText: String? = null,
    val isSelfInference: Boolean = false,
    val willId: String? = null,
    val answerText: String? = null,
    /** Optional guard: refuse when the caller's view is not the state they think they are editing. */
    val expectedVersion: Long? = null,
    val hand: String? = null,
    val exchangeMatch: String? = null,
    val exchangeId: String? = null,
    val action: String? = null,
)

object MatchIntentTypes {
    const val SUBMIT_QUESTIONS = "SUBMIT_QUESTIONS"
    const val SUBMIT_ANSWERS = "SUBMIT_ANSWERS"
    const val SUBMIT_GUESS = "SUBMIT_GUESS"
    const val SUBMIT_JOKER_IDENTIFICATION = "SUBMIT_JOKER_IDENTIFICATION"
    const val SUBMIT_WILL = "SUBMIT_WILL"
    const val ANSWER_WILL = "ANSWER_WILL"
    const val SKIP_WILL = "SKIP_WILL"
    const val ADVANCE_TIMEOUTS = "ADVANCE_TIMEOUTS"
}

/** The seat map, in the shape the column expects. */
fun seatsJson(seats: List<RoomMemberView>): JsonObject =
    JsonObject(seats.associate { it.accountId.toString() to JsonPrimitive(it.playerId.toString()) })

object MatchAuditEvents {
    const val MATCH_STARTED = "match.started"
    const val MATCH_ABANDONED = "match.abandoned"

    /** The case reached its own ending — a winner, or a round clock that decided it. */
    const val MATCH_FINISHED = "match.finished"
}

object MatchFailureCode {
    const val NOT_FOUND = "MATCH_NOT_FOUND"
    const val ALREADY_STARTED = "MATCH_ALREADY_STARTED"
    const val NOT_STARTABLE = "MATCH_NOT_STARTABLE"
    const val NOT_ACTIVE = "MATCH_NOT_ACTIVE"
    const val UNAVAILABLE = "MATCH_UNAVAILABLE"
    const val FORBIDDEN = "MATCH_FORBIDDEN"
    const val REJECTED = "MATCH_REJECTED"
    const val INVALID_INTENT = "INVALID_INTENT"
    const val STALE = "MATCH_STALE_STATE"
    const val RATE_LIMITED = "RATE_LIMITED"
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
    override val retryAfterSeconds: Long? = null,
) : RuntimeException(message), ApiFailure {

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
            "That match cannot be resumed: no snapshot of it could be verified.",
            HttpStatusCode.Conflict,
        )

        fun forbidden(message: String) = MatchFailure(MatchFailureCode.FORBIDDEN, message, HttpStatusCode.Forbidden)

        /** The engine refused an intent. Its sentence is the message, as with start. */
        fun rejected(engineMessage: String) = MatchFailure(
            MatchFailureCode.REJECTED,
            engineMessage,
            HttpStatusCode.Conflict,
        )

        /** The request did not describe an intent this server understands. */
        fun invalidIntent(message: String) = MatchFailure(
            MatchFailureCode.INVALID_INTENT,
            message,
            HttpStatusCode.BadRequest,
        )

        /** The caller is submitting intents faster than the budget allows (`ONL-12`). */
        fun rateLimited(retryAfterSeconds: Long) = MatchFailure(
            MatchFailureCode.RATE_LIMITED,
            "Too many actions. Try again in $retryAfterSeconds seconds.",
            HttpStatusCode.TooManyRequests,
            retryAfterSeconds,
        )

        /** The caller's view of the state is older than the state. */
        fun stale(expected: Long, actual: Long) = MatchFailure(
            MatchFailureCode.STALE,
            "That action was based on version $expected; the match is at version $actual.",
            HttpStatusCode.Conflict,
        )
    }
}
