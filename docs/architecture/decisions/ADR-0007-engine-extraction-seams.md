# ADR-0007: Engine extraction — platform seams instead of platform imports

**Status:** Accepted (M2, 2026-12-19)
**Supersedes:** nothing. **Constrained by:** decision D-1 (rules compiled to Wasm for the browser).

---

## Context

The canonical rules lived in `core/` and `game-engine/`, compiled only by the legacy `kotlinc` pipeline into the Android APK. Decision D-1 requires those rules to run in a browser, so they must become a Kotlin Multiplatform library.

Three things blocked that, and none of them were "the engine is badly written":

1. **`synchronized(lock)` — 32 call sites.** A JVM-only construct. Legal in a JVM module; a compile error on JS/Wasm.
2. **`System.currentTimeMillis()` / `System.nanoTime()` / `Math.ceil` — 8+2 sites.** Same problem.
3. **Hand-written `kotlinx.serialization` and `kotlinx.coroutines` stubs in `core/`.** They declare the `kotlinx` namespace locally, which collides with the real libraries and would poison `commonMain`.

A fourth fact emerged while investigating, and it changed the plan:

4. **`@Serializable` was decorative.** 70 annotations, zero runtime readers, no `kotlinx.serialization.json` anywhere. JSON on the wire is hand-built strings produced by the JavaScript client and relayed by the host. The annotations promised a serialization strategy the code never had.

## Decision

### 1. Platform needs enter through injected seams, not through `expect`/`actual`

`packages/engine-core` declares:

```kotlin
interface Lock {
    fun enter()
    fun exit()
    object None : Lock { ... }
}
inline fun <T> Lock.locked(block: () -> T): T { enter(); try { return block() } finally { exit() } }
```

and uses `kotlin.time.Clock` (multiplatform, stdlib) for time now that `kotlin.time.Clock` is available.

`Lock` is a **required** constructor parameter, not a default. Losing synchronisation on the host would be a silent correctness regression, so the compiler forces every call site to choose: `Lock.None` in tests and single-threaded clients, `JvmLock` (a `ReentrantLock`) in the host server.

`locked` is `inline` because the original `synchronized` blocks use non-local `return` for early exits. A non-inline lambda forbids that; an interface with `inline` is not allowed, hence the acquire/release pair.

**Why not `expect`/`actual`?** The bundled Kotlin 2.5 CLI rejects expect/actual declared in the same module ("'expect' and corresponding 'actual' are declared in the same module"), and the legacy APK build compiles everything in one `kotlinc` invocation. Seams keep one source tree compiling under both the offline CLI and (later) Gradle.

### 2. Delete the decorative annotations

`@Serializable` and both `kotlinx` stubs are gone: 70 annotations, 1 file each.

The wire format is **not** decided by this ADR. `packages/engine-core` now has zero dependencies, which is what makes it portable. Serialization arrives in M4 with a real library, a real schema, and tests — not annotations on data classes that nothing reads.

### 3. One module, not two

The plan sketched `packages/protocol` as a separate module. In practice the protocol DTOs are consumed by exactly the same three consumers as the rules (host, browser client, tests), and splitting them buys nothing but another Gradle file. Model + protocol + rules + state live in `engine-core`.

## Consequences

**Good**

- `commonMain` is provably portable: `scripts/verify-targets.sh` compiles it with both the JVM and the JavaScript compiler, and greps for `java.*`, `Math.*`, `System.*`, `kotlinx.*` and `synchronized`. Verified to fail when a leak is deliberately introduced.
- The engine is dependency-free. Nothing to resolve, nothing to pin, nothing to version-skew against the React client later.
- Behaviour is unchanged: the engine suite passes 23/23 and its 500-match simulation still reports **the same 10 detective / 440 joker wins**, i.e. the same deterministic outcome as before the refactor.
- The host keeps real thread safety, explicitly, at the one place that needs it.

**Costly / to watch**

- Adding a platform capability now means adding a constructor parameter, not an `actual`. That is deliberate friction, but it will accumulate: the next one (a secure random source) should probably arrive as a grouped `RuntimeContext` rather than another argument.
- `networking/` keeps a **JVM-only** `kotlinx.coroutines.flow` shim (`networking/src/main/kotlin/kotlinx/...`) because `DetectiveClient` exposes `StateFlow` and the offline pipeline cannot resolve Maven. It is outside `commonMain` and does not block KMP, but M4 should replace it with the real library.
- JS/Wasm **compilation** is proven; JS/Wasm **execution** of the test suite is not. The bundled CLI cannot emit a runnable JS bundle (`-Xir-produce-js` crashes in the K2 backend) and Gradle needs Maven Central. This is an M3 gate, tracked explicitly rather than glossed over.
- `kotlin.time.Clock` replaced `System.nanoTime()` for round-timer measurement with `TimeSource.Monotonic`. Semantics are monotonic in both cases; the suite's stale-callback and monotonic-clock tests still pass.

## Alternatives rejected

| Alternative | Why not |
|---|---|
| `expect`/`actual` | Rejected by the compiler in the single-module CLI pipeline the legacy build uses. |
| Keep `synchronized`, ship JVM only | Kills D-1. |
| `Lock` with a default of `None` | A host server that silently loses its monitor is a data race, not a style question. |
| `kotlinx.atomicfu` / coroutines as the lock | Adds a Maven dependency that cannot be resolved or pinned by the offline build. |
| Keep `@Serializable`, add the real library now | Cannot resolve it offline; and it would preserve 70 annotations that assert something untrue about the code. |
