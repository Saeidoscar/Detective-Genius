# Phase 0 — Repository Audit (Evidence-Based)

**Audited commit:** `2981268` (merge of PR #40 into `main`)
**Audit branch:** `arena/7206ef41-detective-genius`
**Date:** 2026-12-17
**Scope:** what the repository *actually is* today, before any V2 architectural change.
**Method:** every statement below is tagged `[EXECUTED]`, `[READ]`, or `[UNVERIFIED]`. Nothing is taken from project documentation without independent confirmation.

> `[EXECUTED]` — I ran the command and recorded the output.
> `[READ]` — I read the source/markup directly.
> `[UNVERIFIED]` — could not be established in this environment; do not build on it.

---

## 1. Verdict

The project is in a **better mechanical state and a worse structural state** than its documentation claims.

**Better:** the shipped APK build works end-to-end from a bare container, and both Kotlin suites plus all four JavaScript suites genuinely pass. The map/assignment engine is real, tested, and worth preserving exactly as the brief requires.

**Worse:** the repository contains **three unrelated implementations of the same product**, only one of which ships; the "Compose app" it advertises cannot be compiled by any pipeline in the repository; the canonical Kotlin game rules are **not the rules the shipped app runs**; the release signing key and its password are both committed; and there is no continuous integration of any kind.

Eight findings drive everything else:

1. **The shipped application is a WebView page, not a Compose application.** `MainActivity` extends `android.app.Activity` and calls `loadUrl("file:///android_asset/www/index.html")`. There is no `setContent`, no `NavHost`. `[READ]`
2. **The 15 Compose screens are not merely unreferenced — they are unbuildable.** Compiling one of them standalone produces **121 unresolved references** (`androidx.*`); `build-apk.sh` never invokes the Compose compiler and there is no dependency resolution for AARs. `[EXECUTED]`
3. **2,895 lines of UI code have never executed in any build.** 20 files (15 screens, `GameViewModel`, `Screen.kt`, 4 design-system files) are outside every compile glob. `[EXECUTED]` (see §5)
4. **The Kotlin engine is compiled into the APK but is not the rule authority at runtime.** The shipped game state machine and the wrong-guess/collective-penalty formulas are re-implemented in `index.html`. The two implementations *currently agree numerically*, which is exactly why the duplication has gone unnoticed. `[READ]`
5. **The build is not reproducible.** A clean rebuild produced `d148e27f…`; the committed artifact is `43eac3f0…`. The pipeline fetches an unpinned `kotlinc` from npm, an unpinned `android.jar` from a third-party GitHub repo, and signs with a timestamp. `[EXECUTED]`
6. **There is no CI.** `.github/` contains zero tracked files. `[EXECUTED]`
7. **Signing identity is compromised** — `keystore/detectivegenius-release.jks` and its password (`build-apk.sh:24`, plus fallback defaults in `app/build.gradle.kts:28,30`) are both public. The existing audit records this as *remediated via environment variables*; it is not. `[READ]`
8. **Documentation describes a product that does not exist**: Postgres, Redis, Netty, iOS and Desktop clients, a REST/WebSocket v2 API. None of it is in the tree. `[READ]`

Consequence for V2: **the "rewrite the frontend, keep the engine" plan is not a refactor — it is the first time this repository will have a single coherent client.** That is good news, but it means Phase 1 must start from an empty `apps/` directory, not from adapting the Compose layer, and the engine must be lifted out of the JVM before it can be shared.

---

## 2. How this audit was performed

| Step | What was done | Result |
|---|---|---|
| Build verification | Ran `./build-apk.sh` in a clean container with no JDK, no Android SDK | ✅ succeeded (§3) |
| Engine tests | Compiled `core + game-engine` with the bootstrapped toolchain, ran `EngineTestSuiteKt` | ✅ 23/23 (§3) |
| Network tests | Compiled `core + game-engine + networking`, ran `NetworkTestSuiteKt` | ✅ 10/10 (§3) |
| Frontend tests | `npm install && npm test` in `tests/local-multiplayer` | ✅ 46/46 assertions (§3) |
| Inventory | Diffed the compiler's file list against every tracked `.kt` file | 16 in APK / 22 out (§5) |
| Buildability probe | Compiled `HomeScreen.kt` standalone | ❌ 121 unresolved refs (§5) |
| History/branches | `gh api` branch + release + commit queries | §7 |
| Documentation | Read every `docs/**` file and compared to source | §7 |

Environment note: the container shipped with **no JDK and no Android SDK**. `build-apk.sh` supplied both at runtime by downloading from PyPI, npm, and GitHub. That is a genuine achievement of the script and also its principal supply-chain weakness.

---

## 3. Executed verification

### 3.1 APK build — PASSED

```
==> [1/6] Compiling resources with AAPT2...
==> [2/6] Linking binary resources, assets, and AndroidManifest.xml...
==> [3/6] Compiling Kotlin application and domain engine...
Verified classes.dex contains launcher MainActivity, Application, and Kotlin runtime intrinsics.
==> [5/6] Assembling and applying 4-byte ZipAlignment...
Verified 4-byte alignment: resources.arsc at byte offset 1347252 (offset % 4 == 0)
==> [6/6] Signing with Google ApkSigner...
Signature verification PASSED for DetectiveGenius-release.apk: V2=true, V3=true
Signature verification PASSED for DetectiveGenius-debug.apk:  V2=true, V3=true
 BUILD & VERIFICATION SUCCESSFUL!
 Size: 3.3M   SHA-256: d148e27f2ab4b2a547bddd0f7459b84c30a0e7abb1ffc73e3f947f11da1d5d70
 包名: com.detectivegenius   minSdk 26   targetSdk 34   versionName 1.0.1 (code 2)
 证书: CN=Detective Genius, O=Detective Genius Games, L=Nuremberg, C=DE
```

The build is real and it works from a bare container. It also **regenerates `release/*.apk` in place**; the three tracked APKs were restored byte-for-byte after verification (`git status` clean), because Phase 0 must not alter the legacy release.

### 3.2 Reproducibility — FAILED

| Artifact | Committed | Clean rebuild |
|---|---|---|
| `DetectiveGenius-release.apk` | `43eac3f0…0519` | `d148e27f…5d70` |
| `DetectiveGenius-Testing-1.0.1.apk` | `43eac3f0…0519` | `d148e27f…5d70` |
| `DetectiveGenius-debug.apk` | `23775fba…f49cf` | `d54d93e6…0284a` |

```[EXECUTED]```

Cause is structural, not incidental: no toolchain versions are pinned (`npm install -g kotlin-compiler`, `npm pack bare-apk`, `git clone … Sable/android-platforms` all resolve "latest"), and APK signing embeds timestamps. **A hash in this repository therefore proves nothing about a build.** Any V2 release gate must be built on reproducible builds (pinned versions, lockfiles, `SOURCE_DATE_EPOCH`-style determinism), otherwise "the APK matches the commit" can never be asserted.

Also note: `release/` and `Testing-1.0.1` are **the same binary**. The "Testing" channel is not a separate build.

### 3.3 Test suites — ALL GREEN

```
=== ENGINE TEST SUITE ===                23/23 passed
  testAssignmentSolverInvariants… (9,000 simulations)
  testDeterministicMatchSimulator… (500 full match simulations)
  testV2ProportionalWrongGuessAllowanceAcrossAllPlayerCounts
  [Simulation Summary: Total Matches: 500 | Detective Wins: 10 | Joker Wins: 440]

=== NETWORKING TEST SUITE ===            10/10 passed
  testMultiClientMultiplayerAndStateSync, testPrivateChatStrictIsolation,
  testUnauthorizedSessionTokenRejection, testRateLimitingOnGuessesAndChat,
  testAuthoritativeRoundTimeoutOnHost, testJokerPrivacyAndWillBroadcastingOnWire …

=== JAVASCRIPT SUITES (jsdom) ===        15/15 + 10/10 + 11/11 + 10/10
  boot/navigation/localisation/resume, settings switches, bilingual dictionary parity
```

```[EXECUTED]```

These are genuinely good tests for the engine and the protocol layer — real sockets, real privacy assertions, real invariant checks. They are the strongest asset in the repository and the reason the engine can be migrated incrementally rather than rewritten.

Two honest caveats:

- They are `fun main()` programs with hand-rolled `assertEquals`, not a test framework. **Correction (2026-12-17, re-verified):** an earlier draft of this audit claimed they set no failure exit code. They do — the assertion helpers throw `AssertionError`, which escapes `main` and exits 1. Verified by injecting a deliberate failure into the engine suite: the JVM exited 1, and the wrapper in `scripts/verify-suites.sh` propagated it. What was actually missing was any automation to run them, which M1 adds. `[EXECUTED]`
- The 500-match simulation reports **10 detective wins vs 440 joker wins** (the remaining 50 are a separate adversarial batch that is not counted). This is *not* a human balance measurement — the simulated detectives behave randomly — but it does mean the suite cannot be cited as evidence that the game is balanced. **Balance is an open product question, not a settled one.**

---

## 4. Architecture as built

```
┌─────────────────────────── Android APK (com.detectivegenius, v1.0.1) ───────────────────────────┐
│                                                                                                 │
│  MainActivity.kt (605 lines)  —  android.app.Activity                                           │
│      │                                                                                          │
│      ├── WebView ──► file:///android_asset/www/index.html   (10,678 lines)                      │
│      │                    ├── dg/*.js   2,033 lines   ← game state machine + rules here          │
│      │                    ├── dg/*.css  2,462 lines   ← visual system + Persian/RTL             │
│      │                    └── dictionary: 524 fa / 524 en keys (parity enforced by jsdom)        │
│      │                                                                                          │
│      └── @JavascriptInterface bridge — 22 methods                                               │
│              startHostServer / stopHostServer / syncRoomState / getRoomState                    │
│              drainPendingJoins / drainPendingActions / scanLocalRooms                           │
│              httpRequest (LAN only) / vibrate / shareRoom / getPlatform / getGatewayIp …        │
│                     │                                                                            │
│                     ▼                                                                            │
│  Kotlin: core (model+protocol) · game-engine (assignment/rules/state) · networking              │
│          (discovery/server/client) · design-system/avatar     ← 16 files, 4,298 lines           │
│                                                                                                 │
│  Also compiled but unreachable: DetectiveGeniusApp.kt (not declared in the manifest)             │
└─────────────────────────────────────────────────────────────────────────────────────────────────┘

  NOT in the APK, not buildable, never executed:
      ui/screens/*.kt (15 files) · viewmodel/GameViewModel.kt · navigation/Screen.kt
      design-system/{audio,components,theme}                        ← 20 files, 2,895 lines

  Outside the app entirely:
      web-preview/server.js — Node server with its own in-memory `rooms` Map (a THIRD implementation)
```

### The three realities

| | Where | Runs? | Rules implemented? | Ships? |
|---|---|---|---|---|
| **A. WebView app** | `app/src/main/assets/www/` | yes | yes, in JavaScript | **yes** |
| **B. Compose app** | `app/src/main/kotlin/.../ui/` | never | via `GameViewModel` (dead) | no |
| **C. Web preview** | `web-preview/server.js` | dev only | its own room store | no |

This is the single most important fact for the V2 plan: **there is no client to "rewrite" — there are two abandoned clients to replace and one working one to port.** The React client becomes reality **A**'s successor (the only behavior users have actually seen), while **B** and **C** are deleted, not migrated. Keeping them "just in case" would preserve the third source of truth the brief forbids.

---

## 5. Code inventory

Total tracked Kotlin: **38 files, 8,812 lines**.

**Compiled into the APK — 16 files, 4,298 lines** `[EXECUTED]`

```
app/…/MainActivity.kt (605)          core/kotlinx/** (hand-written stubs)
app/…/DetectiveGeniusApp.kt (28)     core/model/**, core/protocol/**
game-engine/assignment/**            game-engine/rules/**   game-engine/state/ (1,040)
networking/discovery|server|client   design-system/avatar/**
```

**Not compiled into the APK — 22 files, 4,514 lines**, of which:

| Class | Files | Lines | Status |
|---|---|---|---|
| Compose screens `ui/screens/*` | 15 | 2,127 | **unbuildable** (needs Compose compiler + AAR deps) |
| `viewmodel/GameViewModel.kt` | 1 | 193 | depends on Compose screens |
| `navigation/Screen.kt` | 1 | 18 | navigation graph for a UI that never mounts |
| `design-system/{audio,components,theme}` | 4 | 457 | Compose UI + theme tokens |
| `EngineTestSuite.kt` | 1 | 1,124 | **live** — executed separately, 23/23 |
| `NetworkTestSuite.kt` | 1 | 495 | **live** — executed separately, 10/10 |

So "dead" is precisely **20 files / 2,895 lines**. The two test suites are healthy out-of-band executables and must be preserved (§§17.1, 17.9 of the brief).

Probe evidence for "unbuildable":

```
$ kotlinc app/…/ui/screens/HomeScreen.kt -d /tmp/probe
121 errors: unresolved reference 'androidx' (…)
```
```[EXECUTED]```

Furthermore `gradlew` exists but `gradle/wrapper/` contains **only `gradle-wrapper.properties`** — no wrapper jar — so the Gradle path cannot be executed without a network bootstrap, and `./gradlew` will fail. There is no `environment` in which the Compose layer can be compiled today.

**Judgement:** these 2,895 lines are not an asset to port. They are a design reference at best. Preserving them costs maintenance forever and buys nothing, because the V2 client is React — the Compose code would be deleted either way. Recommendation: **freeze them in place for Phase 0/1, delete in the Phase 3 PR that lands the React shell**, with the deletion called out in the changelog. Do not delete during Phase 0 (brief §11).

---

## 6. Game-rules duplication — the structural risk

| Rule | Kotlin (`ValidationRules.kt`) | JavaScript (`index.html`) | Agree? |
|---|---|---|---|
| Base wrong guesses G | `(N + 3) / 4`, note says `ceil(N*0.25)` | `Math.ceil(N * 0.25)` | ✅ identical for all N ≥ 1 |
| Elimination threshold | `G + 1` | `calculateBaseAllowedWrongGuesses(N) + 1` | ✅ |
| Collective penalty | `ceil(N/2)` | `Math.ceil(originalPlayerCount / 2)` | ✅ |
| Round duration | engine rule (N × 5 min) | `20*60` for the default N=4 | ✅ for N=4 |
| Round/phase state machine | `DetectiveGameEngine` (1,040 lines) | `currentRound`, `roomStartTime`, overtime counters | ⚠️ **two implementations** |

```[READ]```

They agree **today**. That is the good news and the trap: nothing in the repository forces them to keep agreeing. There is no shared fixture, no golden-vector file, and no test that runs the Kotlin engine and the JS engine against the same scenario. A one-line change to either side silently forks the game.

For V2 this settles an architectural question the brief left implicit:

> **"Never duplicate game rules in the frontend" is not satisfiable by discipline — it requires the rules to be physically absent from the frontend.**

The React client must contain a *view* of state and *intents*, never a formula. That is achievable only when the engine is compiled to the same platform as the UI (Kotlin/Wasm or Kotlin/JS) or when the host owns every calculation and the client only renders. §6 of the plan addresses this; the current JS formulas must be deleted, not ported.

---

## 7. Documentation vs reality

| Claim in repo | Reality | Verdict |
|---|---|---|
| `LEGACY_BASELINE.md`: engine tests = "21 test suites passing" | 2 executable suites, 33 test functions + 4 jsdom suites (46 assertions) | **wrong count** |
| `LEGACY_BASELINE.md`: release APK SHA-256 `e756dbc7…` | On-disk artifact is `43eac3f0…`; GitHub releases v1.0.0/v1.0.1 carry **0 assets** | **unverifiable / stale** |
| `LEGACY_BASELINE.md`: baseline commit `d027ab8`, branch `arena/664bbefb…` | Both **exist on GitHub** (PR #28 merge; branch is 0 ahead / 13 behind main) | ✅ accurate |
| `SYSTEM_OVERVIEW.md`: Postgres, Redis, Netty, iOS + Desktop clients | None of these exist anywhere in the tree | **aspirational** |
| `API_CONTRACTS.md` / `DATA_MODEL.md`: `/api/v2/...`, WSS, accounts, ledger, clubs | No server, no schema, no accounts, no DB | **specification, not implementation** |
| `ENGINEERING_AUDIT.md` SEC-01: passwords "externalized via environment variables with secure fallbacks" | Env vars exist **with the real password as the literal fallback**, and `build-apk.sh:24` is a hardcoded constant | **FALSE — not remediated** |
| `ENGINEERING_AUDIT.md` SEC-02/03: session auth, 1 MB payload cap, rate limits | Verified in source and covered by passing network tests | ✅ accurate |
| SEC-04: WebView restricted to `file:///android_asset/`, httpRequest LAN-only | Consistent with source | ✅ accurate |
| `AGENTS.md`: engine has zero Android/network deps, deterministic, JVM-testable | Holds — engine compiles and runs standalone | ✅ accurate |
| `AGENTS.md`: "100% testable on pure JVM" | True, but only as a `fun main()` binary | ⚠️ overstated |
| `README.md`: `gradle :app:assembleDebug` | Wrapper jar missing; Gradle path never used for releases | **misleading** |
| "Compose UI" implied by `app/build.gradle.kts` (Compose deps present) | Compose is in the Gradle config only; the runtime is a WebView | **misleading** |

`[EXECUTED]` for the branch/commit/APK rows; `[READ]` for the rest.

**Rule for the rest of V2:** documents in `docs/architecture/` that describe the *target* must be labelled **Target** and documents that describe *reality* must be regenerated from verified evidence (as this file is). Two of the rows above have been corrected in place; see §7.1.

### 7.1 Corrections applied by this audit

- `docs/ENGINEERING_AUDIT.md` SEC-01 — status changed from *Fixed* to *Open*, because the fallback defaults ship the real password.
- `docs/architecture/LEGACY_BASELINE.md` — test-count and APK-hash claims replaced with the measured values.

No source or build file was modified.

---

## 8. Security — blocking findings

### SEC-01 (Critical, **open**) — release signing identity is public

| Item | Location | Consequence |
|---|---|---|
| Release keystore | `keystore/detectivegenius-release.jks` (committed) | Anyone can sign an APK that Android accepts as an update to `com.detectivegenius` |
| Release password | `build-apk.sh:24` `KEY_PASS="DetectiveGeniusRelease2026!"` | …and the key can be unlocked |
| Gradle fallback | `app/build.gradle.kts:28,30` `?: "DetectiveGeniusRelease2026!"` | Secret also bypasses the "env-var" mitigation |
| Debug keystore | `keystore/debug.keystore` (committed) | Low impact; still bad hygiene |
| Branch/repo visibility | Public repository | Password is in **git history forever**, not just HEAD |

The signing certificate is `CN=Detective Genius, O=Detective Genius Games, L=Nuremberg, C=DE`. An attacker with this key can distribute a malicious build that installs over a legitimate one without a signature error — the classic supply-chain takeover.

**Treat as compromised (brief §13).** Remediation, in order:

1. **Do not publish any further build signed with this key.** The committed `release/*.apk` are already signed with it; they must not be uploaded to Play.
2. **Enrol `com.detectivegenius` in Play App Signing** (if not already) so Google holds the upload lineage and the leaked key can be rotated without breaking installs of the existing package. This is the only rotation path that preserves the package identity, which brief §17.2 forbids changing.
3. Generate a new upload key, store it **outside the repository**, inject through CI secrets.
4. `git rm --cached` both keystores, add `*.jks`/`*.keystore` to `.gitignore`, and rotate any secrets that ever shared a repository with them.
5. Because the password is in public history, step 3 must assume the *old* key is fully known; rotation is mandatory, not optional.

**Not done unilaterally in Phase 0, deliberately.** Deleting the keystore breaks `./build-apk.sh` (the brief requires the legacy to stay buildable), and generating a replacement rewrites the app's signing identity — an irreversible product decision that belongs to the owner. Phase 0 records the compromise; the owner decides the rotation path. Nothing in this audit touched the keystore, the passwords, or the release artifacts.

### Secondary findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| SEC-05 | Medium | Build downloads and executes unpinned third-party code at build time (`kotlin-compiler` from npm, `android.jar` from a personal GitHub repo, `bare-apk` from npm) | open — pin + verify checksums in V2 CI |
| SEC-06 | Medium | No CI means no enforced scanning, no secret detection, no gated review | open |
| SEC-07 | Low | `web-preview/server.js` binds a LAN server with an in-memory room store — dev-only, but it is a second server implementation that could drift into production | open — delete in V2 |
| SEC-08 | Low | `DetectiveNativeBridge.httpRequest` reachability is asserted LAN-only by scheme checks; covered by tests but not by an HTTP-layer allowlist | monitor |
| SEC-09 | Info | No PWA manifest or service worker exists, so "PWA" is currently an aspiration, not a state | tracked in plan M6 |

---

## 9. Kotlin Multiplatform readiness

The brief wants the engine shared across Android, iOS, and the web client. Today it is JVM-only and **cannot** be moved into a KMP source set as-is.

| Blocker | File | Why it blocks KMP |
|---|---|---|
| Hand-written `kotlinx.serialization` stub | `core/src/main/kotlin/kotlinx/serialization/Serializable.kt` | Shadows a real multiplatform library with a JVM-local fake; the real plugin will collide with it |
| Hand-written `kotlinx.coroutines` stub | `core/src/main/kotlin/kotlinx/coroutines/flow/StateFlow.kt` | Same — a local `StateFlow` cannot be a `commonMain` type |
| JVM-only networking | `networking/**` (OkHttp, `java.net`) | Belongs in `androidMain`/`jvmMain`, not `commonMain` |
| No `expect`/`actual` seams | engine uses `System.currentTimeMillis()` directly | Needs a `Clock` abstraction for determinism on JS/Native |
| No RNG abstraction | assignment solver takes seeds, but paths differ per platform | Needs `expect fun seedSource()` or injected RNG |
| No KMP Gradle build | root is `app/`-centric; `settings.gradle.kts` has no multiplatform plugin | Phase 2 must scaffold `:engine-core` from scratch |

**None of these is fatal** — they are ordinary extraction work — but they mean the "incremental migration" in the brief has a mandatory first step: **delete the fake `kotlinx` stubs and introduce real dependencies**, which touches every `@Serializable` class in `core/`.

An important consequence: the engine is currently *not* compilable to JavaScript/Wasm. Until it is, the React client physically cannot run the canonical rules, and any V2 client would have to either (a) duplicate rules — forbidden, or (b) run host-authoritative and remain network-only, which kills offline single-device play. This is the fork that decides the V2 architecture, and it must be decided **before** the React shell is built; it is D-1 in §14.

---

## 10. Networking — what is genuinely reusable

The host-authoritative design in `DetectiveHostServer.kt` is sound, tested, and worth migrating intact:

- Session authentication: `sessions[packet.sessionId] == packet.playerId`, rejecting `UNAUTHORIZED_SESSION` — verified by `testUnauthorizedSessionTokenRejection`.
- Rate limiting on guesses and chat — verified by `testRateLimitingOnGuessesAndChat`.
- 1 MB payload cap (HTTP 413) and bounded 200-item queues.
- Joker secrecy on the wire: `createClientView(playerId)` strips `jokerTarget`, `eligibleEliminationCount`, `jokerCompleteDatabase` — verified twice (engine + network).
- Private chat isolation — verified.
- Duplicate message protection, reconnection, host-authoritative round timeouts — all verified.

Limitations that matter for V2:

- It is **JVM-only** (OkHttp, raw sockets) and therefore Android/JVM hosts only. A browser host cannot run it, so *browser LAN hosting is not an initial requirement* (confirmed with the owner).
- Browser **joining** is a different question: the client needs the same protocol over a transport a browser permits. That must be proven by prototype (M4) before it is promised anywhere user-visible.
- The engine's state machine is duplicated in JS (§6), so today the Kotlin host applies rules the JS client also applies. Two writers of the same truth is the exact defect brief §17 forbids.

---

## 11. Frontend & i18n assets worth carrying into V2

Genuinely valuable and portable:

- **The bilingual corpus.** 524 Persian / 524 English keys with enforced parity, 522 hooked DOM nodes, 21 placeholders, a `dg:language` change event. The *strings* are the asset; the string-swapping mechanism is not.
- **The regression bar.** Four jsdom suites currently assert: no Persian text in English mode, no Latin word outside an allowlist in Persian mode, hidden modals translated, script-built panels following the switch. These assertions should be **ported to the React codebase**, because they encode the owner's standing requirement that neither mode ever mixes languages.
- **Visual language.** 2,462 lines of CSS (noir palette, RTL handling, night/lamplight switches) is a design reference for Tailwind tokens — reference, not source.

Not portable: the DOM-rewriting runtime, the global `let` state, the inline `<script>` architecture, the duplicated rules.

---

## 12. What V2 builds vs. reuses

| Component | Reuse | Build |
|---|---|---|
| Assignment solver, mystery validator, rules, engine state | ✅ lift to KMP, keep tests | — |
| Protocol DTOs, session auth, privacy views | ✅ keep, retarget | — |
| `DetectiveHostServer` | ✅ move to `jvmMain`/`androidMain` | — |
| Engine + network test suites | ✅ keep, add exit codes, run in CI | — |
| Bilingual copy corpus | ✅ extract to JSON resource | — |
| Language-mixing assertions | ✅ port to React | — |
| Noir CSS | reference only | ✅ Tailwind design tokens |
| WebView shell, `index.html`, `dg/*.js` | ❌ delete after parity | — |
| Compose screens + viewmodel (2,895 lines) | ❌ delete | — |
| `web-preview/server.js` | ❌ delete | — |
| React + TS + Vite + Zustand + i18next client | — | ✅ M3 |
| KMP engine build (common/android/jvm) | — | ✅ M2 |
| Capacitor Android/iOS shells, `com.detectivegenius.online` | — | ✅ M5 |
| PWA manifest + service worker | — | ✅ M6 |
| CI (build, test, secret scan, release) | — | ✅ M1 |

---

## 13. Risk register

| ID | Risk | Sev | Mitigation | Owner |
|---|---|---|---|---|
| R-1 | Leaked release key used to publish a malicious update | **Critical** | Play App Signing rotation before any release (§8) | **Owner decision** |
| R-2 | Rules drift between Kotlin engine and JS client during migration | High | Delete JS rules in the same PR that lands the shell; golden-vector fixtures | Eng |
| R-3 | KMP extraction stalls on the fake `kotlinx` stubs | High | M2 deletes stubs first, then adds `@Serializable` via plugin | Eng |
| R-4 | React client cannot run canonical rules (no Wasm yet) → pressure to duplicate | High | Decide D-1 before M3 | Owner + Eng |
| R-5 | iOS cannot be built or verified in this environment | Medium | No cross-platform claim until a real device build exists (brief §17.8) | Eng |
| R-6 | Non-reproducible builds make release verification impossible | Medium | Pin toolchains, lockfiles, checksums in CI | Eng |
| R-7 | Users lose progress on rename to `com.detectivegenius.online` | Medium | V2 installs side-by-side; no migration of V1 storage; document it | Eng |
| R-8 | Deleting WebView app before parity | High | Parity checklist + one release cycle with V1 still installable (brief §17.1) | Eng |

---

## 14. Decisions required before Phase 1

| ID | Decision | Why it blocks | Options |
|---|---|---|---|
| **D-1** | Where do the canonical rules execute in the React client? | Determines the whole client architecture and whether offline single-device play survives | (a) KMP → Wasm, rules run in-browser; (b) host-authoritative only, no browser single-device play; (c) rules stay JVM, browser client is online-only |
| **D-2** | How is the compromised key rotated? | R-1; cannot be self-served by an agent | Play App Signing enrolment vs. new identity (rejected — brief §17.2) |
| **D-3** | Is iOS in scope for the first V2 milestone set? | Cannot be verified here; claiming support without a device build violates §17.8 | Ship Android + PWA first; iOS shell as M7 with device gate |
| **D-4** | Does V2 keep the pass-the-phone single-device mode? | It is a *shipped* V1 feature; Phases must not silently drop mechanics (§17.6) | Keep (default) / drop with explicit changelog |
| **D-5** | Bilingual default + RTL: Persian-first or locale-detected? | Affects first paint and test matrix | Persian-first default, locale override |

---

## 15. Phase 0 exit criteria

| Criterion | Status |
|---|---|
| Default branch identified and audited | ✅ `main` @ `2981268` |
| Documented V2 branch located | ✅ `arena/664bbefb…` exists, fully merged, 0 ahead |
| PR history reviewed | ✅ #26–#40 all merged; 36 stale branches on origin |
| Actual Android build pipeline identified | ✅ `build-apk.sh`, 6 stages, bootstrapped toolchain |
| Build executed and verified | ✅ 3.3 MB APK, v2/v3 signatures valid, 4-byte aligned |
| Engine dependencies understood | ✅ JVM-only; fake `kotlinx` stubs; KMP blockers listed |
| Networking/protocol audited | ✅ session auth, rate limits, 1 MB cap, privacy views — all tested |
| Visual system audited | ✅ CSS reference only; 2,462 lines |
| Compose prototypes assessed | ✅ unbuildable dead code (121 unresolved refs) |
| Unused/duplicated code inventoried | ✅ 20 files / 2,895 lines dead; 3 product implementations |
| Security/signing issues documented | ✅ SEC-01 escalated as blocking (§8) |
| Legacy baseline recorded with evidence | ✅ §3 |
| Build verification report | ✅ §3 (this document) |
| V2 implementation plan | ✅ `docs/migration/V2_IMPLEMENTATION_PLAN.md` |
| **No architectural change made in Phase 0** | ✅ docs-only diff |

---

## Appendix A — reproduction commands

```bash
# build (takes ~2 min, downloads toolchain)
./build-apk.sh

# engine suite
mkdir -p /tmp/dg-engine && kotlinc $(find core/src/main/kotlin game-engine/src/main/kotlin -name '*.kt') -d /tmp/dg-engine
java -cp /tmp/dg-engine:$KOTLIN_LIB/kotlin-stdlib.jar com.detectivegenius.gameengine.tests.EngineTestSuiteKt

# network suite
mkdir -p /tmp/dg-network && kotlinc $(find core/src/main/kotlin game-engine/src/main/kotlin networking/src/main/kotlin -name '*.kt') -d /tmp/dg-network
java -cp /tmp/dg-network:$KOTLIN_LIB/kotlin-stdlib.jar com.detectivegenius.networking.tests.NetworkTestSuiteKt

# frontend suites
cd tests/local-multiplayer && npm install && npm test

# inventory
diff <(git ls-files '*.kt') <(sed -n '/^kotlinc/,/^-d "/p' build-apk.sh | grep -o '[a-z-]*/src[^ ]*')
```
