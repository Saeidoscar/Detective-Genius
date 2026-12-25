package com.detectivegenius.backend.auth

import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * The limiter's arithmetic, without a socket or a database.
 *
 * This exists because a rate limit is a number a document quotes ("10 an hour per client") and a
 * number the code produces, and the two were only ever checked through the HTTP layer — where a
 * count can be off by one for reasons that have nothing to do with the limiter (a warm connection, a
 * probe, a retry). Off by one here is the difference between "10 guests an hour" and "11", so the
 * boundary is pinned here and quoted from here.
 */
class RateLimiterTest {

    /** A clock that only moves when a test moves it, so a one-hour window is testable in a millisecond. */
    private class MutableClock(var now: Instant) : Clock() {
        override fun instant(): Instant = now
        override fun getZone(): ZoneId = ZoneOffset.UTC
        override fun withZone(zone: ZoneId): Clock = this
    }

    private val hour = Duration.ofHours(1)
    private val start = Instant.parse("2026-12-25T10:00:00Z")

    private fun limiter(clock: MutableClock = MutableClock(start)) = RateLimiter(clock) to clock

    @Test
    fun `a bucket allows exactly its limit and refuses the next request`() {
        val (rateLimiter, _) = limiter()

        repeat(10) { attempt ->
            assertTrue(
                rateLimiter.check("auth.guest", "203.0.113.7", 10, hour).allowed,
                "request ${attempt + 1} of 10 is within the limit",
            )
        }

        val refused = rateLimiter.check("auth.guest", "203.0.113.7", 10, hour)

        assertFalse(refused.allowed, "the eleventh request is the one that is refused")
        // The whole remaining window, rounded up: a `Retry-After: 0` invites an immediate retry.
        assertEquals(3_600L, refused.retryAfterSeconds)
    }

    @Test
    fun `a different key is a different bucket`() {
        val (rateLimiter, _) = limiter()

        repeat(10) { rateLimiter.check("auth.guest", "203.0.113.7", 10, hour) }

        // This is the property ONL-6 is about: one client spending its budget must not refuse
        // another. If this ever fails, every player behind one proxy shares a bucket.
        assertTrue(rateLimiter.check("auth.guest", "203.0.113.8", 10, hour).allowed)
    }

    @Test
    fun `a different bucket for the same key is a different budget`() {
        val (rateLimiter, _) = limiter()

        repeat(10) { rateLimiter.check("auth.guest", "203.0.113.7", 10, hour) }

        // Guest creation and refresh are separate budgets: signing in must not consume attempts on
        // a session that already exists.
        assertTrue(rateLimiter.check("auth.refresh", "203.0.113.7", 60, hour).allowed)
    }

    @Test
    fun `a new window starts when the old one has passed, and not before`() {
        val (rateLimiter, clock) = limiter()

        repeat(10) { rateLimiter.check("auth.guest", "203.0.113.7", 10, hour) }
        assertFalse(rateLimiter.check("auth.guest", "203.0.113.7", 10, hour).allowed)

        // One second short of the window: still refused, and the retry hint is what is left.
        clock.now = start.plus(hour).minusSeconds(1)
        val almost = rateLimiter.check("auth.guest", "203.0.113.7", 10, hour)
        assertFalse(almost.allowed)
        assertEquals(1L, almost.retryAfterSeconds)

        // At the boundary the window is over: the budget is whole again.
        clock.now = start.plus(hour)
        assertTrue(rateLimiter.check("auth.guest", "203.0.113.7", 10, hour).allowed)
    }

    @Test
    fun `a limit of one means one, which is the boundary a fix would break first`() {
        val (rateLimiter, _) = limiter()

        assertTrue(rateLimiter.check("test", "k", 1, hour).allowed)
        assertFalse(rateLimiter.check("test", "k", 1, hour).allowed)
    }
}
