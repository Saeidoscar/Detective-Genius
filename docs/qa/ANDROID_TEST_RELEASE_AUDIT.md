# Android test-release audit — 2026-12-22

Baseline for the "Autonomous audit, V2 completion and Android test release" brief.
Every number below was produced in this checkout on this date; anything that could
not be run says so and says why. Nothing here is copied from an earlier report.

> **Reading this in 2027:** the audit is kept as written, but some paths it cites no
> longer exist. Nine V1-era documents were retired from the repository root on
> 2026-12-17 (see [`../history/README.md`](../history/README.md)), V1's preview server
> was deleted, and `release/` now carries a single APK.

Branch `arena/04651666-detective-genius`, HEAD `ef6afd7` (merge of #120), working
tree clean at the time of the baseline.

## Update — 2026-12-23 (PR #135)

The snapshot below is left as written: it is what this checkout could prove on
2026-12-22, and rewriting it would make the record look better than it was. What
has changed since, all re-run in this sandbox on the current branch:

| Claim in this audit | Now |
|---|---|
| Client tests: 11 files, 84 tests | **20 files, 182 tests** (+1 skipped) |
| Parity rows played on a device: 0 of 21 | still **0 device runs**, now **26 rows**: 21 partial, **2 verified in CI**, 1 missing (`RESUME-1`), 0 exempt |
| "no in-app game loop" (V2-11's framing) | **The pass-the-phone mode plays a whole case offline.** `packages/engine-core` is compiled to JavaScript and driven by `LocalPassAndPlayHost`; the LAN host and the device host share one projection allowlist (`WireEncoding`), so there is still exactly one rules implementation. Verified by `local-game.test.ts` (six seats to a detective victory) and `local-ui.test.tsx` (the real screens). |
| Client coverage | 94.16 / 84.47 / 87.96 / 94.16 against 90/84/78/90 |
| Bundle | 117.6 KB gz initial of 150 KB, plus the offline engine as a 42.2 KB gz lazy chunk with its own 60 KB budget |
| Kotlin suites | engine, network, http-server, **host-http 12/12** — unchanged by the encoder move |
| Stale-artifact risk for the committed engine build | closed by `scripts/check-local-engine.mjs` in the `React client` job |

Still true, and still the gate: **nothing has been played on a physical phone.**
The device session (A4) remains the owner's, and V2-11 stands.

## 1. What could be run here, and what could not

| Command | Result | Note |
|---|---|---|
| `git status --short --branch` | clean, on the session branch | owner changes preserved |
| `git rev-parse HEAD` | `ef6afd785db346fe1cd9ee051751ff52c02f9bc9` | |
| `node --version` / `npm --version` | `v22.22.3` / `10.9.8` | |
| `java -version` | **not installed** in this sandbox | installed `jdk4py==25.0.5.1` (the pin in `scripts/toolchain.env`) to run the Kotlin suites |
| `npm ci` (apps/client) | pass | lockfile installs clean |
| `npm run typecheck` | pass | |
| `npm test` | pass — 11 files, 84 tests | |
| `npm run build` | pass | Vite build + precache manifest |
| `npm run check:shell` | pass — 9 invariants | package id, label, version lineage, signing env |
| `npm run check:pwa` | pass — 7 invariants | `/api/` never cached, precache list generated |
| `npm audit --omit=dev --audit-level=high` | exit 0 — 1 **moderate** (`i18next < 26.3.4`, GHSA-6jcc-5g8w-32mx) | recorded as an owner decision; fixing means a major bump |
| `scripts/verify-suites.sh --kotlin` | pass — engine, network, http-server, **host-http** | the last suite is new in this branch |
| **Android debug APK (local)** | **not possible in this sandbox** | see below |
| **Physical-device run** | **not possible** | no device, no adb, no emulator |

### Why the APK cannot be built in this sandbox

`./gradlew` needs a Gradle distribution from `services.gradle.org`, and the Android
build needs an SDK from `dl.google.com`. This environment reaches only GitHub, the
npm registry and PyPI, and the image ships no JDK, no `ANDROID_HOME`, no Gradle
cache (`~/.gradle` is empty) and no `sdkmanager`. The build therefore happens on
the CI runner (job `Android shell (Capacitor)`), and this branch adds a verification
step that checks the artifact instead of trusting the build: package id, version,
SDK levels, signer, asset freshness, size and SHA-256, published as annotations and
as the `DetectiveGenius-V2-test-<sha>` artifact. See §5.

### Documents the brief expects that this repository does not have

`PROJECT_REVIEW_2026-12-22.md` and `MASTERPROMPT.md` do not exist in the tree. The
status documents that do exist are `docs/KNOWN_ISSUES.md` (the register),
`IMPLEMENTATION_STATUS.md`, `docs/qa/PARITY_MATRIX.md` and `docs/RELEASE.md`; they
were used instead. `GAME_DESIGN.md` exists and is older than `AGENTS.md` §2, as the
brief warns.

## 2. Which app is which (verified, not assumed)

| Track | Where | Identity | State |
|---|---|---|---|
| **V1 — shipped** | root `app/` (Kotlin/Compose) + `app/src/main/assets/www/index.html` (frozen) + `web-preview/server.js` | `com.detectivegenius`, 1.0.1 (code 2), targetSdk 34 | the only build that hosts and plays a full match |
| **V2 — in progress** | `apps/client` (React/TS), `apps/client/android` (Capacitor shell) | `com.detectivegenius.online`, 2.0.0 (code 1), minSdk 22, targetSdk 34 | eight screens and the full game loop; no device-side host yet (#125) |
| **Domain** | `packages/engine-core` (KMP, pure Kotlin, no deps) | — | canonical rules, projections, snapshots |
| **Wire** | `networking` (JVM) | — | authoritative host + V1 relay + **new** V2 HTTP gateway |

V2's source of truth is `apps/client` + `apps/client/android` + `packages/engine-core`
+ `networking`. The root `app/` module must never be built as V2, and its package id
must never be reused; `check:shell` and a CI step both enforce the second point.

## 3. Findings

Severity: **P0** data exposure / signing misuse / cannot build · **P1** the match
cannot be played · **P2** important usability, lifecycle, security or resilience ·
**P3** polish and maintainability.

| ID | Sev | Finding | Evidence | User impact | Required fix | Verification |
|---|---|---|---|---|---|---|
| [V2-1](https://github.com/Saeidoscar/Detective-Genius/issues/125) | P1 | **V2 cannot host a match.** The authoritative host is JVM-only; the Android shell has no service or Capacitor plugin that starts it, so the WebView has nothing to talk to. | `apps/client/android` contains no Kotlin/Java source beyond Capacitor's own; `apps/client/src/transport` speaks only V1's relay API | no V2 game exists, hosted or joined | native host service + bridge (see §4) | CI compiles it; device run needed for behaviour |
| [V2-2](https://github.com/Saeidoscar/Detective-Genius/issues/126) | P1 | **The client has no game loop.** Three screens (`Home`, `Lobby`, `Table`), 322 lines of screen code; `MatchView` carries phase, round, players, seconds only — no questions, answers, packages, guesses, wills or chat. | `apps/client/src/ui/screens/*.tsx`, `src/transport/types.ts` | nothing to play even when the host exists | screens + intents for the flow in `AGENTS.md` §2 | client tests per screen; device run |
| V2-3 | P1 | **Nothing here is publishable to Play:** targetSdk 34, and Play's floor moves to 36. | `apps/client/android/variables.gradle` | the test APK is sideload-only | AGP/Gradle/SDK upgrade as one coherent change | CI build + store check — **owner action A1** |
| [V2-4](https://github.com/Saeidoscar/Detective-Genius/issues/127) | P2 | **The round clock only advances when somebody is talking.** `checkRoundTimeout` runs on `Heartbeat` and nowhere else; with every client idle or gone, a round never expires. | `DetectiveHostServer.processPacket` (`Heartbeat` branch) | a match can hang at a deadline | a scheduler on the host, with an injected clock | JVM test with a fake clock |
| [V2-5](https://github.com/Saeidoscar/Detective-Genius/issues/128) | P2 | **A host has no durable state.** `createSnapshot`/`restoreSnapshot` exist, but nothing writes them to disk; process death ends the match. Guests only persist their connection (`resume.ts`). | `DetectiveHostServer.createSnapshot`, `apps/client/src/state/resume.ts` | an interrupted host loses the game | versioned snapshot file + validated restore | restart test |
| V2-6 | P2 | **The V1 relay endpoints still accept anonymous writes.** `POST /api/sync` sets the served state for anyone on the LAN, no session. V1 needs this; V2 must not ship it. | `EmbeddedHttpServer.handleSync` | any device on the Wi-Fi can overwrite a V1 room's state | delete with V1 at M8 (REPO-1) | register item already tracks the file |
| V2-7 | P2 | **No transport-level authentication of the room itself.** Joining needs the pin, but nothing signs or encrypts the LAN traffic, so anyone who can sniff can read the projection. | `HttpPollTransport`, `EmbeddedHttpServer` (plain HTTP) | passive observer reads a room | document as residual risk; pairing/TLS is a design change | see `SECURITY_THREAT_MODEL.md` |
| V2-8 | P3 | **Two protocol definitions drift.** The wire DTOs are Kotlin (`ProtocolDtos.kt`) and the client's mirror is hand-written TypeScript (`transport/types.ts`); nothing checks they still agree. | both files | a field rename breaks the client silently | generate one from the other, or a contract test | CI contract test |
| V2-9 | P3 | **Joker status is exposed before the reveal.** `jokerStatus` and `gameWinnerType` travel in every view (`ACTIVE`, `NONE` pre-game); harmless today, but they are pre-game facts the client has no use for. | `ClientPlayerViewDto`, `HostHttpGateway.encodeView` | none today | omit until the match ends | gateway test |
| V2-10 | P3 | **Hand-written JSON.** No serialization dependency by design; the parser is now strict and tested, but it is still code we own. | `networking/.../MiniJson.kt` | none if tested | keep the tests, keep it small | host-http suite |
| V2-11 | P1 | **0 of 21 parity rows have been played on a device**, so V2 is not a V1 replacement by the project's own gate. | `docs/qa/PARITY_MATRIX.md` | the app cannot claim feature parity | owner device session (A4) | parity matrix rows |

Fixed in this branch, found while writing this audit:

| ID | Sev | Finding | Evidence |
|---|---|---|---|
| V2-12 | P1 | **The authoritative host had no wire.** Rules, sessions, rate limits and per-player projections existed but were reachable only from inside the same JVM; V1's HTTP server relays a string and has no authority. | now `HostHttpGateway` + 11 real-HTTP tests (`host-http` suite) |
| V2-13 | P2 | **A guess naming a player who is not in the room was accepted and charged a mistake.** Malformed input from a client typo cost a life. | now refused `400 UNKNOWN_SUSPECT` by the gateway; covered by `testGuessesAreEvaluatedByTheHost` |

## 4. What this branch implements

**`HostHttpGateway`** (`networking/.../server/HostHttpGateway.kt`, wired into
`EmbeddedHttpServer` through an optional `hostGateway`):

| Endpoint | Purpose |
|---|---|
| `POST /api/v2/join` | joins the room, returns a session token and this player's projection |
| `GET /api/v2/state` | current projection + queued events (chat, guesses, reveals); session in the `X-DG-Session` header, never in the URL |
| `POST /api/v2/intent` | `ready`, `start`, `questions`, `answers`, `guess`, `accuseJoker`, `chat`, `typing`, `will`, `answerWill`, `skipWill`, `heartbeat` |
| `GET /api/v2/health` | phase, seat count, whether a Joker is set — no secrets |

Design rules that the tests enforce: the session decides identity (a body claiming
another player is `403`); every view is serialized from an explicit allowlist, so a
new engine field cannot leak by accident; Joker-only material is *omitted* for
detectives, not zeroed; unknown route/method/intent/JSON is a refusal, never a
`200`; V1's routes keep working unchanged on the same server.

Deliberately **not** done: no second rules engine in TypeScript, no changes to the
engine's canonical rules, no V1 edits, no new dependency.

## 5. The APK pipeline

CI job `Android shell (Capacitor)` now ends with **Verify the V2 test APK**, which
fails the job unless all of this holds, and prints the values as annotations:

| Check | How |
|---|---|
| file exists, plausible size | `stat -c %s` |
| package id | `aapt dump badging` → must be `com.detectivegenius.online`, must not be `com.detectivegenius` |
| version | `versionName 2.0.0`, `versionCode 1` |
| SDK levels | `sdkVersion` / `targetSdkVersion` read from the artifact |
| signature | `apksigner verify --verbose --print-certs`, must be the Android **debug** key |
| fresh assets | `assets/public/index.html` from inside the APK must hash-match `apps/client/dist/index.html` |
| checksum | SHA-256 written to `DetectiveGenius-V2-test.apk.sha256` |

Artifacts: `shell-apk-<sha>` (unchanged, 14 days) and
`DetectiveGenius-V2-test-<sha>` (APK + checksum + `ANDROID_TEST_INSTRUCTIONS.md`,
30 days). No release, no tag, no production key: debug signing only.

### First verified CI build (run 51153239998, commit `f3de…`'s branch head)

Read from the job's annotations, not from a local build:

| Field | Value |
|---|---|
| artifact | `artifacts/android/DetectiveGenius-V2-test.apk` |
| size | 4,233,055 bytes |
| SHA-256 | `bbe9e8d9556a2f6f2e8e7809806ee63e665a5002b7ac297caa50d672392a37d1` |
| package | `com.detectivegenius.online` (installs beside V1 `com.detectivegenius`) |
| version | 2.0.0 (versionCode 1) |
| min / target SDK | 22 / 34 |
| signing | Android **debug** key, `apksigner verify --print-certs` |
| assets | `assets/public/index.html` hash-matches the `dist/` built in the same run |

### Published test builds

| Release | Tag | Size | SHA-256 | Contains |
|---|---|---|---|---|
| `v2.0.0-test.1` | `2165c20` | 4,233,058 B | `3a8a11ab…eda6927` | verified shell: join + read-only table |
| `v2.0.0-test.2` | `67f6b8d` | 4,262,493 B | `f77bd29ec88de4beb12f9710c7b16bc71df11995fd306564cd889a1822c8b32a` | **full game loop** (onboarding → victory) + a laptop host (`scripts/run-v2-host.sh`) |

Both are GitHub **prereleases**, debug-signed, and install beside V1. Neither can
host from the phone; that is #125.

Two traps worth recording for whoever reads this next:

1. The `shell` CI job runs with `working-directory: apps/client`, so any script
   invoked from it resolves paths relative to that directory. The verifier is
   therefore called by absolute path and `cd`s to the repository root itself.
2. The Actions **run log is not reachable from this sandbox** (the log lives on a
   blob host outside the allowlist). Annotations are, so the verifier prints one
   per checkpoint and CI echoes the trace when it fails. That is why the numbers
   above could be read at all.

## 6. Owner actions

| # | Action | Why it cannot be done here |
|---|---|---|
| A1 | Decide on targetSdk 36 (AGP + Gradle + JDK upgrade) | toolchain work that must be built and store-checked; unverifiable in this sandbox |
| A4 | One ~90-minute device session over the 21 parity rows | no device, no adb, no emulator here |
| A2 | Rotate the leaked V1 key before 2027-01-31 | Play Console / keystore custody |
| — | Run the steps in `artifacts/android/ANDROID_TEST_INSTRUCTIONS.md` on a phone | idem |

## 7. Status of the brief's definition of done

| Item | Status |
|---|---|
| Baseline audit with evidence | ✅ this document |
| P0/P1 fixed or documented | ✅ V2-12/V2-13 fixed; V2-1/V2-2/V2-3/V2-11 documented as open with the reason |
| Host-authoritative model implemented and tested | ✅ at the protocol level (engine + host + HTTP wire); ❌ on Android (no service yet) |
| Per-player projections enforce privacy | ✅ engine projection + gateway allowlist, tested over HTTP |
| Canonical rules covered by tests | ✅ existing engine suite; no rule changed here |
| Main playable loop end to end | ❌ V2-2 |
| Resume/reconnect | ⚠️ guest connection resume exists; host durability is V2-5 |
| English/Persian and RTL tested | ✅ client tests; device-level RTL is A4 |
| Android debug APK built | ⚠️ by CI, verified by CI; not buildable in this sandbox |
| APK package/version/signature/SHA-256 verified | ✅ in CI (annotations + sidecar) |
| Physical-device testing | ❌ NOT RUN — no device |
