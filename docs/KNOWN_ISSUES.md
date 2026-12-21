# Known issues and deferred work

Everything below is **open**, was checked against the repository rather than
remembered, and is either (a) a real defect, (b) a claim we are not yet entitled
to make, or (c) work consciously postponed. Closed items are not listed; they live
in the ADRs and PR history.

**Severity** — `blocker`: stops a release claim · `high`: breaks a shipped flow or
a stated guarantee · `medium`: degrades quality or hides a risk · `low`: cosmetic
or future-proofing.

| Area | Open | Of which blockers |
|---|---|---|
| Security & release | 4 | 1 |
| Decisions owed by the owner | 4 | 1 |
| Verification gaps (claims not yet earned) | 6 | 2 |
| Engine & protocol | 6 | 0 |
| Client | 10 | 0 |
| Language & content | 4 | 0 |
| Repository hygiene & docs | 5 | 0 |
| Testing & CI | 6 | 0 |
| Platform coverage | 2 | 0 |
| **Total** | **47** | **4** |

**Every entry below has a GitHub issue**, so the register stays the narrative and the
issues are the work items. Index: [#92](https://github.com/Saeidoscar/Detective-Genius/issues/92) — a snapshot taken when 44 were filed; this register is authoritative and items added later (TEST-7 → [#95](https://github.com/Saeidoscar/Detective-Genius/issues/95), PAR-1 → [#101](https://github.com/Saeidoscar/Detective-Genius/issues/101), D-6 → [#102](https://github.com/Saeidoscar/Detective-Genius/issues/102)) appear here first.
Labels and milestones are applied by [`.github/scripts/apply-triage.sh`](../.github/scripts/apply-triage.sh),
run by the `Triage` workflow: the token that filed the issues could create them but not
modify them (HTTP 403 on PATCH), while the repository's own Actions token can. Severity is
always stated in the issue body too, so the text stands on its own.

---

## 1. Security & release

**SEC-01 — The V1 keystore is committed and its password is in the build script.** `blocker` · *waived to 2027-01-31*
`build-apk.sh` and `app/build.gradle.kts:28,30` contain `<V1 release password>`, and the keystore is in the index. Anyone with repository read access can sign as the shipped app. Waived with a date rather than fixed, because rotation is an owner decision (Play App Signing), not a code change. → **M7**, owner decision **D-2**.

**SEC-02 — V2 has no upload key, so no signed release can be produced.** `high`
M7 built and exercised the release path (`release.yml` + a dry-run job that signs with a throwaway key and verifies the certificate on every PR touching the shell), so the *mechanism* is proven. What is missing is the key itself: no `DG_UPLOAD_*` secret exists, so the workflow correctly refuses. Owner action — [docs/RELEASE.md](../RELEASE.md) §1–§3.

**SEC-03 — The shell permits cleartext HTTP app-wide.** `medium` · *deliberate*
`android/app/src/main/res/xml/network_security_config.xml`. Android cannot scope cleartext to private ranges, so a blanket grant is the only mechanism; it is documented in place with its mitigations. Revisit when an online backend exists: pin that domain to `cleartextTrafficPermitted="false"`.

**SEC-04 — No dependency or supply-chain scanning.** `medium`
`npm audit` is not run in CI, there is no Dependabot/Renovate config, and the secret scan is a bespoke script. A vulnerable transitive dependency would not fail any gate.

---

## 2. Decisions owed by the owner

**D-2 — Key rotation path.** `blocker` for release. Play App Signing enrolment + a new upload key, with lineage documented. Nothing in M7 can complete without it.

**D-3 — iOS scope and timing.** `high`. Unanswered. There is no iOS project at all, and the brief forbids claiming iOS support before a real device build exists — so the marketing/docs must not imply it in the meantime.

**D-6 — M8's deletion step would delete the shipped app.** `high` → **M8**, [#102](https://github.com/Saeidoscar/Detective-Genius/issues/102)
Plan §M8 step 4 lists `index.html` and `design-system/` for deletion. `index.html` *is* V1 — bundled into `assets/www` and booted by the jsdom suite — and `design-system/` is passed to `kotlinc` by `build-apk.sh`. Either deletion breaks the APK build and contradicts "V1 stays buildable". Recommended: keep both under `legacy/`, delete only the unreachable Compose layer and `web-preview/server.js`, and read the one-rules gate as *one live implementation with V1 archived*. Rehearsed by `scripts/phase-m8-retire-v1.mjs --rehearse`; nothing is moved until the owner answers.

**D-5 — Confirm Persian-first default.** `low`. Implemented (default `fa`, stored choice wins, `en*` browser gets English, `fallbackLng: false`), documented in ADR-0008 and marked DECIDED in the plan — but the owner never explicitly answered. Still reversible, cheaply, until the first release.

---

## 3. Verification gaps — claims we are not entitled to make yet

**V-1 — ✅ CLOSED (2026-12-20).** The engine now executes on Kotlin/JS and Kotlin/Wasm under
Node, running the JVM suite's own 23 test groups on both. See
[ADR-0010](architecture/decisions/ADR-0010-engine-executes-off-jvm.md). It found a real
defect on the way (`kotlin.assert` is JVM-only; eight call sites relied on it).
What remains is *integration*, not feasibility: nothing in the React client calls the
engine yet, and the bundle cost of shipping Wasm is unmeasured — see **CLI-6**.

**V-2 — The shell has never run on a device.** `blocker` for M5's gate
Verified in CI: package identity, compilation, APK production. **Not** verified: both APKs installing side by side, V1 data surviving an install/uninstall of V2, and native HTTP actually reaching a host phone on a real Wi-Fi. Tracked as **M5-1**.

**V-3 — iOS.** `high`. No build, no device, nothing to verify. Do not describe V2 as cross-platform until this changes.

**V-4 — The web build has no multiplayer at all.** `high`
M4 established that a PWA cannot reach a LAN host, and the relay backend does not exist. So today the web build can host nothing and join nothing — the join UI is deliberately absent, and "create room" leads to a lobby with no host (CLI-4).

**V-5 — Host address discovery is manual.** `medium`
`hostIp` in the protocol defaults to a hardcoded `192.168.43.1` (the Android hotspot default) and is not trustworthy. There is no mDNS, no QR code, no "one-tap connect"; guests type an IP. V1 shipped a discovery/beacon flow whose mechanism was never located in the codebase (`localDiscoveryManager` grep found nothing).

**PAR-1 — 0 of 21 parity rows have been played on a device.** `blocker` for M8, [#101](https://github.com/Saeidoscar/Detective-Genius/issues/101)
The checklist is now data (`docs/qa/parity-checklist.json`), the matrix is generated from it, and a CI gate fails if a claim stops being supported — but **no row has been executed on a phone**: 13 missing, 6 partial, 2 verified in CI only. V2 is three screens. The procedure is written (`docs/qa/PARITY_RUNBOOK.md`) and one session closes V-2, M5's device gate and this. Until then nothing may describe V2 as a replacement for V1.

**V-6 — Poll cost is unmeasured.** `medium`
Every poll is a new TCP connection (`Connection: close` on the host's responses) at 1 Hz per player. For 8 players over a phone hotspot this is unquantified in battery and radio wake-ups. Measure before choosing an interval.

---

## 4. Engine & protocol

**HOST-01 — The Joker's identity is broadcast to every player.** `high`
`EmbeddedHttpServer` serves one `roomStateRef` string to `/api/join`, `/api/poll`, `/api/room/state` and `/api/action` with no per-player projection (`EmbeddedHttpServer.kt:406–433`), and V1's state carries `jokerPlayerId` (`index.html:5188`). Any client that polls learns who the Joker is — the game's central secret. Unexploited only because the client does not render the field yet. The fix is server-side projection of state, not a client filter: a filter in the client is a rule. Found while writing the M7 threat model, which is the point of writing it honestly. → [SECURITY_THREAT_MODEL.md](architecture/SECURITY_THREAT_MODEL.md) §2.

**ENG-1 — Temporary JVM shims sit inside `networking`.** `medium`
`networking/src/main/kotlin/kotlinx/coroutines/flow/StateFlow.kt` and `platform/JvmLock.kt` exist only so `DetectiveClient` compiles off-Android. They shadow real library APIs and must not reach the V2 engine.

**ENG-2 — `/api/join` ignores the client's `playerId`.** `low` · *handled client-side*
The server assigns `p_<timestamp>`; the client now adopts it. A caller that keeps its own id gets `200 OK` on every action and changes nothing. Worth making the server reject a mismatched id instead of silently accepting it.

**ENG-3 — The host state has no authoritative elimination or timer fields.** `high`
`isEliminated` and `secondsLeft` are not sent. V1 derives elimination from `wrongGuesses` vs `maxMistakes` — a rule — so the client may not compute it. Until the host sends explicit flags, the client cannot render elimination or countdown honestly.

**ENG-4 — The phase contract is only half verified.** `medium`
Observed in real payloads: `lobby`. The client accepts `lobby | investigation | answering | finished`; the last three are assumed from the V1 UI, not observed from the host.

**ENG-5 — V1's rules still live in `index.html`.** `high` (duplication risk) → **M8**
10,678 lines still contain the JS formulas. The M8 gate is `grep -r "ceil(N" apps/ → 0 hits`.

---

## 5. Client

**CLI-1 — No routing.** `low`. Three screens switched by a `switch` in `App.tsx`. Acceptable at this size; revisit before deep links.

**CLI-2 — No persistence or resume-after-kill.** `high`. V1 resumes a match; V2 loses everything on app kill, including the assigned `playerId` and room membership.

**CLI-3 — Most flows are unbuilt.** `high`. Present: home, lobby, a table stub. Absent: question authoring, answering, handoff gates, mystery board, package viewer, secret accusation, will, elimination, victory, settings.

**CLI-4 — "Create room" is a dead end.** `medium`. `goToLobby('', '')` renders a lobby with no host and no transport. It must either start a host or be disabled until it can.

**CLI-5 — `InMemoryTransport` is only reachable from tests.** `low`. Correct today; note it so it is not mistaken for a production path.

**CLI-6 — Pass-the-phone mode does not exist yet.** `high`. No longer blocked by feasibility (V-1 closed): the engine runs on Wasm. What is missing is the integration — loading the Wasm module in the client, its bundle cost, and the local pass-the-phone flow itself.

**CLI-7 — A dropped poll is silent.** `medium`. `HttpPollTransport.pollOnce` swallows errors and retries; the UI shows nothing. A guest staring at a frozen lobby cannot tell whether the host is gone.

**CLI-8 — Bundle budget headroom is finite.** `low`. 96.6 KB gz of 150 KB with three screens and 18 of 541 strings rendered.

**CLI-9 — Accessibility and RTL composition unaudited.** `medium`. `document.dir` flips, but no screen reader pass, no focus order, no contrast check, no keyboard path (relevant for web).

**CLI-10 — No error boundary.** `low`. A render exception blanks the app.

---

## 6. Language & content

**I18N-1 — 29 Persian strings still contain Latin tokens.** `medium`
Categorised in ADR-0008: legitimate technical terms (`IP`, `JSON`, `VPN`), product data (`DG-4829`, `Poco M5s`), endonyms, and — the real problem — **five strings containing rule formulas** (`ceil(N/2)`, `G = ceil(0.25 × N)`) in user-facing copy. Those must become prose, not formulas. Not rendered by current screens, so not yet visible — triage before those screens ship.

**I18N-2 — 543 keys, 20 rendered.** `medium`
A 30× gap. Unused keys are unverified for tone, accuracy and parity; some may describe V1 flows V2 will implement differently. Prune or prove as screens land.

**I18N-3 — No pluralisation or numeral-formatting policy.** `medium`
Persian digits, plural rules and date/time formatting are unaddressed; i18next pluralisation is unused. "3 players" will eventually be wrong in one language.

**I18N-4 — Language tests cover a few screens.** `low`. Purity is enforced corpus-wide, but the *rendered* check is narrow.

---

## 7. Repository hygiene & docs

**REPO-1 — V1's Compose implementation is still in the tree.** `low` → **M8**. 17 Compose screens (`app/src/main/kotlin/com/detectivegenius/ui/`), the view model and the navigation graph — ~3,050 Kotlin lines in total, of which `build-apk.sh` compiles exactly two files (`MainActivity.kt`, `DetectiveGeniusApp.kt`). Also `web-preview/server.js`. **Not** `design-system/`, which the build does compile (D-6).

**REPO-2 — The `legacy/` move has not happened.** `medium` → **M8**. The plan requires V1 buildable from `legacy/` after `git mv`; until then both live at the root and `build-apk.sh` still points there. The move is now **planned and rehearsed**: `scripts/phase-m8-retire-v1.mjs --plan` prints the six moves, the three executable files whose paths must change (`build-apk.sh` needs a two-root split, `verify-suites.sh`, `ci.yml`, plus the gitleaks allowlist) and the 18 markdown files that need prose edits; `--rehearse` performs it in a throwaway copy and asserts 11 invariants in CI. It is deliberately not performed while PAR-1 is open.

**REPO-3 — `docs/architecture/SYSTEM_OVERVIEW.md` remains aspirational.** `low`. It describes a backend that does not exist. `API_CONTRACTS.md` was corrected in M4; this one has not been.

**REPO-4 — `prototypes/` is outside CI by design.** `low`. The M4 harness needs a browser and a running host; it is evidence, not a gate. Its README documents reproduction.

**REPO-5 — No CONTRIBUTING/architecture onboarding doc.** `low`. The rules (one rules implementation, no fabricated data, executed evidence) live in ADRs and commit messages.

---

## 8. Testing & CI

**TEST-1 — Only one end-to-end test exists.** `medium`. jsdom covers components; `tests/pwa/` now drives a real Chromium through the PWA behaviours (install, offline shell, no API caching) and the M4 harness proved a protocol. Still unproven end to end: any actual game flow, because no flow is built (CLI-3).

**TEST-2 — No instrumented or emulator tests.** `medium`. Anything Android-specific (cleartext policy, WebView origin, back button) is unverified by CI.

**TEST-3 — Kotlin suites are `main()`-based, not JUnit.** `low`. Deliberate (no Maven here); the cost is no standard test reporting or per-test selection.

**TEST-4 — ✅ CLOSED (2026-12-21).** The release signing path now runs on every PR touching the Android shell: `dry-run` generates a throwaway key, signs a real `assembleRelease`, and asserts with `apksigner` that the artifact verifies and that its certificate digest matches the configured key. Nothing is published. See [docs/RELEASE.md](../RELEASE.md).

**TEST-5 — No coverage measurement.** `low`. No number to regress against.

**TEST-7 — The Android shell CI job is flaky.** `medium`
Run [50817807518](https://github.com/Saeidoscar/Detective-Genius/actions/runs/50817807518) failed at *Assemble debug APK* on `main` with no Android change in the merged PR; the next run ([50818708228](https://github.com/Saeidoscar/Detective-Genius/actions/runs/50818708228)) passed on identical inputs. A gate that fails at random trains people to ignore it — which is how a real failure gets missed. Now retried once and annotated on failure ([#95](https://github.com/Saeidoscar/Detective-Genius/issues/95)).

**TEST-6 — No visual or RTL regression testing.** `medium`. Layout breakage in Persian (longer strings, mirrored icons) would be found by a human or not at all.

---

## 9. Platform coverage

**PLAT-1 — iOS: nothing exists.** `high`. See V-3 and D-3.

**PLAT-2 — Desktop: not scoped.** `low`. The web build runs in a desktop browser but nothing targets desktop as a product.

---

## Suggested order of attack

1. **PAR-1 / V-2 / M5-1** — one device session, run from `docs/qa/PARITY_RUNBOOK.md`, closes three claims at once (parity, side-by-side install, native LAN) and is the only thing standing between the project and M8.
2. **D-2 / SEC-01** — the only blocker with a legal deadline attached (2027-01-31).
3. **ENG-3** — without authoritative elimination/timers, no real match can be rendered.
4. **CLI-6 / Wasm integration** — the engine runs; the client still does not use it.
5. **V-4 / relay** — the web client has no multiplayer story until a backend exists.
6. **D-6** — settle the deletion list before anyone runs the retirement, so it cannot destroy the shipped app.

---

## Tracking on GitHub

| ID | Issue | Severity | Title |
|---|---|---|---|
| SEC-01 | [#48](https://github.com/Saeidoscar/Detective-Genius/issues/48) | `blocker` | The V1 keystore is committed and its password is in the build script |
| SEC-02 | [#49](https://github.com/Saeidoscar/Detective-Genius/issues/49) | `high` | V2 has no upload key and no release signing path has ever run |
| SEC-03 | [#50](https://github.com/Saeidoscar/Detective-Genius/issues/50) | `medium` | The shell permits cleartext HTTP app-wide |
| SEC-04 | [#51](https://github.com/Saeidoscar/Detective-Genius/issues/51) | `medium` | No dependency or supply-chain scanning |
| D-2 | [#52](https://github.com/Saeidoscar/Detective-Genius/issues/52) | `blocker` | Key rotation path |
| D-3 | [#53](https://github.com/Saeidoscar/Detective-Genius/issues/53) | `high` | iOS scope and timing |
| D-5 | [#54](https://github.com/Saeidoscar/Detective-Genius/issues/54) | `low` | Confirm Persian-first default |
| D-6 | [#102](https://github.com/Saeidoscar/Detective-Genius/issues/102) | `high` | M8 step 4 would delete the shipped V1 UI |
| V-2 | [#55](https://github.com/Saeidoscar/Detective-Genius/issues/55) | `blocker` | The shell has never run on a device |
| V-3 | [#56](https://github.com/Saeidoscar/Detective-Genius/issues/56) | `high` | iOS |
| V-4 | [#57](https://github.com/Saeidoscar/Detective-Genius/issues/57) | `high` | The web build has no multiplayer at all |
| V-5 | [#58](https://github.com/Saeidoscar/Detective-Genius/issues/58) | `medium` | Host address discovery is manual |
| V-6 | [#59](https://github.com/Saeidoscar/Detective-Genius/issues/59) | `medium` | Poll cost is unmeasured |
| PAR-1 | [#101](https://github.com/Saeidoscar/Detective-Genius/issues/101) | `blocker` | 0 of 21 parity rows played on a device |
| ENG-1 | [#60](https://github.com/Saeidoscar/Detective-Genius/issues/60) | `medium` | Temporary JVM shims sit inside `networking` |
| ENG-2 | [#61](https://github.com/Saeidoscar/Detective-Genius/issues/61) | `low` | `/api/join` ignores the client's `playerId` |
| ENG-3 | [#62](https://github.com/Saeidoscar/Detective-Genius/issues/62) | `high` | The host state has no authoritative elimination or timer fields |
| ENG-4 | [#63](https://github.com/Saeidoscar/Detective-Genius/issues/63) | `medium` | The phase contract is only half verified |
| ENG-5 | [#64](https://github.com/Saeidoscar/Detective-Genius/issues/64) | `high` | V1's rules still live in `index.html` |
| CLI-1 | [#65](https://github.com/Saeidoscar/Detective-Genius/issues/65) | `low` | No routing |
| CLI-2 | [#66](https://github.com/Saeidoscar/Detective-Genius/issues/66) | `high` | No persistence or resume-after-kill |
| CLI-3 | [#67](https://github.com/Saeidoscar/Detective-Genius/issues/67) | `high` | Most flows are unbuilt |
| CLI-4 | [#68](https://github.com/Saeidoscar/Detective-Genius/issues/68) | `medium` | "Create room" is a dead end |
| CLI-5 | [#69](https://github.com/Saeidoscar/Detective-Genius/issues/69) | `low` | `InMemoryTransport` is only reachable from tests |
| CLI-6 | [#70](https://github.com/Saeidoscar/Detective-Genius/issues/70) | `high` | Pass-the-phone mode does not exist yet |
| CLI-7 | [#71](https://github.com/Saeidoscar/Detective-Genius/issues/71) | `medium` | A dropped poll is silent |
| CLI-8 | [#72](https://github.com/Saeidoscar/Detective-Genius/issues/72) | `low` | Bundle budget headroom is finite |
| CLI-9 | [#73](https://github.com/Saeidoscar/Detective-Genius/issues/73) | `medium` | Accessibility and RTL composition unaudited |
| CLI-10 | [#74](https://github.com/Saeidoscar/Detective-Genius/issues/74) | `low` | No error boundary |
| I18N-1 | [#75](https://github.com/Saeidoscar/Detective-Genius/issues/75) | `medium` | 29 Persian strings still contain Latin tokens |
| I18N-2 | [#76](https://github.com/Saeidoscar/Detective-Genius/issues/76) | `medium` | 541 keys, 18 rendered |
| I18N-3 | [#77](https://github.com/Saeidoscar/Detective-Genius/issues/77) | `medium` | No pluralisation or numeral-formatting policy |
| I18N-4 | [#78](https://github.com/Saeidoscar/Detective-Genius/issues/78) | `low` | Language tests cover two screens |
| REPO-1 | [#79](https://github.com/Saeidoscar/Detective-Genius/issues/79) | `low` | V1's Compose implementation is still in the tree |
| REPO-2 | [#80](https://github.com/Saeidoscar/Detective-Genius/issues/80) | `medium` | The `legacy/` move has not happened |
| REPO-3 | [#81](https://github.com/Saeidoscar/Detective-Genius/issues/81) | `low` | `docs/architecture/SYSTEM_OVERVIEW.md` remains aspirational |
| REPO-4 | [#82](https://github.com/Saeidoscar/Detective-Genius/issues/82) | `low` | `prototypes/` is outside CI by design |
| REPO-5 | [#83](https://github.com/Saeidoscar/Detective-Genius/issues/83) | `low` | No CONTRIBUTING/architecture onboarding doc |
| TEST-1 | [#84](https://github.com/Saeidoscar/Detective-Genius/issues/84) | `medium` | No end-to-end test of the client |
| TEST-2 | [#85](https://github.com/Saeidoscar/Detective-Genius/issues/85) | `medium` | No instrumented or emulator tests |
| TEST-3 | [#86](https://github.com/Saeidoscar/Detective-Genius/issues/86) | `low` | Kotlin suites are `main()`-based, not JUnit |
| TEST-4 | [#87](https://github.com/Saeidoscar/Detective-Genius/issues/87) | `medium` | The release signing path is never exercised |
| TEST-5 | [#88](https://github.com/Saeidoscar/Detective-Genius/issues/88) | `low` | No coverage measurement |
| TEST-6 | [#89](https://github.com/Saeidoscar/Detective-Genius/issues/89) | `medium` | No visual or RTL regression testing |
| PLAT-1 | [#90](https://github.com/Saeidoscar/Detective-Genius/issues/90) | `high` | iOS: nothing exists |
| PLAT-2 | [#91](https://github.com/Saeidoscar/Detective-Genius/issues/91) | `low` | Desktop: not scoped |
| TEST-7 | [#95](https://github.com/Saeidoscar/Detective-Genius/issues/95) | `medium` | The Android shell CI job is flaky |
