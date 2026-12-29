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
 * `CODE` is the only visibility there is: a room is reachable by its code and nothing lists it.
 *
 * `PUBLIC` used to be a second value in this enum and in the schema, and no route honoured it — the
 * setting was refused with `400 UNSUPPORTED`, which meant the schema advertised something the service
 * would not do (`ONL-3`). A lobby that lists discoverable rooms is a product decision with a privacy
 * rule attached; until that exists, the value is gone from both halves, and the refusal below is a
 * sentence about what this server does rather than a stub.
 */
enum class RoomVisibility {
    CODE,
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

/**
 * A member as other members may see them: display data plus room role, never an identity secret.
 *
 * `isConnected` is presence, and presence is *not* a column: a socket holding a subscription is
 * the only thing that makes an account connected, and the registry of those lives in this process
 * (`MatchHub`). So the answer is true exactly while the account has a socket on this room's
 * current match, in the instance that answers the request — which is a weaker claim than "online"
 * and the honest one to make (`ONL-13`). Before a match there is nothing to be connected to, so a
 * waiting room always reports false rather than pretending a poll is a presence.
 */
data class RoomMemberView(
    val accountId: UUID,
    val playerId: UUID,
    val nickname: String,
    val avatarId: String,
    val role: RoomRole,
    val ready: Boolean,
    val joinedAt: Instant,
    val isConnected: Boolean = false,
    /** Equipped cosmetics from the member's saved profile, when they have one set. */
    val frameId: String? = null,
    val backdropId: String? = null,
    val titleId: String? = null,
    val signatureStyleId: String? = null,
)

/**
 * A ban, as the host reads it back.
 *
 * The nickname is a convenience for the list (a host should not have to match UUIDs to read their
 * own ban list); it is resolved from the profile at read time and is `null` if the account no
 * longer has one, never invented.
 */
data class RoomBanView(
    val accountId: UUID,
    val nickname: String?,
    val bannedByAccountId: UUID,
    val reason: String?,
    val createdAt: Instant,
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
    /**
     * Bans per hour, per hosting account.
     *
     * A host who is being griefed needs to act quickly, so the number is generous; a host who is
     * the one misbehaving should not be able to empty a room faster than people can join it.
     */
    val bansPerHour: Int = 60,
) {
    init {
        require(ttl > Duration.ZERO) { "ttl must be positive" }
        require(minCapacity > 0 && maxCapacity >= minCapacity) { "capacity bounds are inverted" }
        require(defaultCapacity in minCapacity..maxCapacity) { "defaultCapacity is outside its own bounds" }
        require(createPerHour > 0 && joinPerMinute > 0) { "limits must be positive" }
        require(maxActiveRoomsPerAccount > 0 && maxActiveMembershipsPerAccount > 0) { "bounds must be positive" }
        require(bansPerHour > 0) { "bansPerHour must be positive" }
    }

    fun capacityProblem(capacity: Int): String? =
        if (capacity in minCapacity..maxCapacity) {
            null
        } else {
            "Capacity must be between $minCapacity and $maxCapacity players."
        }
}

/**
 * Why the server ended somebody's socket, in the room's own vocabulary.
 *
 * The wire value is what the client receives in the `CLOSED` frame, so it is part of the protocol
 * (`ONLINE_API.md`, "close reasons") and changing one is a protocol change, not a rename. Three
 * values, because there are three ways to lose a seat: the host removed you, the host banned you,
 * or you left.
 */
enum class PresenceEndReason(val wire: String) {
    REMOVED("removed"),
    BANNED("banned"),
    LEFT("left"),
    REPLACED("replaced"),
}

/** A ban row, on its way into `room_bans`. */
data class RoomBanRecord(
    val roomId: UUID,
    val accountId: UUID,
    val bannedByAccountId: UUID,
    val reason: String?,
    val createdAt: Instant,
)

/**
 * What the room asks of the realtime layer, and nothing more.
 *
 * Declared here (not in `realtime`) so the dependency points the way the rest of the backend does:
 * the room service states what it needs, and `MatchHub` happens to be able to provide it. In tests
 * that do not run a socket the service gets `null` and reports nobody connected.
 *
 * Both operations are *per process*, like the hub itself: a second replica would need `ONL-15`.
 */
interface RoomPresence {
    /** True while this account holds a socket subscription to this match, in this process. */
    fun isConnected(matchId: UUID, accountId: UUID): Boolean

    /**
     * Ends every socket subscription this account holds for this match, and returns how many.
     *
     * The socket is told why (a `CLOSED` frame) before it is closed, so a kicked player's screen
     * can say "you were removed" instead of looking like a dropped connection.
     */
    fun endFor(matchId: UUID, accountId: UUID, reason: PresenceEndReason): Int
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
    const val BANNED = "ROOM_BANNED"
    const val NOT_BANNED = "ROOM_NOT_BANNED"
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

        /**
         * The player is banned from this room.
         *
         * `403` with a code, and the message carries the host's reason. It is not a `404`: a banned
         * player has already been inside the room, so pretending it does not exist would only
         * confuse the one person the answer is for. A stranger still gets `ROOM_NOT_FOUND`, which
         * is what keeps the code from being a way to probe rooms.
         */
        fun banned(reason: String? = null) = RoomFailure(
            RoomFailureCode.BANNED,
            if (reason.isNullOrBlank()) {
                "The host removed you from this room."
            } else {
                "The host removed you: $reason"
            },
            HttpStatusCode.Forbidden,
        )

        /** Lifting a ban that is not there. Idempotence would hide a typo in an account id. */
        fun notBanned() = RoomFailure(
            RoomFailureCode.NOT_BANNED,
            "That player is not banned from this room.",
            HttpStatusCode.Conflict,
        )

        /**
         * A durable block, not a window (`ONL-4`). The sentence says how long, because a player who
         * mistyped a code twice in a hurry deserves to know they are not banned.
         */
        fun throttled(retryAfterSeconds: Long) = RoomFailure(
            RoomFailureCode.RATE_LIMITED,
            "Too many wrong codes from this connection. Try again in ${maxOf(1, retryAfterSeconds / 60)} minute(s).",
            HttpStatusCode.TooManyRequests,
            retryAfterSeconds,
        )

        fun rateLimited(retryAfterSeconds: Long) = RoomFailure(
            RoomFailureCode.RATE_LIMITED,
            "Too many attempts. Try again in $retryAfterSeconds seconds.",
            HttpStatusCode.TooManyRequests,
            retryAfterSeconds,
        )
    }
}
