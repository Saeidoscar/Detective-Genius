package com.detectivegenius.backend

import com.detectivegenius.backend.auth.AuthService
import com.detectivegenius.backend.auth.AuthSettings
import com.detectivegenius.backend.auth.AuthenticatedSession
import com.detectivegenius.backend.auth.RateLimiter
import com.detectivegenius.backend.room.JoinBackoff
import com.detectivegenius.backend.room.JoinThrottle
import com.detectivegenius.backend.room.RoomCodes
import com.detectivegenius.backend.room.RoomFailure
import com.detectivegenius.backend.room.RoomFailureCode
import com.detectivegenius.backend.room.RoomPolicy
import com.detectivegenius.backend.room.RoomService
import kotlinx.coroutines.runBlocking
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * `ONL-4`, against a real database: a wrong code costs something that survives a restart.
 *
 * The service is called directly rather than over HTTP because the thing under test takes the client
 * key as an argument — which is also what makes "one address cannot spend another's record" a claim
 * this test can state rather than hope for.
 */
class RoomJoinThrottleTest {

    /** A clock a test can move, so a ten-minute window is one line instead of ten minutes. */
    private class MutableClock(var now: Instant) : Clock() {
        override fun instant(): Instant = now
        override fun getZone(): ZoneId = ZoneOffset.UTC
        override fun withZone(zone: ZoneId?): Clock = this
    }

    private val start = Instant.parse("2026-12-17T12:00:00Z")

    private fun service(database: Database, clock: Clock) = RoomService(
        database = database,
        policy = RoomPolicy(),
        limiter = RateLimiter(clock),
        clock = clock,
        throttle = JoinThrottle(clock = clock),
    )

    private fun auth(database: Database) =
        AuthService(database = database, settings = AuthSettings(), limiter = RateLimiter())

    /** A session for [key], as a client at that address would hold. */
    private fun caller(database: Database, key: String): AuthenticatedSession = runBlocking {
        val outcome = auth(database).bootstrapGuest(key, null, key, null)
        AuthenticatedSession(outcome.account, outcome.session)
    }

    /**
     * A well-formed code that belongs to no room.
     *
     * Well-formed matters: a malformed one never reaches the room lookup, so it would test
     * `RoomCodes.normalize` instead of the guess guard.
     */
    private fun wrong(index: Int): String {
        val alphabet = RoomCodes.ALPHABET
        val second = alphabet[index % alphabet.length]
        val third = alphabet[(index / alphabet.length) % alphabet.length]
        return "ZZZZ$second$third"
    }

    @Test
    fun `twenty wrong codes block the address, and the block is still there in a new process`() {
        val (database, _) = TestDatabase.require()
        val clock = MutableClock(start)
        val rooms = service(database, clock)
        val backoff = JoinBackoff()

        val host = caller(database, "host-key")
        val guest = caller(database, "guest-key")
        val room = runBlocking { rooms.create(host, "host-key", null, capacity = 6, visibility = null) }

        // The first nineteen misses are 404s: a player who types a code badly gets a sentence, not a
        // penalty. The twentieth is recorded as the block, and the attempt *after* it is refused.
        repeat(backoff.missesBeforeBlock - 1) { index ->
            val failure = assertFailsWith<RoomFailure> {
                runBlocking { rooms.join(guest, wrong(index), "guest-key", null) }
            }
            assertEquals(RoomFailureCode.NOT_FOUND, failure.code, "miss ${index + 1} of ${backoff.missesBeforeBlock - 1}")
        }
        assertFailsWith<RoomFailure> { runBlocking { rooms.join(guest, wrong(99), "guest-key", null) } }

        val blocked = assertFailsWith<RoomFailure> { runBlocking { rooms.join(guest, wrong(98), "guest-key", null) } }
        assertEquals(RoomFailureCode.RATE_LIMITED, blocked.code)
        assertNotNull(blocked.retryAfterSeconds)
        assertTrue(blocked.retryAfterSeconds!! >= 1)

        // A restart is not a fresh allowance: a new service, a new in-process limiter, the same table.
        val restarted = service(database, clock)
        val stillBlocked = assertFailsWith<RoomFailure> { runBlocking { restarted.join(guest, wrong(97), "guest-key", null) } }
        assertEquals(RoomFailureCode.RATE_LIMITED, stillBlocked.code)

        // …and the real code does not get through either, which is the point: a blocked caller is
        // refused before the rooms table is touched at all.
        val onTheRealCode = assertFailsWith<RoomFailure> { runBlocking { restarted.join(guest, room.room.code, "guest-key", null) } }
        assertEquals(RoomFailureCode.RATE_LIMITED, onTheRealCode.code)
    }

    @Test
    fun `the block expires, and the next round of guessing is longer`() {
        val (database, _) = TestDatabase.require()
        val clock = MutableClock(start)
        val rooms = service(database, clock)
        val guest = caller(database, "block-key")
        val backoff = JoinBackoff()

        fun miss(service: RoomService, code: String) {
            runCatching { runBlocking { service.join(guest, code, "block-key", null) } }
        }

        repeat(backoff.missesBeforeBlock) { miss(rooms, wrong(it)) }
        val firstBlock = assertFailsWith<RoomFailure> { runBlocking { rooms.join(guest, wrong(90), "block-key", null) } }
        assertEquals(backoff.baseBlock.seconds, firstBlock.retryAfterSeconds)

        // The block passes, and one miss is allowed again — with the escalation level remembered.
        // A fresh service for the second round: the *in-process* buckets are a per-minute budget and
        // would answer first, which is the behaviour `RateLimiterTest` already pins.
        clock.now = clock.now.plus(backoff.baseBlock).plusSeconds(1)
        val afterBlock = service(database, clock)
        miss(afterBlock, wrong(91))

        repeat(backoff.missesBeforeBlock - 1) { miss(afterBlock, wrong(100 + it)) }
        val secondBlock = assertFailsWith<RoomFailure> { runBlocking { afterBlock.join(guest, wrong(92), "block-key", null) } }
        assertEquals(
            backoff.baseBlock.multipliedBy(2).seconds,
            secondBlock.retryAfterSeconds,
            "a client that keeps coming back waits twice as long",
        )
    }

    @Test
    fun `one address cannot spend another's record, and a success clears its own`() {
        val (database, _) = TestDatabase.require()
        val clock = MutableClock(start)
        val rooms = service(database, clock)
        val backoff = JoinBackoff()

        val host = caller(database, "host-key")
        val one = caller(database, "one-key")
        val two = caller(database, "two-key")
        val room = runBlocking { rooms.create(host, "host-key", null, capacity = 6, visibility = null) }

        repeat(backoff.missesBeforeBlock) { index ->
            runCatching { runBlocking { rooms.join(one, wrong(index), "one-key", null) } }
        }
        val blocked = assertFailsWith<RoomFailure> { runBlocking { rooms.join(one, room.room.code, "one-key", null) } }
        assertEquals(RoomFailureCode.RATE_LIMITED, blocked.code)

        // …and the neighbour at another address walks in: the record is keyed by client key.
        val joined = runBlocking { rooms.join(two, room.room.code, "two-key", null) }
        assertEquals(room.room.code, joined.room.code)

        // A success forgets the record — "a punishment, not a mark" is a row that is gone.
        assertEquals(0L, database.scalarLong("SELECT count(*) FROM room_join_throttle WHERE client_key = 'two-key'"))
        assertTrue(
            database.scalarLong("SELECT count(*) FROM room_join_throttle WHERE client_key = 'one-key'") > 0,
            "the address that guessed keeps its record",
        )
    }

    private fun rowsFor(database: Database, key: String): Long = database.scalarLong(
        "SELECT count(*) FROM room_join_throttle WHERE client_key = '$key'",
    )

    @Test
    fun `housekeeping forgets a record that can no longer refuse anything`() {
        val (database, _) = TestDatabase.require()
        val clock = MutableClock(start)
        val rooms = service(database, clock)
        val guest = caller(database, "stale-key")

        // Other cases in this class leave records behind at the same `start`, so the claims below are
        // made about this key rather than about the table — a count of rows would be a count of tests.
        database.withConnection { connection ->
            connection.createStatement().use { it.execute("DELETE FROM room_join_throttle") }
        }

        runCatching { runBlocking { rooms.join(guest, wrong(1), "stale-key", null) } }
        assertEquals(1L, rowsFor(database, "stale-key"))

        val backoff = JoinBackoff()
        val throttle = JoinThrottle(clock = clock)

        // A week later the record is stale and goes; a minute before that, it stays.
        runBlocking { throttle.pruneOlderThan(database, clock.now.plus(backoff.forgetAfter).minusSeconds(60)) }
        assertEquals(1L, rowsFor(database, "stale-key"), "a minute early, nothing is forgotten")

        val removed = runBlocking {
            throttle.pruneOlderThan(database, clock.now.plus(backoff.forgetAfter).plusSeconds(60))
        }
        assertTrue(removed >= 1, "the stale record is reported as removed")
        assertEquals(0L, rowsFor(database, "stale-key"), "a week on, the record is gone")
    }
}
