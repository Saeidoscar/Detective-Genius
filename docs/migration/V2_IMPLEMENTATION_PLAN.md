# Detective Genius V2 — Implementation Plan

**Status:** active — M0–M7 merged; M8 harness landed, device gate open (0/21 parity rows). Every open issue and deferred item is tracked in
[`../KNOWN_ISSUES.md`](../KNOWN_ISSUES.md) — D-1 and D-4 decided 2026-12-17; M0 and M1 complete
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
│   └── engine-core/             KMP — model + protocol DTOs + rules + state   (M2 ✅)
│       ├── commonMain           pure Kotlin, zero dependencies, zero platform APIs
│       ├── commonTest           EngineTestSuite, 23 tests, 500-match simulation
│       └── build.gradle.kts     targets: jvm, js(IR), wasmJs   ← D-1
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

### M2 — Extract the engine into KMP (no behavior change) ✅ (complete)

**Landed:** `packages/engine-core` (KMP: jvm, js, wasmJs) now owns the rules. `core/` and `game-engine/` are gone; `scripts/verify-targets.sh` compiles `commonMain` with both the JVM and JS compilers and fails on any platform leak. 32 `synchronized` call sites became an injected `Lock` seam (required, not defaulted — the host passes a `ReentrantLock`), the JVM clock became `kotlin.time.Clock` + `TimeSource.Monotonic`, and the 70 decorative `@Serializable` annotations plus both `kotlinx` stubs were deleted. Engine suite: 23/23, with the 500-match simulation reproducing its previous 10/440 result exactly. Legacy APK still builds; reproducibility preserved (`f392aa73…` twice). See `ADR-0007`.

**Not** done here, and stated plainly: JS/Wasm **execution** of the suite. The bundled CLI cannot emit a runnable JS bundle and Gradle needs Maven. That is an M3 gate.


**Goal:** the canonical rules compile as a multiplatform library and the existing tests still pass, unchanged in meaning.

**Gate:** engine compiles for JVM **and** JS (met, via `scripts/verify-targets.sh`); the same suite still passes on JVM (met, 23/23, identical simulation output); legacy APK still builds and stays reproducible (met).

**Risk (realised, and handled):** deleting the `kotlinx` stubs broke `networking/`, which uses `StateFlow` in `DetectiveClient` and `@Serializable` in `LocalDiscoveryManager`. The discovery annotation was decorative and went too; the coroutines shim survives as a JVM-only file in `networking/` with a comment explaining its scope and its removal ticket.

---

### M3 — The React client shell ✅ (complete)

**Landed:** `apps/client` — React 18 + TS (strict) + Vite + Zustand + i18next, three screens (Home, Lobby, Table). The V1 translation corpus was **extracted, not retyped**: 524/524 keys with parity, plus 15 new keys (539 each). `MatchTransport` seam with `InMemoryTransport` (tests/dev) and a `WebSocketTransport` that throws rather than faking a match. 12 tests: language purity in both directions on every screen, snapshot-driven rendering, and a guard that fails if rule logic enters the client. 95.5 KB gzipped against a CI-enforced 150 KB budget. See `ADR-0008`.

**Found and fixed:** one genuine mixed-language label inherited from V1 (`host_room_id_label`). The strict Persian test caught it; 29 further legacy strings still contain Latin tokens and are listed in `ADR-0008` for triage before the screens that use them ship.


**Goal:** a working client architecture with **no game logic**, proving the stack.

**Gate:** met — tests green including both language assertions; bundle budget enforced in CI; **zero game constants in `apps/client`** (enforced by test, and the test was verified to fail). PWA installability remains an M6 gate.

---

### M4 — Browser-join prototype ✅ (complete — result: NO-GO for the browser path)

**Outcome:** the real host server, driven by a real Chromium 131, proved that an
HTTPS page **cannot** reach a plain-HTTP LAN host (mixed content, blocked by the
browser), that a plain-HTTP LAN page *can* (with CORS `*`, but is not a secure
context so no PWA/service worker), and that the protocol itself is browser-clean
(join → poll → action → ping, all 200). Conclusion: **LAN multiplayer is
native-shell-first; the web client is online-only.** See
`docs/architecture/prototypes/BROWSER_LAN_JOIN.md` and `ADR-0009`.

Also corrected: the plan assumed a WebSocket transport. The implemented transport
is **HTTP polling**, which the host already serves — no WS server will be written.


**Goal:** answer the question the brief says must be proven before it is promised.

**Gate:** met — a written, evidence-backed NO-GO that changes the product docs, plus
a working browser-driven protocol demo. Both outcomes the plan allowed for, recorded
rather than glossed.

---

### M5 — Capacitor Android shell, side-by-side with V1 ✅ (shell built; device gate open)

**Goal:** V2 installs next to V1 without touching it.

**Promoted by M4 (ADR-0009):** this is now the *only* path to LAN multiplayer, not a
packaging detail. The shell must therefore provide the LAN transport: app-side HTTP
polling against `http://<host-ip>:<port>` with the server-assigned `playerId`. It must
be verified on a real device — browser-policy conclusions do not transfer to native
HTTP without a device run.

| Item | Requirement |
|---|---|
| `applicationId` | `com.detectivegenius.online` — **never** `com.detectivegenius` (brief §17.2) |
| Signing | New key, generated outside the repo, injected by CI secrets; never committed |
| Storage | Namespaced separately; **do not migrate V1 local storage** (different app, different data) |
| Native modules | Vibrate, share, LAN discovery — thin bridges only; no game logic in native code |
| Build | Gradle + Capacitor in CI; the legacy `build-apk.sh` path stays untouched for `legacy/` |

**Done:** `apps/client/android/` scaffolded with `applicationId com.detectivegenius.online`,
env-driven signing (no committed key), cleartext granted by a documented network
security config, `androidScheme: 'http'` so the WebView's own mixed-content rule does
not block LAN calls, `VITE_LAN_JOIN` gating the join UI, and a `shell` CI job that
assembles an APK and verifies the package name with `aapt`. The LAN transport is wired:
`joinLanRoom()` + `normaliseHostAddress()`, 28 client tests. Details: `docs/architecture/SHELL.md`.

**Gate — split, honestly:** package identity and build are **verified in CI**; *both APKs
installing side by side, V1 data intact, and native HTTP reaching a real host* are **not
verified** — they need a device. Tracked as M5-1 in `docs/KNOWN_ISSUES.md`. Do not call the
shell device-supported until that row closes.

---

### M6 — PWA ✅ (installable + honest offline shell; offline *play* deferred to CLI-6)

**Goal:** installable web build with an honest offline story.

**Scope changed by M4 (ADR-0009):** the PWA is an **online** client. It cannot join a
LAN host — an HTTPS page calling `http://192.168.x.x` is blocked by the browser. Do not
promise LAN play in the PWA; that lives in the native shell (M5).

- `manifest.webmanifest` (no V1 equivalent exists today — this is greenfield).
- Service worker: app-shell caching only. **Multiplayer is never cached**; a stale game state is worse than an offline error.
- Offline = pass-the-phone only (D-4 keeps it), with an explicit "offline" badge in the UI.
- The "join a friend's phone" entry point is **absent** from the web build, not merely disabled.

**Done:** `manifest.webmanifest` (Persian-first, RTL, maskable icon, 157 KB of icons derived
from V1's 512px logo); a hand-written service worker whose one rule is *cache the shell,
never the game*; a build step that generates the precache list from the hashed bundle; an
offline banner whose copy a test forbids from promising offline play; `check:pwa` (7 static
invariants) and a **real-Chromium behaviour gate** in `tests/pwa/` (7 assertions: worker
activates, manifest valid, shell opens with the network cut, and `/api/*` fails offline
instead of replaying stale state, with zero extra server hits).

**Gate — split honestly:** installable ✅ (manifest + icons + standalone + worker active, verified
in Chromium); *no cached API responses* ✅ (proven by cutting the network); *no LAN-join affordance
in the web build* ✅ (M4/M5). **A documented, tested offline path** is met only in the sense that
the shell opens offline — **offline gameplay is not implemented**, because pass-the-phone needs
the engine in the client (CLI-6) and the flows themselves (CLI-3). The banner says exactly that,
and a test asserts it does not say more.

---

### M7 — Release readiness + the signing decision ✅ (pipeline built and exercised; key is owner action)

**Goal:** close the one blocking finding.

1. Execute D-2: Play App Signing enrolment and upload-key rotation; document the lineage in `SECURITY_THREAT_MODEL.md`. — **owner action, pending.** The lineage is documented in `docs/security/KEY_ROTATION.md`; the rotation itself has not happened.
2. Remove keystores from the index, add ignore rules, rotate anything co-located with them. — **blocked on 1 by design:** removing the key without rotation revokes nothing and breaks the V1 build. Prevention is in place instead (path-scoped waiver; a new keystore fails the scan).
3. Add release workflow: tag → build → sign → verify → attach artifact → record SHA-256 in the release notes (so a hash finally means something).
4. Update `SECURITY_THREAT_MODEL.md` with the actual mitigation state, not the intended one.

**Done:** `gitleaks` runs on the working tree with an allowlist that names and explains its
two exceptions; `scripts/check-secrets.sh` now scopes the keystore waiver to the two
pre-existing files (a new keystore fails immediately — negative-tested); the password was
redacted from three audit documents that republished it; `.github/workflows/release.yml`
signs only from secrets, verifies the certificate against `DG_UPLOAD_CERT_SHA256`, checks
the package id, and publishes with a SHA-256, refusing in five named situations; a
`dry-run` job signs a real release build with a throwaway key on every PR touching the
shell, closing TEST-4. Runbook: [docs/RELEASE.md](../RELEASE.md). Rotation record:
[docs/security/KEY_ROTATION.md](../security/KEY_ROTATION.md). The threat model was rewritten
to state implemented mitigations only, which surfaced **HOST-01** (the Joker's identity is
broadcast to every player).

**Gate — split honestly:** *gitleaks clean* ✅ and *a documented rotation record* ✅ (as a
plan, clearly marked PENDING). *A signed release artifact produced only by CI* is **not met**:
it needs the owner's upload key (D-2). The machine is built and proven to turn; the key is
still the owner's to turn. SEC-01 remains open until then.

---

### M8 — Parity, then retire V1 ⬜ (harness landed; device gate open — 0 of 21 rows played)

**Goal:** delete the second and third implementations, in that order.

1. Build a **parity checklist** covering every flow users have today. ✅
2. Play a full match on V2 with the checklist. Real devices. No mocks. ⬜ **not started — this is the gate.**
3. `git mv` the V1 tree to `legacy/`, fix `build-apk.sh` paths, confirm it still builds. ⬜ *planned and rehearsed, not performed.*
4. Delete the Compose screens, viewmodel and `web-preview/server.js`; **keep** `index.html` and `design-system/` (see D-6). 🟨 `web-preview/` deleted 2026-12-17; the Compose layer goes with the move in step 3.
5. Changelog entry naming exactly what was removed and why. ⬜

**Landed:** [`docs/qa/parity-checklist.json`](../qa/parity-checklist.json) is the checklist as data —
**21 parity rows + 1 V2-only row**, each with its V1 evidence (screens, modals, functions), its V2
evidence, a status and an open register item. [`docs/qa/PARITY_MATRIX.md`](../qa/PARITY_MATRIX.md) is
**generated** from it by `scripts/check-parity.mjs`; CI fails if the committed matrix is stale, so the
inventory cannot drift away from the code. The checker enforces the claims themselves: `parity`
requires a recorded device run, `verified-ci` requires a CI job that exists, every cited path must
resolve, every V1 screen must be claimed or explicitly exempted (no silent mechanic drops), V2 screens
in `App.tsx` must have components, the two language corpora must stay identical, and **V1's
`index.html` must still hash to the frozen value**. `scripts/test-parity-gate.sh` proves the gate can
fail — 9 mutations, each rejected (run in CI). `scripts/record-parity-run.mjs` is the recorder:
no `pass` without a device, a build and an evidence file that exists. `scripts/phase-m8-retire-v1.mjs`
prints the retirement plan and **rehearses it in a throwaway copy** — 11 assertions covering path
resolution in the build script, the suite runner, the jsdom harness, the gitleaks allowlist, the frozen
hash and the rule guard. Runbook for the device session: [`docs/qa/PARITY_RUNBOOK.md`](../qa/PARITY_RUNBOOK.md).

**What the checklist says, plainly:** 13 of 21 parity rows are *missing* (onboarding, question
authoring, answering, handoff, distribution, package viewer, chat, accusation, will, victory, settings,
resume, host authority); 6 are *partial* (home, create room, join, lobby, board, elimination); 2 are
*verified in CI but never on a device* (language purity, side-by-side install). **The parity gate is
0 of 21.** V2 today is three screens — home, lobby and a read-only table — and it must not be
described as a replacement until that moves.

**D-6 — step 4 contradicts steps 3 and the V1 invariant.** The step as written deletes
`index.html` (the entire shipped V1 UI, bundled into `assets/www` and booted by the jsdom suite) and
`design-system/` (Kotlin that `build-apk.sh` compiles into the APK). Either deletion breaks the APK
build, so "V1 buildable from `legacy/`" cannot survive them. Recommendation, pending the owner's
answer: keep the V1 tree intact under `legacy/`, delete only the unreachable Compose screens,
viewmodel, navigation graph and `web-preview/server.js`, and read the "one rules implementation"
gate as *one live implementation, with V1's copy archived and imported by nothing* — which the
checker already measures (`apps/` + `packages/`: 0 client hits).

**Gate — split honestly:** *the checklist exists, is graded, and cannot lie* ✅ (CI job
`Parity gate (M8)`). *A full match played on real devices* **not met — 0 of 21 rows**. *V1 retired*
**not met**, and correctly so: the retirement script refuses to plan an allowed move while the gate is
open, and the move it would perform has been rehearsed to resolution but never run.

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
| **(b) Host-authoritative only** | never; client renders snapshots | ❌ no | ❌ no (browser) / ✅ native | simplest, but drops a shipped V1 mode and requires network for everything |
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
| D-1 | Where do the rules execute in the React client? (§6) | **DECIDED 2026-12-17: (a) KMP → Wasm.** Execution gate **met 2026-12-20**: the suite runs on JS and Wasm under Node (ADR-0010). |
| D-2 | Rotation path for the compromised key | Play App Signing + new upload key |
| D-3 | iOS in the first milestone set? | No — shell in M7+, device-verified |
| D-4 | Keep pass-the-phone single-device mode? | **DECIDED 2026-12-17: keep.** It is a shipped V1 mode and part of the parity checklist in M8. |
| D-5 | Default language + RTL policy | **DECIDED 2026-12-19: Persian-first**, `fallbackLng: false`, RTL via `document.dir` |

D-2 (key rotation) is the only blocking decision left for release work: M2/M3 proceeded without it, M7 cannot. D-3 (iOS scope) is needed before M5.
