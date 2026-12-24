# Release notes

## Repository snapshot — 2026-12-17 (V2 client complete enough to play, and a tidy tree)

**No new Android release is created by this snapshot.** The shipped app is unchanged:
**1.0.1 (versionCode 2)**, package `com.detectivegenius`, same APK, same SHA-256. What
changed is the V2 client in this tree — which is now a game you can finish — and the shape
of the repository itself.

### Headline

| | Before | Now |
|---|---|---|
| A full case on one phone, offline | ✗ | ✅ 4–8 seats, rules run on the device |
| A full case across devices | partial | ✅ with a laptop host (`scripts/run-v2-host.sh`) |
| Hosting from the phone | ✗ | ✗ (#125, unchanged) |
| Screens | 3 | 11 |
| Translation keys per language | 543 | **737**, identical key sets |
| React tests | 84 | **204** (+1 deliberately skipped live-host test) |
| Initial payload (gzipped) | 95.9 KB | **126.4 KB** of a 150 KB budget |
| Parity rows played on a real device | 0 of 21 | **0 of 26** · 4 verified in CI · 21 partial · 1 missing |
| Loose documents in the repository root | 17 | 0 |

### What landed in the client

- **Pass-the-phone, with every rule.** `LocalPassAndPlayHost` speaks the same intents and
  returns the same per-player projections as the LAN host; the canonical engine runs on the
  phone as JavaScript built by `scripts/build-local-engine.sh`. One rules implementation,
  offline or online.
- **A Joker who knows what the Joker should know.** The Joker's dossier now lists the answers
  to every question, with names, not just the questions; the role is dealt with a sealed
  `JokerLetter` addressed to the player, part of the saved case, and the required number is
  public while the identity stays secret.
- **The accusation rules, corrected and taught.** The onboarding cards now carry the engine's
  real Joker number for every table size (four seats need all three detectives — not two),
  and the half-wave penalty fires **exactly once per case**, saved with the case so a restore
  cannot fire it twice. Every later correct accusation is harmless.
- **Chat on a shared phone**, public room and private whispers, filtered per player by the
  engine's `ChatLog`; **choose who takes the phone next**; a **hand-over cover** that replaces
  the board instead of dimming it; **the player's notebook**; **a verdict letter** on
  elimination; **resume of a live case** is the one V1 flow still missing.
- **The game's voice: four self-hosted typefaces.** Vazirmatn (body, both scripts), Lalezar
  (Persian headings), Cinzel (English headings), Gulzar (letters and verdicts). ~420 KB,
  precached once, no network afterwards.
- **A real day/night pair** in the colours of a Persian court — lapis, gold leaf, turquoise and
  pomegranate by night; ivory, terracotta and saffron by day — with the ornament drawn in
  gradients and borders rather than images.
- **The hub V1 had, with switches that switch:** language, theme, sound and haptics applied
  immediately and remembered; the same 22 avatars by id; games/wins counted from matches this
  device actually finished.
- **Persian fixed at the wire.** `EmbeddedHttpServer` counted a body's `Content-Length` in
  characters where the header counts bytes, so a Persian join waited for data that never came
  and timed out with no response. Bodies are now read as bytes and decoded as UTF-8
  (ENG-11); an over-limit body is drained before the `413` closes.

### Repository tidy (same snapshot)

Nothing CI, the tests, the docs or the engine depend on was removed. What went:

| Removed or moved | Why |
|---|---|
| `web-preview/` (5.5 MB) | A stale copy of V1's web UI plus a second copy of the patent bundle and a state relay that shipped no rules. V2 has a real dev server; V1's UI is served with one `python3 -m http.server` line. The retirement rehearsal was updated to match. |
| `release/DetectiveGenius-Testing-1.0.1.apk` | Byte-for-byte identical to the release APK (same SHA-256). One artifact, one hash. |
| `release/DetectiveGenius-debug.apk` | Debug-signed and never distributed. `build-apk.sh` still produces it in `build/apk-output/` when someone needs it. |
| Patent `.docx`/`.pdf`/`.zip` ×7, `patent_drawings/`, 3 Python generators | Moved to [`docs/patent/`](docs/patent/README.md) — the filing bundle in one place, outside the root. The two uploaded zips are different archives and both were kept; the generators are in git history, documented. |
| `GAME_DESIGN.md`, `TECHNICAL_ARCHITECTURE.md`, `DEVELOPMENT_ROADMAP.md`, `IMPLEMENTATION_STATUS.md`, `TESTING.md`, `JOKER_AND_WILL_IMPLEMENTATION.md`, `MASTERPROMPT.md`, `TODOLISTFINAL.md`, `PROJECT_REVIEW_2026-12-22.md` | V1-era documents that contradicted the shipped code (Compose screens that never shipped, 21 parity rows, 84 tests). Each one has a live replacement, listed in [`docs/history/README.md`](docs/history/README.md); every file is one `git show` away. |

Kept on purpose: `app/` (the shipped V1 app), `design-system/` (compiled into the V1 APK),
`prototypes/browser-lan-join` (M4 evidence), `artifacts/android` (the CI output path),
`keystore/` (deleting a leaked key does not un-leak it — see below).

### Verification for this snapshot

- `scripts/verify-suites.sh` — engine, networking and four jsdom suites, all green.
- `apps/client`: strict typecheck; **204 tests, 22 files, 1 skipped**; coverage thresholds
  met; `check:shell` 9/9; `check:pwa` 7/7; real-Chromium PWA behaviour green in CI.
- `check-local-engine` — the committed JS engine matches all 12 Kotlin sources
  (`a82bc5c8…`).
- `check-parity` — no integrity errors; gate OPEN at 0/26 device rows.
- `phase-m8-retire-v1 --rehearse` — 11/11 invariants.
- `check-secrets` — SEC-01 waivers still resolve to the files they name.

### What is still open

- **PAR-1 / #101** — the parity gate is open: no flow has been played on a device in this
  repository. `docs/qa/PARITY_RUNBOOK.md` is the ~90-minute session that closes it, and it is
  an owner action (A4).
- **#125** — a phone cannot host a room from inside the app.
- **RESUME-1** — resuming a live case after the app is killed.
- **SEC-01 / A2** — the V1 signing identity is public in this repository (`keystore/` + the
  password in `build-apk.sh`, which CI still uses to prove reproducibility). Rotate it and
  ship from `DG_UPLOAD_*`, as V2's Gradle config already requires. Deadline: 2027-01-31.
- **A1** — targetSdk 36 · **A3** — upload key and production tag · i18next 23→27
  (GHSA-6jcc-5g8w-32mx).

### Cutting the next test build

`v2.0.0-test.6` was cut from `main` at `a90f357` (the merge of the V2 profile overhaul) on
2026-12-24, once that commit had passed all ten CI checks — 8 476 723 bytes, SHA-256
`e0529231043b0641d8ece432e728e059aff86ad526251347dc9ada6006b64177`, debug-signed, verified
by `scripts/verify-v2-apk.sh` before it was attached.

The next build is `v2.0.0-test.7`, and the rule is unchanged: the tag goes on a `main`
commit CI has already passed, never on a working branch.

```bash
git checkout main && git pull --ff-only
git tag v2.0.0-test.7 && git push origin v2.0.0-test.7
```

### Existing APK artifact

| File | Type | SHA-256 |
|---|---|---|
| [`release/DetectiveGenius-V2-test.apk`](release/DetectiveGenius-V2-test.apk) | V2 test build, 2.0.0 (`versionCode` 1), package `com.detectivegenius.online`, debug-signed — the same bytes as the `v2.0.0-test.6` prerelease | `e0529231043b0641d8ece432e728e059aff86ad526251347dc9ada6006b64177` |
| [`release/DetectiveGenius-release.apk`](release/DetectiveGenius-release.apk) | V1 release APK, 1.0.1 (`versionCode` 2), package `com.detectivegenius` | `43eac3f001c1dd445c1104a369c7e161013b06ba83ebff19138d740c5c4d0519` |

**Security:** the repository includes the V1 release keystore and its credentials. Treat that
signing identity as compromised. Do not use it for future production builds; rotate it and use
protected signing or Play App Signing (`docs/security/KEY_ROTATION.md`, owner decision D-2,
deadline 2027-01-31). Changing the key can prevent existing installations from accepting an
in-place update.

---

## v1.0.1 — 2026-11-23

The shipped release: version 1.0.1 (`versionCode` 2), bundled audio and sticker assets, and
defensive handling in the Android activity. The source also carries the noir visual refresh,
sealed-envelope interactions and evidence dossiers (PR #36). See [`CHANGELOG.md`](CHANGELOG.md)
for source history and [`README.md`](README.md) for setup and feature scope.

### Scope at v1.0.1

The Android app and local-network game are the implemented product. Campaign, global online
multiplayer and the Clue Coin store are planned scope: there is no hosted backend, matchmaking
service, AI campaign service, payments or live economy in this repository. Local network play
and pass-the-phone are the implemented multiplayer paths.
