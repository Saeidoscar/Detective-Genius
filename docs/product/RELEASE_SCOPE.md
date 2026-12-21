# Detective Genius Online V2 — Release Scope & Status

**Target release:** 2.0.0-MVP (planned)
**Current published Android version:** 1.0.1 (`versionCode` 2)
**Status:** Product direction and UI prototypes; not a 2.0.0 release

This document records product intent. A feature shown in a mockup or described below is not necessarily implemented or deployed. The current repository supports an Android app with local multiplayer; it does not contain a hosted online service, production campaign, payment stack, or live coin economy.

## Feature scope

| Area | Planned or visible feature | Current repository status | Evidence / notes |
|---|---|---|---|
| Android app | Android 8.0+ application and bundled web interface | **Implemented** | `app/`, version metadata in `app/build.gradle.kts` |
| Localization | English and Persian, including RTL layout | **Implemented** | Android string resources and bundled UI |
| Local multiplayer | Host-authoritative local network game | **Implemented** | `networking/`, engine/network test entry points |
| Pass-the-phone | Shared-device local play UI | **Available in UI** | Verify device behavior for a specific release before distribution |
| Game rules | Assignment, validation, rounds, Joker, elimination, evidence handling | **Implemented in game engine** | `game-engine/` and `EngineTestSuite.kt` |
| Product shell | Home, profile, and store interface concepts | **Prototype** | UI presence does not imply production services or persistence |
| Global online play | Hosted rooms, matchmaking, friends, global reconnect | **Planned** | No hosted backend or production matchmaking service in this repository |
| Campaign | Progression and AI opponents | **Planned / prototype** | No campaign service or AI opponent system included |
| Clue Coins | Cosmetic ledger, catalog, purchases | **Planned / prototype** | No live ledger, billing, or economy backend included |
| Other platforms | iOS, desktop, PWA distribution | **Not released** | Android is the current packaged target |
| Desktop | A desktop product | **Out of scope, deliberately** | Register item PLAT-2. The PWA runs in a desktop browser because browsers run it; nothing targets desktop as a product: no installer, no window chrome, no desktop-only feature, no support commitment. Revisit only as a new decision (ADR), not as a bug. |

## Where the work is tracked

Register items, with severity and evidence, live in
[`docs/KNOWN_ISSUES.md`](../KNOWN_ISSUES.md). Actions that only the repository
owner can take — signing keys, Play Console, a physical device pass, iOS scope,
money — live in [`docs/OWNER_ACTIONS.md`](../OWNER_ACTIONS.md) with the exact
commands.

## Release verification

Before publishing a new version, update the version metadata and release artifacts together, then:

1. Run the engine and networking test entry points described in [`README.md`](../../README.md#build-and-test).
2. Build and install the Android APK on supported devices; verify local networking and English/Persian layouts.
3. Record artifact SHA-256 hashes and signing details in [`RELEASE_NOTES.md`](../../RELEASE_NOTES.md).
4. Do not use the signing key currently committed to this repository. Treat it as compromised and configure a protected replacement (or Play App Signing) before publishing an update.
