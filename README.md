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

This repository currently provides an **Android app and local-network game**, not a hosted online service. The interface contains Campaign, online multiplayer, and store concepts, but those screens should be treated as prototypes: this repository does not include an online backend, production matchmaking, an AI campaign service, payments, or a live coin economy. The implemented networking modules support host-authoritative local sessions. iOS, desktop, and PWA are not released targets.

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

Install the release APK on Android 8.0 (API 26) or newer. Android may ask you to allow installation from your file manager. Verify the downloaded file using the SHA-256 value above before installing.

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

### Web preview

```bash
node web-preview/server.js
```

The preview server uses port `3000` by default. It serves the Android app's bundled web assets when available.

## Repository guide

- `apps/client/` — the V2 React + TypeScript client (Home, Lobby, Table). See its own README.
- `app/` — the shipped V1 Android application and embedded web UI/assets.
- `packages/engine-core/` — the canonical rules as a Kotlin Multiplatform library: domain models, protocol DTOs, assignment, rule validation, and authoritative game state.
- `networking/` — local host/client networking and network tests.
- `design-system/` — shared design tokens, avatars, and components.
- `web-preview/` — Node.js development preview and static supporting files.
- `docs/` — gameplay, architecture, product, QA, operations, and privacy documentation.
- [`CHANGELOG.md`](CHANGELOG.md) · [`RELEASE_NOTES.md`](RELEASE_NOTES.md) — source and artifact history.

## Credits

Created by [Saeid Rajabzadeh (Saeidoscar)](https://github.com/Saeidoscar). Licensed under the [MIT License](LICENSE).
