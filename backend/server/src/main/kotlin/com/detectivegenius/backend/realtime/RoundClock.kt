package com.detectivegenius.backend.realtime

import com.detectivegenius.backend.match.MatchService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import java.time.Duration

/**
 * The round clock, owned by the server.
 *
 * Before this, a round's deadline was only ever noticed when somebody acted: a table that went
 * quiet stayed in a round whose time had run out, and `ADVANCE_TIMEOUTS` was the manual version of
 * what a clock should do. This loop asks every match this process holds whether its round is over,
 * and the engine decides the rest.
 *
 * Three properties worth naming:
 *
 * - **It only ticks what it holds.** A match is restored the first time it is read, so the clock
 *   never acts on state this process has not verified. A restart therefore resumes ticking the
 *   moment anybody looks; see the known limit in `ONLINE_ARCHITECTURE.md`.
 * - **It is cheap when idle.** A tick with nothing expired does no I/O: the deadline check is a
 *   number comparison inside the match's own lock.
 * - **A failed tick does not kill the loop.** One match's database error is logged as a message
 *   (never the state) and the next interval tries again; a cancelled scope stops the loop, because
 *   `CancellationException` is rethrown rather than swallowed.
 */
class RoundClock(
    private val service: MatchService,
    private val settings: RealtimeSettings,
    private val log: Logger = LoggerFactory.getLogger(RoundClock::class.java),
) {

    /** Starts the loop, or does nothing when the clock is disabled (`clockInterval == null`). */
    fun start(scope: CoroutineScope): Job? {
        val interval = settings.clockInterval ?: return null
        return scope.launch { runLoop(interval) }
    }

    suspend fun runLoop(interval: Duration) {
        while (true) {
            currentCoroutineContext().ensureActive()
            try {
                val resolved = service.tick()
                if (resolved > 0) log.info("round clock resolved {} match(es)", resolved)
            } catch (cancellation: kotlinx.coroutines.CancellationException) {
                throw cancellation
            } catch (failure: Exception) {
                // A message, not the state: a tick that failed must not put a snapshot in a log.
                log.warn("round clock tick failed: {}", failure.message)
            }
            delay(interval.toMillis())
        }
    }
}
