package com.detectivegenius.backend.room

import java.time.Duration
import java.time.Instant
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The arithmetic of `ONL-4`, with no database in it.
 *
 * A window of ten minutes and a block of five are not testable by waiting, so the policy is a pure
 * function of (record, now, miss) and these tests state the four things it promises: a miss count
 * that does not block yet, a block at the threshold, escalation that survives the block, and a
 * success that forgets everything.
 */
class JoinBackoffTest {

    private val now = Instant.parse("2026-12-17T12:00:00Z")
    private val backoff = JoinBackoff()

    /** [count] misses in a row, all "at the same moment", returning the last verdict. */
    private fun misses(count: Int, at: Instant = now): JoinBackoff.Verdict {
        var record: JoinThrottle.Record? = null
        var verdict = backoff.verdict(null, at, miss = true)
        record = verdict.record
        repeat(count - 1) {
            verdict = backoff.verdict(record, at, miss = true)
            record = verdict.record
        }
        return verdict
    }

    @Test
    fun `the first misses are recorded but do not refuse anyone`() {
        val first = backoff.verdict(null, now, miss = true)
        assertFalse(first.blocked)
        assertEquals(1, first.record?.failures)
        assertEquals(0, first.record?.blocks)

        // One below the threshold: still no block. A player who mistypes twice in a hurry is not an
        // attacker, and the count is what separates them.
        val almost = misses(backoff.missesBeforeBlock - 1)
        assertFalse(almost.blocked)
        assertEquals(backoff.missesBeforeBlock - 1, almost.record?.failures)
        assertNull(almost.record?.blockedUntil)
    }

    @Test
    fun `the threshold blocks for the base duration, and the count goes back to zero`() {
        val atThreshold = misses(backoff.missesBeforeBlock)

        assertTrue(atThreshold.blocked)
        assertEquals(backoff.baseBlock.seconds, atThreshold.blockedSeconds)
        // The record is not "20 misses": it is a block level plus a fresh window, so the escalation
        // is about how often this address comes back, not how long it has been at it.
        assertEquals(0, atThreshold.record?.failures)
        assertEquals(1, atThreshold.record?.blocks)
        assertEquals(now.plus(backoff.baseBlock), atThreshold.record?.blockedUntil)
    }

    @Test
    fun `inside a block every attempt is refused, and nothing extends the block`() {
        val blocked = misses(backoff.missesBeforeBlock)
        val record = blocked.record

        // A flood during a block must not be able to pin an address out of the game by guessing at
        // it, so the answer is the same every time and the record does not move.
        repeat(5) {
            val during = backoff.verdict(record, now.plusSeconds(30), miss = true)
            assertTrue(during.blocked)
            assertEquals(record, during.record, "the record is untouched while the block runs")
            assertEquals(backoff.baseBlock.seconds - 30, during.blockedSeconds)
        }
        // Also true for a read that is not a miss: a blocked caller cannot even look.
        assertTrue(backoff.verdict(record, now.plusSeconds(1), miss = false).blocked)
    }

    @Test
    fun `the block escalates, and the level survives the window`() {
        val first = misses(backoff.missesBeforeBlock)
        val afterFirstBlock = now.plus(backoff.baseBlock).plusSeconds(1)

        // One miss after the block is over: a fresh count, but the escalation level is remembered.
        val reopened = backoff.verdict(first.record, afterFirstBlock, miss = true)
        assertFalse(reopened.blocked)
        assertEquals(1, reopened.record?.failures)
        assertEquals(1, reopened.record?.blocks)

        var record = reopened.record
        var verdict = reopened
        repeat(backoff.missesBeforeBlock - 1) {
            verdict = backoff.verdict(record, afterFirstBlock, miss = true)
            record = verdict.record
        }
        assertTrue(verdict.blocked, "the threshold blocks again")
        assertEquals(backoff.baseBlock.multipliedBy(2).seconds, verdict.blockedSeconds, "…for twice as long")
        assertEquals(2, verdict.record?.blocks)
    }

    @Test
    fun `the escalation is capped, so a client that keeps coming back cannot be punished forever`() {
        assertEquals(backoff.baseBlock, backoff.escalate(1))
        assertEquals(backoff.baseBlock.multipliedBy(2), backoff.escalate(2))
        assertEquals(backoff.maxBlock, backoff.escalate(10))
        assertEquals(backoff.maxBlock, backoff.escalate(1_000))
    }

    @Test
    fun `a window that expires forgets the count`() {
        val first = backoff.verdict(null, now, miss = true)
        val later = now.plus(backoff.window).plusSeconds(1)

        val afterWindow = backoff.verdict(first.record, later, miss = true)

        assertEquals(1, afterWindow.record?.failures, "a new window starts the count again")
        assertEquals(later, afterWindow.record?.windowStartedAt)
        assertFalse(afterWindow.blocked)
    }

    @Test
    fun `a success forgets everything`() {
        val almost = misses(backoff.missesBeforeBlock - 1)

        val success = backoff.verdict(almost.record, now, miss = false)

        assertNull(success.record, "the record is a punishment, not a mark")
        assertFalse(success.blocked)
    }

    @Test
    fun `the numbers are the ones the issue argued for`() {
        // The policy is a claim about cost, so the claim is pinned: twenty misses per ten minutes,
        // five minutes to think about it, an hour as the ceiling, and a week before a stale record
        // is forgotten.
        assertEquals(Duration.ofMinutes(10), backoff.window)
        assertEquals(20, backoff.missesBeforeBlock)
        assertEquals(Duration.ofMinutes(5), backoff.baseBlock)
        assertEquals(Duration.ofMinutes(60), backoff.maxBlock)
        assertEquals(Duration.ofDays(7), backoff.forgetAfter)
    }
}
