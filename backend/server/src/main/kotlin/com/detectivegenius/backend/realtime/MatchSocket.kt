package com.detectivegenius.backend.realtime

import com.detectivegenius.backend.ApiFailure
import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthenticatedSession
import com.detectivegenius.backend.auth.RateLimiter
import com.detectivegenius.backend.match.JsonMapWriter
import com.detectivegenius.backend.match.MatchService
import com.detectivegenius.backend.match.MatchView
import com.detectivegenius.backend.match.toIntent
import com.detectivegenius.core.protocol.CURRENT_PROTOCOL_VERSION
import io.ktor.server.application.ApplicationCall
import io.ktor.server.plugins.callid.callId
import io.ktor.server.routing.Route
import io.ktor.server.websocket.DefaultWebSocketServerSession
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.CloseReason
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import java.time.Clock
import java.util.UUID

/**
 * The socket: the same intents and the same projections as HTTP, pushed instead of polled.
 *
 * Three rules shape it:
 *
 * 1. **Identity comes from a token, and the token never goes in the URL.** A browser's WebSocket
 *    API cannot set an `Authorization` header, and a token in a query string lands in every access
 *    log on the way — so the connection opens anonymous and must send `AUTH` within
 *    `settings.authTimeout`. Fail to, and it is closed with `auth_required`.
 * 2. **A subscriber is a seat, not a spectator.** `SUBSCRIBE` runs the same membership check the
 *    HTTP read does, and every push re-checks it: a player who is removed stops receiving rather
 *    than fading out. Each connection receives *its own* projection, never a shared one.
 * 3. **Every frame is bounded.** A frame has a size, a rate, and (for chat) a length; a connection
 *    that exceeds one is told why and closed. Nothing here writes a frame to a log.
 */
class MatchSocket(
    private val auth: AuthService,
    private val matches: MatchService,
    private val hub: MatchHub,
    private val limiter: RateLimiter,
    val settings: RealtimeSettings,
    private val clock: Clock = Clock.systemUTC(),
    private val json: Json = Json {
        encodeDefaults = true
        explicitNulls = false
        ignoreUnknownKeys = false
    },
) {

    suspend fun handle(session: DefaultWebSocketServerSession, call: ApplicationCall) = coroutineScope {
        val sendMutex = Mutex()

        suspend fun send(frame: ServerFrame) {
            val text = json.encodeToString(ServerFrame.serializer(), frame)
            // A send on a socket the peer already closed is not an error worth propagating: the
            // read loop discovers the close on its own, one line later.
            sendMutex.withLock { runCatching { session.send(Frame.Text(text)) } }
        }

        suspend fun fail(code: String, message: String, matchId: UUID? = null) {
            send(ServerFrame(type = RealtimeFrames.ERROR, code = code, message = message, matchId = matchId?.toString()))
        }

        /**
         * Tell the client why, then close.
         *
         * The reason travels in an application frame, because a WebSocket close code is the part a
         * transport is allowed to lose: it is best-effort by specification, and a proxy or a
         * hard-ended session may drop it. A `CLOSED` frame is written into the same ordered stream
         * as every other frame, so "why did you close me?" has an answer a client can read — and
         * the close code still carries the reason wherever the transport does deliver it.
         */
        suspend fun closeWithReason(code: CloseReason.Codes, reason: String) {
            send(ServerFrame(type = RealtimeFrames.CLOSED, reason = reason))
            runCatching { session.close(CloseReason(code, reason)) }
            // Stay alive briefly so the frame above and the close are both flushed before this
            // coroutine ends; returning instantly is what turns a stated reason into a bare close.
            withTimeoutOrNull(CLOSE_ECHO_TIMEOUT_MS) {
                while (true) {
                    val echo = session.incoming.receiveCatching().getOrNull() ?: break
                    if (echo is Frame.Close) break
                }
            }
        }

        // --- handshake ---------------------------------------------------------
        // Milliseconds, because the deadline is a real timer: an anonymous connection must not
        // outlive `authTimeout`, whatever the frame rate is.
        val first = withTimeoutOrNull(settings.authTimeout.toMillis()) {
            session.incoming.receiveCatching().getOrNull()
        }
        val authFrame = first?.let { frame ->
            (frame as? Frame.Text)?.let { text -> decode(text.readText()) }
        }?.takeIf { frame ->
            frame.type.equals(RealtimeFrames.AUTH, ignoreCase = true) && !frame.accessToken.isNullOrBlank()
        }

        if (authFrame == null) {
            fail(RealtimeFrames.AUTH_REQUIRED, "Send AUTH with an access token within ${settings.authTimeout.seconds}s.")
            closeWithReason(CloseReason.Codes.VIOLATED_POLICY, RealtimeFrames.REASON_AUTH_REQUIRED)
            return@coroutineScope
        }

        val caller = try {
            auth.authenticate(authFrame.accessToken!!)
        } catch (failure: Exception) {
            val refusal = failure as? ApiFailure
            fail(refusal?.code ?: RealtimeFrames.AUTH_FAILED, refusal?.message ?: "That session is no longer valid.")
            closeWithReason(CloseReason.Codes.VIOLATED_POLICY, RealtimeFrames.REASON_AUTH_FAILED)
            return@coroutineScope
        }

        send(
            ServerFrame(
                type = RealtimeFrames.AUTHENTICATED,
                accountId = caller.account.id.toString(),
                protocolVersion = CURRENT_PROTOCOL_VERSION,
            ),
        )

        var subscription: MatchHub.Subscription? = null
        val publishers = mutableListOf<Job>()

        /** Fetch this subscriber's own projection and push it; close if the case is over. */
        suspend fun publish(sub: MatchHub.Subscription) {
            val view = try {
                matches.projectionFor(sub.matchId, sub.accountId)
            } catch (failure: Exception) {
                val refusal = failure as? ApiFailure ?: throw failure
                hub.unsubscribe(sub)
                fail(refusal.code, refusal.message, sub.matchId)
                send(ServerFrame(type = RealtimeFrames.CLOSED, matchId = sub.matchId.toString(), reason = RealtimeFrames.REASON_SUBSCRIPTION_ENDED))
                return
            }
            send(stateFrame(view))
            if (view.finished) {
                hub.unsubscribe(sub)
                send(ServerFrame(type = RealtimeFrames.CLOSED, matchId = sub.matchId.toString(), reason = RealtimeFrames.REASON_MATCH_OVER))
            }
        }

        try {
            while (true) {
                val frame = session.incoming.receiveCatching().getOrNull() ?: break
                if (frame is Frame.Close) break
                if (frame !is Frame.Text) {
                    fail(RealtimeFrames.UNSUPPORTED_FRAME, "Only text frames carry this protocol.")
                    continue
                }

                val text = frame.readText()
                if (text.length > settings.maxFrameChars) {
                    fail(RealtimeFrames.FRAME_TOO_LARGE, "A frame must be at most ${settings.maxFrameChars} characters.")
                    closeWithReason(CloseReason.Codes.TOO_BIG, RealtimeFrames.FRAME_TOO_LARGE)
                    break
                }

                val budget = limiter.check(
                    bucket = "ws.frame",
                    key = caller.account.id.toString(),
                    limit = settings.messagesPerWindow,
                    window = settings.messageWindow,
                )
                if (!budget.allowed) {
                    fail(RealtimeFrames.RATE_LIMITED, "Slow down; retry in ${budget.retryAfterSeconds}s.")
                    closeWithReason(CloseReason.Codes.TRY_AGAIN_LATER, RealtimeFrames.REASON_RATE_LIMITED)
                    break
                }

                val clientFrame = decode(text)
                if (clientFrame == null) {
                    fail(RealtimeFrames.BAD_FRAME, "A frame is a JSON object with a 'type' and no unknown fields.")
                    continue
                }

                when (clientFrame.type.uppercase()) {
                    RealtimeFrames.PING -> send(ServerFrame(type = RealtimeFrames.PONG))

                    RealtimeFrames.SUBSCRIBE -> {
                        if (subscription != null) {
                            fail(RealtimeFrames.ALREADY_SUBSCRIBED, "One match per connection; close and reconnect to switch.")
                            continue
                        }
                        val code = clientFrame.code
                        if (code.isNullOrBlank()) {
                            fail(RealtimeFrames.BAD_FRAME, "SUBSCRIBE needs a room 'code'.")
                            continue
                        }
                        // The same membership check the HTTP read does, and the same 404 for a
                        // stranger — the socket must not be a way around the room's door.
                        val view = try {
                            matches.projection(caller, code)
                        } catch (failure: Exception) {
                            val refusal = failure as? ApiFailure ?: throw failure
                            fail(refusal.code, refusal.message)
                            continue
                        }

                        val sub = hub.subscribe(
                            MatchHub.Subscription(
                                connectionId = UUID.randomUUID(),
                                matchId = view.matchId,
                                accountId = caller.account.id,
                                code = code,
                                nickname = nicknameOf(view.body, caller.account.id),
                            ),
                        )
                        subscription = sub
                        send(
                            ServerFrame(
                                type = RealtimeFrames.SUBSCRIBED,
                                matchId = view.matchId.toString(),
                                stateVersion = view.stateVersion,
                                protocolVersion = CURRENT_PROTOCOL_VERSION,
                            ),
                        )
                        send(stateFrame(view))

                        publishers += launch { for (signal in sub.refreshes) publish(sub) }
                        // The server ended this seat (a kick, a ban): say why, then close. The
                        // session's own loop ends when the frame pipeline does, so nothing else
                        // has to be cancelled by hand.
                        publishers += launch {
                            for (reason in sub.ended) {
                                send(
                                    ServerFrame(
                                        type = RealtimeFrames.CLOSED,
                                        matchId = sub.matchId.toString(),
                                        reason = reason.wire,
                                    ),
                                )
                                closeWithReason(CloseReason.Codes.NORMAL, reason.wire)
                            }
                        }
                        publishers += launch {
                            for (message in sub.chats) {
                                send(
                                    ServerFrame(
                                        type = message.kind,
                                        recipientId = message.recipientId,
                                        hand = message.hand,
                                        matchId = sub.matchId.toString(),
                                        playerId = message.playerId,
                                        nickname = message.nickname,
                                        text = message.text,
                                        at = message.at,
                                    ),
                                )
                            }
                        }
                    }

                    RealtimeFrames.INTENT -> {
                        val sub = subscription
                        if (sub == null) {
                            fail(RealtimeFrames.NOT_SUBSCRIBED, "SUBSCRIBE to a match before sending intents.")
                            continue
                        }
                        val body = clientFrame.intent
                        if (body == null) {
                            fail(RealtimeFrames.BAD_FRAME, "INTENT needs an 'intent' object.")
                            continue
                        }
                        // The same service path as HTTP, including the engine's refusal. The
                        // caller also receives the hub's publish for the same version; both carry
                        // the same `stateVersion`, so a client that keys on the version is idempotent.
                        val view = try {
                            matches.intent(caller, sub.code, body.toIntent(), call.callId)
                        } catch (failure: Exception) {
                            val refusal = failure as? ApiFailure ?: throw failure
                            fail(refusal.code, refusal.message, sub.matchId)
                            continue
                        }
                        send(stateFrame(view))
                    }

                    RealtimeFrames.CHAT, RealtimeFrames.LETTER, RealtimeFrames.CALL -> {
                        val sub = subscription
                        if (sub == null) {
                            fail(RealtimeFrames.NOT_SUBSCRIBED, "SUBSCRIBE to a match before chatting.")
                            continue
                        }
                        val kind = clientFrame.type.uppercase()
                        val recipient = clientFrame.recipientId
                        if ((kind == RealtimeFrames.CHAT) != (recipient == null) || recipient?.isBlank() == true) {
                            fail(RealtimeFrames.INVALID_CHAT, "Invalid destination.")
                            continue
                        }
                        val text = clientFrame.text?.trim().orEmpty()
                        if (text.isEmpty()) {
                            fail(RealtimeFrames.INVALID_CHAT, "A chat line needs 'text'.")
                            continue
                        }
                        val limit = if (kind == RealtimeFrames.CALL) 16384 else settings.chatMaxChars
                        if (text.length > limit) {
                            fail(RealtimeFrames.INVALID_CHAT, "A chat line must be at most $limit characters.")
                            continue
                        }
                        val chatBudget = limiter.check(
                            bucket = "ws.chat",
                            key = caller.account.id.toString(),
                            limit = settings.chatsPerWindow,
                            window = settings.chatWindow,
                        )
                        if (!chatBudget.allowed) {
                            fail(RealtimeFrames.RATE_LIMITED, "Slow down; retry in ${chatBudget.retryAfterSeconds}s.")
                            continue
                        }
                        val delivered = hub.chat(
                            sub,
                            ChatMessage(
                                playerId = caller.account.id.toString(),
                                nickname = sub.nickname,
                                recipientId = recipient,
                                hand = com.detectivegenius.backend.match.allowedHand(clientFrame.hand),
                                kind = kind,
                                text = text,
                                at = clock.millis(),
                            ),
                        )
                        if (!delivered) fail(RealtimeFrames.INVALID_CHAT, "Recipient unavailable.")
                    }

                    RealtimeFrames.AUTH -> fail(RealtimeFrames.UNKNOWN_FRAME, "This connection is already authenticated.")

                    else -> fail(
                        RealtimeFrames.UNKNOWN_FRAME,
                        "Unknown frame '${clientFrame.type}'. Known: AUTH, SUBSCRIBE, INTENT, CHAT, LETTER, CALL, PING.",
                    )
                }
            }
        } finally {
            publishers.forEach { it.cancel() }
            subscription?.let { hub.unsubscribe(it) }
        }
    }

    private fun decode(text: String): ClientFrame? =
        runCatching { json.decodeFromString(ClientFrame.serializer(), text) }.getOrNull()

    private fun stateFrame(view: MatchView): ServerFrame = ServerFrame(
        type = RealtimeFrames.STATE,
        matchId = view.matchId.toString(),
        stateVersion = view.stateVersion,
        outcome = view.outcome,
        finished = view.finished,
        view = JsonMapWriter.write(view.body) as JsonObject,
    )

    /**
     * The caller's own nickname, from the engine's own view.
     *
     * A chat line needs a name to render, and the projection already carries one:
     * taking it from the view avoids a second query and guarantees the name a player sees in chat
     * is the name the engine seated them under.
     */
    private fun nicknameOf(body: Map<String, Any?>, accountId: UUID): String {
        val players = body["players"] as? List<*> ?: return ""
        return players.asSequence()
            .mapNotNull { it as? Map<*, *> }
            .firstOrNull { it["id"] == accountId.toString() }
            ?.get("nickname") as? String ?: ""
    }
}

/** What the socket route needs, and nothing else. */
data class RealtimeSurface(
    val socket: MatchSocket,
    val roundClock: RoundClock,
)

fun Route.realtimeRoutes(surface: RealtimeSurface) {
    webSocket("/api/v1/ws") {
        surface.socket.handle(this, call)
    }
}
