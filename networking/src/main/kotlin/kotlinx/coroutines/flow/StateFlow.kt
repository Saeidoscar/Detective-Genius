/*
 * TEMPORARY JVM shim — not part of the V2 engine.
 *
 * `DetectiveClient` models connection state as `StateFlow`. The real
 * kotlinx-coroutines artefact cannot be resolved by this repository's offline
 * `kotlinc` pipeline (no Maven), so this minimal implementation stands in.
 *
 * Scope: JVM networking only. `packages/engine-core` — the module that must be
 * multiplatform — has no dependency on this file and none on the `kotlinx`
 * namespace. Replacing this with the real library is M4 work; do not copy it
 * into `commonMain`, where it would break the JS/Wasm targets.
 */

package kotlinx.coroutines.flow

interface Flow<out T>

interface StateFlow<out T> : Flow<T> {
    val value: T
}

class MutableStateFlow<T>(initialValue: T) : StateFlow<T> {
    private val lock = Any()
    private var _value: T = initialValue

    override var value: T
        get() = synchronized(lock) { _value }
        set(v) {
            synchronized(lock) {
                _value = v
            }
        }
}

fun <T> MutableStateFlow<T>.asStateFlow(): StateFlow<T> = this
