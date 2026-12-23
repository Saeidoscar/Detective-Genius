# Detective Genius | کارآگاه نابغه

<div align="center">

<img src="app/src/main/assets/www/images/logo.png" alt="Detective Genius logo" width="200" />

### *Every answer is a clue. Every player is a suspect.*

An Android social-deduction party game built around private evidence, a hidden Joker, and local multiplayer over Wi-Fi or a phone hotspot.

[![Android](https://img.shields.io/badge/Android-8.0%2B%20(API%2026)-3DDC84?logo=android&logoColor=white)](#download)
[![Languages](https://img.shields.io/badge/Languages-English%20%7C%20Persian-6c63ff)](#features)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

[Download APK](#download) · [How to play](#how-to-play) · [Build and test](#build-and-test) · [Persian README](README.fa.md)

</div>

---

## Project status

The latest repository snapshot is **v1.0.1 (versionCode 2)**. The APK and the Android app source bundle the same game interface. The most recent merged change (PR #36) refreshed the presentation with a noir visual style, sealed-envelope interactions, and evidence dossiers.

**Readiness status (2026-12-22):** this checkout is not a Play-ready release. The
V2 client remains incomplete and has 0/21 parity flows verified on a device.
Recent security hardening adds session tokens and fail-closed guest projections;
the legacy V1 host does not yet publish those projections, so cross-device V1
play is not considered verified or launch-ready in this source snapshot. See
[`PROJECT_REVIEW_2026-12-22.md`](PROJECT_REVIEW_2026-12-22.md) for evidence and
[`TODOLISTFINAL.md`](TODOLISTFINAL.md) for the remaining engineering and owner tasks.
LAN requests still use cleartext HTTP: the bearer header prevents token leakage
through URLs, but does not stop a LAN observer from capturing credentials or game
traffic. Authenticated TLS or trusted pairing remains a launch blocker.

This repository currently provides an **Android app and local-network game**, not a hosted online service. The interface contains Campaign, online multiplayer, and store concepts, but those screens should be treated as prototypes: this repository does not include an online backend, production matchmaking, an AI campaign service, payments, or a live coin economy. The implemented networking modules support host-authoritative local sessions. iOS, desktop, and PWA are not released targets.

## V2 migration status

A second implementation is being built alongside V1: a React + TypeScript client over
the shared Kotlin Multiplatform engine. **It is not a replacement, and this README will
not pretend otherwise until a device run says so.**

| Milestone | What it was | State |
|---|---|---|
| **M0** | Phase 0 audit of the V1 tree | ✅ merged |
| **M1** | Safety net: pinned toolchain, reproducible builds, CI, secret scan | ✅ merged |
| **M2** | Engine lifted to `packages/engine-core` (KMP) | ✅ merged |
| **M3** | React client shell, translation corpus extracted, no-rules guard | ✅ merged |
| **M4** | Browser→LAN-host prototype | ✅ merged — **NO-GO** (ADR-0009) |
| **M5** | Capacitor Android shell, installs beside V1 | ✅ merged — device gate **open** |
| **M6** | PWA: installable, honest offline shell | ✅ merged |
| **M7** | Release readiness and the signing decision | ✅ merged — upload key is owner action |
| **M8** | Parity on devices, then retire V1 | 🟨 **23 of 26 rows implemented; 0 played on a device** |

**Where V2 actually is:** ten screens (onboarding, home, profile, settings, lobby, questions,
answering, the case board, the finished screen, and the read-only table for a V1-relay host)
and 648 translation keys per language. Against the 26 flows V1 ships today, the checklist
records **0 parity, 2 verified in CI, 23 partial and 1 missing** — every gameplay flow is
implemented and tested over the host wire, but none has been played on a phone, and a phone
still cannot host a room (#125) — a laptop can, with `./scripts/run-v2-host.sh`, so a
full match is playable today. Settings/audio and resume of a live match are the two rows
still missing.

That inventory is not prose; it is generated and graded:

- [`docs/qa/PARITY_MATRIX.md`](docs/qa/PARITY_MATRIX.md) — the generated matrix
- [`docs/qa/parity-checklist.json`](docs/qa/parity-checklist.json) — the checklist as data
- [`docs/qa/PARITY_RUNBOOK.md`](docs/qa/PARITY_RUNBOOK.md) — the device session procedure
- [`docs/migration/V1_TO_V2_MIGRATION.md`](docs/migration/V1_TO_V2_MIGRATION.md) — what was migrated, where, and what is left
- [`docs/migration/V2_IMPLEMENTATION_PLAN.md`](docs/migration/V2_IMPLEMENTATION_PLAN.md) — the plan and the gates

V1 remains the shipped product: same package (`com.detectivegenius`), same APK, same
build. V2 ships as `com.detectivegenius.online` so it can be installed next to it.

## Features

- Local multiplayer over a shared Wi-Fi network or mobile hotspot, with a host-authoritative game state.
- Pass-the-phone play and player-created questions, answers, and evidence packages.
- A hidden Joker role, mystery-solving rounds, elimination, private/public evidence, and sealed-envelope UI.
- English and Persian interfaces, including Persian right-to-left layout.
- Offline web assets embedded in the Android app, with a small Node.js preview server for development.
- Pure Kotlin game engine and networking test suites.

The codebase accepts even player counts from 4 to 20. The exact supported flow depends on the selected local-play mode and device/network setup.

## How to play

1. Start a local room or select pass-the-phone play.
2. Players create questions and submit answers.
3. The game assigns private evidence packages and secretly selects the Joker.
4. Investigate, discuss clues, and solve the mysteries while avoiding mistakes.
5. The Joker tries to mislead the detectives; detectives win by solving the case before the Joker's victory condition is reached.

For the detailed rule specification, see [`docs/gameplay/CANONICAL_RULES.md`](docs/gameplay/CANONICAL_RULES.md) and [`GAME_DESIGN.md`](GAME_DESIGN.md). Some planning documents describe future product scope and are not evidence that those planned services are deployed.

## Download

The checked-in artifacts are the existing **1.0.1 (versionCode 2)** build. No new app version is being claimed by the latest source merge.

| Artifact | Purpose | SHA-256 |
|---|---|---|
| [DetectiveGenius-release.apk](release/DetectiveGenius-release.apk) | Release APK | `43eac3f001c1dd445c1104a369c7e161013b06ba83ebff19138d740c5c4d0519` |
| [DetectiveGenius-Testing-1.0.1.apk](release/DetectiveGenius-Testing-1.0.1.apk) | Byte-for-byte copy of the release APK | `43eac3f001c1dd445c1104a369c7e161013b06ba83ebff19138d740c5c4d0519` |
| [DetectiveGenius-debug.apk](release/DetectiveGenius-debug.apk) | Debug-signed build; not for distribution | `23775fba22c0b7eee3b73992bdd6873c86f5941990ae083e6dd47a3ed5ef49cf` |

**Releases page:** <https://github.com/Saeidoscar/Detective-Genius/releases> — the
`v1.0.1` release carries the installable APK as a release asset, and the
`v2.0.0-test.*` prereleases carry the debug-signed V2 test build with its checksum
and install instructions.

Direct link: **<https://raw.githubusercontent.com/Saeidoscar/Detective-Genius/main/release/DetectiveGenius-release.apk>**

Install the release APK on Android 8.0 (API 26) or newer. Android may ask you to allow installation from your file manager. Verify the downloaded file using the SHA-256 value above before installing.

Then see **[docs/operations/HOST_FROM_LAPTOP.md](docs/operations/HOST_FROM_LAPTOP.md)** — install steps, how to host a room from a phone (the supported way), and what a laptop host can and cannot do today (measured).

> **Signing-key warning:** A release keystore and signing credentials are present in the repository. Treat that signing identity as compromised; do not use it to sign a future production update. Rotate the signing key and distribute future releases using a properly protected key (or Play App Signing). The already-published APK cannot be re-signed without affecting Android update compatibility.

## Build and test

### Requirements

- JDK 17
- Android SDK / Android Gradle Plugin toolchain for building the Android app
- Kotlin compiler (`kotlinc`) for the standalone engine/network test entry points
- Node.js 18+ for the web preview server

### Android build

`./build-apk.sh` is the supported build. It bootstraps its own JDK, Kotlin compiler, AAPT2, bundletool and `android.jar`, so it needs neither a system JDK nor the Android SDK:

```bash
./build-apk.sh
```

Ordinary builds now write APKs under the ignored `build/apk-output/` directory,
leaving the checked-in release artifacts untouched. CI explicitly sets
`DG_APK_OUTPUT_DIR` to `release/` for its reproducibility check. To choose another
output directory locally, set `DG_APK_OUTPUT_DIR=/absolute/path`.

Toolchain versions are pinned in `scripts/toolchain.env`, and the build is byte-for-byte reproducible given those pins. Full details: [`docs/architecture/BUILD.md`](docs/architecture/BUILD.md).

> The Gradle files describe an intended Compose app that never shipped — the runtime is a WebView — and `gradle/wrapper/` has no wrapper jar, so `gradle :app:assembleDebug` does not work. See `docs/architecture/PHASE_0_AUDIT.md`.

Release builds require a correctly configured signing key. Do not use the committed keystore for new distribution builds (see warning above).

### Engine and networking tests

One command runs everything — engine, networking and the four jsdom suites — and returns a single exit code:

```bash
scripts/verify-suites.sh
```

The suites are Kotlin `main` entry points rather than Gradle test tasks. To run one directly:

```bash
mkdir -p /tmp/dg-engine /tmp/dg-network
kotlinc $(find packages/engine-core/src/commonMain packages/engine-core/src/commonTest -name '*.kt') -d /tmp/dg-engine
kotlin -classpath /tmp/dg-engine com.detectivegenius.gameengine.tests.EngineTestSuiteKt

kotlinc $(find packages/engine-core/src/commonMain networking/src/main/kotlin -name '*.kt') -d /tmp/dg-network
kotlin -classpath /tmp/dg-network com.detectivegenius.networking.tests.NetworkTestSuiteKt
```

### V2 client and the parity gate

```bash
cd apps/client && npm ci
npm test          # 84 React tests; launcher handles Node 22 localStorage
npm run test:coverage
npm run build     # typecheck + production bundle + precache manifest
npm run check:shell
npm run check:pwa # manifest, icons, no API caching
node scripts/check-budget.mjs

cd ../..
node scripts/check-parity.mjs          # verify the M8 matrix against the repository
node scripts/check-parity.mjs --write  # regenerate it after a deliberate change
bash scripts/test-parity-gate.sh       # prove the gate rejects nine specific false claims
node scripts/phase-m8-retire-v1.mjs --plan      # what retiring V1 would move and break
node scripts/phase-m8-retire-v1.mjs --rehearse  # do it in a throwaway copy and assert it
```

`check-parity` is the one command that answers "does V2 do what V1 does?". It fails if a
claim cites evidence that does not exist, if a V1 screen loses its row, if the two
language corpora differ, or if V1's frozen `index.html` changes. The matrix it generates
is committed and compared in CI, so it cannot drift.

`scripts/run-vitest.mjs` sets Node's localStorage backing file for Node 22+ before
starting Vitest; this avoids depending on how the invoking shell or CI configures
Node's experimental global storage.

### Web preview

```bash
node web-preview/server.js
```

The preview server uses port `3000` by default. It serves the Android app's bundled web assets when available.

## Repository guide

- `apps/client/` — the V2 React + TypeScript client (Home, Lobby, Table). See its own README.
- `docs/qa/PARITY_MATRIX.md` — the generated V1↔V2 parity inventory and the M8 gate.
- `app/` — the shipped V1 Android application and embedded web UI/assets.
- `packages/engine-core/` — the canonical rules as a Kotlin Multiplatform library: domain models, protocol DTOs, assignment, rule validation, and authoritative game state. Compiles for JVM, JS and Wasm.
- `networking/` — local host/client networking and network tests.
- `design-system/` — shared design tokens, avatars, and components.
- `web-preview/` — Node.js development preview and static supporting files.
- `tests/pwa/` — real-Chromium checks that the PWA installs and refuses to cache game state.
- `docs/` — gameplay, architecture, product, QA, operations, and privacy documentation.
- [`CHANGELOG.md`](CHANGELOG.md) · [`RELEASE_NOTES.md`](RELEASE_NOTES.md) — source and artifact history.

## Credits

Created by [Saeid Rajabzadeh (Saeidoscar)](https://github.com/Saeidoscar). Licensed under the [MIT License](LICENSE).
