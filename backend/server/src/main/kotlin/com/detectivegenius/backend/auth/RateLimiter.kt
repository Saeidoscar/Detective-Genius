package com.detectivegenius.backend.auth

import java.time.Clock
import java.time.Duration
import java.time.Instant

/** What a rate-limit check decided, and for how long a refusal lasts. */
data class RateDecision(val allowed: Boolean, val retryAfterSeconds: Long = 0)

/**
 * Fixed-window rate limiting, in process.
 *
 * Deliberately small: one instance, one map, one lock. The plan's limits are about
 * abuse (guest creation, refresh, profile writes), not about precise quota
 * accounting, and a sliding-log implementation would add memory and a dependency
 * for a property this backend does not need yet. When there is more than one
 * instance this has to move to the database or a shared cache — the class is
 * injectable precisely so that swap stays local.
 *
 * A fixed window can let through up to `2 * limit` requests across a boundary. That
 * is documented rather than hidden: it is acceptable for abuse control, and a
 * stricter guarantee needs shared state, not a cleverer local algorithm.
 */
class RateLimiter(private val clock: Clock = Clock.systemUTC()) {

    private class Window(val startedAt: Instant, var used: Int)

    private val windows = HashMap<String, Window>()
    private val lock = Any()

    /** Hard cap on tracked keys, so a flood of distinct IPs cannot grow the map without end. */
    private val maxKeys = 20_000

    fun check(bucket: String, key: String, limit: Int, window: Duration): RateDecision = synchronized(lock) {
        val now = clock.instant()
        pruneIfLarge(now)

        val id = "$bucket|$key"
        val current = windows[id]
        if (current == null || !now.isBefore(current.startedAt.plus(window))) {
            windows[id] = Window(now, 1)
            return RateDecision(allowed = true)
        }
        if (current.used >= limit) {
            val remaining = Duration.between(now, current.startedAt.plus(window))
            // Round up: a `Retry-After: 0` invites a client to retry immediately.
            val seconds = (remaining.toMillis() + 999) / 1_000
            return RateDecision(allowed = false, retryAfterSeconds = maxOf(1, seconds))
        }
        current.used += 1
        return RateDecision(allowed = true)
    }

    /** Test seam: forget every window. */
    fun reset() = synchronized(lock) { windows.clear() }

    /**
     * Drop windows that can no longer refuse anything. Without this the map is a
     * memory leak shaped like a defence.
     */
    private fun pruneIfLarge(now: Instant) {
        if (windows.size < maxKeys) return
        windows.entries.removeAll { entry -> now.isAfter(entry.value.startedAt.plus(Duration.ofHours(2))) }
        if (windows.size >= maxKeys) windows.clear()
    }
}
