package com.detectivegenius.backend.match

import com.detectivegenius.core.model.GameRound
import com.detectivegenius.core.model.RoundState
import java.time.Duration
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertSame
import kotlin.test.assertTrue

/**
 * What a restart does to a round's clock.
 *
 * The scenario is `ONL-10`: a match is at version 9 with nine minutes of a fifteen-minute round
 * played, the machine is off for an hour, and the process starts again. Its snapshot is intact and
 * its round is, by the numbers in it, over. Before this, the first tick resolved that round and
 * eliminated detectives who had done nothing wrong — a power cut playing the Joker.
 */
class ResumeClockTest {

    private val now = 1_000_000_000_000L

    private fun round(
        startedAt: Long,
        deadline: Long,
        duration: Long = Duration.ofMinutes(15).toMillis(),
        resolved: Boolean = false,
    ) = RoundState(
        currentRound = GameRound.ROUND_2,
        originalPlayerCount = 4,
        durationMinutes = 15,
        durationMillis = duration,
        startedAtEpochMillis = startedAt,
        deadlineEpochMillis = deadline,
        isResolved = resolved,
    )

    @Test
    fun `a round whose clock ran out while the process was down is given a grace window`() {
        val expired = round(startedAt = now - Duration.ofHours(1).toMillis(), deadline = now - 3_000_000)

        val rebased = ResumeClock.rebaseIfExpired(expired, now, Duration.ofMinutes(2))

        // It keeps its round and its duration: this is not a new round, only a clock that was not
        // running for a while.
        assertEquals(GameRound.ROUND_2, rebased.currentRound)
        assertEquals(expired.durationMillis, rebased.durationMillis)
        assertEquals(now + Duration.ofMinutes(2).toMillis(), rebased.deadlineEpochMillis)
        // The engine measures elapsed time from `startedAt` as well as comparing the deadline, so a
        // rebase that moved only the deadline would still read as "the round's time has elapsed".
        assertEquals(
            expired.durationMillis - Duration.ofMinutes(2).toMillis(),
            now - rebased.startedAtEpochMillis,
        )
    }

    @Test
    fun `a round with time left is not lengthened by a restart`() {
        val live = round(startedAt = now - Duration.ofMinutes(9).toMillis(), deadline = now + Duration.ofMinutes(6).toMillis())

        // Identity, not equality: an ordinary restart costs the round the time it was down.
        assertSame(live, ResumeClock.rebaseIfExpired(live, now, Duration.ofMinutes(2)))
    }

    @Test
    fun `a round that has already been resolved is left alone, whatever its deadline says`() {
        val resolved = round(startedAt = now - Duration.ofMinutes(30).toMillis(), deadline = now - 1, resolved = true)

        assertSame(resolved, ResumeClock.rebaseIfExpired(resolved, now, Duration.ofMinutes(2)))
    }

    @Test
    fun `a round with no clock is not given one`() {
        // The lobby's state: no round has started, so `deadline` is zero. Rebasing it would invent
        // a round, and the engine's own `isRoundTimedOut` would then agree.
        val lobby = RoundState()

        assertSame(lobby, ResumeClock.rebaseIfExpired(lobby, now, Duration.ofMinutes(2)))
    }

    @Test
    fun `a zero grace means the old behaviour, and changes nothing`() {
        val expired = round(startedAt = now - Duration.ofHours(1).toMillis(), deadline = now - 3_000_000)

        // What `RoundClockTest` asks for when it wants to see the clock resolve a restored round.
        assertSame(expired, ResumeClock.rebaseIfExpired(expired, now, Duration.ZERO))
    }

    @Test
    fun `the grace is shorter than the round it forgives`() {
        // A grace longer than the round would hand back more time than the round ever had, which is
        // not forgiveness but a new round in disguise.
        assertTrue(ResumeClock.GRACE < Duration.ofMinutes(5))
    }
}
