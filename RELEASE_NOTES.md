# Release notes

## Repository snapshot — 2026-12-17 (V2 migration, M8 harness)

**No new Android release is created by this snapshot.** The shipped app is unchanged:
**1.0.1 (versionCode 2)**, package `com.detectivegenius`, same APK, same SHA-256. The
artifacts below are byte-identical to the previous snapshot; the migration work described
here lives beside them, not inside them.

### What happened in this snapshot

The V2 migration reached its last milestone's starting line. M0–M7 are merged: audit,
pinned reproducible builds and CI, the engine lifted to a Kotlin Multiplatform library,
the React + TypeScript client shell, the LAN-host prototype (NO-GO, ADR-0009), the
Capacitor Android shell that installs beside V1, the PWA, and the release-signing
pipeline.

**M8 — parity, then retire V1 — is not done, and this snapshot does not claim it.** What
landed is the machinery that makes the claim checkable:

- a parity checklist of **21 flows V1 ships today**, kept as data, with each row's V1
  evidence, V2 evidence, status and open issue;
- a generated matrix (`docs/qa/PARITY_MATRIX.md`) that CI regenerates and compares, so
  the inventory cannot drift away from the code;
- a gate that refuses unsupported claims: "parity" needs a recorded device run,
  "verified in CI" needs a CI job that exists, every cited path must resolve, every V1
  screen must be claimed or explicitly exempted, and V1's frozen `index.html` must keep
  its hash;
- a **device runbook** for the one session that closes the milestone, and a recorder that
  will not accept a pass without a device, a build and an evidence file;
- a **rehearsal of the V1 retirement** in a throwaway copy — 11 assertions, run in CI —
  proving the move resolves without performing it.

### Where V2 actually is

| | |
|---|---|
| Screens built | 3 of 15 (home, lobby, read-only table) |
| Translation keys | 543 per language, identical key sets |
| Parity rows recorded on a device | **0 of 21** |
| Rows verified in CI only | 2 (language purity, side-by-side package identity) |
| Rows partial | 6 |
| Rows missing | 13 |
| Client bundle | 95.9 KB gzipped of a 150 KB budget |

V2 must not be described as a replacement for V1 until that record changes.

### Findings recorded in this snapshot

- **PAR-1** — the parity gate is 0 of 21. Tracked as
  [#101](https://github.com/Saeidoscar/Detective-Genius/issues/101).
- **D-6** — the plan's retirement step lists `index.html` and `design-system/` for
  deletion. `index.html` *is* V1 and `design-system/` is compiled into the APK; either
  deletion breaks the shipped build. Recommendation: keep both under `legacy/`, delete
  only the unreachable Compose layer and the dev preview server. Tracked as
  [#102](https://github.com/Saeidoscar/Detective-Genius/issues/102).
- **HOST-01** (carried, unfixed) — V1's host broadcasts one state, including
  `jokerPlayerId`, to every player. V2 must not reproduce it; it is one of the two rows
  where "parity with V1" is the wrong target.

### Existing APK artifacts

| File | Type | SHA-256 |
|---|---|---|
| [`release/DetectiveGenius-release.apk`](release/DetectiveGenius-release.apk) | Release APK | `43eac3f001c1dd445c1104a369c7e161013b06ba83ebff19138d740c5c4d0519` |
| [`release/DetectiveGenius-Testing-1.0.1.apk`](release/DetectiveGenius-Testing-1.0.1.apk) | Byte-identical copy of release APK | `43eac3f001c1dd445c1104a369c7e161013b06ba83ebff19138d740c5c4d0519` |
| [`release/DetectiveGenius-debug.apk`](release/DetectiveGenius-debug.apk) | Debug-signed APK; not for distribution | `23775fba22c0b7eee3b73992bdd6873c86f5941990ae083e6dd47a3ed5ef49cf` |

**Security:** the repository includes the V1 release keystore and its credentials. Treat
that signing identity as compromised. Do not use it for future production builds; rotate
it and use protected signing or Play App Signing (`docs/security/KEY_ROTATION.md`, owner
decision D-2, deadline 2027-01-31). Changing the key can prevent existing installations
from accepting an in-place update.

---

## v1.0.1 — 2026-11-23

The previous release updated the package version to 1.0.1 (`versionCode` 2), added
bundled audio and sticker assets, and improved defensive handling in the Android activity.
The source also carries a noir visual refresh, sealed-envelope interactions and evidence
dossiers (PR #36). See [`CHANGELOG.md`](CHANGELOG.md) for source history and
[`README.md`](README.md) for setup and feature scope.

### Scope at v1.0.1

The Android app and local-network game are the implemented product. Campaign, global
online multiplayer and the Clue Coin store are prototypes/planned scope: there is no
hosted backend, matchmaking service, AI campaign service, payments or live economy in
this repository. Local network play and pass-the-phone are the implemented multiplayer
paths.
