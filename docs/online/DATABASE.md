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

## Current schema (version 4)

| Table | Purpose | Notes |
|---|---|---|
| `accounts` | one row per identity, guest or not | `status ∈ (active, suspended, deleted)`; unique `(auth_provider, provider_subject)` **only where the subject exists**, so guests can share NULLs |
| `player_profiles` | display identity | nickname ≤ 24, non-blank by constraint; cosmetic ids validated for shape by the service |
| `auth_sessions` | one row per refresh token, grouped into a token family | both tokens stored as SHA-256 hex only; `revoked_reason ∈ (rotated, logout, revoked, reuse, expired)`; a revocation always names its reason and a reason never appears without one |
| `audit_events` | sensitive account/room/session actions | JSONB `metadata` describes the action, never the credential or the code's usefulness as one |
| `rooms` | one row per room | `code` unique and shape-checked; `status` is the lifecycle of §6.1; `capacity` 4–20; `expires_at > created_at` |
| `room_members` | one row per account per room, ever | `role ∈ (OWNER, PLAYER)`; `left_at` says whether the seat is live; one live owner per room |
| `matches` | one row per started match | `status ∈ (IN_PROGRESS, FINISHED, ABANDONED)`; a unique partial index allows **one running match per room**; `protocol_version` is the engine's own constant; `seats` is account → engine player id |
| `flyway_schema_history` | Flyway's own bookkeeping | never written by application code |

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

### Why `matches` has no engine state yet

`match_snapshots.engine_state` — the column the plan reserves for the engine's full state,
including the Joker's answer key — does **not** exist, on purpose. `GameSessionSnapshot` is a
data class with no JSON codec anywhere in the tree (`docs/online/BASELINE_AUDIT.md` §3), so a
`jsonb` column today could be written and never read. Phase 5 adds the codec with an explicit
envelope (`snapshotSchema`, `engineVersion`, `protocolVersion`) and a checksum over the
canonical JSON; until then, `matches` records *that* a match ran and *who was seated*, and a
restart ends the match rather than pretending to resume it.

That is also why `matches.seats` is `accountId -> playerId`: it is enough to know who was at
the table without a second membership table, and it is not the engine's state.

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

Deliberately absent: currency ledger, inventory, friendships, clubs, achievements. Product
documents describe them; the plan names them non-goals for this milestone, and the older
`docs/architecture/DATA_MODEL.md` is an aspiration, not a schema.

## Secrets

No column in this schema holds a credential. `auth_sessions` holds hashes of 256-bit
random tokens, which are not reversible and not guessable.

`match_snapshots.engine_state` does not exist yet. When it does (Phase 5) it will hold the engine's
full state, including `jokerCompleteDatabase` — the answer key. That column is server-only: never
in a client payload, a log line, an export or an admin view. The schema comment there will say so,
and the test that proves it will serialise the client view rather than inspect DTO properties.

## Testing

`DatabaseMigrationTest` runs against a real PostgreSQL:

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

It is skipped when `DATABASE_URL`, `DATABASE_USER` and `DATABASE_PASSWORD` are absent, and CI always
supplies all three from a service container — the skip is the laptop case, never the gate.

## Backups

Not implemented. A restore test is Phase 9 work, and until it exists this document does not claim
durability for anything beyond the container's volume.
