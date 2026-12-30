package com.detectivegenius.backend.realtime

import com.detectivegenius.backend.match.IntentRequest
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import java.time.Duration

/**
 * The socket's frames, in one shape.
 *
 * A single request type and a single response type, with nullable fields, rather than a sealed
 * hierarchy: the JSON is parsed strictly (`ignoreUnknownKeys = false`), so an unknown field is an
 * error a client sees immediately instead of a key that silently does nothing. The alternative —
 * twenty small classes — buys type safety on the server for a protocol whose whole content is
 * "here is an intent" and "here is your view".
 *
 * Nothing here carries a secret: `STATE.view` is the caller's own `WireEncoding` projection, and
 * the frames themselves are never logged.
 */
@Serializable
data class ClientFrame(
    val type: String,
    val accessToken: String? = null,
    val code: String? = null,
    /** The same body the HTTP intent route accepts, reused so the two cannot drift. */
    val intent: IntentRequest? = null,
    val text: String? = null,
    val recipientId: String? = null,
    val hand: String? = null,
)

@Serializable
data class ServerFrame(
    val type: String,
    val code: String? = null,
    val message: String? = null,
    val matchId: String? = null,
    val accountId: String? = null,
    val stateVersion: Long? = null,
    val outcome: String? = null,
    val finished: Boolean? = null,
    val view: JsonObject? = null,
    val playerId: String? = null,
    val nickname: String? = null,
    val text: String? = null,
    val recipientId: String? = null,
    val hand: String? = null,
    val at: Long? = null,
    val reason: String? = null,
    val protocolVersion: Int? = null,
)

object RealtimeFrames {
    // client -> server
    const val AUTH = "AUTH"
    const val SUBSCRIBE = "SUBSCRIBE"
    const val INTENT = "INTENT"
    const val CHAT = "CHAT"
    const val LETTER = "LETTER"
    const val CALL = "CALL"
    const val PING = "PING"

    // server -> client
    const val AUTHENTICATED = "AUTHENTICATED"
    const val SUBSCRIBED = "SUBSCRIBED"
    const val STATE = "STATE"
    const val PONG = "PONG"
    const val ERROR = "ERROR"
    const val CLOSED = "CLOSED"

    // error codes, deliberately the same vocabulary as HTTP where they overlap
    const val AUTH_REQUIRED = "AUTH_REQUIRED"
    const val AUTH_FAILED = "AUTH_FAILED"
    const val BAD_FRAME = "BAD_FRAME"
    const val UNKNOWN_FRAME = "UNKNOWN_FRAME"
    const val UNSUPPORTED_FRAME = "UNSUPPORTED_FRAME"
    const val ALREADY_SUBSCRIBED = "ALREADY_SUBSCRIBED"
    const val NOT_SUBSCRIBED = "NOT_SUBSCRIBED"
    const val INVALID_CHAT = "INVALID_CHAT"
    const val RATE_LIMITED = "RATE_LIMITED"
    const val FRAME_TOO_LARGE = "FRAME_TOO_LARGE"

    // close reasons a client can branch on
    const val REASON_AUTH_REQUIRED = "auth_required"
    const val REASON_AUTH_FAILED = "auth_failed"
    const val REASON_RATE_LIMITED = "rate_limited"
    const val REASON_MATCH_OVER = "match_over"
    const val REASON_SUBSCRIPTION_ENDED = "subscription_ended"

    /**
     * The three reasons that come from the room, not from the match (Phase 8).
     *
     * They are the wire values of [com.detectivegenius.backend.room.PresenceEndReason], and they
     * are terminal: a client must not retry on any of them, because retrying is exactly what the
     * host said no to. Named here so the protocol document and the room package cannot drift into
     * two spellings of the same refusal.
     */
    const val REASON_REMOVED = "removed"
    const val REASON_BANNED = "banned"
    const val REASON_LEFT = "left"
}

/**
 * How long a handsake-less close may take.
 *
 * After [RealtimeFrames.REASON_AUTH_REQUIRED]-style refusals the server has already sent its close
 * frame; it waits this long for the peer's echo so the frame is actually flushed before the session
 * ends. A peer that never echoes costs at most this much.
 */
const val CLOSE_ECHO_TIMEOUT_MS: Long = 1_000

/**
 * One chat line, as the hub carries it.
 *
 * Not persisted anywhere and not part of the snapshot: the engine has no chat log, so a restart
 * loses chat, and this phase says so rather than pretending. Public chat reaches every seat in the
 * match — and it is never written to a database, a log line or an audit event.
 */
data class ChatMessage(
    val playerId: String,
    val nickname: String,
    val text: String,
    val at: Long,
    val recipientId: String? = null,
    val kind: String = RealtimeFrames.CHAT,
    val hand: String? = null,
)

/**
 * The socket's policy, in one place.
 *
 * Every number here is a limit on what one connection may cost the server: how long it may stay
 * anonymous, how big a frame may be, how many frames and chat lines it may send per window, and how
 * long a chat line may be. `clockInterval = null` disables the round clock, which is what every test
 * wants and what a process without a database keeps.
 */
data class RealtimeSettings(
    val authTimeout: Duration = Duration.ofSeconds(5),
    val maxFrameBytes: Long = 64L * 1024,
    val maxFrameChars: Int = 64 * 1024,
    val messagesPerWindow: Int = 120,
    val messageWindow: Duration = Duration.ofSeconds(10),
    val chatsPerWindow: Int = 10,
    val chatWindow: Duration = Duration.ofSeconds(10),
    val chatMaxChars: Int = 200,
    val pingPeriod: Duration = Duration.ofSeconds(15),
    val timeout: Duration = Duration.ofSeconds(40),
    val clockInterval: Duration? = null,
)
