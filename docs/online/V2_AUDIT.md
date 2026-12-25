# What a laptop server needs from v2

**An audit taken before the first real deployment, and the repairs it found.** Written 2026-12-17,
against `main` at `2252b22` (Phase 9 merged). Every claim below was checked against this tree rather
than remembered; the commands and test names are given so it can be checked again.

## 1. There is no Phase 10

The plan of record is `DETECTIVE_GENIUS_ONLINE_MULTIPLAYER_WSL2_MASTER_PLAN.md`, which is not in this
repository. What the repository says is `ONLINE_ARCHITECTURE.md`'s first paragraph: *"Phases 1–9
implemented (CI evidence at the end of this file). Phase 10 is not built."* Nothing in `docs/`, the
issue tracker or the workflow defines a tenth phase, and the Phase 9 PR deliberately closed nothing
into one.

So the question this document answers is the owner's actual question — *"I am about to point this at
a laptop and run it"* — rather than a phase number's.

## 2. How this was checked, and what that is worth

- Every file of the online stack was read: the Ktor server (`backend/server/src/main/kotlin`), its
  tests, the deploy files, and the client's online transport and lobby.
- Each open register item was compared with the code that is supposed to implement it. That is how
  the two stale items in §5 were found.
- **This sandbox has no JVM**, so nothing here was compiled locally: CI is the compiler, and the
  PostgreSQL tests only run in CI. A claim in this document is worth exactly the CI run cited beside
  it, which is why the run is cited.

## 3. What holds

Not everything is a finding. These parts survived the audit with their claims intact, and they are
what makes the five fixes below worth doing:

| Part | The claim, and where it is executable |
|---|---|
| The engine | Nothing in the server re-implements a rule: refusals are the engine's own sentences, and `ADVANCE_TIMEOUTS`/the clock both call the same `evaluateTimeout`. |
| The protocol | One projection per player, computed per read; a kicked player stops receiving because membership is re-checked on every push. |
| Identity | Opaque 256-bit tokens, SHA-256 at rest, rotation with reuse detection, every failure a sentence. |
| Rooms and moderation | Bans, kicks and seat accounting, with the host's reason carried through; `RoomModerationTest`. |
| Deployment | The image builds and runs, Caddy terminates TLS, the restore drill restores a real dump into a second database and compares every table (`ci.yml`, job *Deployment*). |

## 4. What was broken, and is fixed by this change

Five items, one theme: **they only happen when nobody is sending a request.** That is precisely what
one laptop, up for weeks, is.

| Item | What it used to do | What it does now |
|---|---|---|
| `ONL-8` | A waiting room past its TTL stayed joinable until somebody next touched a room. `RoomService.sweepExpired` existed, was tested, and had **no caller in production**. | `Housekeeping` calls it once a minute and once at boot. |
| `ONL-9` | One accepted intent wrote one row holding the **whole engine state** — the Joker, the answer key, every question and answer — and nothing ever deleted one. A restore reads only the newest. | The newest 32 versions per match are kept, pruned in the insert's own transaction. |
| `ONL-16` | After a restart nothing is in memory, so the round clock ticks nothing until a player opens the board. A table whose server rebooted sits frozen. | `warmUp()` restores up to 200 running matches from the table, at boot and once a minute; the clock ticks them like any other. |
| `ONL-10` | A round whose deadline passed while the machine was off comes back already expired, and the first tick then eliminates the table. A power cut played the Joker. | A restored round that has already expired keeps its round and duration but gets a 2-minute grace. A round with time left is untouched — an ordinary restart costs exactly the downtime. |
| `ONL-12` | A signed-in player could submit intents as fast as the stack allowed, each writing a snapshot row, with no budget. | 120 intents per account per room per minute, refused **before** the match lock with `429 RATE_LIMITED` and a real `Retry-After`, from its own limiter instance. |
| `ONL-4` | Guessing a room code was bounded only by in-process windows: a restart (or a deploy) was a fresh allowance, and nothing durable recorded an address that had been guessing. | `room_join_throttle` (migration 9): 20 misses in 10 minutes blocks the address for 5, escalating ×2 to an hour, remembered across restarts, keyed by client key and never by code, cleared by a success and forgotten after a week. Its privacy cost is stated in `SECURITY.md`: an address now lives in a table, for at most seven days. |
| `ONL-7` | `audit_events` was written by identity and rooms and read by nothing: no endpoint, no report, no retention. A forensic asset nobody could reach, in a table that only grew. | `GET /api/v1/me/audit` (the subject's own trail, scoped by the session, keyset-paged), `scripts/audit-export.sh` (the operator's whole-trail reader and JSON export), and a retention window in housekeeping (`AUDIT_RETENTION_DAYS`, default 90, `0` = forever) against a new `created_at` index. |
| `ONL-3` | `rooms.visibility` accepted `PUBLIC` and every route refused it: the schema advertised a setting nothing honoured. | The value is gone from both halves (migration 8 makes the column `CODE`-only, the enum drops it), and the refusal now says what this server does. A lobby is a product decision with a privacy rule attached; it can bring the value back in one migration. |
| `ONL-11` | Every deploy ended every live table: `MatchService` is given `config.buildVersion` — the commit — and the resume gate demanded equality. The warm-up added above would have faithfully abandoned each one. | The gate is the **snapshot schema and protocol version**, which is what a shape or rules change is supposed to bump; a different build resumes the table and logs which build wrote the snapshot. A strict build is one constructor argument away, and a test pins both behaviours. |

The evidence is four test files (`SnapshotCodecTest` gained the accepting case for `ONL-11`, and
`MatchUpkeepTest` the deploy-versus-strict pair): `ResumeClockTest` (6 cases, pure), `HousekeepingTest` (5, including
"a failed pass does not stop the loop" and "the loop runs before it waits"), `MatchUpkeepTest`
(against real PostgreSQL: the prune keeps the newest rows and the pruned match still restores; a
restart picks the match up with no reader; the same expired snapshot *does* resolve when
`resumeGrace = ZERO`, which is what makes the grace a measured difference), and `RoundClockTest`,
which now pins `resumeGrace = ZERO` and says why.

## 5. What is still open, and what it costs on one laptop

| Item | Still true | Why it is not fixed here |
|---|---|---|
| `ONL-15` | A socket on one process never hears about a match on another. | One laptop is one process. The fix is a shared hub (Postgres `LISTEN/NOTIFY` or a broker), which is a design decision with an operational cost, not a patch. |
| `ONL-5` | Every rate limit is per process. | Same reason: the honest fix is shared state. With one instance the limits are correct. |
| `ONL-14` | Chat has one audience: the whole table. | Private channels need an audience rule the engine does not have. Product work. |
| `ONL-17` | A reload signs in again, and the web client keeps no rejoin offer. | **Closed.** The online door now writes one tab-scoped record (`state/onlineResume.ts`): the session and the room it belongs to, together, because two keys can half-agree. It expires in twelve hours, is rewritten on every token rotation (a replayed refresh token revokes), and is deleted by a leave or a refusal. A reload offers the room back and re-joins the *same* account; a room that has closed ends the offer with the server's sentence instead of signing in a stranger, which is the test `online-resume.test.ts` names. |
| `ONL-18` | A single-label peer name is resolved (once, cached) when the engine reports a name instead of an address. | The narrow price of `ONL-6` being fixed at all; documented, not hidden. |
| `V-7` | This deployment has never served a real domain. | Owner action: DNS. |
| `V-8` | The backup has never left the host. | Owner action: off-host target. Until then a laptop's disk failure loses the case history, and the drill only proves the dump is restorable **on the same machine**. |
| `V-9` | The image is not published, signed or scanned. | Owner action (registry credentials). |

Two register items are **stale and should be re-filed rather than trusted**:

- **`ONL-13` — "Presence is not modelled: isConnected is never updated, and a kick does not close a socket".**
  False as written, since Phase 8. `RoomService.viewOf` asks `MatchHub.isConnected` per member, on
  every read, and only for a room that has a match; removal, a ban and leaving all call
  `presence.endFor(matchId, accountId, reason)`. What is genuinely left of that item is the
  per-process part — presence is one process's memory — which is `ONL-15`, not a separate defect.
- **`ONL-1` — "No client talks to the online API".** False as written. `apps/client/src/transport/onlineApi.ts`
  speaks all of it (HTTP + the socket, with `online-api.test.ts` behind it), and `state/online.ts`
  plus `ui/screens/OnlineScreen.tsx` give it a lobby that signs in, creates, joins, readies and
  starts. The **true** claim is narrower and still worth an issue: `activeOnlineTransport()`, the
  seam that would hand that transport to the play screens, has exactly one occurrence in the tree —
  its own definition. A player can reach the table and not yet sit at it.
- **`ONL-8`/`ONL-9`/`ONL-10`/`ONL-12`/`ONL-16`** are closed by this change in code; the hosted
  issues need updating, which this environment could not do (403 on issue writes).

## 6. The first hour on the laptop

In the order that makes a failure cheap to find:

1. `docker compose -f deploy/prod/compose.yaml up -d` with `deploy/.env.example` filled in, and
   **`TRUSTED_PROXIES` left at the compose subnet** — check the boot log says
   `proxy trust: 172.30.0.0/24`, and `housekeeping: every 60s`.
2. `curl -fsS localhost:8080/health/ready` → `{"status":"ready",…}`; `/api/v1/meta` → every feature
   `true`.
3. Sign a guest in through the edge (not the container port): `POST https://<host>/api/v1/auth/guest`
   → `201`. A `429` here with a correct `TRUSTED_PROXIES` is the `ONL-6` failure returning.
4. Take a backup, restore it into a second database, compare row counts — `scripts/ci/restore-drill.sh`
   does exactly that, and it is the only claim about durability that has been proved.
5. Restart the stack once **during** a started match. The round must come back with time on it (look
   for `housekeeping restored 1 running match(es)`), not instantly resolved.

## 7. If there is a Phase 10, this is what it is

Not a phase of features: the three things this audit leaves are **one client that can sit at an
online table** (`ONL-1`'s narrower claim, plus `ONL-17`'s resume) and **more than one process**
(`ONL-5`, `ONL-15`). The first is small and product-shaped; the second is a design decision nobody has
made yet, and one laptop does not need it.

That is a recommendation, not a commitment: phases are the owner's to declare.
