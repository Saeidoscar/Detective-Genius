# Detective Genius V2 — Implementation Plan

**Status:** active — D-1 and D-4 decided 2026-12-17; M0 and M1 complete
**Prepared from:** `docs/architecture/PHASE_0_AUDIT.md` (evidence-based audit of `2981268`)
**Date:** 2026-12-17

---

## 1. What this plan is, and what it is not

This plan takes the repository from *"one shipping WebView app, one unbuildable Compose app, three rule implementations, no CI"* to the target in the brief: a React + TypeScript client on Android, iOS, and the web, over a shared Kotlin Multiplatform engine, host-authoritative, bilingual by construction.

It is **incremental**. V1 keeps shipping untouched throughout. Every milestone is independently reviewable and independently revertible.

It is **not** a rules rewrite. The engine that passes 23 tests today is the engine V2 ships — lifted, not rewritten.

Three principles follow directly from the audit and govern every milestone:

1. **Rules exist in exactly one place.** The `index.html` formulas are deleted, never ported (§6 of the audit).
2. **Nothing is called "supported" without an executed check.** No platform, feature, or flow enters the README until a test, a build, or a device run proves it.
3. **V1 is frozen, not modified.** No fix lands in `app/src/main/assets/www/` unless it is a security fix, and none lands before parity.

---

## 2. Target shape

```
detective-genius/
├── apps/
│   ├── client/                  React + TS + Vite + Zustand + i18next  (M3)
│   │   ├── src/ui, src/state, src/i18n, src/net, src/design
│   │   └── public/manifest.webmanifest + sw.ts  (M6)
│   └── client-android|ios/      Capacitor shells, appId com.detectivegenius.online (M5)
├── packages/
│   ├── engine-core/             KMP: commonMain = rules/state/assignment   (M2)
│   │   ├── commonMain          pure Kotlin, zero platform deps
│   │   ├── commonTest          ported from EngineTestSuite (parity fixtures)
│   │   ├── jvmMain / androidMain
│   │   └── jsMain / wasmJsMain  ← the D-1 decision
│   ├── protocol/                KMP DTOs (moved from core/protocol)
│   └── net-host/                JVM/Android DetectiveHostServer (moved, unchanged)
├── legacy/                      ← V1 moved here verbatim in M8, still buildable
│   ├── app/  core/  game-engine/  networking/  build-apk.sh  release/
└── .github/workflows/           CI from M1
```

Until M8, **nothing moves**. V2 is built alongside; `legacy/` is a rename performed only after parity, and `build-apk.sh` must keep working from its new home.

---

## 3. Milestones

Each milestone has a gate. A milestone is not done until its gate is green and recorded in the PR description.

### M0 — Phase 0 audit ✅ (this PR)

**Deliverables:** audit report, build verification, this plan, corrected false claims.
**Gate:** docs-only diff; `./build-apk.sh` still succeeds; both Kotlin suites still pass; `git status` clean after the build.
**Non-goals:** no source change, no keystore change, no deletions.

---

### M1 — Safety net before any code moves ✅ (complete)

**Goal:** make the existing behavior observable and protected, so later changes can be proven safe.

**Landed:**
- `scripts/toolchain.env` — every tool pinned (kotlinc 2.5.0, jdk4py 25.0.5.1, apkutils 4.1.0, bare-apk 0.2.0, `android-platforms` at commit `1e98db1`). `build-apk.sh` refuses to run without it.
- **Reproducible builds proven**: three builds produced identical `d148e27f…`, including one after deleting `tools/` and `build/` so every download re-ran. CI now builds twice and fails on any difference.
- `scripts/verify-suites.sh` — one command, one exit code for all three suites; verified to exit 1 when an assertion is deliberately broken.
- `scripts/check-secrets.sh` + dated waiver list — fails on tracked keystores and literal credentials, with SEC-01 waived only until 2027-01-31.
- `.github/workflows/ci.yml` — suites, two-build reproducibility, signature/payload checks, secret scan, artifact upload.
- `docs/architecture/BUILD.md` — how the real build works, and what a green build does not prove.

**Correction recorded:** the audit's claim that the Kotlin suites set no failure exit code was wrong — they throw, and exit 1. See `PHASE_0_AUDIT.md` §3.3.

| Task | Detail |
|---|---|
| CI workflow | `.github/workflows/ci.yml`: build APK, run engine suite, run network suite, run 4 jsdom suites, upload artifacts |
| Test harness wrapper | The suites are `fun main()` with no exit code — add a thin runner that scans output for failures and exits non-zero. Do **not** rewrite the tests. |
| Secret scan | `gitleaks` on full history; **expect SEC-01 to fail** and record it as a known, tracked exception until M7 |
| Dependency pinning | Lock `kotlin-compiler`, `bare-apk`, `android.jar` versions + checksums; make the build reproducible; assert artifact hash stability across two runs |
| Baseline capture | Store the four suite outputs as the V1 behavior baseline for later parity comparison |

**Gate:** CI green on `main`; a deliberately broken test turns CI red; two consecutive builds produce identical SHA-256.
**Why first:** without exit codes and reproducibility, every later "it still works" claim is an opinion.

---

### M2 — Extract the engine into KMP (no behavior change)

**Goal:** the canonical rules compile as a multiplatform library and the existing tests still pass, unchanged in meaning.

1. Create `packages/engine-core` with `commonMain` containing `assignment/`, `rules/`, `state/`.
2. **Delete the fake `kotlinx` stubs** (`core/src/main/kotlin/kotlinx/**`) and depend on real `kotlinx-serialization` + `kotlinx-coroutines-core` with the plugins applied. This is the largest mechanical change in the project: every `@Serializable` class in `core/` must recompile against the real library.
3. Introduce the two seams the engine needs to be platform-neutral:
   - `interface Clock { fun now(): Long }` — replaces direct `System.currentTimeMillis()` calls (stale-callback protection must be re-verified).
   - `interface RandomSource { fun nextInt(bound: Int): Int }` — so `AssignmentSolver` seeds are reproducible identically on JVM, Android, JS, and Native.
4. Convert `EngineTestSuite.kt` → `commonTest` with real assertions and exit codes. Add **golden-vector fixtures**: for a fixed seed and a fixed action script, a JSON of the resulting state. These fixtures are the contract between engine versions and between platforms.
5. `packages/protocol` gets the DTOs; `packages/net-host` keeps `DetectiveHostServer` on `jvmMain`/`androidMain` untouched.

**Gate:**
- `./gradlew :packages:engine-core:allTests` green on **JVM and JS** (the JS target is what makes D-1 option (a) possible).
- Golden vectors identical across JVM and JS.
- `./build-apk.sh` still succeeds and still embeds the same engine behavior (run the old suite from the old path against the new artifact).
- Zero diffs in rule formulas — grill this in review.

**Risk:** the `kotlinx` stub removal can cascade into hundreds of compile errors. Mitigate by doing it in one PR that compiles only `engine-core`, before touching `app/`.

---

### M3 — The React client shell (one screen that is real)

**Goal:** a working client architecture with **no game logic**, proving the stack.

1. Scaffold `apps/client`: Vite + React + TS (strict), Zustand stores, i18next with the **extracted V1 corpus** (524×2 keys → JSON), Tailwind tokens from the noir CSS.
2. Three screens only: Home, Lobby (create/join), and a read-only "table" that renders a state object it is *given*. No rules, no timers, no scoring — assert this in review: grep the client for arithmetic thresholds and expect zero hits.
3. A `MatchTransport` interface with two implementations: `InMemoryTransport` (drives the UI from recorded engine snapshots — also the Storybook for every later screen) and `WebSocketTransport` (stub until M4).
4. Port the language-mixing assertions from jsdom to Vitest + Testing Library: English mode contains no Persian codepoints outside an allowlist; Persian mode contains no Latin words outside an allowlist; no mixed strings in either direction.

**Gate:** `pnpm test` green including the two language assertions; Lighthouse PWA-installable check deferred to M6; bundle under a stated budget; **zero game constants in `apps/client`**.

---

### M4 — Live networking + the browser-join prototype

**Goal:** answer the question the brief says must be proven before it is promised.

1. **Prototype first:** throwaway spike (not shipped) testing whether a browser client can join a host on the LAN given mixed-content, insecure-context, and mDNS/WS constraints. Report pass/fail with the exact browser/OS matrix.
2. If it passes: define `WebSocketTransport` over the existing protocol; the host remains `packages/net-host` on Android/JVM.
3. If it fails: the browser client is **online-only through a relay** or **not offered for LAN join** — and the docs say so plainly. No silent fallback, no "coming soon".

**Gate:** either a working browser-joins-Android-host demo with recorded evidence, or a written NO-GO that changes the product docs. **Both outcomes are success; pretending is failure.**

---

### M5 — Capacitor Android shell, side-by-side with V1

**Goal:** V2 installs next to V1 without touching it.

| Item | Requirement |
|---|---|
| `applicationId` | `com.detectivegenius.online` — **never** `com.detectivegenius` (brief §17.2) |
| Signing | New key, generated outside the repo, injected by CI secrets; never committed |
| Storage | Namespaced separately; **do not migrate V1 local storage** (different app, different data) |
| Native modules | Vibrate, share, LAN discovery — thin bridges only; no game logic in native code |
| Build | Gradle + Capacitor in CI; the legacy `build-apk.sh` path stays untouched for `legacy/` |

**Gate:** both APKs install simultaneously on one device; V1 data intact after installing and uninstalling V2; V2's package name and signing cert verified with `apksigner` output in the PR.

---

### M6 — PWA

**Goal:** installable web build with an honest offline story.

- `manifest.webmanifest` (no V1 equivalent exists today — this is greenfield).
- Service worker: app-shell caching only. **Multiplayer is never cached**; a stale game state is worse than an offline error.
- Offline = pass-the-phone only (if D-4 keeps it), with an explicit "offline" badge in the UI.

**Gate:** installable on Chrome Android; a documented, tested offline path; no cached API/socket responses (assert in a test).

---

### M7 — Release readiness + the signing decision

**Goal:** close the one blocking finding.

1. Execute D-2: Play App Signing enrolment and upload-key rotation; document the lineage in `SECURITY_THREAT_MODEL.md`.
2. Remove keystores from the index, add ignore rules, rotate anything co-located with them.
3. Add release workflow: tag → build → sign → verify → attach artifact → record SHA-256 in the release notes (so a hash finally means something).
4. Update `SECURITY_THREAT_MODEL.md` with the actual mitigation state, not the intended one.

**Gate:** `gitleaks` clean on new commits; a signed release artifact produced only by CI; a documented rotation record.

---

### M8 — Parity, then retire V1

**Goal:** delete the second and third implementations, in that order.

1. Build a **parity checklist** covering every flow users have today: onboarding, room create/join, question authoring, answering, handoff gates, mystery board, package viewer, secret accusation, will, elimination, victory, settings switches, language switch, resume-after-kill. Each row: V1 evidence vs V2 evidence.
2. Play a full match on V2 with the checklist. Real devices. No mocks.
3. `git mv` the V1 tree to `legacy/`, fix `build-apk.sh` paths, confirm it still builds.
4. Delete `index.html`, `dg/*.js`, the Compose screens + viewmodel + design-system (2,895 lines), and `web-preview/server.js`.
5. Changelog entry naming exactly what was removed and why.

**Gate:** parity checklist fully green; V1 buildable from `legacy/`; repository contains exactly **one** rules implementation (`grep -r "ceil(N" apps/ → 0 hits`).

---

## 4. What is explicitly out of scope

- Rewriting the game rules, mystery content, or scoring.
- A backend, accounts, economy, or social features from `DATA_MODEL.md` / `API_CONTRACTS.md` — those remain **unimplemented specifications** and must stay labelled as such.
- Desktop clients.
- Any Compose migration (the Compose layer is deleted, not evolved).
- Changing `com.detectivegenius` in any way.
- Any "iOS supported" claim before a device build exists.

---

## 5. Testing strategy

| Layer | Tool | Gate |
|---|---|---|
| Engine rules | `commonTest` + golden vectors | must pass on JVM **and** JS |
| Protocol/privacy | existing network suite, ported | Joker data never in a detective view |
| Client logic | Vitest + Testing Library | no rule arithmetic present |
| Language purity | ported jsdom assertions | 0 mixed strings, both directions |
| Visual | InMemoryTransport stories | every screen renders from a snapshot |
| End-to-end | Maestro/Detox or manual matrix | one full match per platform |
| Builds | CI + reproducible hash | two builds, one hash |

The existing suites are the crown jewels: they must be **ported with their assertions intact**, and any assertion dropped must be justified in the PR body.

---

## 6. The D-1 fork, spelled out

Everything in M3 depends on it.

| Option | Client gets rules via | Offline single-device? | Browser LAN host? | Cost |
|---|---|---|---|---|
| **(a) KMP → Wasm** | compiled engine in the browser | ✅ yes | still needs transport work | engine must reach `wasmJsMain` — the M2 JS target proves feasibility |
| **(b) Host-authoritative only** | never; client renders snapshots | ❌ no | ❌ no | simplest, but drops a shipped V1 mode and requires network for everything |
| **(c) Hybrid** | Wasm for offline/pass-the-phone, host for LAN | ✅ yes | ❌ no | two code paths in the client — the duplication risk returns at the transport layer |

**Decided: (a), 2026-12-17.** It is the only option that keeps the shipped offline mode *and* satisfies "rules exist once". Its feasibility gate is M2's JS test target: if the engine cannot run on JS/Wasm, the decision must be revisited immediately — not after the client is half-built.

---

## 7. Sequencing rules

- **M1 before M2.** No refactor without a red/green signal.
- **M2 before M3.** The client's architecture depends on whether it can run rules.
- **M4 prototype before any UI promises LAN join.**
- **M8 last.** Deletion is a reward for parity, not a starting move.
- Security work (M7) may be pulled **earlier** at any time if a release is contemplated — it does not depend on any other milestone.

---

## 8. Open product questions (from the audit)

| # | Question | Blocks |
|---|---|---|
| Q-1 | Is the current detective/joker win ratio acceptable? Simulation says 10/440 for random agents. | M8 parity expectations |
| Q-2 | `DetectiveGeniusApp.kt` is compiled but not in the manifest — dead, or intended as the V2 entry point? | M5 (answer: dead; delete with the rest) |
| Q-3 | Are the committed patent PDFs/DOCX part of the product or archival? They bloat the repo and belong in a release asset. | housekeeping |
| Q-4 | 36 stale `arena/*` branches on origin — delete merged ones? | housekeeping |

---

## 9. Decisions needed to start M1

| ID | Decision | Recommended |
|---|---|---|
| D-1 | Where do the rules execute in the React client? (§6) | **DECIDED 2026-12-17: (a) KMP → Wasm.** M2's JS target is now a hard gate, not an option. |
| D-2 | Rotation path for the compromised key | Play App Signing + new upload key |
| D-3 | iOS in the first milestone set? | No — shell in M7+, device-verified |
| D-4 | Keep pass-the-phone single-device mode? | **DECIDED 2026-12-17: keep.** It is a shipped V1 mode and part of the parity checklist in M8. |
| D-5 | Default language + RTL policy | Persian-first, locale override |

D-2 (key rotation) is now the only blocking decision for release work; M2 onward can proceed without it, but M7 cannot. D-3 and D-5 are needed before M5 and M3 respectively.
