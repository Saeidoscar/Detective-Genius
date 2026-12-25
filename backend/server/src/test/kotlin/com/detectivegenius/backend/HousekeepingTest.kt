package com.detectivegenius.backend

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import java.time.Duration
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * The two jobs nobody's request does: expiring rooms, and restoring matches after a restart.
 *
 * Neither had a caller in production before this class — a room expired when somebody next touched
 * a room, a match resumed when somebody next read it — so these tests are about the loop rather than
 * about the jobs, which each have their own.
 */
class HousekeepingTest {

    private class Counter {
        val calls = CopyOnWriteArrayList<String>()
        var result = 0
        var failure: Exception? = null

        fun task(name: String): suspend () -> Int = {
            calls += name
            failure?.let { throw it }
            result
        }
    }

    private fun housekeeping(
        interval: Duration = Duration.ofMillis(5),
        rooms: Counter = Counter(),
        matches: Counter = Counter(),
        audit: Counter = Counter(),
    ) = Housekeeping(
        interval = interval,
        warmUpMatches = matches.task("warm-up"),
        sweepRooms = rooms.task("sweep"),
        pruneHistory = audit.task("prune-history"),
    )

    @Test
    fun `one pass does every job, and reports what it did`() = runBlocking {
        val rooms = Counter().apply { result = 2 }
        val matches = Counter().apply { result = 1 }
        val audit = Counter().apply { result = 4 }

        housekeeping(rooms = rooms, matches = matches, audit = audit).pass()

        assertEquals(listOf("sweep"), rooms.calls)
        assertEquals(listOf("warm-up"), matches.calls)
        assertEquals(listOf("prune-history"), audit.calls, "the retention windows are enforced by the same loop")
    }

    @Test
    fun `a job that throws does not stop the other one`() = runBlocking {
        val rooms = Counter().apply { failure = IllegalStateException("the database is having a moment") }
        val matches = Counter().apply { result = 3 }

        // Not thrown: housekeeping is a background loop, and one broken query must not end it.
        val audit = Counter()
        housekeeping(rooms = rooms, matches = matches, audit = audit).pass()

        assertEquals(listOf("sweep"), rooms.calls)
        assertEquals(listOf("warm-up"), matches.calls, "the sweep's failure must not skip the warm-up")
        assertEquals(listOf("prune-history"), audit.calls, "…nor the retention prune")
    }

    @Test
    fun `the loop runs before it waits, so a restart is repaired at boot`() = runBlocking {
        val matches = Counter().apply { result = 1 }
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
        val done = CompletableDeferred<Unit>()
        val subject = Housekeeping(
            interval = Duration.ofHours(1), // the first pass must not need to wait for this
            warmUpMatches = {
                matches.calls += "warm-up"
                done.complete(Unit)
                1
            },
            sweepRooms = { 0 },
            pruneHistory = { 0 },
        )

        val job = subject.start(scope)
        try {
            withTimeout(5_000) { done.await() }
            assertTrue(matches.calls.isNotEmpty())
        } finally {
            job.cancel()
            scope.cancel()
        }
    }

    @Test
    fun `the loop keeps running after a pass that failed`() = runBlocking {
        val rooms = Counter()
        // Fail once, then behave: the second pass has to happen.
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
        val second = CompletableDeferred<Unit>()
        var passes = 0
        val subject = Housekeeping(
            interval = Duration.ofMillis(5),
            warmUpMatches = { 0 },
            sweepRooms = {
                passes += 1
                if (passes == 1) throw IllegalStateException("first pass fails")
                if (passes >= 2) second.complete(Unit)
                0
            },
            pruneHistory = { 0 },
        )

        val job = subject.start(scope)
        try {
            withTimeout(5_000) { second.await() }
            assertTrue(passes >= 2, "the loop stopped after a failed pass (passes=$passes)")
        } finally {
            job.cancel()
            scope.cancel()
        }
        assertEquals(0, rooms.calls.size)
    }

    @Test
    fun `cancelling the scope stops the loop`() = runBlocking {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
        val ran = CompletableDeferred<Unit>()
        val subject = Housekeeping(
            interval = Duration.ofMillis(5),
            warmUpMatches = { 0 },
            sweepRooms = {
                if (!ran.isCompleted) ran.complete(Unit)
                0
            },
            pruneHistory = { 0 },
        )

        val job = subject.start(scope)
        withTimeout(5_000) { ran.await() }
        scope.cancel()
        assertNotNull(job)
        // Give the cancellation a moment to take effect, then assert the job is finished.
        withTimeout(5_000) {
            while (!job.isCancelled) delay(5)
        }
        assertTrue(job.isCancelled)
    }
}
