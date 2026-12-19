package com.detectivegenius.networking.platform

import com.detectivegenius.platform.Lock
import java.util.concurrent.locks.ReentrantLock

/**
 * The JVM implementation of the engine's [Lock] seam.
 *
 * The host server is shared between the HTTP thread, the discovery thread and
 * the game loop, and the engine's snapshot getters walk mutable maps. A
 * [ReentrantLock] has the same reentrancy semantics as the `synchronized`
 * block it replaces, so nested critical sections behave exactly as before.
 *
 * Anything that hands the engine to more than one thread must use this. Tests
 * and single-threaded clients use `Lock.None`.
 */
class JvmLock : Lock {
    private val delegate = ReentrantLock()

    override fun enter() = delegate.lock()

    override fun exit() = delegate.unlock()
}
