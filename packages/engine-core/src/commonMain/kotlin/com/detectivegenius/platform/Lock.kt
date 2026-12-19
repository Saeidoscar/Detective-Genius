package com.detectivegenius.platform

/**
 * Thread-safety seam for the engine, injected rather than assumed.
 *
 * The engine used to call `synchronized(lock) { ... }` directly. That is a
 * JVM-only construct, so it cannot live in `commonMain` — the kind of platform
 * leak that blocks a Kotlin Multiplatform migration.
 *
 * [locked] is `inline` on purpose: the original `synchronized` blocks rely on
 * non-local `return` (early exits from inside the critical section), which a
 * non-inline lambda would forbid. Acquire/release are separate calls so the
 * inline wrapper can keep exactly that shape.
 *
 *  - `Lock.None` — correct wherever there is a single thread (browser, tests).
 *  - A JVM implementation wrapping a reentrant lock — required anywhere the
 *    engine is shared between threads. The shipped host server passes one.
 *
 * The engine takes this as a required constructor parameter, not a default:
 * losing synchronisation on the host would be a silent correctness regression,
 * so the compiler forces every call site to choose.
 */
interface Lock {
    fun enter()
    fun exit()

    object None : Lock {
        override fun enter() {}
        override fun exit() {}
    }
}

/** Replaces `synchronized(lock) { block }` in platform-neutral code. */
inline fun <T> Lock.locked(block: () -> T): T {
    enter()
    try {
        return block()
    } finally {
        exit()
    }
}
