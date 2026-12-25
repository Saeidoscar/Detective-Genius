package com.detectivegenius.backend.match

import com.detectivegenius.core.model.RoundState
import java.time.Duration

/**
 * What a restart costs a round: the downtime, not the game.
 *
 * A round's clock is two absolute numbers in the snapshot — when the round started and when it
 * must end — and the engine, on a restored round, measures the elapsed time from the first. That is
 * the right model while the process is alive and the wrong one for an outage: a fifteen-minute
 * round that was nine minutes in when the machine rebooted comes back with six minutes on it, and
 * one that was nine minutes in when the machine was off for an hour comes back **already expired**
 * (`ONL-10`). Every detective at the table is then eliminated by a power cut.
 *
 * So a round whose deadline has already passed at the moment it is restored is rebased: it keeps
 * its duration and its round, but it is given [GRACE] from now. Two things follow, and both are
 * deliberate:
 *
 * - Nobody is eliminated by the outage. The table resumes with a short, honest window instead of
 *   a verdict decided by the clock the server was not running.
 * - Nothing is silently lengthened. A round that still has time left is returned untouched, so an
 *   ordinary restart (a deploy, a crash on a quiet table) costs the round exactly the time it was
 *   down — which is what a clock means.
 *
 * The rebase is applied by [MatchService] when a snapshot is restored, not by the engine: the
 * engine's clock is about the game, and "the server was off" is not a game rule.
 */
object ResumeClock {

    /**
     * How long a round gets back when it is restored already expired.
     *
     * Two minutes is enough for a table to see the board again and act, and short enough that a
     * restart cannot be used to farm extra thinking time: the window is granted once per restore,
     * and only to a round that had none.
     */
    val GRACE: Duration = Duration.ofMinutes(2)

    /**
     * [round] with a fresh [grace] window when its deadline has already passed, otherwise [round]
     * itself.
     *
     * A round with no clock ([RoundState.deadlineEpochMillis] of zero, as the lobby has) and a
     * round that has already been resolved are both returned unchanged — there is nothing to
     * forgive in the first case and nothing left to play in the second.
     */
    fun rebaseIfExpired(round: RoundState, nowMillis: Long, grace: Duration = GRACE): RoundState {
        if (round.deadlineEpochMillis <= 0L) return round
        if (round.isResolved) return round
        if (nowMillis < round.deadlineEpochMillis) return round

        val graceMillis = grace.toMillis()
        // A zero grace is the "no forgiveness" configuration: it is what a test asks for when it
        // wants to see the un-rebased behaviour, and it must mean *nothing changes*.
        if (graceMillis <= 0L) return round

        // `startedAt` is moved with the deadline, because the engine measures the elapsed time from
        // it as well: rebasing only the deadline would leave a round that is still "duration has
        // elapsed" and therefore still expired.
        val spent = (round.durationMillis - graceMillis).coerceAtLeast(0L)
        return round.copy(
            startedAtEpochMillis = nowMillis - spent,
            deadlineEpochMillis = nowMillis + graceMillis,
        )
    }
}
