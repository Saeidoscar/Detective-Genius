# Online architecture

**Status:** Phase 4 implemented (CI evidence at the end of this file). Phases 5–10 are not built;
every capability below is marked with what actually exists. The plan of record is
`DETECTIVE_GENIUS_ONLINE_MULTIPLAYER_WSL2_MASTER_PLAN.md`; the reconnaissance is
[`BASELINE_AUDIT.md`](BASELINE_AUDIT.md).

## What exists after Phase 4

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
    match/
      MatchRoutes.kt                POST /rooms/{code}/start, GET /rooms/{code}/match, …/abandon
      MatchService.kt               start, project, abandon — and the restart boundary
      EngineMatch.kt                one live match: the engine, seated, per-player projection
      MatchRepository.kt            every match statement
      MatchModel.kt                 records, failure codes, the seat map
      JsonMapWriter.kt              WireEncoding's map -> JSON, strict on purpose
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
    db/migration/V4__matches.sql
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
| A match started from a room, with the engine's rules and per-player projections | ✅ implemented (Phase 4) |
| Match intents, rounds, winners, snapshot resume, WebSocket, client online mode | ❌ not built (Phases 5–8) |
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

## Decisions taken in Phase 4

1. **The engine is a dependency, not a reference.** `backend/settings.gradle.kts` includes
   `packages/engine-core` as a composite build and substitutes `com.detectivegenius:engine-core`.
   The room's capacity bounds now *are* `ValidationRules.MIN_PLAYERS`/`MAX_PLAYERS`; the copy in
   `RoomPolicy` is gone. One duplication remains — the migration's `BETWEEN 4 AND 20`, because SQL
   cannot import a Kotlin constant — and a test pins it to the engine's numbers.
2. **The engine decides who may start.** `POST /rooms/{code}/start` calls `startGame`, and its
   refusal is returned verbatim: minimum seats, the even-seat rule, and all-ready. Paraphrasing
   those in the service would be a second rule set that can drift from the one that decides.
3. **A projection is the engine's, passed through.** `createClientView` + `WireEncoding.encodeView`
   produce `Map<String, Any?>`, and `JsonMapWriter` converts it without adding a field. The
   converter throws on a type it does not know rather than stringifying it, so a future engine type
   fails loudly in a test instead of reaching a client as `Player(id=…)`.
4. **No route takes a player id.** The seat a caller may read comes from the session, which makes
   "cannot read another player's view" structural instead of a check somebody has to remember.
5. **A match that this process cannot hold is ended, not faked.** `matches` records the start, the
   seats and the versions — not the engine's state, because there is no snapshot codec yet. The
   first read after a restart closes the match (`ABANDONED`, `end_reason = server_restart`),
   finishes the room and answers `409 MATCH_UNAVAILABLE`. A player sees an end rather than a room
   nobody can leave; Phase 5 turns that branch into a restore.
6. **`matches` has a lifecycle, and the database enforces it.** One running match per room (partial
   unique index), and "ended" if and only if there is an end time — the same shape as the session
   revocation constraint, because it is the same class of bug.
7. **The host can end a match before matches have endings.** `POST …/match/abandon` exists because
   Phase 4 has no intents and therefore no winner: without it, an `IN_PROGRESS` room could not be
   closed at all. Phase 5 removes the need, not the route.

## Evidence

### Phase 4 (the match)

| Claim | Evidence |
|---|---|
| Every criterion is a test, against a real PostgreSQL and the real engine | CI run `51674723419`, job `Backend (Ktor + PostgreSQL)`: **123 cases, 0 failed, 0 skipped** in 9 report files (`AppConfigTest` 15, `ServerHttpTest` 11, `DatabaseMigrationTest` 5, `TokensAndRulesTest` 16, `AuthHttpTest` 26, `RoomCodesTest` 10, `RoomHttpTest` 25, `MatchModelTest` 8, `MatchHttpTest` 7) |
| The engine's rules decide who may start | `MatchModelTest.the engine refuses a table that is too small, odd, or not ready` (three refusals, no database) and `MatchHttpTest.only the host may start…` (`"At least 4 players required."` is the response body) |
| A table that is not all-ready is refused for that reason | `MatchHttpTest.an unready table is refused with the readiness rule` |
| Four ready seats start a match, once | `MatchHttpTest.four ready seats start a match, and the room records it` — 201, room `IN_PROGRESS`, `protocol_version = 2` from the engine, `engine_version` = the build, `current_match_id` set, a second start is `MATCH_ALREADY_STARTED` |
| A player reads only their own view | `MatchHttpTest.each player reads their own view…` — four distinct `playerId`s, and no route accepts one |
| A detective cannot obtain the Joker's material | same test: the three detectives' payloads do not contain `jokerLetter` or `jokerCompleteDatabase`, and every seat's wire role is `DETECTIVE` until the case ends |
| A stranger cannot read a match | same test: `404 ROOM_NOT_FOUND`, the same answer the room gives them; anonymous is `401 AUTH_REQUIRED` |
| Ending a match finishes the room, in one transaction | `MatchHttpTest.the host may end a match…` — `ABANDONED` + `FINISHED`, a player's attempt is `MATCH_FORBIDDEN`, a second attempt is `MATCH_NOT_ACTIVE` |
| A restart ends the match instead of pretending | `MatchHttpTest.a match this process no longer holds is closed, not faked` — a second service graph over the same database answers `MATCH_UNAVAILABLE` and writes `ABANDONED`/`server_restart` + `FINISHED` |
| The capability flag is wired, not claimed | `MatchHttpTest.meta claims matches only when the surface is wired` |
| The schema enforces one running match and a coherent end | `DatabaseMigrationTest.the match schema allows one running match per room and refuses a self-contradicting row` |

What it does **not** prove: that a match survives the process (it does not — Phase 5's codec), that
a round can be played (no intents until Phase 5), that two devices see each other live (no socket
until Phase 6), or that the Joker's key stays secret under a real game's traffic (there is no
traffic yet).

### Phase 3 (rooms)

| Claim | Evidence |
|---|---|
| Every acceptance criterion is a test, against a real PostgreSQL | CI run `51670563957`, job `Backend (Ktor + PostgreSQL)`: **107 cases, 0 failed, 0 skipped** in 7 report files (`AppConfigTest` 15, `ServerHttpTest` 11, `DatabaseMigrationTest` 4, `TokensAndRulesTest` 16, `AuthHttpTest` 26, `RoomCodesTest` 10, `RoomHttpTest` 25) |
| Two authenticated clients create and join the same room | `two authenticated clients meet in one room` |
| A code alone grants nothing | `a code alone grants nothing` — anonymous create/view/join are 401, and a signed-in stranger gets the same 404 an unknown code gets |
| Membership survives a restart | `membership survives a restart` — a new pool, limiter and services; the same tokens and the same two members |
| Duplicate and invalid joins are handled safely | idempotent rejoin (same seat, not a second), `ROOM_FULL`, `ROOM_NOT_ACTIVE`, malformed-code 400 vs unknown-code 404, look-alike characters refused |
| Owner permissions are owner permissions | a player cannot close, cannot remove anyone (including the host's own seat, which `delete` refuses with `INVALID_ROOM`); the host marks ready like anyone, because the engine's start rule counts every seat |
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

## What Phase 5 adds

The case itself, and the ability to survive a restart: intents over HTTP (questions, answers,
guesses, wills, chat) routed to the same engine through one allowlist; `matches.state_version` so a
client can tell a stale view from a fresh one; and the **snapshot codec** — an explicit, versioned
envelope over `GameSessionSnapshot` (`snapshotSchema`, `engineVersion`, `protocolVersion`) plus a
checksum over the canonical JSON, stored in `match_snapshots.engine_state`, which never leaves the
server. The restart branch in `MatchService` becomes a restore; `end_reason = server_restart` stays
in the schema as the marker of every match that could not be.

The seams Phase 4 leaves for it: `matches.seats` (who was seated, in the engine's own ids),
`matches.engine_version` (so a resume can refuse a different engine build), and
`MatchService.abandonOnRestart` (the single branch a snapshot restore will replace).
