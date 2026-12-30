# Society — development candidate (2026-12-30; unpublished)

Recovered the two original Society commits (`392e8de`, `bfeb12e`) and reconciled with `main`
(`111857c`) without replacing the implementation or dropping upstream research. The branch preserves
both original checkpoint tags (`society-desk-1`, `society-seating-2`).

- Cinematic personal office with board, evidence, notebook and terminal; four independent color-coded
  theories, kept separate from official deductions.
- Sixteen default portrait identities and matching seated actors; server-assigned numbered seats and
  collision rejection in adaptive online rooms up to 20 players.
- Public Common Room, recipient-scoped private letters and mutually accepted direct voice calls.
- Bilingual English/Persian layout and configurable local server origin; V2 remains separate from V1.
- No changes to the canonical engine, win conditions, guess allowances or Joker role. Evidence
  exchange, committees, dual Jokers, Newsstand, personal portrait uploads and Grand Archives remain
  unimplemented proposals.

### Local recovery verification

- 352 client tests passed in 29 files; branch coverage 84.67% (84% floor unchanged), statements 93.66%, functions 80.02%.
- Strict TypeScript check, production build, launch 150.5/152 KB, deferred 34.4/40 KB, engine 45.2/60 KB; shell 9/9 and PWA 7/7 checks passed.
- Offline engine fingerprint matches all twelve sources; regenerated parity matrix and ten parity-gate self-tests passed. No device claim was added.
- Java 21 / Gradle 8.14 backend tests and install distribution passed against isolated PostgreSQL 17: 231 tests, zero failures or skips.
- Legacy JavaScript and Kotlin engine/networking/HTTP regression suites passed, including 500 engine match simulations; M8 retirement rehearsal passed 11/11 (no retirement performed).
- Four real transport clients reached investigation with seat collision rejection, password enforcement, concurrent quick-match protection and recipient-scoped letters and calls. The built client and live server passed the Chromium layout/room checks at 360, 768 and 1280 px in both languages (32 screenshots); this is not physical-device or end-to-end voice qualification.
- Shipped dependency audit passed the high-severity gate, with one moderate i18next advisory still open. Secret scan found only the five pre-existing, time-limited SEC-01 waivers; Gitleaks passed using the existing configuration.

This is a **development candidate**, not a production or Play Store release. The prior Society APK
was a separate debug-signed test app matched to its packaged server; the repository's published APK
has not been replaced. The client and backend must be built and verified from the same merged revision.
See [milestones and checks](docs/SOCIETY_MILESTONES.md). Run every required GitHub check before merging;
cut a new official V2 test tag only on verified `main` and follow [the release procedure](docs/RELEASE.md).
Physical Android/Windows tests, internet deployment safeguards and SEC-01 remediation remain open.

---

# Release notes — development multiplayer milestone

## The game, made playable (2026-12-30, unreleased)

The mechanics were already complete; the game did not yet feel like one. This milestone is about the
path a player walks — without moving a single rule.

- **First run asks two questions.** Language, then the hand your evidence and letters are written in.
  Skippable, re-runnable from Settings, remembered per device, language kept when re-run.
- **Ten suggested questions per interrogating slot, in English and Persian.** They fill a slot; they
  never send for you.
- **The operating system's picker is gone.** Choices open in an in-game drawer that rises from the
  bottom edge, dims the table behind it, and keeps the full listbox keyboard contract (arrows, Home,
  End, Enter, Space, Escape, focus returned, Tab held inside). All five native select elements are
  replaced, in the board, the chat, the seating screen and the online door.
- **The sectors move.** Screens arrive with one of two short moves instead of cutting; a player who
  asked for reduced motion gets a fade instead.
- **Language and light/dark now live in Settings alone.** The header copies on twelve screens are
  deleted, so the two most-often-duplicated facts have exactly one home.
- **The launch got smaller.** Setup, the match screens, the verdict and seating load with the case:
  149.1 KB of a 152 KB budget (deferred 36.1 of 40) — the budget itself is unchanged.
- **An audit, with its open findings named.** [`docs/GAME_AUDIT.md`](docs/GAME_AUDIT.md) separates what
  was measured from what was read and from what is judgement, and lists the six findings left open —
  including `PAR-1` (no device session) and `SEC-01` (the V1 signing identity is compromised).

### Verification

- Client tests: 340 passed in 28 files; `tsc --noEmit` clean.
- Coverage: statements 93.63%, branches **84.29%** against an unchanged 84% floor.
- Budgets: launch 149.1/152 KB, deferred 36.1/40 KB, engine 45.2/60 KB.
- PWA invariants 7/7, shell invariants 9/9, offline engine matches 12 sources.
- Parity: 31 rows — 0 on a device, 20 partial, 10 verified in CI, 1 missing; gate self-test 10/10.
- Secrets: 5 known findings, all waived and unexpired. M8 rehearsal: 11/11.
- **Not claimed:** any of this on a real phone. Nothing was published, tagged or uploaded.

## Windows internet-test milestone

- Added public lobby directory with language filtering and occupancy sorting.
- Added Quick Match with server-side seat selection and concurrent-join protection.
- Added private room passwords using salted PBKDF2 verification.
- Added invitation links, room options, and bilingual lobby UI.
- Added Windows launchers for local hosting and Cloudflare Tunnel testing.
- Bundled the web client with the Ktor server distribution for same-origin invitations.
- Added browser checks for English and Persian RTL layouts at mobile, tablet, and desktop widths.
- Verified four independent clients through question creation, answering, and investigation with private evidence isolation.

### Verification

- Client tests: 343 passed, 1 skipped.
- Backend tests: 230 passed.
- Real TypeScript transport: four clients reached investigation.
- Windows package: startup, duplicate prevention, shutdown, restart, and room recovery passed.
- Public Cloudflare Tunnel: launcher and route verification remain environment-dependent. A real intercity acceptance test is still required.

# Release notes

## Repository snapshot — 2026-12-25 (an online server you can run, and a client that keeps your seat)

**No new Android release.** The shipped app is unchanged — **1.0.1 (`versionCode` 2)**, package
`com.detectivegenius`, same APK, same SHA-256 — and `v2.0.0-test.6` is still the newest test build.
Everything below is in the tree and in CI, and would be in the next tag.

The change of shape is that this repository is no longer only local games. It carries an **online
service** — a Ktor server with PostgreSQL — that nobody has deployed. You run it on your own machine;
the client holds its rooms. That is the whole ambition here: one laptop, four people, the same rules
the phone already runs.

### Headline

| | 2026-12-17 snapshot | Now |
|---|---|---|
| A full case across the internet | ✗ | ✅ a service in `backend/` you run yourself |
| A reload in an online room | a new guest, seat lost | ✅ the room is offered back, and the **same** account rejoins |
| Guessing a room code | bounded only in memory — a restart reset it | ✅ durable and escalating (schema `V9`) |
| Backend test cases | — | **228** in 23 report files, 0 failed, 0 skipped |
| React tests | 204 in 22 files | **339** in 30 files, +1 deliberately skipped live-host test |
| Translation keys per language | 737 | **1135**, identical key sets |
| Launch payload (gzipped) | 126.4 KB of 150 | **150.0 KB** of 152 |
| CI jobs on `main` | 10 | **12**, all green |
| Parity rows played on a device | 0 of 26 | 0 of 26 · **5** verified in CI · 20 partial · 1 missing |

### The online service — what it does, and what it deliberately is not

- **Rooms with a code and nothing else to find them by.** A room is unlisted by construction: there
  is no public lobby to browse, because a lobby is a directory of strangers. `CODE` is the only
  visibility the schema and the enum have, and asking for a public room is a `400` that says so.
- **Guest sessions.** `POST /auth/guest` issues a 15-minute access token and a 30-day refresh token;
  refresh rotates and a replay revokes. No email, no password, no third-party sign-in, and no
  account recovery — because there is nothing to recover.
- **An authoritative match.** Intents go over HTTP and are answered with an outcome and a version;
  `STATE` frames carry the same per-player projection the phone computes, so a client cannot tell
  which transport it is on. Snapshots are written per accepted intent and pruned by housekeeping.
- **Recovery that was tested by restarting.** A restored round re-anchors its deadline instead of
  returning it expired (`ONL-10`), a deploy that changes the engine version does not end a table
  (`ONL-11`), and the clock keeps ticking for a round nobody has re-read yet (`ONL-16`).
- **Moderation.** The host can remove a player (who may rejoin) or **ban** them (who may not): a
  reason, an audit row, `CLOSED reason: banned`, and `403 ROOM_BANNED` on the next join, decided
  inside the room's row lock.
- **An audit trail you can read.** `GET /api/v1/me/audit` is session-scoped and keyset-paged, with no
  account id in the payload; `AUDIT_RETENTION_DAYS` defaults to 90 (`0` = forever, capped at 3650) and
  `scripts/audit-export.sh` is the operator's reader.
- **Limits that survive a restart.** Per-account and per-address buckets in memory, 120 intents per
  minute per room, and one durable guard: twenty wrong room codes in ten minutes block that address
  for five minutes, doubling to an hour, cleared by a success and forgotten after a week (`ONL-4`).
  It is keyed by address and never by code — a per-code counter would answer "does this code exist?",
  the one question a uniform `404` exists to refuse. `SECURITY.md` states the privacy cost in a
  sentence instead of pretending there is none.
- **Not public, not multi-replica, not hosted.** Everything binds loopback by default, production
  refuses to start without its secrets, and a second replica is unsupported (`ONL-5`, `ONL-15`) —
  on one machine it is not needed.

### What the client gained

- **An online door.** Sign in as a guest, open a room or join one by code, see who is present, remove
  a player, ready up, start. The screen renders the server's roster and the server's refusals; it
  computes no rule of its own.
- **A reload that lands on your seat.** One tab-scoped record holds the session *and* the room, so a
  refreshed page offers the room back and re-joins the same account. If the room has gone, the server's
  sentence ends the offer — a stale offer never becomes a fresh identity (`ONL-17`).

### Two fixes worth naming, because they were bugs

- **The room code had no durable bound.** The only thing in front of six characters was an in-memory
  limiter, so a deploy was a fresh allowance. Twenty misses in ten minutes now block the address for
  five minutes, doubling to an hour, in `room_join_throttle` (migration `V9`); a successful join
  deletes the row and housekeeping forgets it after seven days.
- **The PWA gate lied.** It failed once on `main` on a tree that had just passed, and the only
  evidence was an exit code. The cause was a race in the harness — `navigator.serviceWorker.ready`
  resolves while the worker is still `activating` — reproduced locally on the first two attempts and
  fixed by waiting for the state change. Every check now records separately, a failure uploads
  `report.json` plus a screenshot, and a pass-on-retry is reported as a **flake** rather than green.

### Verification for this snapshot

- **CI on `main`** ([run 51810868102](https://github.com/Saeidoscar/Detective-Genius/actions/runs/51810868102)):
  **12/12 jobs green** — backend, React client, PWA behaviour in real Chromium, Android shell, APK
  reproducibility, engine on JS + Wasm, parity gate, deployment drill, secret scans.
- **Backend:** 228 cases in 23 report files against a real PostgreSQL — 0 failed, 0 skipped.
- **Client:** strict typecheck; 339 tests in 30 files (+1 skipped); launch payload 150.0 KB of 152 KB;
  deferred 21.2 KB of 40; engine chunk 44.5 KB of 60.
- **Parity gate:** no integrity errors, matrix up to date, gate **OPEN** at 0/26 device rows.

### What is still open

- **PAR-1 / #101** — 0 of 26 parity rows have been played on a device. `docs/qa/PARITY_RUNBOOK.md` is
  the ~90-minute session that closes it; it needs your phone, not a commit.
- **#125** — a phone cannot host a room by itself (the app can *join* and it can play pass-the-phone).
- **RESUME-1** — resuming a killed on-device host. The online door resumes after a reload; the local
  host has no such store yet.
- **`ONL-14` / #164** — chat has exactly one audience, the whole table. Private channels need a rules
  decision in the engine, so it is written up rather than guessed at.
- **SEC-01 / A2** — the V1 signing identity is public in this repository. Rotate it and ship from
  `DG_UPLOAD_*` (`docs/security/KEY_ROTATION.md`, owner decision, deadline 2027-01-31).

### Wiring it to your laptop (when you get to it)

Nothing here has been deployed, so this is the checklist rather than a claim:

1. `cp deploy/.env.example deploy/.env`, set `POSTGRES_PASSWORD`. The file is untracked and holds the
   database password and nothing else.
2. `docker compose --env-file deploy/.env -f deploy/compose.yaml up -d postgres`, then
   `scripts/run-local-server.sh`. Migrations `V1`→`V9` apply on start; the server prints the URLs it
   listens on.
3. `cd apps/client && npm run dev`, open `http://localhost:5173`, leave the door's address at
   `http://localhost:8080`, and open a room. Four seats is four browser profiles — the cheapest table
   on one machine, and each profile gets its own guest session.
4. For a **phone on the same Wi-Fi**: restart the server as
   `APP_HOST=0.0.0.0 CORS_ALLOWED_ORIGINS="http://localhost:5173,http://<laptop-ip>:5173"
   scripts/run-local-server.sh`, and serve the client with `npm run dev -- --host 0.0.0.0`. The phone
   opens `http://<laptop-ip>:5173` and points the door at `http://<laptop-ip>:8080`. That is cleartext
   tokens on your own network and two firewall ports — nothing published, and `TRUSTED_PROXIES` stays
   empty so each phone is its own rate-limit bucket. `docs/online/RUN_LOCAL.md` §5 is the walk-through.
5. If it ever leaves your machine: `docs/online/DEPLOY.md` (Caddy at the edge, PostgreSQL unpublished,
   `TRUSTED_PROXIES` pinned, `DB_MIGRATE_ON_START` stated), and a backup you have **restored** with
   `scripts/restore-db.sh --expect-version 9` before you trust it.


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
