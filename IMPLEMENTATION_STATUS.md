# Implementation Status

**Repository snapshot:** `5181d708882eaf7570e5ebc1c74caccf4ddbf1f1` (merged PR #36)
**Published Android package:** 1.0.1 (`versionCode` 2), Android API 26+
**Current product scope:** Android client and local multiplayer; Online V2 is not a released product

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

## Prototype or planned scope

| Feature | Current status |
|---|---|
| Global online multiplayer, public matchmaking, friends, hosted reconnect | Not implemented as a deployed backend in this repository |
| Campaign progression and AI opponent service | Not implemented as a complete game mode/service |
| Live Clue Coin economy, purchases, billing | Not implemented |
| iOS, desktop, and PWA distributions | Not released |

## Release artifacts

The latest merge did not change the app version. The files in `release/` are version 1.0.1; verified SHA-256 values are recorded in [`README.md`](README.md#download) and [`RELEASE_NOTES.md`](RELEASE_NOTES.md#repository-snapshot--2026-12-17).

**Signing warning:** The repository contains a release keystore and signing credentials. Treat the signing identity as compromised. Do not use it for future production releases; arrange a protected replacement or Play App Signing. Changing keys may prevent in-place updates for users of an already-installed APK.

## Verification

The test entry points and commands are documented in [`README.md`](README.md#build-and-test). Their source is present in the repository; this documentation update did not execute Android or Kotlin builds because the current environment has no JDK, Gradle, or Kotlin compiler installed.
