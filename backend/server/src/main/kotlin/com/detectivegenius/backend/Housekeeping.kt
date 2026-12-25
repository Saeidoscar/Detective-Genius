package com.detectivegenius.backend

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import java.time.Duration
import kotlinx.coroutines.CancellationException

/**
 * The work that is nobody's request: expiring rooms, picking matches back up after a restart, and
 * cutting the audit trail down to the retention window.
 *
 * Both jobs existed as code before this class and neither had a caller in production. A waiting
 * room past its expiry was marked `EXPIRED` only when somebody next touched a room (`ONL-8`), and a
 * match left running by a restart was restored only when somebody next read it (`ONL-16`) — which
 * means an abandoned room stays joinable, and a table whose server restarted sits frozen, until a
 * *player* happens to poke the API. On a laptop that is rebooted weekly, that is a table that never
 * moves again.
 *
 * Three properties, the same three the round clock argues for:
 *
 * - **Idempotent.** Every pass re-derives the answer from the database, so a pass that is late, or
 *   doubled by a second instance, does what one pass would. Nothing here counts occurrences.
 * - **One failure is one message.** A pass that throws is logged and the next pass tries again;
 *   `CancellationException` is rethrown rather than swallowed, so a stopped process stops.
 * - **Cheap when there is nothing to do.** Expiring nothing is one `UPDATE` matching no rows;
 *   restoring nothing is one query returning no ids. The interval is therefore allowed to be short.
 */
class Housekeeping(
    private val interval: Duration,
    /** Restores the matches this process does not hold yet. Returns how many it restored. */
    private val warmUpMatches: suspend () -> Int,
    /** Marks every waiting room past its expiry. Returns how many it expired. */
    private val sweepRooms: suspend () -> Int,
    /**
     * Deletes audit events past the retention window. Returns how many went (`ONL-7`).
     *
     * A task rather than a constant because the window is an operator's number, and because a table
     * that only grows is a disk that fills — the two halves of the same item.
     */
    private val pruneAudit: suspend () -> Int,
    private val log: Logger = LoggerFactory.getLogger(Housekeeping::class.java),
) {

    /** Starts the loop, which runs one pass immediately and then once per [interval]. */
    fun start(scope: CoroutineScope): Job = scope.launch { runLoop() }

    suspend fun runLoop() {
        while (true) {
            currentCoroutineContext().ensureActive()
            pass()
            delay(interval.toMillis())
        }
    }

    /**
     * One pass of both jobs.
     *
     * Exposed because "does it sweep" is a different question from "does it loop", and a test that
     * wants to answer the first should not have to wait for an interval to prove it.
     */
    suspend fun pass() {
        attempt("expire waiting rooms") { sweepRooms() }
            ?.takeIf { it > 0 }
            ?.let { log.info("housekeeping expired {} waiting room(s)", it) }
        attempt("restore running matches") { warmUpMatches() }
            ?.takeIf { it > 0 }
            ?.let { log.info("housekeeping restored {} running match(es) after a restart", it) }
        attempt("prune the audit trail") { pruneAudit() }
            ?.takeIf { it > 0 }
            ?.let { log.info("housekeeping pruned {} audit event(s) past the retention window", it) }
    }

    private suspend fun attempt(what: String, task: suspend () -> Int): Int? =
        try {
            task()
        } catch (cancellation: CancellationException) {
            throw cancellation
        } catch (failure: Exception) {
            // A message, never the state: one room or match that cannot be read must not stop the
            // other job, and must not print a row into a log.
            log.warn("housekeeping could not {}: {}", what, failure.message)
            null
        }
}
