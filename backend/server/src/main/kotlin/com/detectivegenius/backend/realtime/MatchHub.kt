package com.detectivegenius.backend.realtime

import com.detectivegenius.backend.match.MatchEvents
import com.detectivegenius.backend.match.MatchUpdate
import com.detectivegenius.backend.room.PresenceEndReason
import com.detectivegenius.backend.room.RoomPresence
import kotlinx.coroutines.channels.Channel
import java.util.UUID

/**
 * Who is listening to which match, in this process.
 *
 * Deliberately dumb: a map, a lock, and two channels per subscriber. It stores no game state —
 * when a match changes, every subscriber is *nudged*, and each one then pulls its own projection
 * from the service. That is what makes "one player's view is never fanned out to another" a
 * property of the shape rather than of a filter somebody could forget.
 *
 * The refresh channel is conflated on purpose: ten intents in a hundred milliseconds must produce
 * one push carrying the last state, not ten pushes carrying states nobody will ever see.
 */
class MatchHub : MatchEvents, RoomPresence {

    /** One connection's subscription: the caller's seat, the match, and how to wake it. */
    class Subscription internal constructor(
        val connectionId: UUID,
        val matchId: UUID,
        val accountId: UUID,
        val code: String,
        val nickname: String,
    ) {
        internal val refreshes = Channel<Unit>(Channel.CONFLATED)
        internal val chats = Channel<ChatMessage>(capacity = 32)

        /**
         * Set when the *server* ends this subscription (a kick, a ban, a room closing under it).
         *
         * Not conflated and capacity 1: the reason only has to arrive once, and a second end
         * request for a subscription that is already going is not worth a second frame. The
         * receiving loop sends `CLOSED` with it and closes the session, so a removed player finds
         * out immediately instead of by reloading a screen that has gone stale.
         */
        internal val ended = Channel<PresenceEndReason>(capacity = 1)
    }

    private val lock = Any()
    private val byMatch = HashMap<UUID, LinkedHashMap<UUID, Subscription>>()

    fun subscribe(subscription: Subscription): Subscription = synchronized(lock) {
        // A reconnect wins even if a half-open old socket hasn't timed out.
        endFor(subscription.matchId, subscription.accountId, PresenceEndReason.REPLACED)
        byMatch.getOrPut(subscription.matchId) { LinkedHashMap() }[subscription.connectionId] = subscription
        subscription
    }

    /**
     * Ends a subscription. Closing its channels is what stops the connection's publisher loops:
     * a closed channel completes the `for` loop, so there is no separate "am I cancelled?" flag to
     * keep in sync with the registry.
     */
    fun unsubscribe(subscription: Subscription) {
        synchronized(lock) {
            val peers = byMatch[subscription.matchId]
            peers?.remove(subscription.connectionId)
            if (peers != null && peers.isEmpty()) byMatch.remove(subscription.matchId)
        }
        subscription.refreshes.close()
        subscription.chats.close()
        subscription.ended.close()
    }

    /** [MatchEvents] — a match moved; wake everyone who is watching it. */
    override fun connections(matchId: UUID): Map<String, String> = synchronized(lock) {
        byMatch[matchId]?.values?.associate { it.accountId.toString() to it.connectionId.toString() }.orEmpty()
    }

    override fun published(update: MatchUpdate) {
        synchronized(lock) {
            byMatch[update.matchId]?.values?.forEach { subscription -> subscription.refreshes.trySend(Unit) }
        }
    }

    /**
     * Private traffic only reaches its addressee. Letters echo to the writer — no database, no audit event,
     * no log line, and gone when the process is.
     */
    fun chat(from: Subscription, message: ChatMessage): Boolean = synchronized(lock) {
        val members = byMatch[from.matchId] ?: return false
        if (members[from.connectionId] !== from || message.playerId != from.accountId.toString()) return false
        if (message.kind == RealtimeFrames.CHAT && message.recipientId == null) {
            members.values.forEach { it.chats.trySend(message) }
            return true
        }
        if (message.kind != RealtimeFrames.LETTER && message.kind != RealtimeFrames.CALL) return false
        val target = members.values.firstOrNull { it.accountId.toString() == message.recipientId } ?: return false
        if (target === from || !target.chats.trySend(message).isSuccess) return false
        if (message.kind == RealtimeFrames.LETTER) from.chats.trySend(message)
        true
    }

    /**
     * [RoomPresence] — is this account holding a socket on this match, right now, in this process?
     *
     * Deliberately the same registry the pushes come from, so "connected" and "receives pushes"
     * can never be two different answers.
     */
    override fun isConnected(matchId: UUID, accountId: UUID): Boolean = synchronized(lock) {
        byMatch[matchId]?.values?.any { it.accountId == accountId } == true
    }

    /**
     * [RoomPresence] — end every socket this account holds on this match.
     *
     * The subscription is removed from the registry here rather than waiting for the socket's own
     * cleanup, so presence goes false the instant the host acts, not when the close handshake
     * finishes. The connection notices through [Subscription.ended] and reports why to the client.
     */
    override fun endFor(matchId: UUID, accountId: UUID, reason: PresenceEndReason): Int = synchronized(lock) {
        val peers = byMatch[matchId] ?: return 0
        val targets = peers.values.filter { it.accountId == accountId }
        targets.forEach { subscription ->
            subscription.ended.trySend(reason)
            peers.remove(subscription.connectionId)
        }
        if (peers.isEmpty()) byMatch.remove(matchId)
        targets.size
    }

    /** How many connections are watching a match. Used by `/api/v1/meta` and by tests. */
    fun subscriberCount(matchId: UUID): Int = synchronized(lock) { byMatch[matchId]?.size ?: 0 }

    /** How many subscriptions exist across all matches. */
    fun totalSubscriptions(): Int = synchronized(lock) { byMatch.values.sumOf { it.size } }

    /** Test seam: drop everyone (a closed test server should not leak into the next one). */
    fun clear() {
        val everyone = synchronized(lock) {
            val all = byMatch.values.flatMap { it.values }
            byMatch.clear()
            all
        }
        everyone.forEach { subscription ->
            subscription.refreshes.close()
            subscription.chats.close()
            subscription.ended.close()
        }
    }
}
