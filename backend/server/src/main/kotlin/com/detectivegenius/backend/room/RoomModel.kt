package com.detectivegenius.backend.room

import com.detectivegenius.backend.ApiFailure
import com.detectivegenius.gameengine.rules.ValidationRules
import io.ktor.http.HttpStatusCode
import java.time.Duration
import java.time.Instant
import java.util.UUID

/**
 * The lifecycle of §6.1, as an exhaustive set of moves rather than a string column that
 * anything may write.
 *
 * `CREATED` is not a state here: a room exists in `WAITING` the moment its insert commits,
 * and a state that can only be observed inside a transaction is not a state a client should
 * be told about. Transitions the plan does not draw are refused by [canMoveTo] and again by
 * the service, so a route cannot invent one.
 */
enum class RoomStatus {
    WAITING,
    IN_PROGRESS,
    RECOVERY_REQUIRED,
    FINISHED,
    EXPIRED,
    CANCELLED,
    ;

    /** Rooms a player can still act in. */
    val active: Boolean get() = this == WAITING || this == IN_PROGRESS || this == RECOVERY_REQUIRED

    fun canMoveTo(next: RoomStatus): Boolean = when (this) {
        WAITING -> next == IN_PROGRESS || next == CANCELLED || next == EXPIRED
        IN_PROGRESS -> next == FINISHED || next == RECOVERY_REQUIRED
        RECOVERY_REQUIRED -> next == IN_PROGRESS || next == FINISHED
        FINISHED, EXPIRED, CANCELLED -> false
    }

    companion object {
        fun of(text: String): RoomStatus? = entries.firstOrNull { it.name == text }
    }
}

/**
 * `CODE` is the only visibility Phase 3 implements: rooms are reachable by their code and
 * nothing lists them. `PUBLIC` exists in the schema because a lobby will need it, and the
 * route refuses it rather than accepting a setting whose meaning nothing honours yet.
 */
enum class RoomVisibility {
    CODE,
    PUBLIC,
    ;

    companion object {
        fun of(text: String): RoomVisibility? = entries.firstOrNull { it.name == text }
    }
}

enum class RoomRole { OWNER, PLAYER }

data class RoomRecord(
    val id: UUID,
    val code: String,
    val ownerAccountId: UUID,
    val status: RoomStatus,
    val visibility: RoomVisibility,
    val capacity: Int,
    val protocolVersion: Int,
    val settingsJson: String,
    val currentMatchId: UUID?,
    val createdAt: Instant,
    val updatedAt: Instant,
    val expiresAt: Instant,
) {
    val active: Boolean get() = status.active
}

data class RoomMemberRecord(
    val roomId: UUID,
    val accountId: UUID,
    val playerId: UUID,
    val role: RoomRole,
    val ready: Boolean,
    val joinedAt: Instant,
    val leftAt: Instant?,
) {
    val present: Boolean get() = leftAt == null
}

/** A member as other members may see them: display data plus room role, never an identity secret. */
data class RoomMemberView(
    val accountId: UUID,
    val playerId: UUID,
    val nickname: String,
    val avatarId: String,
    val role: RoomRole,
    val ready: Boolean,
    val joinedAt: Instant,
)

data class RoomView(
    val room: RoomRecord,
    val members: List<RoomMemberView>,
)

/**
 * Limits and lifetimes, from configuration rather than from constants in a handler.
 *
 * The capacity bounds are the engine's own and are read from it now that `engine-core` is a
 * dependency of this module (Phase 4): the copy is gone rather than maintained. The database's
 * `rooms_capacity_range` still states 4..20 by necessity — a migration cannot import a Kotlin
 * constant — so that single duplication is pinned by `RoomCodesTest`.
 */
data class RoomPolicy(
    val ttl: Duration = Duration.ofHours(2),
    val defaultCapacity: Int = 6,
    val minCapacity: Int = ValidationRules.MIN_PLAYERS,
    val maxCapacity: Int = ValidationRules.MAX_PLAYERS,
    val createPerHour: Int = 10,
    val joinPerMinute: Int = 30,
    /** §10.2: limit active rooms and seats per account, so one account cannot squat. */
    val maxActiveRoomsPerAccount: Int = 3,
    val maxActiveMembershipsPerAccount: Int = 5,
) {
    init {
        require(ttl > Duration.ZERO) { "ttl must be positive" }
        require(minCapacity > 0 && maxCapacity >= minCapacity) { "capacity bounds are inverted" }
        require(defaultCapacity in minCapacity..maxCapacity) { "defaultCapacity is outside its own bounds" }
        require(createPerHour > 0 && joinPerMinute > 0) { "limits must be positive" }
        require(maxActiveRoomsPerAccount > 0 && maxActiveMembershipsPerAccount > 0) { "bounds must be positive" }
    }

    fun capacityProblem(capacity: Int): String? =
        if (capacity in minCapacity..maxCapacity) {
            null
        } else {
            "Capacity must be between $minCapacity and $maxCapacity players."
        }
}

object RoomFailureCode {
    const val INVALID_CODE = "INVALID_ROOM_CODE"
    const val INVALID_ROOM = "INVALID_ROOM"
    const val NOT_FOUND = "ROOM_NOT_FOUND"
    const val NOT_ACTIVE = "ROOM_NOT_ACTIVE"
    const val FULL = "ROOM_FULL"
    const val FORBIDDEN = "ROOM_FORBIDDEN"
    const val TOO_MANY = "TOO_MANY_ROOMS"
    const val RATE_LIMITED = "RATE_LIMITED"
    const val UNSUPPORTED = "UNSUPPORTED"
}

/**
 * A room refusal. `NOT_FOUND` covers both "no such code" and "not yours" on purpose: a
 * caller who can tell the two apart can enumerate rooms without ever joining one.
 */
class RoomFailure(
    override val code: String,
    override val message: String,
    override val status: HttpStatusCode,
    override val retryAfterSeconds: Long? = null,
) : RuntimeException(message), ApiFailure {

    companion object {
        fun notFound() = RoomFailure(
            RoomFailureCode.NOT_FOUND,
            "No such room.",
            HttpStatusCode.NotFound,
        )

        fun invalidCode() = RoomFailure(
            RoomFailureCode.INVALID_CODE,
            // No example code in the message: six characters that look like a code are
            // exactly the thing a player would try to type.
            "A room code is six characters; dashes and spaces are ignored.",
            HttpStatusCode.BadRequest,
        )

        fun invalid(message: String) = RoomFailure(RoomFailureCode.INVALID_ROOM, message, HttpStatusCode.BadRequest)

        fun notActive() = RoomFailure(
            RoomFailureCode.NOT_ACTIVE,
            "That room is not accepting players.",
            HttpStatusCode.Conflict,
        )

        fun full() = RoomFailure(RoomFailureCode.FULL, "That room is full.", HttpStatusCode.Conflict)

        fun forbidden(message: String) = RoomFailure(RoomFailureCode.FORBIDDEN, message, HttpStatusCode.Forbidden)

        fun tooMany(message: String) = RoomFailure(RoomFailureCode.TOO_MANY, message, HttpStatusCode.Conflict)

        fun unsupported(message: String) = RoomFailure(RoomFailureCode.UNSUPPORTED, message, HttpStatusCode.BadRequest)

        fun rateLimited(retryAfterSeconds: Long) = RoomFailure(
            RoomFailureCode.RATE_LIMITED,
            "Too many attempts. Try again in $retryAfterSeconds seconds.",
            HttpStatusCode.TooManyRequests,
            retryAfterSeconds,
        )
    }
}
