# Changelog

## E02-A — letters, handwriting and exchange, with tests that can fail (unreleased)

Assignment A of DG-ARENA-E02, on top of #191. Tests only: no product file changed, no rule,
threshold or parity row moved. Every name, case and line in the fixtures is synthetic.

### Added
- **`apps/client/src/test/letters-and-hands.test.tsx`** (9 tests) — the parts of #191 that nothing
  else reached: an outgoing letter's recipient stays legible **after** the recipient filter changes
  and in Persian with a mixed-script nickname (`Sara رضایی`); the receiving seat sees its permitted
  sender while a fourth seat sees neither line even when every line is already in that client's chat
  state; one server echo produces exactly one visible line on a transport that echoes (and none
  locally); a dropped socket that reconnects re-authenticates and re-subscribes without duplicating
  a letter or losing its recipient and body; leaving a case clears the private history and stores
  nothing — the test scans `localStorage` and `sessionStorage` to prove no message storage was added
  to make it pass. Both `data-signature` attributes are asserted on the original, the shared copy
  (`shared:<peer>`, the id the server publishes) and a public dossier; an invalid or missing style
  attaches **no** attribute and never another player's hand.
- **`exchange.test.ts` + `exchange-ui.test.tsx`** — the four gaps in exchange coverage: `decline`
  (envelope and button), no copy while an offer is only an offer, a grant that carries a seat, a case
  and a dossier but never a role, an answer key or a third party, both originals preserved after a
  copy is granted, no onward offer of a filed copy, and the Joker taking the same path with nothing
  about the role in the intent.
- The tests were checked against deliberate mutations (removing the recipient label; loosening the
  hand parser): 4 and 1 tests fail respectively, so they fail when the behaviour does.

## REL-01 — a Docker-free release lane (unreleased tooling)

The online service could only be released through Docker. This adds a second supported path that
needs no container runtime, and the probes that make either path testable on a machine that has
neither a database nor a JVM. **No host was provisioned, nothing was billed, and no step that needs a
real JVM, a PostgreSQL server or a running host was executed** — the matrix in the runbook says so
row by row.

### Added
- **`scripts/rel01/doctor.sh`** — read-only preflight, `PASS`/`FAIL`/`NOT RUN` per check, and the
  exit status is the contract: `0` all ran, `1` something failed, `2` something could not be
  checked. It reads the environment file as data (never `source`), reports each key as
  `SET`/`EMPTY`/`PLACEHOLDER`, and never prints a value. It fails on the four things `AppConfig`
  refuses in production — a loopback `APP_HOST`, a non-https `PUBLIC_BASE_URL`, a non-https CORS
  origin, and an unstated `DB_MIGRATE_ON_START`.
- **`scripts/rel01/build-dist.sh`** — `:server:installDist` into a checksummed tarball with a
  `manifest.txt` (commit, Java and Gradle versions, migration head, per-file SHA-256). Refuses a
  dirty worktree, exits `2` without the pinned toolchain, and produces nothing when it cannot build.
- **`scripts/rel01/verify-native.sh`** — runs the backend's JUnit suite and reads the XML, because
  `build.gradle.kts` *skips* the database tests when `DATABASE_*` is absent: a green Gradle exit is
  not a pass, so a run with skips exits `2`.
- **`scripts/rel01/smoke-test.mjs`** — dependency-free protocol smoke: liveness, readiness, `meta`,
  guest bootstrap, bearer auth (401 without a token, own account with one), room create and join,
  the WebSocket upgrade with a real `AUTH` frame, and that a token in the query string does **not**
  authenticate. Tokens are never printed. Pointed at the public URL it tests TLS, the proxy and the
  process in one run.
- **`scripts/rel01/selftest.sh`** — 46 checks that prove the others fail when they should: the smoke
  test passes against a stub that speaks the contract and **fails** against one whose readiness is
  503, whose socket never answers and whose room join 500s; `doctor`, `build-dist` and
  `verify-native` exit `2`, not `0`, without their prerequisites. The stub shares no code with the
  backend — it proves the harness, not the server.
- **`deploy/native/`** — a systemd unit (`ProtectSystem=strict`, `NoNewPrivileges`, and
  `MemoryDenyWriteExecute` deliberately absent because the JIT needs writable-executable pages;
  `systemd-analyze verify` clean), a Caddyfile retargeted from `api:8080` to `127.0.0.1:8080` with
  `TRUSTED_PROXIES=127.0.0.1`, an environment example with no real values, `install-release.sh`
  (checksum → immutable release directory → atomic symlink → health gate → automatic rollback) and
  `rollback.sh`.
- **[`docs/online/NATIVE_DEPLOY.md`](docs/online/NATIVE_DEPLOY.md)** — the runbook, with T01–T18 as
  an explicit NOT RUN matrix, and **[`docs/online/REL01_PROVIDER_DECISION.md`](docs/online/REL01_PROVIDER_DECISION.md)**
  — the provider decision record: no public host confirmed, zero cash spent, and the exact
  authorisation (provider, region, cap, duration) any future one would need.

### Unchanged
- The compose path (`deploy/prod/`), the Dockerfile, the CI workflows, the engine, the database
  schema and every test expectation. No gameplay, auth or UI change. Mission 03 (SEC-01, F-2, F-1,
  PAR-1) is untouched.

## Society — unreleased development candidate

- Recovered the original Society desk and seating commits with their checkpoint tags, preserving later main-branch research.
- Added cinematic private offices, the four color-coded theory boards, portraits, adaptive seats, private letters, and consent-based direct calls.
- Added regression coverage for room-response validation, seat selection, recipient isolation and call consent; regenerated the parity matrix without claiming a physical-device run.
- The canonical Kotlin game engine and V1 are unchanged. Broader design proposals remain out of scope. See [Society milestones](docs/SOCIETY_MILESTONES.md).

## 2026-12-30 — The game, made playable

Six changes, one audit, no rule touched. The engine is the same engine; what changed is what a player
meets on the way to it.

### Added
- **A first run that asks two questions.** Language, then the hand evidence is written in — the
  existing `signature-style` cosmetic, finally asked out loud instead of buried in the studio. Its own
  key (`dg:v2:setup`), always skippable ("later"), re-runnable from Settings, language preserved when
  it is re-run. `/setup` is a screen with a row of its own in the parity matrix (`SETUP-1`).
- **Ten suggested questions per slot, in both languages.** A new player no longer faces three empty
  fields: `suggest_q_1…10` fill a slot through the same drawer as every other choice, and never send
  one by themselves.
- **`ChoiceDrawer`, an in-game picker.** The operating system's picker was the last piece of the game
  that looked like a form. The drawer rises from the bottom edge in the game's own paper and ink,
  dims the board behind it, and implements the listbox keyboard contract: ↓ ↑, Home, End, Enter, Space,
  Escape, Tab held inside, focus returned to the trigger on close, `aria-activedescendant` on the list.
  It replaces all five native `<select>`s — two in the case board, one in chat, one in seating, one in
  the online door.
- **`ScreenStage`, so the sectors of the game move into each other.** One keyed wrapper, two moves
  (`dg-sector-slide`, `dg-sector-open`), and `prefers-reduced-motion` collapsing both to a short fade.

### Changed
- **Language and light/dark live in Settings alone.** `LanguageSwitch` and `ThemeToggle` are deleted;
  they were rendered by twelve screens, including every public one. One fact, one home — and a test
  that a running case offers neither.
- **The launch payload is smaller than before this pass, not merely under budget.** Setup, the match
  screens (lobby, questions, investigation), the verdict, seating and the hub's shelves load with the
  case: launch **149.1 KB of 152**, deferred 36.1 of 40. The budget was not moved.
- **Front pages carry measured numbers again**: 1225 translation keys (was 1135), 31 parity rows with
  10 verified in CI (was "26 flows, 5"), 340 tests in 28 files.

### Fixed
- `online_capacity_label` duplicated `desk_capacity`; one string had two sources (`I18N-03`).
- `windows-server/README_SERVER.md` shipped the literal string `undefined` as its fifth line
  (`DOC-01`).
- `LANG-1`'s evidence pointed at the deleted `LanguageSwitch.tsx`; the parity gate now checks the
  screen that actually renders the switch.

### Verified
- Client: 340 tests in 28 files, `tsc --noEmit` clean, statements 93.63%, **branches 84.29%** of an
  84% floor, launch 149.1/152 KB, deferred 36.1/40 KB, engine 45.2/60 KB, PWA 7/7, shell 9/9.
- Gates: parity 31 rows (0 device · 20 partial · 10 CI · 1 missing), self-test 10/10, secrets 5 waived
  and unexpired, M8 rehearsal 11/11, offline engine matches 12 sources.
- **Not verified:** anything on a real phone. `PAR-1` is still the open row that says so.
- Full audit, with confirmed-versus-inferred labelling and the six findings left open:
  [`docs/GAME_AUDIT.md`](docs/GAME_AUDIT.md).

## 2026-12-29 — Internet multiplayer testing milestone

Added public lobby discovery, Quick Match, private rooms, invitation links, Windows launchers, Cloudflare Tunnel test support, same-origin web packaging, and bilingual browser verification. See [RELEASE_NOTES.md](RELEASE_NOTES.md) and [docs/online/PC_INTERNET.md](docs/online/PC_INTERNET.md).


All notable changes to Detective Genius are documented here. This changelog follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html) for app releases.

## [Unreleased]

### Documentation

- **Dual-Joker research, a reproducible balance model, and the Grand Archives — all design, no gameplay.**
  `docs/DUAL_JOKER_RESEARCH.md` traces the single-Joker assumption to twelve places with file references
  (one `jokerPlayerId`, two `PlayerRole` values, three Joker-side numbers) and maps the eight open decisions
  D-1…D-8 to code and alternatives. `scripts/dual-joker-sim/` is a seeded, dependency-free model (26 cells ×
  1,000 trials, 47 edge assertions, a calibration sweep) whose results are published in
  `docs/DUAL_JOKER_SIMULATION.md`: the elimination target's basis is the largest lever (~24 points), the
  collective penalty is nearly unreachable under independent accusation, victory precedence is not a balance
  lever at all, and information quality dwarfs every Joker knob. It is explicitly a model of the rules, not
  the rules — `packages/engine-core` is untouched. `docs/DESK_AND_HANDWRITING_SPEC.md` and
  `docs/SOCIAL_LAYER_SPEC.md` specify the Desk, exchange, committees and Newsstand with consent, ordering and
  failure semantics. `docs/ENGINEERING_HARDENING.md` carries F-2…F-9 (idempotency design, provenance,
  durable deadlines, per-match ordering, the measured bundle graph, CI-versus-local evidence) and substantiates
  SEC-01 without printing a credential: the script half is remediated, the committed keystore and the Gradle
  literal fallback are not. `docs/qa/DEVICE_CHECKLIST.md` turns `PAR-1` into an executable session — every row
  **NOT RUN**. `docs/GRAND_ARCHIVES_SPEC.md` designs the universe (six attributes, rarity bands, four suits,
  29 working-title originals, a 150-entry rights-labelled inspiration catalogue, 40 worlds, the asset
  pipeline, a cosmetic-only economy with an idempotent ledger, and a 12/24/40/80/150 roadmap) with the
  founding edition deliberately drawing on **no** licensed character. Labels are explicit throughout:
  design only, nothing shipped, nothing for sale, and no licensed character in the founding cast.

### Documentation

- **A design document for the next evolution, published before anything is built.**
  `docs/GAME_EVOLUTION_SPEC.md` carries the owner's seven December-30 proposals — the detective's Desk,
  reciprocal evidence exchange, trusted committees, dual Jokers, a public Newsstand, human-versus-AI and
  the physical/cross-platform vision — as *design only*, with a sixteen-row decision register (options,
  tradeoffs, a recommendation that is advice and not a decision, and the cheapest experiment for each), a
  validation plan, and a read-only readiness review. Every claim is labelled confirmed (with a path),
  proposed, recommended or unresolved, so a wish cannot be read as a fact. Three constraints the
  proposals must design against came out of the review: a player's evidence hand is a **public** lobby
  cosmetic today (so "fonts as authorship clues" built naively publishes the answer key), intents carry
  **no client idempotency key** (so an exchange needs its own), and dual Jokers are an engine change
  rather than a mode flag (one `jokerPlayerId`, three Joker-side numbers). No rule, UI, schema,
  dependency or gate changed; `README.md` and `README.fa.md` link it under "design only — not shipped".

### Added

- **The WSL runbook is now four scripts and an audit, instead of a paragraph and a hope.** The
  handoff brief that asked for an "online backend" describes work this repository finished in
  Phases 1–8 — transport, auth, commands, projections, persistence, V1–V10 — so the answer is an
  audit that says so, with the evidence named, and the one part that was genuinely missing: a way
  to bring it up on a laptop. `scripts/wsl-dev-up.sh` checks the runtime, brings PostgreSQL up,
  starts the server, waits for `/health/ready` (not for a process), and prints the LAN address and
  the two Windows commands a phone needs; `wsl-dev-down.sh` stops gradle *and* the JVM it forks,
  which is the difference between a clean stop and a port that stays taken; `wsl-health.sh` asks
  live, ready and meta separately and says which one is broken; `wsl-test.sh` runs the ladder
  (rules → client → gates → backend) and stops at the first failure. `--backend` uses a scratch
  database, because `TestDatabase` truncates and pointing it at your local game would delete the
  rooms you were testing with. `docs/ONLINE_BACKEND_AUDIT.md` is Checkpoint A with confirmed and
  inferred facts kept apart; `docs/ONLINE_BACKEND_STATUS.md` is what is implemented, what is
  tested with which command, and what remains. `backend/README.md` is the brief's
  `server/README.md` beside the module that exists.

### Changed

- **Corrected what the internet milestone overtook.** `docs/online/RUNBOOK_WSL2.md` still told
  readers to start the server with `gradle run` (the task is `:server:run`), expected
  `rooms: false` in `/api/v1/meta`, listed "rooms do not exist yet — Phase 3" in troubleshooting,
  and called every tunnel unsafe while the repository now ships a checked tunnel launcher. It now
  leads with the scripts and points at `PC_INTERNET.md`. `README.md`, `README.fa.md` and
  `backend/README.md` said the schema stops at `V9`; it is `V10`, and the restore example says
  `--expect-version 10`, which is what `restore-db.sh` compares against `flyway_schema_history`.
  The parity checklist's evidence pointed at five client files the milestone deleted; it points at
  their replacements now, and `ROOM-2`'s note records ADR-0009 (joining is by room code, the
  address field is deliberately gone).
- **`DatabaseMigrationTest` expected the schema to stop at 9** while `V10` was already in the
  tree, so the backend suite failed on `main`. It expects 10 and names what 10 adds.
- **Branch coverage had fallen to 83.38% against an 84% floor**, because deleting the transport
  tests took their branches with them. The floor stays where it is; `online-desk-and-parsers.test.ts`
  covers the desk, the room parser's defaults and refusals, and guest sign-in's cosmetic PATCH,
  invalid expiry and unreachable-server paths. It also records a gap rather than hiding it:
  `POST /api/v1/desk/quick` has no client caller — `Desk.action` is `'join' | 'create'`.

- **The game was not playing the rule it documented.** `DetectiveGameEngine` defaulted to
  the V1 rule set and nothing in the repository ever passed the V2 one, so every match —
  pass-and-play, LAN and online — allowed a flat two mistakes regardless of table size and
  threw a detective out on the third wrong deduction whether four players sat down or twenty.
  The proportional formula existed, was unit-tested, and was never wired to a game. The
  default is `V2_PROPORTIONAL` now, and a test asserts the shipped engine's ledger, not the
  function's arithmetic.
- **The guess economy is stated in three numbers, and the table gets one more mistake.** The
  engine used to store a single derived threshold; it now stores what a detective may
  *survive* — `ceil(N/4) + 1` — and eliminates on the guess past it. At four seats that is
  two survived mistakes and death on the third (before: one and two), one more at every
  table size. The Golden Envelope is a flat **+1**, once per detective per match, at every
  size: the tiered 1/2/3 reward the engine carried was the scaled proposal in
  `OPEN_RULE_DECISIONS` ORD-01 that the owner never approved, so the code was the thing out
  of step with the canonical rules, not the other way round. ORD-01 is closed as a result.
  `ValidationRules.FREE_ALLOWANCE = 0` reverses the balance change in one line.
- **Forfeiture is a fact, not a silent zero.** A first wrong Joker identification now moves
  the reward into `forfeitedAllowance` and the investigation screen says so; the ordinary
  allowance is untouched, as the canonical rules always said. The ledger gains
  `jokerRewardGranted` (so "once per match" is enforced, not intended),
  `maximumMistakeAllowance` and `isOnLastChance`, and every projection now reads the ledger
  it was given instead of falling back to a hard-coded three.
- **"Mistakes left" now shows its denominator.** The board prints `2 / 3`, and a last-chance
  line appears when the next mistake is the fatal one, both from the host's own numbers.
  Client copy in English and Persian (`v2_last_chance`, `v2_allowance_forfeited`).
- **Wire protocol 2 → 3.** A snapshot written under the old economy stores the elimination
  threshold in the field the engine now reads as tolerated mistakes, so it is refused
  (`SnapshotRejected`) rather than resumed under arithmetic it was not written for. Running
  matches end at deploy; new ones start on the new rule. `ONLINE_PROTOCOL`, the snapshot
  codec and the sample meta in the online docs move together.

### Added

- `docs/gameplay/GAMEPLAY_UPGRADE_IMPACT.md` — the audit the Gameplay Upgrade spec asks for
  first: what the code did, what the spec asks, the file-level impact map for handwriting
  clues (§2) and evidence escrow (§3), what this change implements, what it deliberately does
  not, and the owner decisions that block those two features.

### Fixed

- **The rules screen taught the wrong Joker number and never taught the accusation rule.** Card 6 said the Joker wins by "2/3 of detectives", which is wrong at the smallest table (four seats need all three detectives, not two), and the accusation/half-wave rule lived on cards 8–10 that `OnboardingScreen` never rendered — so no player ever learned the mechanic that punishes mass accusation. Card 6 now carries the real number for every even table the engine seats, card 7 folds in the accusation, the once-per-case wave and the will, and the three dead cards' copy is gone from both locales. The numbers are not typed into the client: a new `Rulebook` export in the JS build answers from `ValidationRules` (`test/onboarding.test.tsx` prints a fresh table and compares it to the engine).
- **The collective Joker-accusation penalty fired once per match, not per group.** Reported from play: after the first wave of detectives accused the right Joker and were thrown out together, the next detective who named him walked away untouched. The rule compared the *lifetime* set of correct accusers against a threshold fixed at half the original table, so once it had fired the condition stayed true forever and no later accusation was ever judged. The fix that followed made the wave repeat on the survivors; the owner then ruled, after playing it, that the penalty is meant to fire **exactly once per case** and never again. Final rule: a fixed `ceil(table as dealt / 2)`, the group that reaches it leaves together, a `served` flag is saved with the case (so a restore cannot fire it twice), and every later correct accusation is safe. See *Changed* for the reversal and its reasoning.
- **The Joker's dossier listed questions and not answers.** Reported from play as "the Joker should know everything": the host was already sending every answer — the investigation screen printed the question list only. Each question now shows the answers it received with the name of whoever gave them, and every package shows both texts and both names.
- **The Joker got no official letter on becoming the Joker.** The role used to arrive as a side effect (a database section halfway down the board) with no document and no moment. The engine now issues a `JokerLetter` when the role is dealt — addressed to the player by name, carrying the Joker's own number and the room pin — and the client renders it as a sealed letter on the question, answering and investigation screens, foldable and reopenable. It is part of the saved case, and only the Joker ever receives it.
- **Persian requests no longer disappear into the LAN server.** `EmbeddedHttpServer` read a request body as `Content-Length` *characters* where the header counts *bytes*; two bytes per Persian letter meant it waited for data that was never coming, hit its 8 s socket timeout, and dropped the request with no response (measured: a 39-byte Persian join → nothing after ~16 s; the same 35-byte ASCII join → `200` in 7 ms). Bodies are now read as bytes and decoded as UTF-8, which fixes Persian nicknames, chat and deductions on the default path.
- **The PWA end-to-end gate stopped lying** (`TEST-8`). It failed once on `main` on a tree that had just passed, and the only evidence was an exit code — because the harness raced the service worker (`ready` resolves while the worker is still *activating*) and kept nothing when it broke. It now waits for the transition, records every check separately so one failure does not hide the other seven, writes `report.json` and a screenshot of each failed attempt for CI to upload, and — if a second attempt is what passes — says **flake** instead of "green".
- **A reload no longer throws you out of your own room** (`ONL-17`). Refresh the page — or let a phone browser evict the tab — and the online door now offers the room back and puts you on the *same* seat, because the same account rejoins rather than a new guest signing in. The record lives in the tab only, dies with it, expires after twelve hours, and is deleted when you leave; if the room has closed in the meantime you get the server's sentence, not a fresh identity staring at an empty table.
- **Guessing a room code now costs something that survives a restart.** A code is six characters, and the only thing in front of it was an in-memory limiter — so a deploy, or a patient attacker, reset the allowance. Twenty wrong codes in ten minutes now blocks that address for five minutes, then ten, twenty, forty, an hour, remembered in the database across restarts, cleared the moment a join succeeds and forgotten after a week. It is keyed by address and never by code (a per-code counter would answer "does this code exist?"), and `SECURITY.md` says exactly what is stored and for how long, because it is the one place an address is persisted.
- **You can finally read what happened: the audit trail has a reader, an export and a retention window.** `audit_events` had been written since Phase 2 and read by nothing — a forensic record nobody could reach, in a table that only grew. A player now reads their own trail (`GET /api/v1/me/audit`, newest first, paged, no account ids and no way to ask for someone else's), an operator reads and exports the whole thing (`scripts/audit-export.sh --account … --type … --since … --json`), and housekeeping enforces `AUDIT_RETENTION_DAYS` (default 90; `0` keeps everything and the boot log says so). `visibility: PUBLIC` is gone from the schema as well as the code — a column that accepts a value every route refuses is a promise the database breaks — and its refusal now says what this server actually does. The whole triage of the sixty open issues, including the eight that are stale as written, is `docs/online/ISSUE_TRIAGE.md`.
- **The server keeps its own house: a restart no longer freezes a table, and the snapshot table no longer grows without end.** Reported as what a self-hosted install does after a week: a match whose server rebooted sat frozen until a player reopened the board (the round clock only ticks matches the process has in memory), a round whose clock ran out during the downtime came back already expired and eliminated the table, one accepted action wrote one row holding the whole engine state forever, and a waiting room past its expiry stayed joinable until somebody touched a room. A `Housekeeping` loop now runs at boot and every minute (restore running matches, expire dead rooms), a restored round that has already expired gets a two-minute grace instead of a verdict, `match_snapshots` keeps the newest 32 versions per match, and intents have a budget (120 per account per room per minute, with `Retry-After`). A deploy also stops ending the matches that are running: the resume gate is the snapshot's schema and protocol version, not the commit, so an ordinary upgrade resumes the table and the log says which build wrote the snapshot. `docs/online/V2_AUDIT.md` records what the audit found and what it did not.
- **An over-limit body no longer resets the connection.** The `413` refusal closed the socket while the client was still uploading, so the client reported `IOException: Error writing to server` instead of reading the refusal. This is also why the `Regression suites` job went red intermittently. The server now drains the rest of the body (capped at 4 MB, 2 s) before closing. `docs/KNOWN_ISSUES.md` ENG-11.

### Documentation

- **The README, both of them, and the release notes now describe the thing that exists.** The repository stopped being "two local games" the moment `backend/` shipped, and the front page still said "no hosted service, no account system" — which was a true sentence about the APKs and a false one about the tree. Three products are now stated separately (the frozen V1, the V2 client, the online service nobody has deployed), the online service got its own build section that starts with `cp deploy/.env.example deploy/.env`, and the phone-on-your-Wi-Fi case — `APP_HOST=0.0.0.0`, the origin that has to be in `CORS_ALLOWED_ORIGINS`, and the cleartext tokens you accept by doing it — is written down in `RUN_LOCAL.md` §5 instead of being discovered by someone whose phone just times out. Every stale number on the page was replaced with a measured one: 339 tests in 30 files, 228 backend cases, 1135 keys, 150.0 KB of 152, 5 of 26 parity rows verified in CI. `RELEASE_NOTES.md` carries a 2026-12-25 snapshot, and `docs/RELEASE.md` no longer implies the committed test APK is the current tree — it is `v2.0.0-test.6` from `a90f357`, and `main` has moved a long way past it.

### Added

- **The game has a voice of its own: four self-hosted faces.** It used to *name* Vazirmatn in the stylesheet while loading no font at all, so every player saw their phone's fallback — the single biggest difference between the design and what shipped. Four OFL faces are now bundled and precached with the shell: **Vazirmatn Variable** for body text in both scripts, **Lalezar** for Persian headings (a warm, fat Persian poster face), **Cinzel Variable** for English headings (Roman inscriptional capitals, the register the Achaemenid palette was after), and **Gulzar** for the calligraphic hand on letters, verdicts and the Joker's commission. Subsets are limited to Arabic + Latin, a display face never leaks into a form control (`.dg-field-label` keeps `<select>` in the text face), and the whole set adds ~420 KB to the offline shell — woff2, precached once, no network afterwards.
- **The player's notebook.** A case runs an evening: by the second round nobody remembers which three questions they wrote, or what they replied to the stranger whose questions they answered — and the answering screen is gone by then. The board now carries a folded notebook holding both, in the player's own words, and it deliberately does **not** hold the answer to their own questions: that answer travelled into another detective's sealed package, and printing it here would hand out evidence nobody earned. Engine-side it is `myQuestions` and `myAnswers` on the projection, populated for the seat only, through the same wire allowlist as everything else.
- **A letter that explains an elimination.** Being thrown out used to be a red sentence with no reason. It is now a verdict: which rule caught the player — spent mistakes, a missed round qualification, a second wrong accusation, or the one-shot half-wave — what happened in plain words, the rule underneath so the next case goes differently, and the reminder that the board stays open to them as a witness. Dismissed per room and per player, because a phone that changes hands must not re-read someone else's verdict.
- **A real day/night pair, in the colours of a Persian court.** The palette was one noir set; the switch existed but only swapped a handful of values. Night is now lapis lazuli, gold leaf, turquoise and pomegranate; day is ivory, terracotta and saffron, with the same layout and type scale underneath. Ornament — the tile band, the lozenge rule, the iwan arch on documents, the gold-leaf bevel on buttons — is drawn with gradients and borders rather than images, so it costs no bytes over a hotspot and re-colours itself when the mood flips. The switch also sits in the header of the hub and the board.
- **Chat on a pass-the-phone table — the public room and a private line.** A local case had no chat at all: the panel was hidden and the transport refused the intent. Both rooms now exist, with one audience rule for every host: `ChatLog` (engine-core) decides that a public line belongs to the room and a private line to exactly its sender and recipient, and the LAN host uses the same object. Lines travel inside the per-player projection, so when the phone changes hands the next detective sees the room and their own whispers — never somebody else's.
- **The holder chooses who takes the phone next.** Passing used to march round the table in seating order, so a detective with nothing to do still got a turn. "Choose who takes it" lists every other seat (marking the ones out of the case), "pass the phone on" remains the quick path to the next detective who can still play, and the cover itself offers "I am not ⟨name⟩" in case the phone was handed to somebody else. The control is available in every stage, not only during the investigation.
- **Pass-the-phone: a whole case on one phone, offline, with every rule.** The mode V1 had and V2
  was missing now plays: seat four to eight detectives on one device, deal the case, and the phone
  travels round the table for question writing, anonymous answering, the four mysteries, the Joker
  accusation and the last wills. It is not a demo path — it runs the canonical
  `packages/engine-core`, compiled to JavaScript (`apps/client/src/engine/generated/engine.js`,
  rebuilt by `scripts/build-local-engine.sh`, whose output CI checks for staleness). The client's
  screens did not change to support it: `LocalPassAndPlayHost` speaks the same intents and returns
  the same per-player projections as the LAN host, and both encode them with the one `WireEncoding`
  allowlist — so V2 still has exactly one rules implementation, and offline cannot drift from
  online. `local-game.test.ts` plays a six-seat case to a detective victory, including the Joker's
  private database and a refused Joker deduction.
- **A hand-over that actually hides the hand.** Between turns the board is not dimmed, it is not
  mounted: `HandoverCover` replaces the screen, names who should take the phone, and states the
  stage and seat so the waiting players are not guessing. During an investigation a sticky bar
  carries "pass the phone on" so a detective can sit on one hand for several deductions.
- **The old logo, everywhere it is seen.** V1's mark is now the Android launcher icon (all densities,
  round and adaptive foreground), every splash screen, and the in-app brand on the hub, the
  onboarding flow and the hand-over cover. The launcher background is the noir field rather than
  Capacitor's white placeholder.
- **A visual pass over every screen.** One token-driven stylesheet: a single type scale, colour only
  through tokens, three elevation steps, pill-shaped bottom navigation with a blurred backdrop, an
  accent panel for the memorable moment on each screen, a timer treatment for the round clock, chat
  bubbles, and a reduced-motion guard. Light theme is a token swap rather than a second sheet.
- **The hub V1 had, with switches that switch.** A settings screen with V1's four real controls — language,
  dark/light theme, sound cues, haptics — each applied immediately and remembered (`state/settings.ts`,
  `ui/feedback.ts`: two-tone WebAudio cues and `navigator.vibrate`, both read from the stored settings on every
  call). A profile screen with V1's identity: call-sign, the same 22 avatars (same ids, so a player keeps their
  face in a V1 room) and a three-question bank that pre-fills authoring. Games/wins/win-rate are counted from
  matches this device actually finished (`state/history.ts`, deduped by room pin) — V1's were constants. The
  bottom bar is back (home / profile / settings, hidden during a match).
- **V1's three mode cards, labelled instead of dead.** Campaign and local play are shown with their real status;
  V1's campaign *start* button calls `openScenarioSimulation`, a function defined nowhere in the frozen bundle,
  so that flow never existed. “Online multiplayer” in V1 filled the PIN field and used the same LAN join; V2
  keeps the card and points it at the room join.
- **A host you can run.** `scripts/run-v2-host.sh` compiles `HostMain` (the same
  `DetectiveHostServer` + `HostHttpGateway` + `EmbeddedHttpServer` the suites drive) and prints
  `DG_HOST_READY pin=… port=… ip=…`. Phones join it with the V2 client, so a full match is playable
  today with a laptop as the host — every flow from questions to the Joker reveal.
- **Cross-language integration proof.** `apps/client/src/test/live-host-integration.test.ts` drives the
  *shipped* `HostApiTransport` against a real `HostMain` process over sockets: four seats, ready, start,
  sealed questions, anonymous answers, the board, a guess the host settles, and a private chat that
  reaches only its recipient. Skipped unless `DG_HOST_URL` is set; run recorded in
  `docs/operations/HOST_FROM_LAPTOP.md` §3. `host-http` grew a twelfth test for `HostMain`'s argument
  handling (a typo must refuse, not host on the wrong port).
- **V2 can play a game again.** The client now speaks the host's `/api/v2` wire and renders the whole
  loop: first-run onboarding (V1's seven rule cards), lobby with ready/start, three-question authoring,
  anonymous answering, the case board (round, host deadline, remaining mistakes, four mysteries,
  accusation, last will, dealt package, public evidence), public/private chat, and the game-over screen
  with the Joker reveal. `apps/client/src/transport/hostApi.ts` is the transport — session token in a
  header, 1 Hz poll with backoff, event queue for chat — and every screen renders host facts only.
  57 new tests (131 in the client), coverage 94.99 / 85.18 / 85.98 / 94.99 against floors of
  90 / 84 / 78 / 90, bundle 106.3 KB gz of a 150 KB budget.
- **Parity moved from 6 partial / 13 missing to 16 partial / 3 missing** (`docs/qa/PARITY_MATRIX.md`),
  now with a per-row narrative in `docs/migration/V1_TO_V2_MIGRATION.md`. Still 0 rows played on a
  device: `partial` means "implemented and tested against the wire", not "played".
- **V2's host has a wire.** `HostHttpGateway` (`networking/.../server/HostHttpGateway.kt`) exposes the authoritative host over HTTP — `POST /api/v2/join`, `GET /api/v2/state`, `POST /api/v2/intent`, `GET /api/v2/health` — with the session in a header, an allowlisted per-player projection, and every state change routed through `DetectiveHostServer.processPacket`, so duplicate messages, rate limits and phase rules apply on the wire. Additive: V1's routes are untouched, and a server with no gateway answers `404 NO_HOST`. Contract in `docs/architecture/API_CONTRACTS.md` §0.3; eleven tests over real sockets in the new `host-http` suite.
- **The Android test build is verified, not assumed.** CI now checks the built APK's package id, version, SDK levels, signer (Android debug key, never the leaked V1 keystore) and whether its `assets/public/index.html` matches the bundle just built, publishes size and SHA-256 as annotations, and uploads `DetectiveGenius-V2-test-<sha>` (APK + `.sha256` + `artifacts/android/ANDROID_TEST_INSTRUCTIONS.md`, 30 days).
- `docs/qa/ANDROID_TEST_RELEASE_AUDIT.md` — baseline audit for the Android test-release brief: what ran here, what could not (no JDK, SDK, Gradle or device in the agent sandbox), thirteen findings with evidence, and the exact status of every definition-of-done item.

- **M8 parity harness.** `docs/qa/parity-checklist.json` records every flow V1 ships today as 21 parity rows plus one V2-only row, each citing its V1 evidence, its V2 evidence, a status and an open register item. `docs/qa/PARITY_MATRIX.md` is generated from it — no hand-written inventory.
- `scripts/check-parity.mjs` grades the claims: `parity` needs a recorded device run, `verified-ci` needs a CI job that exists, every cited path must resolve, every V1 screen must be claimed or explicitly exempted, the two language corpora must stay identical, and V1's frozen `index.html` must keep its sha256.
- `scripts/test-parity-gate.sh` proves the gate rejects nine specific false claims (run in CI).
- `scripts/record-parity-run.mjs` — a device run cannot be recorded without a device, a build and an evidence file that exists.
- `docs/qa/PARITY_RUNBOOK.md` — the 21-row device session, in play order, with a pass condition per row. One session closes V-2, M5's device gate and PAR-1 together.
- `scripts/phase-m8-retire-v1.mjs` — prints the V1 retirement plan (six moves, four executable rewrites, the markdown that must follow) and **rehearses it in a throwaway copy**, asserting 11 invariants in CI without touching the repository.
- New CI job `Parity gate (M8)`.

### Changed

- **The private channel is a personal letter, not a "secret whisper".** Same mechanics — `ChatLog` still gives a public line to the room and a private line to exactly its sender and recipient — with a different object on screen: folded paper, a ruled border, a wax seal that turns lapis when the letter is yours, and an unfold when it arrives. The public room became *table talk* at the same time, so the two rooms no longer read as the same thing wearing two labels.
- **A solved mystery keeps the name it was solved with.** A tick told a player how many mysteries they had cracked and never whom they had pinned each one on, which is the question they actually ask a round later. The engine now records the name each seat gave, per challenge, and the board prints it beside the solved mark. It is the player's own claim, not the solution: it never leaves the seat that guessed, and a wrong guess never records a name.
- **Persian, proof-read against three Persian-language corpora.** The rewrite was judged by a reader; this pass is the part a machine could hold. Every token of the corpus was checked against `shahind/Persian-Words-Database` (~700k words from Mo'in, Wikipedia and the poets) and `b00f/lilak`'s morphology lexicon — the typos it found are fixed, the rest confirmed as real words. From `rasoolims/Shekasteh` (colloquial Persian paired with its standard form) came the register rule the corpus now follows mechanically: **spoken in tone, standard on the page** — `تو` everywhere, spelling exact. The habit of `غلط ننویسیم`, which lilak names as its ancestor, is now a test: `src/test/persian.test.ts` fails the build on `میشود` without a half-space, on ASCII `, ; ?`, on Arabic `ي/ك`, on Latin digits outside declared addresses, on stray whitespace, on `شما` creeping back, and on V1's retired wire metaphor.
- **Persian, rewritten as a first language.** Play-test ruling: the Persian read like a translation and was often unclear. The player-facing corpus (204 strings across every screen a player actually meets) is rewritten in warm, plain Persian with consistent nouns — پرونده، کارآگاه، صندلی، پاکت — and without calques of the English wire metaphor. The corpus rules still hold mechanically: no Latin beyond the declared allowlist, no rule formula in copy, identical placeholders in both languages.
- **The half-wave fires once per case, and that is now the rule rather than an accident.** Play-test ruling: half the table, rounded up, naming the Joker at the same moment is thrown out together — once. Afterwards a correct accusation is safe and still pays the Golden Envelope. The threshold is the fixed `ceil(tableAsDealt / 2)`, not a number that follows the survivors, and the "served" flag is part of the saved case so a restore cannot fire the wave twice. This reverses the repeatable-wave behaviour of `v2.0.0-test.5`, where every later group reaching the threshold was eliminated as well. The Joker's commission letter now says so on its face.
- **The Joker's stake is public.** Every seat sees how many eliminations he needs, how many have happened and whether the wave is still armed — the number, never his identity. It was previously sent only to the Joker (and to everyone once the match ended), which is why a table could vote him out by acclamation without ever knowing why that was fatal. The dossier and the commission letter stay Joker-only; `testOnlyTheJokerReceivesTheDatabase` now asserts both halves of that disclosure at once.
- `docs/KNOWN_ISSUES.md`: added **PAR-1** (no device rows, blocker) and **D-6** (M8's deletion list would delete the shipped UI and a module the APK compiles); corrected REPO-1/REPO-2 with what the rehearsal found.
- **Both READMEs rewritten against what actually ships.** Eleven screens rather than three, 737 translation keys rather than 543, 204 tests rather than 84, 0 of 26 parity rows rather than 0 of 21, one APK with one hash rather than three, and a documentation map that points only at documents that still exist. The Persian README was rewritten in the same pass and no longer tells anyone to run `gradle :app:assembleDebug`, which has never worked.
- **Release documentation updated to the current state.** `docs/RELEASE.md` now says which artifact is live, which prerelease is newest, and that `v2.0.0-test.6` is the next candidate; `RELEASE_NOTES.md` describes this snapshot instead of one from six weeks ago.
- Documented the latest merged noir UI, sealed-envelope, and evidence-dossier update (PR #36).
- Reconciled implementation and release-scope reports with the shipped Android/local-play scope.

### Removed

- **The repository root holds source and one README pair, nothing else.** Seventeen loose
  Markdown files had become two contradictory answers to every question — a Compose
  architecture that never shipped, a roadmap for a Play Store product with billing and a
  campaign mode, an implementation status pinned to PR #100, and three agent to-do lists that
  had already been answered. Nine of them were retired with a live replacement recorded in
  [`docs/history/README.md`](docs/history/README.md); two dated audits (`PHASE_0_AUDIT.md`,
  `V1_AUDIT_2026-12-21.md`) stay where they are because they describe the tree as it was, not
  as it claims to be. Every removed file is one `git show` away.
- **`web-preview/` (5.5 MB).** A 486 KB copy of V1's web UI that had drifted from the real one,
  a second copy of the patent bundle, and a Node server holding a third in-memory room store
  with no rules. V2 has a real dev server; V1's UI is one `python3 -m http.server` line.
  `scripts/phase-m8-retire-v1.mjs` no longer lists it as something to move, because it is gone.
- **Two of the three APKs in `release/`.** `DetectiveGenius-Testing-1.0.1.apk` was byte-identical
  to `DetectiveGenius-release.apk` (same SHA-256) and `DetectiveGenius-debug.apk` was a debug
  build nobody should install. One distributable artifact, one published hash.
- **The patent bundle left the root.** Seven filings, six figures, two uploaded archives and
  three one-shot Python generators now live in [`docs/patent/`](docs/patent/README.md) with a
  README that says what each file is. Both zips were kept: they are different archives, not
  duplicates. The generators were deleted, because their output is final and committed, and
  the README records how to recover them from history.

### Documentation
- `docs/qa/PARITY_MATRIX.md` and `docs/migration/V2_IMPLEMENTATION_PLAN.md` (M8) now carry the M8 gate split and D-6.
- Clarified that Campaign, global online multiplayer, and the Clue Coin store are prototypes/planned scope, not live backend services.
- Added build/test/preview guidance and called out the exposed release signing identity.

## [1.0.1] - 2026-11-23

### Fixed & Enhanced
- Incremented `versionCode` to `2` and `versionName` to `1.0.1` to enable clean Android package updates over previous builds without an “App not installed” conflict.
- Bundled sound effects in `assets/www/audio/` and character stickers in `assets/www/stickers/`.
- Enhanced `MainActivity` with defensive exception handling and dark window background initialization.

## [1.0.0] - 2026-11-23

### Added
- Documentation for game design, architecture, development, implementation status, testing, and release history.
- Multi-module Gradle configuration for `app`, `core`, `game-engine`, `networking`, and `design-system`.
- Pure Kotlin domain models, protocol DTOs, constrained assignment solver, rule validation, and authoritative game state engine.
- Local multiplayer networking with session tokens, state synchronization, private chat routing, discovery helpers, and network tests.
- English and Persian Android resources, game UI screens, design tokens, avatar models, audio and haptics support.
- Android APK packaging and verification scripts, plus a Node.js web preview server.
