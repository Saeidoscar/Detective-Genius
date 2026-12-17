# Release notes

## Repository snapshot — 2026-12-17

The latest merged source change is **PR #36**, titled “Detective Genius: noir visual transformation, sealed envelope & evidence dossier” (`5181d70`). It updates the visual experience and its supporting assets. The checked-in APK contains the same bundled `assets/www/index.html` as the Android source tree.

### Highlights

- Refreshed the game interface with a noir-inspired visual system.
- Added sealed-envelope and evidence-dossier presentation, along with supporting motion and audio assets.
- Kept the existing Android package identity and release version: **1.0.1, versionCode 2**.
- Retained the local multiplayer game engine, host/client networking, bilingual English/Persian interface, and test entry points.

### Scope clarification

This repository does not provide a hosted global multiplayer backend, production matchmaking, a campaign AI service, payment processing, or a live Clue Coin economy. Campaign, online, and store concepts visible in the UI are prototypes/planned product scope. Local network play is the implemented multiplayer path.

### Existing APK artifacts

No new Android release version is created by this repository snapshot. These are the checked-in 1.0.1 artifacts:

| File | Type | SHA-256 |
|---|---|---|
| [`release/DetectiveGenius-release.apk`](release/DetectiveGenius-release.apk) | Release APK | `43eac3f001c1dd445c1104a369c7e161013b06ba83ebff19138d740c5c4d0519` |
| [`release/DetectiveGenius-Testing-1.0.1.apk`](release/DetectiveGenius-Testing-1.0.1.apk) | Byte-identical copy of release APK | `43eac3f001c1dd445c1104a369c7e161013b06ba83ebff19138d740c5c4d0519` |
| [`release/DetectiveGenius-debug.apk`](release/DetectiveGenius-debug.apk) | Debug-signed APK; not for distribution | `23775fba22c0b7eee3b73992bdd6873c86f5941990ae083e6dd47a3ed5ef49cf` |

**Security:** The repository includes the release keystore and credentials. Consider the signing identity compromised. Do not use it for future production builds; rotate it and use protected signing (or Play App Signing). Changing the signing key can prevent existing installations from accepting an APK as an in-place update.

---

## v1.0.1 — 2026-11-23

The previous release updated the package version to 1.0.1 (`versionCode` 2), added bundled audio and sticker assets, and improved defensive handling in the Android activity. See [`CHANGELOG.md`](CHANGELOG.md) for the recorded source history and [`README.md`](README.md) for current setup and feature scope.
