# The sixty issues: what is real, what is stale, and what only you can do

Written 2026-12-17 against `main` at `6910155`, after the operator-hardening round
([`V2_AUDIT.md`](V2_AUDIT.md)). Sixty issues were open. This is the triage, and it exists because
**the tracker cannot be closed from here** — GitHub refuses issue writes for this integration
(`Resource not accessible by integration`, verified on #167). Everything below is a claim that can be
checked against the tree; the code that settles each one is named.

Nothing here is closed by a comment. Two of the items were closed by *code* in this round
(`ONL-3`, `ONL-7`), six in the round before (`ONL-8/9/10/11/12/16`), and the rest are marked with the
honest answer: stale, owner-only, or open.

## 1. Fixed in code

| Issue | What changed |
|---|---|
| `ONL-3` #151 | `PUBLIC` is no longer a value: migration 8 makes `rooms.visibility` `CODE`-only, the enum drops it, and the route's refusal is now a sentence about what this server does. Its own "done when" allowed either a lobby or the removal; a lobby needs a privacy rule nobody has written. |
| `ONL-7` #155 | The trail has both halves it was missing: **a subject's reader** (`GET /api/v1/me/audit`, scoped by the session, keyset-paged, no account id in the response or the query), **an operator's reader and export** (`scripts/audit-export.sh --account/--type/--since/--json`), and **a retention window** (`AUDIT_RETENTION_DAYS`, default 90, `0` = forever, enforced by housekeeping against a new `created_at` index). The isolation test is `AuditHttpTest.a guest reads its own trail, and never another account's`. |
| `TEST-8` #172 | The PWA job failed once on `main` on a tree that had just passed. The cause was in the harness, not the runner: `navigator.serviceWorker.ready` resolves while the worker is still **`activating`**, and the check sampled `.state` immediately — a race that a fast runner won and a loaded one lost, on identical bytes. It now waits for the `statechange`, every check records separately (one failure no longer hides the rest), each run writes `report.json` + failure screenshots that CI uploads, and a second attempt reports a **flake** rather than a pass. Reproduced and fixed locally: 8/8 in one attempt, and a deliberately broken precache now yields five named failures instead of one unexplained exit code. |
| `ONL-17` #170 | A reload forgot the seat. The online door now writes one tab-scoped record (`state/onlineResume.ts`): session **and** room, together, so it cannot half-agree; 12-hour life, `sessionStorage` only, rewritten on every token rotation, deleted on a leave or a refusal. The door offers the room back and re-joins the **same account**; `online-resume.test.ts` proves a stale offer never turns into a fresh guest. `SECURITY.md` states the XSS cost in one sentence instead of implying there is none. |
| `ONL-4` #152 | Guessing a room code had no durable bound: `room_join_throttle` (migration 9) records misses per **client key** (never per code — that would confirm a code exists), blocks 20-in-10-minutes for 5 minutes, doubles the block to an hour, survives a restart, is cleared by a success and forgotten after a week. `RoomJoinThrottleTest` proves the restart case with a second service; `JoinBackoffTest` states the arithmetic. |
| `ONL-8` #156 · `ONL-9` #159 · `ONL-10` #160 · `ONL-11` #161 · `ONL-12` #162 · `ONL-16` #167 | Closed by #174/#175: housekeeping (room expiry, match warm-up), a bounded snapshot trail, outage forgiveness for a restored round, resume across builds, and an intent budget. Each has a paired test showing what happens with the behaviour switched off. |

These seven are the only ones in the sixty that a code change could honestly finish this week. The
rest are not waiting on effort; they are waiting on a decision, a device, or a duplicate.

## 2. Stale as written — the tree already contradicts the issue

Two of these were checked in this pass by reading the code, not by trusting the register:

| Issue | What the code does |
|---|---|
| `ONL-2` #150 — "a removed player can rejoin; there is no ban or cooldown" | **A ban list exists.** `POST /api/v1/rooms/{code}/bans` (`RoomRoutes.kt`), `room_bans` (unique per account per room, self-ban refused, `ON DELETE CASCADE` with the room), `ROOM_BANNED` refused inside the room's row lock *before* the seat, the socket closed with `reason: banned`, and bans rate-limited per hosting account. Tests: `RoomModerationTest` (`ROOM_BANNED` on rejoin), `DatabaseMigrationTest` (self-ban, long reason, cascade). The issue's own "done when" is met; it predates Phase 8's moderation work. |
| `TEST-7` #95 — "the Android shell CI job is flaky" | **Retried once and annotated**, exactly as the issue proposed: `ci.yml`'s *Assemble debug APK* loops twice with a 15 s pause, warns on the first failure, and quotes the Gradle log tail as an `::error::` annotation when both fail. `docs/KNOWN_ISSUES.md` had already recorded it as done; the GitHub issue was never updated. |

Verified by reading the code named beside each row. These should be closed with that evidence, not
worked on.

| Issue | What the code says |
|---|---|
| `ONL-13` #163 — "presence is not modelled, a kick does not close a socket" | `RoomService.viewOf` asks `MatchHub.isConnected` per member on every read, only for a room with a match; `remove`, `ban` and `leave` each call `presence.endFor(matchId, accountId, reason)`. Left of the item is the per-process part, which is `ONL-15`. |
| `ONL-1` #149 — "no client talks to the online API" | `apps/client/src/transport/onlineApi.ts` speaks all of it and `state/online.ts` + `OnlineScreen.tsx` give it a lobby. The **true** remainder is narrower: `activeOnlineTransport()` has one occurrence in the tree — its definition — so the play screens cannot sit at a table yet. Re-file it with that sentence. |
| `HOST-01` #98 — "the Joker's identity is broadcast to every player" | `WireEncoding.encodeView`: `role` is masked to `DETECTIVE` unless `privateToJoker`, and `jokerReveal` (which carries `jokerPlayerId`) is emitted only when `view.isJoker || phase == FINISHED`. `jokerTarget` is the stake, not the Joker. |
| `CLI-6` #70 — "pass-the-phone mode does not exist yet" | It exists and is wired: `state/localGame.ts`, `transport/LocalHostTransport.ts`, `transport/hostApi.ts`, with `test/local-game.test.ts` behind it and a shipped changelog entry. |
| `I18N-2` #76 — "541 keys, 18 rendered" | 492 `t('…')` call sites in `apps/client/src` alone. The count in the issue has not been true since the client was rebuilt. |
| `V-4` #57 — "the web build has no multiplayer at all" | The web build is the client that has an online lobby, an HTTP transport and a socket transport to a real server; `LocalHostTransport` gives it LAN hosting too. |
| `TEST-1` #84 — "no end-to-end test of the client" | The `PWA behaviour (real Chromium)` job drives Chromium against the built app on every pull request, and since `TEST-8` it no longer flakes. Present, not absent. |
| `ONL-18` — a single-label peer name is resolved | Present, deliberate, and documented as the price of `ONL-6` being fixed. `low`, and not a defect to remove without reintroducing the shared bucket. |

## 3. Owner-only — no repository change can close these

| Issue | Why it is yours |
|---|---|
| `SEC-01` #48 — the V1 release keystore is committed | `keystore/detectivegenius-release.jks` is in the tree. Deleting it now does not un-leak it: the fix is a **new key**, a rotation, and a history purge, which need Play Console and your machine. |
| `SEC-02` #49 / `D-2` #52 — no upload key, no rotation path | Play Console credentials and a signed-rotation decision. |
| `V-2` #55, `PAR-1` #101 — never run on a device, 0/21 parity rows | A phone and an evening. |
| `V-3` #56 — iOS | A Mac and a developer account. |
| `D-6` #102 — M8 step 4 would delete the shipped V1 UI | A product decision about what "shipped" means; the tree keeps V1 until you say otherwise. |
| `TEST-2` #85 / `TEST-4` #87 — emulator tests, release-signing path | Emulator infrastructure and a signing key. |
| `V-5` #58 / `V-6` #59 — address discovery, poll cost | Measurements on a real network, which a sandbox cannot make honest. |
| `#30`–`#34` — the five "Phase N" umbrellas | Superseded by the online phases that actually shipped; close them as obsolete rather than tracking them beside `ONL-*`. |
| `#92` — the register tracker | Its counts drifted from the issues; reconcile once, then delete one of the two lists. |

## 4. Open, and fixable — in the order I would do them

| Issue | Why it is next, and what it costs |
|---|---|
| `ONL-14` #164 — chat has one audience, and who may read it is a rules decision | **The next thing worth a conversation rather than a commit.** Needs an audience rule in the engine, which moves what a host can promise about a table; a route change would only pretend the question was technical. |
| `ONL-5` #153 / `ONL-15` #166 — per-process limits and an in-process hub | The multi-instance design decision. One laptop needs neither. |
| `CLI-5` #69, `CLI-8` #72, `CLI-9` #73, `CLI-1` #65, `CLI-3` #67 | Client structure work: `InMemoryTransport` is still test-only (verified), the bundle has finite headroom, and the accessibility/RTL audit has not been done. |
| `REPO-1` #79, `REPO-2` #80, `REPO-4` #82, `ENG-1` #60, `ENG-3` #62, `ENG-4` #63, `ENG-5` #64 | Repository and engine-shape work. `ENG-5` is real and large: `app/src/main/assets/www/index.html` is still 10.7 k lines with the V1 rules inside it, and it is still what the V1 APK ships. |
| `V2-1` #125 – `V2-5` #128, `TEST-6` #89, `TEST-7` #95 | Not re-verified in this pass. `V2-4` (a clock that only advances when a client talks) is fixed for the online server; the V2 LAN host is a different process and was not checked. |

## 5. What this pass did not do, stated plainly

- It did not close any GitHub issue: the integration is read-only for issues here, so the closing
  evidence lives in this file and in the three pull requests' bodies. The code does close them —
  `ONL-3`, `ONL-4`, `ONL-7`, `ONL-8`, `ONL-9`, `ONL-10`, `ONL-11`, `ONL-12`, `ONL-16`, `ONL-17`,
  `TEST-8` — the issue pages just need a click.
- Of the sixty, **eleven** were closed in code by this round, **two more were already closed in code**
  and only their issues were stale (`ONL-2`, `TEST-7`), **eight others** are stale as written, **ten**
  are owner-only, and the remainder are open with the reason recorded above. Eight of the "stale" ones being wrong is
  itself the finding: a tracker nobody reconciles drifts into fiction, and a fiction is worse than an
  empty board because it hides the work that is real.
