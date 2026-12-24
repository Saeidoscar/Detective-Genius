# Online architecture

**Status:** Phase 3 implemented and CI-verified (`backend` job). Phases 4–10 are not built; every
capability below is marked with what actually exists. The plan of record is
`DETECTIVE_GENIUS_ONLINE_MULTIPLAYER_WSL2_MASTER_PLAN.md`; the reconnaissance is
[`BASELINE_AUDIT.md`](BASELINE_AUDIT.md).

## What exists after Phase 3

```
backend/                            its own Gradle build (not a subproject of the APK build)
  settings.gradle.kts               plugin + dependency repositories, catalog, `include(":server")`
  server/
  src/main/kotlin/com/detectivegenius/backend/
    Main.kt                         process entry: validate config → migrate → serve → graceful stop
    AppConfig.kt                    environment → validated AppConfig, all problems reported at once
    Database.kt                     Hikari pool, Flyway migrations, readiness probe
    Server.kt                       Ktor module: plugins, request cap, CORS, call ids, status pages
    Routes.kt                       /health/live, /health/ready, /api/v1/meta
    Errors.kt                       the one error envelope + the readiness probe contract
    auth/
      AuthRoutes.kt                 /api/v1/auth/*, /api/v1/me, /api/v1/me/profile
      AuthService.kt                bootstrap, rotation, reuse detection, revocation, profile
      AuthRepository.kt             every statement the auth stack uses
      Tokens.kt                     opaque 256-bit tokens, SHA-256 at rest
      RateLimiter.kt                fixed-window limits, injected so it can move
      ProfileRules.kt               nickname/cosmetic/locale rules
      AuthSettings.kt               lifetimes and limits
    ApiHttp.kt                      the shared HTTP layer: failures, bearer tokens, sessions
    audit/AuditLog.kt               the one writer of audit_events, for identity and rooms
    room/
      RoomRoutes.kt                 /api/v1/rooms and /api/v1/rooms/{code}/*
      RoomService.kt                create, join, leave, close, ready, remove, expiry
      RoomRepository.kt             every statement, including the row lock capacity needs
      RoomCodes.kt                  the six-character alphabet with no look-alikes
      RoomModel.kt                  records, lifecycle, the failure codes and their statuses
  src/main/resources/
    logback.xml                     one line per event, request id beside the message
    db/migration/V1__accounts_and_profiles.sql
    db/migration/V2__sessions_and_audit.sql
    db/migration/V3__rooms_and_members.sql
deploy/
  compose.yaml                      PostgreSQL 17.2 on 127.0.0.1 only
  .env.example                      names, never values
```

| Capability | State |
|---|---|
| Ktor/Netty HTTP server, graceful shutdown | ✅ implemented |
| Environment-driven, validated configuration; fail fast with exit code 2 | ✅ implemented |
| `/health/live` (no dependencies) and `/health/ready` (pool + migrations) | ✅ implemented |
| `/api/v1/meta` with explicit, all-false capability flags | ✅ implemented |
| PostgreSQL pool (HikariCP), migrations (Flyway), readiness derived from schema | ✅ implemented |
| Request size cap (declared `Content-Length`), CORS allowlist from config | ✅ implemented |
| Structured logging with per-request id echoed as `X-Request-Id` | ✅ implemented |
| Guest accounts, session rotation, reuse detection, revocation, rate limits | ✅ implemented (Phase 2) |
| Client credential-storage abstraction (memory / tab-scoped) | ✅ implemented (Phase 2) |
| Rooms: codes, join-by-code, capacity, lifecycle, owner actions, ready state, expiry | ✅ implemented (Phase 3) |
| Matches, WebSocket, recovery, client online mode | ❌ not built (Phases 4–8) |
| Dockerfile / Compose service for the backend | ❌ deliberately absent — added when the image builds and its health check passes (plan §12) |

`/api/v1/meta` answers with `features.guestAccounts` true only when the auth surface is wired (a
database is configured) and the rest false. A client must be able to tell "unimplemented" from
"broken", and the plan forbids claiming a system that does not exist.

## Decisions taken in Phase 1

1. **The backend is a Gradle build inside this repository, rooted at `backend/`** — the same shape
   as `packages/engine-core`, and not a subproject of the root build. CI proved why: the root build
   exists to produce the Android APK, its plugin classpath is AGP plus the shell toolchain, and
   adding a server to it either forces the server onto the APK's Kotlin 2.0.0 or fails plugin
   resolution outright (`already on the classpath with a different version`). Root configuration had
   in fact never run in CI — the engine job runs Gradle from `packages/engine-core`, which is its own
   build. So: **no Maven/Gradle alternative is introduced** (the plan's §2.3 constraint is about
   build systems, not about one settings file), the backend reads the repository's single version
   catalog, and it compiles with Kotlin 2.5.0, the version `engine-core` already pins, so Phase 4
   can consume the engine without a bridge. It also gives the backend a self-contained build that a
   Dockerfile can copy without dragging the Android project in.
2. **Ktor 2.3.11** — the version the catalog has pinned since the Android shell work, not a new
   pin invented for this phase; the backend's build reads that same catalog. Netty engine; no WebSocket plugin is wired yet (Phase 6).
3. **Flyway for migrations, HikariCP for pooling, plain JDBC behind them.** One data layer, SQL
   files under `db/migration`, checksums validated on every start, `cleanDisabled`. Nothing mutates
   the schema by inference (plan §8.1).
4. **Java 21 toolchain**, the JDK the Android shell job already uses in CI. Gradle 8.14, the
   version the engine job proves.
5. **The LAN host is not reused as a server.** `networking/` stays as it is: it binds cleartext on
   `0.0.0.0:8099` for a home network and must never be the internet entry point (plan §13.2). Phase
   4 is where the backend consumes `DetectiveHostServer` as a library and the rules stay in
   `packages/engine-core`.

## Decisions taken in Phase 2

1. **Opaque tokens, not signed ones.** The plan prefers this and forbids a home-grown JWT
   (§5.3). Revocation is an `UPDATE`, which is the property that matters for a game where a
   moderator may need to end a session now.
2. **A session row per refresh token, grouped by family.** Dead rows are kept on purpose:
   reuse detection is then a query ("this token existed and was consumed") rather than a
   heuristic, and the family is what gets revoked.
3. **SHA-256 at rest, not a password hash.** 256 bits of `SecureRandom` is not guessable, so a
   slow hash would add latency and remove no attack. The reasoning is in `SECURITY.md`.
4. **Refusals are values inside the transaction, exceptions outside it.** The first draft threw
   from inside `inTransaction`, which rolled back the family revocation it had just written.
   The attempt now returns `Rotated` or `Refused`, the transaction commits, and only then does
   the refusal become an exception.
5. **Validation in the route, absorption in the service.** Nickname and cosmetic rules are the
   HTTP contract; the service stores what it is given, which is also how the SQL-injection test
   reaches the database with a hostile string and proves parameterisation rather than
   validation.
6. **Limits per client for anonymous routes, per account for authenticated ones.** A household
   behind one address should not throttle a signed-in player.

## Configuration contract

Validated at startup by `AppConfig.fromEnvironment`; every problem is listed in one failure.

| Variable | Default | Notes |
|---|---|---|
| `APP_ENV` | `development` | `development` \| `test` \| `production` |
| `APP_HOST` | `0.0.0.0` | Loopback is refused in production |
| `APP_PORT` | `8080` | 1–65535 |
| `PUBLIC_BASE_URL` | `http://localhost:8080` | Must be `https` in production, no path |
| `DATABASE_URL` | — | `jdbc:postgresql://…`; required in production |
| `DATABASE_USER` / `DATABASE_PASSWORD` | — | Required whenever a URL is set |
| `DB_POOL_MIN` / `DB_POOL_MAX` | `2` / `10` | `min ≤ max` |
| `DB_MIGRATE_ON_START` | `true` (dev/test) | **Must be explicit** in production |
| `CORS_ALLOWED_ORIGINS` | empty | Comma-separated origins, no paths; `https` in production |
| `LOG_LEVEL` | `INFO` | TRACE…ERROR |
| `MAX_REQUEST_BYTES` | `1048576` | 1 KB – 16 MB |
| `AUTH_ACCESS_TTL_SECONDS` | `900` | 60 – 86 400 |
| `AUTH_REFRESH_TTL_SECONDS` | `2592000` | 3600 – 7 776 000; must exceed the access TTL |
| `RATE_LIMIT_GUEST_PER_HOUR` | `10` | 1 – 100 000 |
| `RATE_LIMIT_REFRESH_PER_HOUR` | `60` | 1 – 100 000 |
| `RATE_LIMIT_PROFILE_WRITES_PER_MINUTE` | `20` | 1 – 100 000 |
| `BUILD_VERSION` | `dev` | Echoed by `/api/v1/meta` |

Exit codes are part of the supervisor contract: **2** = invalid environment (no retry helps),
**3** = migrations failed, anything else = crash.

## The API surface as it stands

| Method | Path | Answer |
|---|---|---|
| GET | `/health/live` | `200 {"status":"alive"}` — never touches the database |
| GET | `/health/ready` | `200` ready / `503` not ready, with `checks.database` ∈ `ok`, `unreachable`, `migrations-pending:N`, `migrations-failed:N`, `migration-state-unreadable`, `no-database-configured`, `probe-failed` |
| GET | `/api/v1/meta` | service, `apiVersion: v1`, `protocolVersions: [1]`, `buildVersion`, `features` |
| POST | `/api/v1/auth/guest` | 201 + identity, tokens and profile |
| POST | `/api/v1/auth/refresh` | 200 + rotated pair, or 401 |
| POST | `/api/v1/auth/logout` | 204, family revoked |
| GET | `/api/v1/auth/sessions` | the caller's live sessions |
| DELETE | `/api/v1/auth/sessions/{id}` | 204, or 404 if not the caller's |
| GET | `/api/v1/me` | identity + profile |
| PATCH | `/api/v1/me/profile` | validated profile update |

The wire contract, error codes and rate limits are in [`ONLINE_API.md`](ONLINE_API.md); the
reasoning behind the token model is in [`SECURITY.md`](SECURITY.md).
| any | anything else | `404` + `{"error":{"code":"NOT_FOUND",…}}` |

Errors never carry a stack trace, SQL, DSN or environment dump. An unexpected failure answers with
a request id that also appears in the log line (`plan §11.1`).

The LAN host's `/api/v2/*` keeps its meaning; the internet API is `/api/v1/` so no client has to
guess which contract it is talking to (`plan §4.3`).

## Decisions taken in Phase 3

1. **The code is a locator, not a credential.** Every room route authenticates first, and a
   signed-in non-member gets the same `404` an unknown code gets. A code leaked to a third
   party is a social problem, not an authentication one, and the honest controls are the
   per-address join limit and the host's ability to remove someone — not pretending six
   characters are a password.
2. **Capacity needs a lock, not a check.** `SELECT … FOR UPDATE` on the room row is what
   makes "is there a seat?" and "take the seat" one decision. A check-then-insert would
   pass every sequential test and fail the first time two phones tap join at once.
3. **A code collision is retried in a savepoint.** PostgreSQL aborts the transaction when a
   unique constraint fires, so retrying in the same transaction without a savepoint fails
   in a way that looks like a bug and is one. Eight attempts, then an honest 500.
4. **Expiry is lazy.** One indexed `UPDATE` at the start of every room operation instead of
   a timer: no scheduler to be down, no window in which a room is expired-but-open, and a
   restart changes nothing. `sweepExpired` exists for the scheduler Phase 6 may add.
5. **Leaving is not banning.** A removed player can rejoin; the seat is reusable. A ban list
   is Phase 8's moderation work, and inventing one here would be a game rule nobody asked
   for.
6. **The owner's room does not outlive the owner.** The owner leaving cancels the room in
   the same transaction; there is no ownership transfer until there is a UI that needs one.
7. **`PUBLIC` is refused, not ignored.** The schema knows the value because the plan names
   it; the route answers `400 UNSUPPORTED` so a client cannot believe it created a listed
   room that nothing lists.
8. **Identity and rooms share one audit writer.** `audit_events` had a writer inside the
   auth repository; with two producers it became `audit/AuditLog.kt`, and the auth
   repository lost `insertAudit` rather than growing a second copy.

## Evidence

### Phase 3 (rooms)

| Claim | Evidence |
|---|---|
| Every acceptance criterion is a test, against a real PostgreSQL | CI run `51670563957`, job `Backend (Ktor + PostgreSQL)`: **107 cases, 0 failed, 0 skipped** in 7 report files (`AppConfigTest` 15, `ServerHttpTest` 11, `DatabaseMigrationTest` 4, `TokensAndRulesTest` 16, `AuthHttpTest` 26, `RoomCodesTest` 10, `RoomHttpTest` 25) |
| Two authenticated clients create and join the same room | `two authenticated clients meet in one room` |
| A code alone grants nothing | `a code alone grants nothing` — anonymous create/view/join are 401, and a signed-in stranger gets the same 404 an unknown code gets |
| Membership survives a restart | `membership survives a restart` — a new pool, limiter and services; the same tokens and the same two members |
| Duplicate and invalid joins are handled safely | idempotent rejoin (same seat, not a second), `ROOM_FULL`, `ROOM_NOT_ACTIVE`, malformed-code 400 vs unknown-code 404, look-alike characters refused |
| Owner permissions are owner permissions | a player cannot close, cannot remove, cannot set the host's ready flag; the host cannot remove themselves through the member route |
| Ready state persists and is visible | `PATCH …/me` then a fresh read and a re-authentication |
| Expiry cannot leave a room waiting forever | lazy sweep test plus the schema's `rooms_expiry_after_creation` |
| The trail records room actions without credentials | audit assertions on `room.created`/`room.joined`/`room.member_removed` |
| Guessing is bounded per address as well as per account | the join limit test drives the account bucket and the wider address bucket |

Defects this evidence caught, none of which a reading would have found: Kotlin cannot `catch` an
interface, so `catch (failure: ApiFailure)` does not compile and the tolerant form catches
`Exception` and matches; `StatusPages.status(NotFound)` runs *after* a route responds and rewrote a
deliberate `ROOM_NOT_FOUND` into `NOT_FOUND`; `io.ktor.util.getOrNull` does not exist in this Ktor
line; and closing a room empties the host's own seat, so a membership-first check answered the owner
with a 404 for their own room.

What it does **not** prove: that two *devices* meet (there is still no client transport — Phase 7),
that a room survives a match (there is no match — Phase 4), or that a socket can push a join to the
host's screen (Phase 6).

### Phase 2 (identity)

| Claim | Evidence |
|---|---|
| Every acceptance criterion is a test, against a real PostgreSQL | CI run `51647313047`, job `Backend (Ktor + PostgreSQL)`: **69 cases, 0 failed, 0 skipped** in 5 report files (`AppConfigTest` 13, `ServerHttpTest` 11, `DatabaseMigrationTest` 3, `TokensAndRulesTest` 16, `AuthHttpTest` 26) |
| Two devices get distinct stable identities | `two devices get distinct, stable identities`, `revoking one device leaves the other signed in` |
| Restarting the backend does not destroy identities | `an identity survives a restart because it lives in the database` — new pool, new limiter, new service, same tokens |
| Revoked and expired sessions are rejected | expired access, expired refresh, logout, reuse, foreign-session and suspended-account tests |
| Reuse revokes the family | `reuse of a rotated refresh token revokes the whole family` (and the trail records each attempt) |
| No plaintext bearer token in a column, a body or the audit trail | `tokens are stored only as hashes…`, `the failure body never echoes a token`, `the audit trail records… without a token in it` |
| SQL injection data stays data | `a nickname that looks like SQL is stored as a nickname` (straight at the service, so parameterisation is what is under test) |
| Rate limits refuse with `Retry-After` | guest, refresh and profile-write limits, each with its own test |
| The client never puts a bearer token in `localStorage` | client suite, `credentialStore.test.ts` (14 cases); whole client suite 279 passed, 1 skipped; coverage 94.4 / 85.4 / 83.9 / 94.4 against a 90 / 84 / 78 / 90 floor |

What it does **not** prove: that a real browser or phone talks to this backend (there is no
client transport until Phase 7), that TLS terminates anywhere (Phase 9), or that the rate limiter
means anything across more than one instance (it does not, by design).

### Phase 1 (foundation)

Not "the code looks right": what a reader can check, and what it does not cover.

| Claim | Evidence |
|---|---|
| The backend compiles and its tests run, against a real PostgreSQL | CI run `51641004294`, job `backend`: **22 cases, 0 failed, 0 skipped** at the time (the same suite grew to 69 in Phase 2) |
| The migration is real, and version 1 is what a fresh database gets | `DatabaseMigrationTest` migrates a `postgres:17.2-alpine` service container, asserts `accounts` + `player_profiles` + `flyway_schema_history`, asserts a second `migrate()` applies **0** migrations, and asserts the readiness probe says `ok` |
| A production process without secrets refuses to start | CI runs the installed distribution with `APP_ENV=production` and no database, and fails the build unless its exit code is exactly `2` |
| Nothing regressed | All 11 CI jobs pass on the same commit, including suites, parity, secret scan, PWA, shell and APK |

Defects this evidence caught, none of which a reading would have found: the repository tracks no
Gradle wrapper jar; the root Gradle build cannot host a plain JVM module (AGP's plugin classpath);
Ktor 2's call-logging package is `callloging`; `finish()` is internal inside `createApplicationPlugin`;
`MigrateResult.targetSchemaVersion` is null on a no-op migrate; and a `/api/v2/*` written inside a
KDoc block opens a nested comment and swallows the file.

What it does **not** prove: that this runs on a WSL2 machine (no such machine was involved — see
`RUNBOOK_WSL2.md`), that a Docker image exists (it does not yet), or that any client can reach the
backend (there is nothing to reach yet).

## What Phase 4 adds

The match: `engine-core` as a real dependency of the backend, a starting-seat assignment derived
from a room's membership, the engine's own validation (`MIN_PLAYERS`/`MAX_PLAYERS`, all-ready)
becoming the server's refusal rather than a comment, and `match_snapshots` — including the rule
that `jokerCompleteDatabase` never leaves the server.

Phase 3 deliberately leaves three seams for it: `rooms.current_match_id` (a column with no writer
yet), `room_members.player_id` (the engine's seat identity, separate from the account so a
nickname change cannot move a player), and `settings` JSONB on the room (where a match's rules
will live).
