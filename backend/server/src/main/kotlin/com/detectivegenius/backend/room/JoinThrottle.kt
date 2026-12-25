package com.detectivegenius.backend.room

import com.detectivegenius.backend.Database
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.sql.Connection
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset

/**
 * `ONL-4`: guessing a room code costs something that survives a restart.
 *
 * A room code is six characters of a 30-symbol alphabet — about 7.3 × 10^8 codes. Before this, the
 * only bound on guessing was the **in-process** fixed-window limiter: 30 joins/minute per account and
 * 60/minute per address, both forgotten when the process restarted, and free to be reset by an
 * attacker who simply waits for a deploy. A persistent record changes the shape of the problem: an
 * address that misses twenty times in ten minutes is refused for five, then ten, then twenty — up to
 * an hour — and the record is in the database, so a restart is not a way to get a fresh allowance.
 *
 * Three decisions, each with a reason:
 *
 * - **Keyed by address, never by code.** A counter per code would answer "does this code exist?" to
 *   anyone who can watch the numbers, which is the one thing a code must not confirm. The existing
 *   404 already refuses to distinguish "no such room" from "not yours".
 * - **Only a miss counts.** `ROOM_NOT_FOUND` is the only outcome recorded: a full room, a banned
 *   player and a room that has started are all real rooms, and charging for them would let a host's
 *   own table throttle its guests. A success clears the record, because the honest client is the one
 *   that gets there.
 * - **The numbers are arithmetic, not vibes.** 20 misses per 10 minutes is 2,880 per day per address;
 *   a 1-in-100 chance of stumbling on one specific code needs ≈ 7.3 × 10^6 attempts, which is seven
 *   years at that rate from one address — and the escalator means a sustained attacker converges to a
 *   handful of attempts per hour instead. The bound that matters is not "impossible" but "not worth
 *   it", and this makes it not worth it.
 */
class JoinThrottle(
    private val policy: JoinBackoff = JoinBackoff(),
    private val clock: Clock = Clock.systemUTC(),
) {

    /** One address's record. `blocks` is the escalation level, not a count of misses. */
    data class Record(
        val failures: Int,
        val windowStartedAt: Instant,
        val blocks: Int,
        val blockedUntil: Instant?,
    )

    /** How long a caller is refused for, or zero when the attempt may proceed. */
    fun blockedFor(connection: Connection, clientKey: String, now: Instant = clock.instant()): Long =
        policy.verdict(read(connection, clientKey), now, miss = false).blockedSeconds

    /**
     * Records a miss and returns how long the caller is now blocked for (zero if not yet).
     *
     * Written in its own transaction by the caller: a refusal rolled back with the join it refused
     * would be a counter that never counts.
     */
    fun recordMiss(connection: Connection, clientKey: String, now: Instant = clock.instant()): Long {
        val verdict = policy.verdict(read(connection, clientKey), now, miss = true)
        val record = verdict.record ?: return 0
        connection.prepareStatement(
            """
            INSERT INTO room_join_throttle (client_key, failures, window_started_at, blocks, blocked_until)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (client_key) DO UPDATE
               SET failures = EXCLUDED.failures,
                   window_started_at = EXCLUDED.window_started_at,
                   blocks = EXCLUDED.blocks,
                   blocked_until = EXCLUDED.blocked_until
            """.trimIndent(),
        ).use { statement ->
            statement.setString(1, clientKey)
            statement.setInt(2, record.failures)
            statement.setObject(3, timestamp(record.windowStartedAt))
            statement.setInt(4, record.blocks)
            statement.setObject(5, record.blockedUntil?.let { timestamp(it) })
            statement.executeUpdate()
        }
        return verdict.blockedSeconds
    }

    /** A success forgets the address: the record is a punishment, not a permanent mark. */
    fun clear(connection: Connection, clientKey: String) {
        connection.prepareStatement("DELETE FROM room_join_throttle WHERE client_key = ?").use { statement ->
            statement.setString(1, clientKey)
            statement.executeUpdate()
        }
    }

    /**
     * Drops records that can no longer refuse anything.
     *
     * Without this the table is a log of every address that ever mistyped a code. A record is stale
     * when its window is long past *and* it is not inside a block.
     */
    fun prune(connection: Connection, now: Instant = clock.instant()): Int {
        val cutoff = timestamp(now.minus(policy.forgetAfter))
        val stamp = timestamp(now)
        return connection.prepareStatement(
            "DELETE FROM room_join_throttle WHERE window_started_at < ? AND (blocked_until IS NULL OR blocked_until < ?)",
        ).use { statement ->
            statement.setObject(1, cutoff)
            statement.setObject(2, stamp)
            statement.executeUpdate()
        }
    }

    /** [prune] on the pool, off the request threads: housekeeping calls this once a minute. */
    suspend fun pruneOlderThan(database: Database, now: Instant = clock.instant()): Int =
        withContext(Dispatchers.IO) {
            database.withConnection { connection -> prune(connection, now) }
        }

    private fun read(connection: Connection, clientKey: String): Record? =
        connection.prepareStatement(
            "SELECT failures, window_started_at, blocks, blocked_until FROM room_join_throttle WHERE client_key = ?",
        ).use { statement ->
            statement.setString(1, clientKey)
            statement.executeQuery().use { rows ->
                if (!rows.next()) return null
                Record(
                    failures = rows.getInt("failures"),
                    windowStartedAt = rows.getObject("window_started_at", OffsetDateTime::class.java).toInstant(),
                    blocks = rows.getInt("blocks"),
                    blockedUntil = rows.getObject("blocked_until", OffsetDateTime::class.java)?.toInstant(),
                )
            }
        }

    private fun timestamp(value: Instant): OffsetDateTime = OffsetDateTime.ofInstant(value, ZoneOffset.UTC)
}

/**
 * The arithmetic of the backoff, with no database in it — so a test can state the policy rather than
 * wait ten minutes for a window.
 */
class JoinBackoff(
    val window: Duration = Duration.ofMinutes(10),
    val missesBeforeBlock: Int = 20,
    val baseBlock: Duration = Duration.ofMinutes(5),
    val maxBlock: Duration = Duration.ofMinutes(60),
    /** How long a record with no block left is kept before housekeeping forgets it. */
    val forgetAfter: Duration = Duration.ofDays(7),
) {

    /** What one attempt means for the caller, and what the record becomes. */
    data class Verdict(val record: JoinThrottle.Record?, val blockedSeconds: Long) {
        val blocked: Boolean get() = blockedSeconds > 0
    }

    fun verdict(previous: JoinThrottle.Record?, now: Instant, miss: Boolean): Verdict {
        // No miss and nothing blocked: the caller is fine and the record is untouched.
        if (previous == null) {
            val fresh = if (miss) JoinThrottle.Record(1, now, blocks = 0, blockedUntil = null) else null
            return Verdict(fresh, 0)
        }

        // Inside a block: refused, and the record does not move. A flood during a block must not
        // extend it, or an attacker could pin an address out of the game by guessing at it.
        previous.blockedUntil?.let { until ->
            if (now.isBefore(until)) {
                return Verdict(previous, secondsBetween(now, until))
            }
        }

        if (!miss) return Verdict(null, 0)

        // The block is over: the escalation level survives, the miss count does not. Otherwise the
        // first attempt after any block would immediately re-block an address that had one bad minute.
        val afterBlock = previous.blockedUntil != null
        val windowExpired = !now.isBefore(previous.windowStartedAt.plus(window))
        val failures = when {
            afterBlock || windowExpired -> 1
            else -> previous.failures + 1
        }
        val startedAt = if (afterBlock || windowExpired) now else previous.windowStartedAt

        if (failures < missesBeforeBlock) {
            return Verdict(JoinThrottle.Record(failures, startedAt, previous.blocks, blockedUntil = null), 0)
        }

        // Block: base, doubled once per *block already served*, capped. A client that keeps coming
        // back converges on the cap instead of resetting to five minutes every time.
        val blocks = previous.blocks + 1
        val duration = escalate(blocks)
        return Verdict(
            JoinThrottle.Record(failures = 0, windowStartedAt = now, blocks = blocks, blockedUntil = now.plus(duration)),
            duration.seconds,
        )
    }

    fun escalate(blocks: Int): Duration {
        var duration = baseBlock
        repeat((blocks - 1).coerceAtLeast(0)) {
            duration = duration.multipliedBy(2)
            if (duration > maxBlock) return maxBlock
        }
        return if (duration > maxBlock) maxBlock else duration
    }

    private fun secondsBetween(from: Instant, to: Instant): Long {
        val millis = Duration.between(from, to).toMillis()
        // Round up: `Retry-After: 0` invites a retry that would be refused immediately.
        return maxOf(1L, (millis + 999) / 1_000)
    }
}
