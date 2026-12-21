# Implementation Status

**Repository snapshot:** `6f84d6cb9ece56572fb438caaa81a90b1d4b36a4` (merged PR #100)
**Published Android package:** 1.0.1 (`versionCode` 2), Android API 26+
**Current product scope:** Android client (V1) and local multiplayer. A V2 client is in the repository and under construction; it is **not** a released product and does not yet match V1 (0 of 21 parity rows played — see [`docs/qa/PARITY_MATRIX.md`](docs/qa/PARITY_MATRIX.md)).

This report distinguishes shipped code from interface prototypes and roadmap concepts. A screen or document describing a feature does not imply a deployed backend or service.

## Implemented in the repository

| Area | Status | Source / verification |
|---|---|---|
| Android application and embedded web UI | Implemented | `app/` |
| English and Persian UI assets | Implemented | Android string resources and `app/src/main/assets/www/` |
| Local host/client multiplayer | Implemented | `networking/` |
| Shared game domain and protocol models | Implemented | `core/` |
| Assignment, mystery validation, rounds, Joker, elimination and evidence rules | Implemented in the game engine | `packages/engine-core/` (Kotlin Multiplatform); standalone `EngineTestSuite` entry point |
| Private chat, session checks, synchronization and local discovery helpers | Implemented | `networking/`; standalone `NetworkTestSuite` entry point |
| Noir visual refresh and evidence/envelope presentation | Included in current source and APK | `app/src/main/assets/www/`; checked-in APK contains the same `assets/www/index.html` |
| Web preview | Implemented for development | `web-preview/server.js` (port 3000 by default) |
| V2 client shell (React + TypeScript) | In progress, not a replacement | `apps/client/`: 3 screens, 543 keys per language, 35 tests, 95.9 KB gz |
| V2 PWA shell | Implemented (shell only) | `apps/client/public/`; offline *play* is not implemented |
| V2 engine off the JVM | Implemented | Kotlin/JS + Wasm targets, ADR-0010 |

## Prototype or planned scope

| Feature | Current status |
|---|---|
| Global online multiplayer, public matchmaking, friends, hosted reconnect | Not implemented as a deployed backend in this repository |
| Campaign progression and AI opponent service | Not implemented as a complete game mode/service |
| Live Clue Coin economy, purchases, billing | Not implemented |
| iOS and desktop distributions | Not released; no iOS target exists |
| V2 as a replacement for V1 | **Not yet** — parity gate 0/21 (PAR-1). V2 has no question authoring, answering, handoff, board, chat, accusation, will, victory, settings or resume |
| V2 offline play / pass-the-phone in V2 | Not implemented (CLI-6) |
| V2 web multiplayer | Not implemented; a browser cannot reach a LAN host (ADR-0009) |

## Release artifacts

The latest merge did not change the app version. The files in `release/` are version 1.0.1; verified SHA-256 values are recorded in [`README.md`](README.md#download) and [`RELEASE_NOTES.md`](RELEASE_NOTES.md#repository-snapshot--2026-12-17).

**Signing warning:** The repository contains a release keystore and signing credentials. Treat the signing identity as compromised. Do not use it for future production releases; arrange a protected replacement or Play App Signing. Changing keys may prevent in-place updates for users of an already-installed APK.

## Verification

The test entry points and commands are documented in [`README.md`](README.md#build-and-test).

Verified in this snapshot's CI, not asserted from memory: the three regression suites
(`suites`), the client's 35 tests and strict typecheck (`client`), the bundle budget, the
PWA invariants and a real-Chromium PWA behaviour run (`pwa-e2e`), the Android shell's
package identity (`shell`), the engine platform targets (`targets`), engine execution on
JS and Wasm (`engine-js`), and the two-build reproducibility + signature checks
(`build`). The M8 parity gate runs as its own job: it grades every claim in
[`docs/qa/PARITY_MATRIX.md`](docs/qa/PARITY_MATRIX.md), proves it can reject nine false
ones, and rehearses the V1 retirement in a throwaway copy.

Not verified anywhere yet: **any V2 behaviour on a physical device** (PAR-1), iOS (no
target), and Android API-level spread beyond CI's build.
