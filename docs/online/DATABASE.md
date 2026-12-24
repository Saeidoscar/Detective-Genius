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

## Current schema (version 2)

| Table | Purpose | Notes |
|---|---|---|
| `accounts` | one row per identity, guest or not | `status ∈ (active, suspended, deleted)`; unique `(auth_provider, provider_subject)` **only where the subject exists**, so guests can share NULLs |
| `player_profiles` | display identity | nickname ≤ 24, non-blank by constraint; cosmetic ids validated for shape by the service |
| `auth_sessions` | one row per refresh token, grouped into a token family | both tokens stored as SHA-256 hex only; `revoked_reason ∈ (rotated, logout, revoked, reuse, expired)`; a revocation always names its reason and a reason never appears without one |
| `audit_events` | sensitive account/session actions | JSONB `metadata` describes the action, never the credential |
| `flyway_schema_history` | Flyway's own bookkeeping | never written by application code |

### Why `auth_sessions` keeps dead rows

Rotation does not overwrite a row: it marks the old one `rotated` and inserts a new one in
the same `token_family_id`. That is what makes reuse detection a *query* rather than a
heuristic — a token that was already exchanged still exists, so presenting it again is a
fact the database can report, and the response is to revoke the family. The cost is one
small row per refresh (a session refreshed daily for a month is ~30 rows), which is
cheaper than the alternative of trusting clients to behave.

### Constraints worth knowing

- `auth_sessions_expiry_after_creation` and `auth_sessions_access_expiry_after_creation`:
  a session cannot be born already dead. Tests that need an expired token age the row
  instead of back-dating its expiry — the constraint caught exactly that shortcut.
- unique `refresh_token_hash` and `access_token_hash`: a hash collision or a reuse of an
  old row is a bug the database refuses rather than a subtle authentication failure.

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
  reason (or carry a reason without being revoked).

It is skipped when `DATABASE_URL`, `DATABASE_USER` and `DATABASE_PASSWORD` are absent, and CI always
supplies all three from a service container — the skip is the laptop case, never the gate.

## Backups

Not implemented. A restore test is Phase 9 work, and until it exists this document does not claim
durability for anything beyond the container's volume.
