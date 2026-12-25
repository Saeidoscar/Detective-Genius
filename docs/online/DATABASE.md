# Database

**Status:** PostgreSQL is the production database from Phase 1 onward. The plan's rule is stated
once: no SQLite, no in-memory collections pretending to be storage, no ORM mutation of the schema
(plan §8.1, §17 rule 15).

## Shape

- **PostgreSQL 17.2** (pinned image, `deploy/compose.yaml`), published on `127.0.0.1:5432` only.
  It is never part of ingress: no public port, no proxy route, no tunnel target (plan §13.2).
- **Access:** JDBC through HikariCP. One pool per process (`DB_POOL_MIN`/`DB_POOL_MAX`), validated
  on acquire, 5 s connection timeout. No second data layer exists or may be added without deleting
  this one.
- **Migrations:** Flyway, SQL files in `backend/server/src/main/resources/db/migration`, history in
  `flyway_schema_history`. `validateOnMigrate = true` (a changed checksum is a failure, not a patch)
  and `cleanDisabled = true` (a stray `clean` can never drop a production schema).

## Policy

1. **Migrations are forward-only and immutable.** A file that has been applied anywhere is never
   edited; a correction is a new version.
2. **A migration owns only the tables its phase writes to.** V1 creates `accounts` and
   `player_profiles` because Phase 2 writes them; rooms, matches, snapshots, events and records
   arrive with the phases that create them. A table with no writer is a guess, and in a migration a
   guess is permanent.
3. **Startup policy is explicit.** `DB_MIGRATE_ON_START` decides whether the process migrates; in
   production it must be set, so a rollback cannot change the schema by accident.
4. **Readiness is derived from the schema, not from a boot flag.** `/health/ready` queries the pool
   and Flyway's own state; pending or failed migrations make the process not-ready with the reason
   in the body (`migrations-pending:N`).
5. **Migration failure stops the process** with exit code 3 — before it can serve a request against
   a schema it does not understand.

## Current schema (version 9)

| Table | Purpose | Notes |
|---|---|---|
| `accounts` | one row per identity, guest or not | `status ∈ (active, suspended, deleted)`; unique `(auth_provider, provider_subject)` **only where the subject exists**, so guests can share NULLs |
| `player_profiles` | display identity | nickname ≤ 24, non-blank by constraint; cosmetic ids validated for shape by the service |
| `auth_sessions` | one row per refresh token, grouped into a token family | both tokens stored as SHA-256 hex only; `revoked_reason ∈ (rotated, logout, revoked, reuse, expired)`; a revocation always names its reason and a reason never appears without one |
| `audit_events` | sensitive account/room/session actions | JSONB `metadata` describes the action, never the credential or the code's usefulness as one |
| `rooms` | one row per room | `code` unique and shape-checked; `status` is the lifecycle of §6.1; `capacity` 4–20; `expires_at > created_at` |
| `room_members` | one row per account per room, ever | `role ∈ (OWNER, PLAYER)`; `left_at` says whether the seat is live; one live owner per room |
| `matches` | one row per started match | `status ∈ (IN_PROGRESS, FINISHED, ABANDONED)`; a unique partial index allows **one running match per room**; `protocol_version` is the engine's own constant; `seats` is account → engine player id; `state_version` is the newest snapshot's version, bumped with it |
| `match_snapshots` | the engine's state, one row per accepted mutation | primary key `(match_id, state_version)`, so a version is written once; `engine_state` holds the checksummed envelope; the newest **32** versions per match are kept and older ones are pruned in the same transaction as the insert (`ONL-9`) — a restore only ever reads the newest, and the trail is history rather than a ledger; **server only** — it contains the Joker's answer key |
| `room_bans` | one row per (room, banned account) | `PRIMARY KEY (room_id, account_id)`; `reason` ≤ 200 or NULL; a host cannot ban themself; `ON DELETE CASCADE` from `rooms`, so a ban dies with its room (Phase 8) |
| `room_join_throttle` | one row per client key: miss count, window start, escalation level, block expiry | primary key `client_key`; no account id, no code, no request — an address and a number (`ONL-4`). Cleared by a successful join, forgotten by housekeeping after seven days |
| `flyway_schema_history` | Flyway's own bookkeeping | never written by application code |

Version 7 adds `audit_events_created_idx` (the retention sweep deletes by age, and both older indexes lead with another column). Version 8 narrows `rooms_visibility_known` to `CODE`: `PUBLIC` was a value every route refused (`ONL-3`). Version 9 adds `room_join_throttle`, the durable half of the room-code guess guard (`ONL-4`).

### Why `auth_sessions` keeps dead rows

Rotation does not overwrite a row: it marks the old one `rotated` and inserts a new one in
the same `token_family_id`. That is what makes reuse detection a *query* rather than a
heuristic — a token that was already exchanged still exists, so presenting it again is a
fact the database can report, and the response is to revoke the family. The cost is one
small row per refresh (a session refreshed daily for a month is ~30 rows), which is
cheaper than the alternative of trusting clients to behave.

### Why the room code is stored in plain text, and why it is unique

The code is a **locator**, not a secret: it is what a player reads aloud, and possessing
it gets you an address, not a seat. Hashing it would stop the owner from seeing their own
room's code while doing nothing about the actual attack — guessing — which is a rate
limit's job, not a hash's. What *is* enforced in the schema is that codes are unique, so a
collision is a failed insert rather than two rooms sharing a door; the service retries a
collision inside a savepoint, because by the time PostgreSQL reports it the transaction is
already aborted.

Six characters from a 30-symbol alphabet is ~29 bits of guessing space. That is
deliberately small: a code a human can read aloud is worth more than a code a human cannot
type, and the per-address join bucket is the answer to its being small.

### Why expiry is lazy

`rooms.expires_at` exists and is indexed (`rooms_waiting_expiry_idx`, partial on
`status = 'WAITING'`), but nothing runs on a timer. Every room operation first executes
one `UPDATE` that expires the waiting rooms whose time is up, so an idle server cannot be
"behind" its own expiry, a restart cannot leave a room waiting forever, and a scheduler
becomes an optimisation when Phase 6 needs one. The statement is `RoomRepository.expireWaitingRooms`
and is exposed as `RoomService.sweepExpired` for exactly that future.

### Why `matches` only records the match, and `match_snapshots` holds the state

`matches` is the *record*: which room, which seats, which protocol and engine version, how it
ended. The engine's state lives in `match_snapshots`, one append-only row per accepted
mutation, written in the same transaction as the `matches.state_version` bump — so the two
can never disagree about which version is current.

The envelope inside `engine_state` is explicit, because nothing in the engine can serialise
itself: `GameSessionSnapshot` is `commonMain` with no serialization dependency
(`docs/online/BASELINE_AUDIT.md` §3), so `SnapshotCodec` names every field twice, by hand, and
refuses to decode a snapshot that is missing one. Around it: `snapshotSchema` (so a future
codec can refuse an old shape by number), `protocolVersion` (the engine's own constant),
`engineVersion` (the build that wrote it), and `checksum` — SHA-256 over the **canonical**
JSON, keys sorted recursively.

Canonicalisation is not pedantry: PostgreSQL's `jsonb` reorders keys, so hashing the text a
process happened to produce would fail the moment the row is read back. Sorting means the
hash depends on content only.

Rows are append-only — the primary key makes a version unwritable twice, and nothing in this
phase deletes one. Retention is a later phase's problem, and "what did the server believe at
20:41" is worth more than the bytes it costs to answer.

`matches.seats` stays `accountId -> playerId`: enough to know who was at the table without a
second membership table, and not a copy of the engine's state.

### Constraints worth knowing



- `auth_sessions_expiry_after_creation` and `auth_sessions_access_expiry_after_creation`:
  a session cannot be born already dead. Tests that need an expired token age the row
  instead of back-dating its expiry — the constraint caught exactly that shortcut.
- unique `refresh_token_hash` and `access_token_hash`: a hash collision or a reuse of an
  old row is a bug the database refuses rather than a subtle authentication failure.
- `rooms_code_shape` `^[A-Z2-9]{6}$`: the case, length and alphabet are the schema's
  business, so a service bug cannot create a code the client cannot parse.
- `rooms_capacity_range` 4–20: the engine's `MIN_PLAYERS`/`MAX_PLAYERS`, restated in SQL
  until Phase 4 makes `engine-core` a compile-time dependency.
- `rooms_expiry_after_creation`: a room cannot be born already expired — the same
  shortcut the session constraints closed, closed again.
- `room_members_one_owner_idx`, partial on `role = 'OWNER' AND left_at IS NULL`: one live
  owner, while still allowing the historical owner row to keep its role after leaving.
- `matches_one_active_per_room`, partial on `status = 'IN_PROGRESS'`: two hosts tapping start
  in the same second is a race the database loses, not a service bug to reproduce.
- `matches_ended_consistency`: a match that is over says when it ended, and a running one
  does not — the same shape as the session revocation constraint, for the same reason.
- `rooms_current_match_fk`: `current_match_id` existed from V3 with no writer; now it points
  at a real row or at nothing.
- `match_snapshots_checksum_shape` `^[0-9a-f]{64}$`: a checksum is SHA-256 hex or it is not a
  checksum; a bug that writes `""` or a truncated digest fails at the insert instead of at the
  restore it was meant to protect.
- `(match_id, state_version)` primary key: a retried write is a refused insert, not a second
  history. `state_version > 0` because version zero is not a state anybody observed.
- `matches_state_version_nonnegative`: the column defaults to `0` for a match that never stored
  a snapshot — a real state, and distinct from "snapshot one".
- `room_bans` primary key `(room_id, account_id)`: banning again is a refused insert, so the list a
  host reads and the check a join makes cannot be two different facts.
- `room_bans_reason_length` ≤ 200: the reason is shown to a person, in a refusal and in a list. A
  length bound keeps it a sentence rather than a free-text store of somebody's data.
- `room_bans_not_self`: a host removing themselves is *closing the room*, which has its own route and
  its own audit event; a self-ban would be a room with no host and no way back.

Deliberately absent: currency ledger, inventory, friendships, clubs, achievements. Product
documents describe them; the plan names them non-goals for this milestone, and the older
`docs/architecture/DATA_MODEL.md` is an aspiration, not a schema.

### Why a ban is a row and presence is not

Two moderation facts arrived in Phase 8, and only one of them is worth a table.

**A ban is durable**, so it is a row. It has to survive the seat it removes (a player who leaves and
comes back is still banned), it has to be readable by the host afterwards (`GET …/bans`), and it has
to be refused inside the join's transaction. `room_members` was the tempting home, and it is the
wrong one: a rejoin reuses that row, so a `banned` flag there would have been reset by the very
action a ban exists to stop.

**Presence is not.** "Is this account connected?" is true exactly while a socket holds a
subscription to the current match, which is process state that is wrong the moment a phone loses
signal without saying goodbye — the normal way a socket ends. A `last_seen_at` column would have been
a guess about a fact the hub already knows, and a guess that a second replica would read as truth
(`ONL-15`). So `isConnected` is computed per request from the hub, and a waiting room — which has no
match to subscribe to — reports `false` for everybody rather than pretending a poll is presence.

The ban row's cascade is the same idea as the room's lazy expiry: the room's lifetime is the only
lifetime the system already has, so a ban needs no expiry of its own.

### Why Phase 6 adds no table

The socket added a hub, a clock and a set of frames — none of them persisted, deliberately:

- **Subscriptions** are process state. A row per open socket would be a table that is wrong the
  moment a client disconnects without saying so, which is the normal way a socket ends. The hub is a
  map and a lock; a restart closes every socket, and clients reconnect.
- **Chat** is ephemeral table talk. Storing it would mean a retention rule, a moderation story and a
  privacy decision about a conversation nobody asked to keep — none of which this phase has. If chat
  ever becomes durable it will need its own table with its own audience column, and this document
  will grow a section rather than a note.
- **The round clock** writes nothing of its own: it resolves a round and then goes through the same
  path every intent goes through — one state version, one snapshot, one transaction. That is why a
  clock-resolved round and a player-resolved one are indistinguishable in the trail, which is the
  property that makes the trail trustworthy.

Empty tables that look like a head start are how schemas rot; the plan's rule is that a table arrives
with its writer.

## Secrets

No column in this schema holds a credential. `auth_sessions` holds hashes of 256-bit
random tokens, which are not reversible and not guessable.

`match_snapshots.engine_state` is the exception, and it is not a credential — it is the
**answer key**. The column holds the engine's full state, including `jokerCompleteDatabase`
and the Joker's identity, so it is server-only by the same rules as a password: never in a
client payload, a log line, an export or an admin view. The schema comment says so, the API
route over it (`GET …/match/snapshot`) returns versions and never state, and the tests that
prove it serialise the client view rather than inspecting DTO properties — a field the engine
refuses to disclose cannot be leaked by a transport that only forwards what the engine gave
it.

## Testing

`DatabaseMigrationTest` runs against a real PostgreSQL, at version 9:

- migrate an empty database to the current version, then assert the tables exist;
- run `migrate()` again and assert **zero** migrations were applied (versioning, not re-application);
- assert readiness is `ok` after migrating;
- assert the constraints the migration claims: two guests coexist with NULL provider columns, a
  status outside the enumerated set is refused, and a session row cannot be revoked without a
  reason (or carry a reason without being revoked);
- version 3's own promises: a lower-case or five-character code is refused, capacities of 3
  and 21 are refused, a duplicate code is refused, and a second live owner in one room is
  refused by the partial index.
- version 4's promises: a match cannot be `IN_PROGRESS` and ended at the same time, a second
  running match in one room is refused by the partial index, and `rooms.current_match_id`
  cannot point at a match that does not exist.
- version 5's promises: the same state version cannot be stored twice, a checksum that is not
  64 hex characters is refused, version zero is refused, and `matches.state_version` defaults
  to zero for a row that never stored a snapshot.
- version 5's promise: a snapshot is full row-per-version state, checksummed, and its schema and protocol version are asserted by the codec; version 6 added `room_bans`, one row per (room, account), a host cannot ban themselves, a reason
  over 200 characters is refused, and deleting a room takes its bans with it.

It is skipped when `DATABASE_URL`, `DATABASE_USER` and `DATABASE_PASSWORD` are absent, and CI always
supplies all three from a service container — the skip is the laptop case, never the gate.

## Backups

Implemented in Phase 9, and proved the only way a backup can be proved: by restoring one.

| Piece | What it does |
|---|---|
| `scripts/backup-db.sh` | `pg_dump --format=custom --no-owner --no-privileges` into `dg-<UTC>.dump`, plus a `.sha256`. Written to a temporary name and renamed, so a half-written file never looks like a backup. The owner/privilege flags matter: a dump that only restores as its own user is a dump that fails on the day it is needed. |
| `scripts/restore-db.sh` | Verifies the checksum, refuses a non-empty target, restores in **one transaction** (`--single-transaction --exit-on-error`), then asserts the schema version and prints every table's row count. A truncated dump cannot restore "successfully" into a smaller schema. |
| `scripts/ci/restore-drill.sh` | The test: dump the CI database, restore into a second database, and compare the schema version, the table list and **every table's row count** between the two. It runs on every push, in the `Deployment` job. |

What that proves: a dump of a live, migrated database restores into an empty one with the same
schema and the same data, using tools whose version matches the server (the `postgres:17.2-alpine`
image, not whatever `pg_dump` the runner happens to have).

What it does not prove, and this document will not claim: that the backup happens on a schedule, that
a copy exists off the host, or that a restore fits in an acceptable downtime window. Those are
properties of a running deployment. [`DEPLOY.md`](DEPLOY.md) §5 says what to set up and §7 says what
is still nobody's automation.

The deployment assumption is **one database, one volume**. There is no read replica, no point-in-time
recovery archive (`archive_mode`) and no automated failover; the recovery point objective is the
backup interval, and saying otherwise would be a claim the code cannot support.
