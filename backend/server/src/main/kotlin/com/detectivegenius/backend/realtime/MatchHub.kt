package com.detectivegenius.backend.realtime

import com.detectivegenius.backend.match.MatchEvents
import com.detectivegenius.backend.match.MatchUpdate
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
class MatchHub : MatchEvents {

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
    }

    private val lock = Any()
    private val byMatch = HashMap<UUID, LinkedHashMap<UUID, Subscription>>()

    fun subscribe(subscription: Subscription): Subscription = synchronized(lock) {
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
    }

    /** [MatchEvents] — a match moved; wake everyone who is watching it. */
    override fun published(update: MatchUpdate) {
        synchronized(lock) {
            byMatch[update.matchId]?.values?.forEach { subscription -> subscription.refreshes.trySend(Unit) }
        }
    }

    /**
     * Table talk. Everyone subscribed to this match, nobody else — no database, no audit event,
     * no log line, and gone when the process is.
     */
    fun chat(from: Subscription, message: ChatMessage) {
        synchronized(lock) {
            byMatch[from.matchId]?.values?.forEach { subscription -> subscription.chats.trySend(message) }
        }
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
        }
    }
}
