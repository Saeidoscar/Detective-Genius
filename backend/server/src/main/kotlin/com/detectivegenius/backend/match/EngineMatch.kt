package com.detectivegenius.backend.match

import com.detectivegenius.core.model.Player
import com.detectivegenius.core.protocol.WireEncoding
import com.detectivegenius.gameengine.state.DetectiveGameEngine
import com.detectivegenius.platform.Lock
import com.detectivegenius.backend.room.RoomMemberView
import java.util.concurrent.locks.ReentrantLock

/**
 * One live match, in one process.
 *
 * It wraps the canonical engine — it does not re-implement any rule. Seats are the room's
 * members, in the order they joined, and the engine's `startGame` is what decides whether the
 * table may begin. The only decision this class makes is which engine player a caller may see,
 * and it makes it by taking the player id from the *account*, never from a request body.
 */
class EngineMatch private constructor(val engine: DetectiveGameEngine) {

    /** Starts the investigation, or returns the engine's own refusal. */
    fun start(): Result<Unit> = engine.startGame(engine.hostPlayerId)

    /**
     * This player's projection.
     *
     * `createClientView` is the engine's per-player allowlist and `WireEncoding.encodeView` is
     * the wire allowlist; passing both means a detective's payload cannot contain the Joker's
     * database even if a future engine field is added, because neither map names it.
     */
    fun projection(playerId: String): Map<String, Any?> =
        WireEncoding.encodeView(engine.createClientView(playerId))

    companion object {

        /**
         * Seats a room into a fresh engine.
         *
         * Readiness is passed through from the room rows rather than assumed: the engine's
         * "all players must be ready" rule is only meaningful if the flags reach it.
         *
         * @throws IllegalStateException if the engine refuses a seat, which can only happen
         *   for a full table — the room's own capacity is checked before this is called.
         */
        fun seat(roomPin: String, hostPlayerId: String, seats: List<RoomMemberView>): EngineMatch {
            val engine = DetectiveGameEngine(
                roomPin = roomPin,
                hostPlayerId = hostPlayerId,
                lock = JvmLock(),
            )
            seats.forEach { seat ->
                engine.joinPlayer(
                    Player(
                        id = seat.accountId.toString(),
                        nickname = seat.nickname,
                        avatarId = seat.avatarId,
                        isReady = seat.ready,
                    ),
                ).getOrThrow()
            }
            return EngineMatch(engine)
        }
    }
}

/**
 * The engine's thread-safety seam, implemented with a reentrant lock.
 *
 * `Lock.None` would be correct only for a single thread; a Ktor server is not that. The seam
 * exists precisely so this choice is made here, by the process that shares the engine, and not
 * inside `commonMain`.
 */
private class JvmLock : Lock {
    private val lock = ReentrantLock()

    override fun enter() = lock.lock()

    override fun exit() = lock.unlock()
}
