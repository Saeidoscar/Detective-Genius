# ADR-0010: The engine executes off the JVM (V-1 closed)

**Status:** Accepted (2026-12-20)
**Closes:** V-1 in [`../../KNOWN_ISSUES.md`](../../KNOWN_ISSUES.md) — the last open part of decision D-1
**Evidence:** CI job `Engine executes on JS + Wasm`

---

## Context

D-1 chose KMP→Wasm for the V2 client. What was proven in M2 was **compilation**:
the engine produced a `.klib` and a JS artifact. What was never proven was
**execution** — that the canonical rules actually run, and run *identically*, on
a non-JVM runtime. That gap had a concrete cost: pass-the-phone mode (D-4, which
the owner kept) needs the rules to run in the browser, so it was not merely
"unbuilt" but unproven-possible.

Two things stood between the question and an answer: no Gradle or Maven
reachable from the development sandbox, and a suspicion that the npm-packaged
Kotlin/JS compiler might do the job alone.

## What was tried, and what failed

The npm `kotlin-compiler` cannot compile sources against the JS standard library:

| Invocation | Result |
|---|---|
| `kotlinc-js Hello.kt -ir-output-dir …` | `error: missing stdlib class` — even for `println("hi")` |
| `… -kotlin-home <pkg>` | same |
| `… -Xinclude=kotlin-stdlib-js.klib` | compiles, but the stdlib becomes the *main module* and user code is dead-code eliminated |
| `… -libraries <pkg>` | the klib has no legacy `.meta.js`, so nothing is found |

The klib itself is valid (`abi_version=2.5.0`, `builtins_platform=JS`), so this is
a limitation of the repackaged CLI, not of the engine. **Gradle is what V-1 always
said it needed.**

## Decision

The engine's JS and Wasm targets emit **executables**, and the verification suite
is compiled *into* them, so the platform runs the JVM suite's own assertions —
nothing is reimplemented per platform. A per-platform copy would prove only that a
copy agrees with itself.

Two implementation constraints worth keeping:

- The suite's sources are added to `jsMain`/`wasmJsMain` via `kotlin.srcDir`, not
  `dependsOn(commonTest)`. A Kotlin/JS executable must resolve exactly one `main`
  across the whole program; a depended-on module carrying its own `main` breaks that.
- `packages/engine-core/settings.gradle.kts` makes the module a standalone Gradle
  build, so proving execution needs no Android SDK and no AGP. The root build
  ignores that file, so `:engine-core` tasks are unaffected.

## Evidence

CI job `Engine executes on JS + Wasm` (Node 22, Gradle 8.14, KGP 2.5.0):

```
[js]   23 test group(s) reported;  === ALL ENGINE TESTS PASSED SUCCESSFULLY! ===
[wasm] 23 test group(s) reported;  === ALL ENGINE TESTS PASSED SUCCESSFULLY! ===
```

The same 23 groups the JVM suite reports. The job publishes these lines as
annotations rather than trusting a green tick — a passing command is not the same
as a suite that ran.

## What this caught

The portability work found a real defect that compilation alone hid: the suite
called `assert(condition)` at eight sites, which resolved to `kotlin.assert` — a
**JVM-only** declaration. The suite compiled on the JVM and failed on JS/Wasm. It
now has a defaulted `message` parameter, so the suite's own assertion handles it
everywhere. This is precisely the class of hidden platform assumption V-1 existed
to expose.

## Consequences

**Good**

- D-1's execution gate is met. Offline play is no longer speculative.
- The engine's platform-neutrality is now enforced by CI on every push, not by
  inspection.
- A future Wasm regression fails a job instead of surfacing on a device.

**Still true, and not implied by this ADR**

- The suite runs under **Node**, not in a browser. No DOM, no WebView, no bundler
  in the loop.
- **Nothing in the React client calls the engine yet.** Wiring Wasm into the client
  (and the bundle cost of doing so) is separate, unstarted work — CLI-6 in the
  register.
- iOS execution is still unproven; there is no iOS target at all.

## Alternatives rejected

| Alternative | Why not |
|---|---|
| Keep fighting the npm CLI | Tried and characterised above; it cannot link sources to the stdlib |
| `jsNodeTest` with kotlin.test | The suite is `main()`-based, so it would discover zero tests and pass vacuously |
| Reimplement the assertions per platform | Proves agreement with a copy, not parity |
| Declare D-1 met on compilation alone | Compilation was never the open question |
