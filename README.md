# Detective Genius | کارآگاه نابغه

**Windows internet play (test branch)** — [host setup, invitation links and matchmaking](docs/online/PC_INTERNET.md). Extract the Windows Actions artifact and use `start-local-server.bat`. The online directory is opt-in. The original LAN launcher remains available. Older release notes below describe their tagged builds.

<div align="center">

<img src="app/src/main/assets/www/images/logo.png" alt="Detective Genius logo" width="200" />

### *Every answer is a clue. Every player is a suspect.*

A social-deduction party game for 4–20 people: private evidence, a hidden Joker, and a case
you can play on one phone passed round the table, over a shared Wi-Fi network, or online through
a server you run yourself.

[![Android](https://img.shields.io/badge/Android-8.0%2B%20(API%2026)-3DDC84?logo=android&logoColor=white)](#download)
[![Languages](https://img.shields.io/badge/Languages-English%20%7C%20Persian-6c63ff)](#languages-and-type)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

[Download](#download) · [How to play](#how-to-play) · [Build and test](#build-and-test) · [Persian README](README.fa.md)

</div>

---

## What this repository is

Three things live here, and they are not the same product:

| | Version | Package / shape | State |
|---|---|---|---|
| **V1 — the shipped game** | 1.0.1 (`versionCode` 2) | `com.detectivegenius` | Released, frozen. The APK in [`release/`](release/) and on the Releases page is this build, byte for byte |
| **V2 — the client in this tree** | 2.0.0 | `com.detectivegenius.online` | Playable, not yet a released product. The newest debug-signed test build is in [`release/`](release/) and on the Releases page (`v2.0.0-test.6`) |
| **The online service** | unversioned, unreleased | `backend/` (Ktor + PostgreSQL) and `deploy/` | **Runs; deployed nowhere.** It is the server the V2 client holds a room on. Nothing here is public until you run it — [`docs/online/RUN_LOCAL.md`](docs/online/RUN_LOCAL.md) is four commands, [`docs/online/DEPLOY.md`](docs/online/DEPLOY.md) is the machine you would leave it on, and [`docs/online/NATIVE_DEPLOY.md`](docs/online/NATIVE_DEPLOY.md) is the same service without Docker |

V2 is a React + TypeScript PWA over the canonical Kotlin engine, wrapped in Capacitor for
Android. It installs *beside* V1 because it uses a different package id — updating V1 in place
would break every saved game and every player's install.

**New V2 builds** include Campaign on the home screen. Play nine offline cases
(4–20 seats) as a detective. Compare first lines in Evidence and Interviews, then
name suspects in Deduce. Each guess, accusation or trade gives opponents a turn.
End rounds manually. Win to unlock the next file. Progress and the current case
are local to the device. Previously released APKs do not include this feature.
The store is still unavailable. The
online service is a third thing, and it is deliberately modest: guest sessions only (no email, no
password, no "sign in with"), one host that you run, and no cloud anything. Between the three there
is no matchmaking queue, no store, and no analytics.

## What you can play today (2026-12-30)

- ✅ **A first run that asks two questions, then gets out of the way.** Language first, then the hand
  evidence is written in — every dossier, verdict and evidence package arrives in it. Skippable
  ("later"), re-runnable from Settings, remembered per device (`dg:v2:setup`). Language and light/dark
  now live in Settings alone; the header copies on twelve screens are gone, so there is one place for
  each fact instead of twelve chances to disagree.
- ✅ **A full case on one phone, offline.** Seat 4–8 detectives, deal the case, pass the phone
  for question writing, anonymous answering, the four mysteries, the Joker accusation and the
  last wills. The rules run on the phone itself — the canonical Kotlin engine compiled to
  JavaScript — so it works with no network at all.
- ✅ **A full case across devices, with a laptop as host.** `./scripts/run-v2-host.sh` starts the
  real host from `networking/`; phones join it with the V2 client by address and room pin.
- ✅ **A full case across the internet, through a server you run.** `backend/` issues guest
  sessions, holds rooms, keeps an authoritative match with snapshots, and streams the same
  per-player projections the on-phone rules produce. Two things are enforced in code rather than
  promised: a room code cannot be guessed (twenty misses in ten minutes block the address for five,
  doubling to an hour, remembered across restarts — migration `V9`), and a reload lands back on
  **your** seat instead of signing in a stranger. One machine is enough; a second replica is not
  supported and does not need to be (`ONL-5`, `ONL-15`). Proven in CI against a real listener and a
  real socket (`LocalServerTest`), not yet by a person on a phone — the parity bullet below is the
  scoreboard that keeps that distinction visible.
- 🟨 **Hosting from the phone itself** is not implemented ([#125](https://github.com/Saeidoscar/Detective-Genius/issues/125)):
  the client speaks the wire, but the host still needs a foreground service inside the APK.
- 🟨 **Resuming a case after the app is killed** is the one V1 flow V2 has not rebuilt
  (`RESUME-1` in the parity matrix). The *online* door does resume after a page reload — the seat
  is the server's, and the client keeps one tab-scoped record to ask for it back — but a killed
  on-device host still has no store of its own.
- ⬜ **Device parity is not claimed.** 0 of 31 flows have been played on a real device in this
  repository; 10 are verified by an executed CI check, 20 are partial, 1 is missing. The matrix is
  generated and graded, so this number cannot drift away from the code.

## Society — development candidate, not a released APK

The preserved Society work introduces the cinematic office, portrait-first profile, private evidence
and theory board for the four mysteries, and the seated lobby/Common Room. Sixteen default portraits
and adaptive online seating through 20 players are included. Private letters and opt-in direct voice
calls use authenticated room/match traffic; notes and pins stay in the current case/seat on the device.
The terminal remains the only place to submit official guesses. The canonical game rules are unchanged.

See [Society milestones S1–S5](docs/SOCIETY_MILESTONES.md) for the limits and release checklist.
The original Society test APK/server are a matched private-network development kit, not the published
V2 test APK below. Physical Android, reconnect, Windows deployment and production internet security
still need qualification; voice requires a secure context and a mutually accepted call. Keep unencrypted
HTTP test servers on a trusted network; there is no TURN relay or durable shared lobby state.

## Proposed next evolution (design only — not shipped)

The Society candidate implements the initial private workspace and communications described above.
The broader proposals below remain **design only, awaiting owner decisions**:

- **Detective's Desk evolution** — deeper provenance, durable archive of legitimately obtained evidence,
  explicit distinctions between claims, observations and official deductions, and privacy-safe handwriting.
- **Reciprocal evidence exchange** — two players negotiate, both consent, then both see each other's
  package; server-authoritative, atomic, expiring.
- **Trusted committees** — alliances of three or more who consent to mutual disclosure, knowing a Joker
  may be inside.
- **Dual Jokers** — a proposed ten-seat flagship (eight detectives, two Jokers), with **every** threshold
  question listed as open rather than guessed.
- **Public Newsstand** — one chronological public feed of round announcements, wills and released
  evidence, kept strictly separate from private letters and chat.
- **Human versus AI** — AI seats as ordinary clients of the same projection API, never of the solution map.
- **Physical / cross-platform** — one ruleset, with a neutral Chief Inspector as a *facilitator*, not a role.

[`docs/GAME_EVOLUTION_SPEC.md`](docs/GAME_EVOLUTION_SPEC.md) carries the full proposal set, a sixteen-row
decision register, a validation plan and a read-only readiness review. The research behind it is published
too, and none of it is gameplay:

- [`docs/DUAL_JOKER_RESEARCH.md`](docs/DUAL_JOKER_RESEARCH.md) — every place the single-Joker assumption
  lives, with file references, plus migration options and the eight open decisions mapped to real code.
- [`docs/DUAL_JOKER_SIMULATION.md`](docs/DUAL_JOKER_SIMULATION.md) — a seeded, reproducible balance model
  (`scripts/dual-joker-sim/`, 1,000 trials per cell) that ranks the decisions by size: the elimination
  target's basis is worth ~24 points, the collective penalty turns out to be nearly unreachable, and
  information quality outranks every Joker knob. A model, explicitly not the engine.
- [`docs/DESK_AND_HANDWRITING_SPEC.md`](docs/DESK_AND_HANDWRITING_SPEC.md) — the Desk's epistemic design and
  why "handwriting as a clue" cannot be built without publishing the answer key.
- [`docs/SOCIAL_LAYER_SPEC.md`](docs/SOCIAL_LAYER_SPEC.md) — exchange, committees and the Newsstand, with
  consent, ordering and failure semantics.
- [`docs/ENGINEERING_HARDENING.md`](docs/ENGINEERING_HARDENING.md) — F-2…F-9: idempotency, provenance, the
  clock, broadcast ordering, the launch budget, CI-versus-local evidence, and the signing identity.
- [`docs/GRAND_ARCHIVES_SPEC.md`](docs/GRAND_ARCHIVES_SPEC.md) — the universe: characters, 40 worlds, the
  asset pipeline, the cosmetic economy and the founding edition. Design only; nothing for sale.
- [`docs/qa/DEVICE_CHECKLIST.md`](docs/qa/DEVICE_CHECKLIST.md) — the executable device session `PAR-1` needs,
  every row currently **NOT RUN**. It labels every statement
**confirmed** (with a file path), **proposed**, **recommended** or **unresolved**, and it names three
constraints the proposals must design against — starting with the fact that a player's evidence hand is
currently a *public* cosmetic, so "fonts as authorship clues" would publish the answer key if built
naively.

## Download

Two Android artifacts are distributed from this repository, and they install **beside** each
other because their package ids differ. Read the SHA-256 before installing either.

| Artifact | Purpose | SHA-256 |
|---|---|---|
| [release/DetectiveGenius-V2-test.apk](release/DetectiveGenius-V2-test.apk) | V2 2.0.0 test build (`v2.0.0-test.6`) — `com.detectivegenius.online`, debug-signed, Android 8.0 (API 26) and newer | `e0529231043b0641d8ece432e728e059aff86ad526251347dc9ada6006b64177` |
| [release/DetectiveGenius-release.apk](release/DetectiveGenius-release.apk) | V1 1.0.1, the shipped game — `com.detectivegenius`, Android 8.0 (API 26) and newer | `43eac3f001c1dd445c1104a369c7e161013b06ba83ebff19138d740c5c4d0519` |

- **The V2 file is placed by CI, not by hand.** `build-apk.sh` rebuilds V1 byte for byte and CI
  re-proves it on every push; V2 is assembled by `release-assets.yml` from a tag and verified by
  `scripts/verify-v2-apk.sh` before publication. `.github/workflows/refresh-release-apk.yml`
  copies that published asset into `release/` and checks it against the release's own checksum,
  so the file here is the file the prerelease carries — same bytes, same hash.
- **Releases page:** <https://github.com/Saeidoscar/Detective-Genius/releases> — `v1.0.1` is the
  production release; the `v2.0.0-test.*` prereleases carry the debug-signed V2 test build with
  its checksum and install instructions.
- **V2 test builds** are not for players who want a stable game: they are sideloadable snapshots
  of the migration, and `release.yml` refuses any `-test` tag, so one can never masquerade as a
  production release.
- **The copy in `release/` is the `v2.0.0-test.6` build**, from `main` at `a90f357`. `main` has moved
  well past it (the online service, the durable guess backoff, the reload resume), so if you want
  those on a phone, cut the next tag — `docs/RELEASE.md` has the three-line procedure. Every CI run
  also leaves a `DetectiveGenius-V2-test-<sha>` artifact built from that exact commit.

> **Signing-key warning.** A release keystore and its password are in this repository
> (`keystore/detectivegenius-release.jks`, `SEC-01`), so treat that signing identity as
> compromised and never use it for a future production update. Rotate the key and ship from a
> protected key (or Play App Signing); `docs/security/KEY_ROTATION.md` has the procedure and the
> reasons the already-published APK cannot simply be re-signed. V2 has already moved on: its
> Gradle signing config reads `DG_UPLOAD_*` from the environment and refuses to build without it.

## How to play

1. Seat the table: one phone passed round, or a room joined over the network.
2. Everyone writes a question; everyone answers everyone else's, anonymously.
3. The engine deals each detective a **private** evidence package and secretly appoints the Joker.
4. Four mysteries are read out. Answer them in turn — every wrong answer costs a badge.
5. Name the Joker when you are sure. A wrong accusation costs you the case.
6. Detectives win by solving the case; the Joker wins by surviving to the end.

The Joker sees every question **and every answer**, knows their own public number, and is issued a
sealed letter when the role is dealt. The full rule set — including the one-shot half-wave
penalty on a group that names the Joker together — is specified in
[`docs/gameplay/CANONICAL_RULES.md`](docs/gameplay/CANONICAL_RULES.md), and the numbers in the
onboarding cards are read out of the engine at runtime rather than typed into the UI.

## One rules implementation

The rules live in [`packages/engine-core/`](packages/engine-core) as a Kotlin Multiplatform
library: domain models, protocol DTOs, assignment, validation and authoritative game state,
compiled for JVM, JS and Wasm. The React client carries **no** rule formula — a test
(`src/test/no-rules.test.ts`) fails the build if one appears — and both the LAN host and the
pass-the-phone host speak the same intents and return the same per-player projections through one
wire allowlist. The browser build of the engine (`apps/client/src/engine/generated/engine.js`) is
generated by `scripts/build-local-engine.sh`, and CI fails if it is stale.

Consequences you can rely on: offline play cannot drift from networked play, and a fix to a rule
is one edit in one language.

## Languages and type

- English and Persian, complete and identical: **1225 translation keys** per language, same key
  set — including every cosmetic's name, asserted against the catalog itself — and
  `language.test.tsx` fails if a screen renders a single string in the wrong language.
- Persian is RTL throughout, written in a colloquial-but-standard register (one voice, `تو`,
  house vocabulary پرونده / معمّا / مُهر / نامهٔ شخصی) and enforced by `src/test/persian.test.ts`:
  half-spaces, verb forms, digits and punctuation are checked, not left to taste.
- Every slot in a first case can be filled from ten suggested questions, written in both languages and
  read through the same drawer as any other choice — the hardest part of a first round is thinking of a
  question, not answering one.
- Four self-hosted OFL typefaces, precached with the shell so nothing is fetched at play time:
  **Vazirmatn** for body text in both scripts, **Lalezar** for Persian headings, **Cinzel** for
  English headings, **Gulzar** for the calligraphic hand on letters and verdicts. Gulzar is
  209 KB of the ~420 KB font payload for a handful of title lines — a deliberate trade, and a
  one-line change if it ever stops being worth it.

## Build and test

Requirements: JDK 17, Node.js 18+ (CI uses 20 and 22), and — for the Android shell only — an
Android SDK. `build-apk.sh` bootstraps its own JDK, `kotlinc`, `aapt2` and `android.jar`, so the
V1 APK needs neither a system JDK nor the SDK. The online service wants **JDK 21** and **Gradle
8.14** (`backend/` is its own build and tracks no wrapper jar) plus Docker for PostgreSQL; none of
that is needed to build or play the local games.

### The V1 APK (frozen — it must keep building)

```bash
./build-apk.sh                 # writes build/apk-output/ ; set DG_APK_OUTPUT_DIR to move it
```

Toolchain versions are pinned in `scripts/toolchain.env` and two builds of the same commit
produce byte-identical output; CI proves it on every push. Details:
[`docs/architecture/BUILD.md`](docs/architecture/BUILD.md). The Gradle files describe a Compose
app that never shipped — the runtime is a WebView — so `gradle :app:assembleDebug` does not work.

### V2 client

```bash
cd apps/client
npm ci
npm run dev          # Vite dev server: the web build is the *online* client (ADR-0009)
npm test             # 339 tests, 30 files, 1 deliberately skipped live-host test
npm run build        # strict typecheck + production bundle + precache manifest
npm run check:shell  # package id, cleartext policy, no committed keys
npm run check:pwa    # manifest, icons, no API caching
node scripts/check-budget.mjs
```

Current size: **150.0 KB gzipped** of a launch budget of 152 KB. The five hub screens (the dossier,
the studio, the question archive, the record and settings) are lazily imported and cost 21.2 KB
together against their own 40 KB budget; the lazy engine chunk is 44.5 KB of its 60 KB; the
stylesheet is 9.0 KB. `scripts/check-budget.mjs` reports the three separately, because they are
three different promises — and it states its headroom as a measured number, because the previous
"about 1.5 KB" had drifted to 168 bytes by the time `ONL-17` needed four strings.

### The online server (the part you run yourself)

```bash
cp deploy/.env.example deploy/.env      # set POSTGRES_PASSWORD; the file is untracked
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d postgres
scripts/run-local-server.sh             # Ktor on :8080, reads deploy/.env, derives DATABASE_*
cd apps/client && npm run dev           # the client at http://localhost:5173
```

Migrations `V1` → `V9` apply in order when the server starts, so a fresh database is the same
schema as a restored one. By default it binds loopback; to let a phone on your own Wi-Fi join, run it
with `APP_HOST=0.0.0.0` and an origin in `CORS_ALLOWED_ORIGINS` (`docs/online/RUN_LOCAL.md` §5 says
exactly what that accepts — cleartext tokens on your network, nothing published). What CI proves about this path is `LocalServerTest` — a real listener, a real CORS answer,
a real WebSocket upgrade — with the suites underneath it, and the **228** backend cases (23 report
files) that run against a real PostgreSQL on every push.

When you decide to leave it running somewhere, `docs/online/DEPLOY.md` is the shape: one compose
file, Caddy at the edge, PostgreSQL with no published port, `TRUSTED_PROXIES` pinned to the compose
subnet, and a backup you have *restored* (`scripts/restore-db.sh --expect-version 10`). Production
refuses to start without the secrets it needs rather than coming up half-configured.

### Suites, parity and the release guard

```bash
scripts/verify-suites.sh               # engine, networking + the four jsdom suites; one exit code
node scripts/check-local-engine.mjs    # the JS engine is built from the current Kotlin rules
node scripts/check-parity.mjs          # the M8 matrix matches the repository
node scripts/check-parity.mjs --write  # regenerate it after a deliberate change
bash scripts/test-parity-gate.sh       # prove the gate rejects nine specific false claims
node scripts/phase-m8-retire-v1.mjs --rehearse   # move V1 to legacy/ in a copy, assert 11 invariants
bash scripts/check-secrets.sh          # the SEC-01 waivers still resolve, and nothing new leaks
```

`check-parity` is the one command that answers *"does V2 do what V1 does?"*: it fails if a claim
cites evidence that does not exist, if a V1 screen loses its row, if the two language corpora
differ, or if V1's frozen `index.html` changes. The matrix it generates is committed and compared
in CI.

### Previews

- **V2 web build:** `cd apps/client && npm run dev` (Vite), or `npm run preview` after a build.
- **V1's UI, without its LAN API:** `python3 -m http.server -d app/src/main/assets/www 3000`.
  (V1's own Node preview server was removed on 2026-12-17 — V2 has a real dev server, and this
  one-liner covers the only remaining reason to want the old one.)

## Repository guide

```
apps/client/        V2 React + TypeScript client (15 screens, 2 locales, PWA + Capacitor shell)
backend/            The online service: Ktor routes, room/match/audit services, Flyway V1–V10
deploy/             compose files, the edge config and the .env example for the service
app/               V1 Android app: WebView host, JS bridge, the frozen index.html (ships today)
packages/engine-core/  Canonical Kotlin Multiplatform rules, DTOs and tests — the only rules
networking/        LAN host/client transport (Ktor-free HTTP) and its suite
design-system/     V1 avatar Kotlin compiled into the V1 APK
release/           The installable APKs — V2 test build and V1 — each pinned by SHA-256
scripts/           Build, engine, parity, secret and suite tooling
tests/             local-multiplayer jsdom suites · pwa real-Chromium checks
docs/              gameplay, architecture (incl. 11 ADRs), product, QA, operations, privacy,
                   security — plus patent/ (the owner's filing bundle) and history/ (what was retired)
```

Every document that used to sit loose in the root has either been rewritten into `docs/` or
retired with a pointer to its replacement: see [`docs/history/README.md`](docs/history/README.md)
and `git show` if you want the original text back.

## Documentation map

| Question | Document |
|---|---|
| What are the rules, exactly? | [`docs/gameplay/CANONICAL_RULES.md`](docs/gameplay/CANONICAL_RULES.md) · [`RULE_CHANGELOG.md`](docs/gameplay/RULE_CHANGELOG.md) |
| What does V2 do versus V1? | [`docs/qa/PARITY_MATRIX.md`](docs/qa/PARITY_MATRIX.md) (generated) · [`PARITY_RUNBOOK.md`](docs/qa/PARITY_RUNBOOK.md) |
| What is the profile / dossier system? | [`docs/product/IDENTITY_SYSTEM.md`](docs/product/IDENTITY_SYSTEM.md) |
| What does the game feel like, and what does it cost? | [`docs/GAME_AUDIT.md`](docs/GAME_AUDIT.md) |
| What is being proposed next, and what is still undecided? | [`docs/GAME_EVOLUTION_SPEC.md`](docs/GAME_EVOLUTION_SPEC.md) |
| What did the dual-Joker research find? | [`docs/DUAL_JOKER_RESEARCH.md`](docs/DUAL_JOKER_RESEARCH.md) · [`DUAL_JOKER_SIMULATION.md`](docs/DUAL_JOKER_SIMULATION.md) |
| What is the Grand Archives universe? | [`docs/GRAND_ARCHIVES_SPEC.md`](docs/GRAND_ARCHIVES_SPEC.md) |
| How do I run the device session? | [`docs/qa/DEVICE_CHECKLIST.md`](docs/qa/DEVICE_CHECKLIST.md) |
| What is still broken? | [`docs/KNOWN_ISSUES.md`](docs/KNOWN_ISSUES.md) · [`docs/online/ISSUE_TRIAGE.md`](docs/online/ISSUE_TRIAGE.md) |
| What must the owner do? | [`docs/OWNER_ACTIONS.md`](docs/OWNER_ACTIONS.md) |
| How is it built? | [`docs/architecture/BUILD.md`](docs/architecture/BUILD.md) · [`SYSTEM_OVERVIEW.md`](docs/architecture/SYSTEM_OVERVIEW.md) · [`docs/architecture/decisions/`](docs/architecture/decisions) |
| How do I contribute? | [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`AGENTS.md`](AGENTS.md) |
| How do I host a room from a laptop? | [`docs/operations/HOST_FROM_LAPTOP.md`](docs/operations/HOST_FROM_LAPTOP.md) |
| How do I run the online server on my own machine? | [`docs/online/RUN_LOCAL.md`](docs/online/RUN_LOCAL.md) · [`DEPLOY.md`](docs/online/DEPLOY.md) · [`ONLINE_API.md`](docs/online/ONLINE_API.md) · [`SECURITY.md`](docs/online/SECURITY.md) |
| How do I run it without Docker, and how is a release tested? | [`docs/online/NATIVE_DEPLOY.md`](docs/online/NATIVE_DEPLOY.md) · [`scripts/rel01/`](scripts/rel01) |
| Can it be hosted for free, and what did that decision come to? | [`docs/online/REL01_PROVIDER_DECISION.md`](docs/online/REL01_PROVIDER_DECISION.md) |
| How is a release cut? | [`docs/RELEASE.md`](docs/RELEASE.md) · [`docs/qa/RELEASE_CHECKLIST.md`](docs/qa/RELEASE_CHECKLIST.md) |
| What changed, when? | [`CHANGELOG.md`](CHANGELOG.md) · [`RELEASE_NOTES.md`](RELEASE_NOTES.md) |
| What about the patent? | [`docs/patent/README.md`](docs/patent/README.md) |

## License and credits

Created by [Saeid Rajabzadeh (Saeidoscar)](https://github.com/Saeidoscar). Source under the
[MIT License](LICENSE); the bundled typefaces are under the SIL Open Font License, and the fonts'
licences ship beside them.


## Internet multiplayer testing

The development branch now includes public-lobby discovery, Quick Match, private room passwords, invitation links, and a Windows launcher that can expose the local Ktor server through Cloudflare Tunnel. The authoritative Kotlin engine and per-player privacy projections remain unchanged.

For local testing, use the Windows artifact from the [PC and Android test workflow](https://github.com/Saeidoscar/Detective-Genius/actions). For internet testing, install Docker Desktop and `cloudflared`, then follow [docs/online/PC_INTERNET.md](docs/online/PC_INTERNET.md). The launcher verifies the local backend and public route before printing a link.

The public tunnel path is a development test setup. It has not been claimed as a production service or a completed cross-country acceptance test.
