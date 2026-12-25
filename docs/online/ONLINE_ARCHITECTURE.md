# Online architecture

**Status:** Phases 1–9 implemented (CI evidence at the end of this file), plus an operator-hardening
pass whose audit is [`V2_AUDIT.md`](V2_AUDIT.md). **There is no Phase 10 in the plan of record**;
every capability below is marked with what actually exists. Phase 9 is the
deployment phase: TLS at an edge, a trusted-proxy allowlist for forwarded addresses, backups with a
restore drill, and the production compose file — see [`DEPLOY.md`](DEPLOY.md). The plan of record is
`DETECTIVE_GENIUS_ONLINE_MULTIPLAYER_WSL2_MASTER_PLAN.md`; the reconnaissance is
[`BASELINE_AUDIT.md`](BASELINE_AUDIT.md).

## What exists after Phase 6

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
    realtime/
      MatchSocket.kt                GET /api/v1/ws: AUTH, SUBSCRIBE, INTENT, CHAT, PING
      MatchHub.kt                   who is watching which match: nudge, never fan out a view
      RoundClock.kt                 the server-owned round clock (5 s ticks, cheap when idle)
      RealtimeModel.kt              frames, close reasons, limits, the chat line
    match/
      MatchRoutes.kt                /start, /match, /match/intents, /match/snapshot, /match/abandon
      MatchService.kt               start, intend, project, restore, abandon, tick — the one mutation path
      EngineMatch.kt                one live match: the engine, seated, per-player projection
      SnapshotCodec.kt              GameSessionSnapshot <-> checksummed JSON envelope, by hand
      MatchRepository.kt            every match and snapshot statement
      MatchModel.kt                 records, intents, failure codes, the seat map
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
    db/migration/V5__match_snapshots.sql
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
| Match intents over HTTP, `stateVersion`, and resume from a verified snapshot | ✅ implemented (Phase 5) |
| WebSocket transport of the same intents and projections, with per-connection limits | ✅ implemented (Phase 6) |
| Server-owned round clock; a case the engine ends is recorded as finished | ✅ implemented (Phase 6) |
| Table chat (ephemeral, unlogged), presence semantics | ⏳ chat relayed to the whole table only (`ONL-14`); presence is modelled since Phase 8, per process (`ONL-13`, narrowed) |
| The web client signing in, opening a room, joining, and playing a case over `/api/v1` + `/api/v1/ws` | ✅ implemented (Phase 7) — `apps/client/src/transport/onlineApi.ts`, `state/online.ts`, `ui/screens/OnlineScreen.tsx` |
| A documented way to run the whole stack on one machine | ✅ implemented (Phase 7) — [`RUN_LOCAL.md`](RUN_LOCAL.md), `scripts/run-local-server.sh` |
| Dockerfile / Compose service for the backend | ❌ deliberately absent — added when the image builds and its health check passes (plan §12) |

`/api/v1/meta` answers with a feature flag true only when the surface behind it is wired — a
database for identity, rooms and matches, the socket for `realtime` — and `protocolVersions` with the
`WireEncoding` protocol the server actually sends (2 since Phase 6). A client must be able to tell
"unimplemented" from "broken", and the plan forbids claiming a system that does not exist. Phase 6
left `realtime` hard-coded to `false` and the protocol version at 1; the client is the first thing
that reads either, which is why Phase 7 fixed both.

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
| `AUDIT_RETENTION_DAYS` | `90` | `0` keeps the audit trail forever (and the boot log says so) |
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
| `TRUSTED_PROXIES` | empty | Comma-separated addresses or CIDR blocks whose `X-Forwarded-For` / `Forwarded` is believed. Empty = trust nobody. One bad entry fails startup |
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
| POST | `/api/v1/rooms` | 201 + a code; the caller owns it |
| GET | `/api/v1/rooms` | the caller's rooms |
| GET | `/api/v1/rooms/{code}` | members only; `404` otherwise, as for an unknown code |
| POST | `/api/v1/rooms/{code}/join` | 200, idempotent for a present member |
| POST | `/api/v1/rooms/{code}/leave` | 204 |
| POST | `/api/v1/rooms/{code}/close` | owner only, `204` |
| PATCH | `/api/v1/rooms/{code}/me` | ready state |
| DELETE | `/api/v1/rooms/{code}/members/{accountId}` | owner only, `204` |
| POST | `/api/v1/rooms/{code}/start` | 201 + `matchId`, `playerId`, `stateVersion`, `view` |
| GET | `/api/v1/rooms/{code}/match` | the caller's own projection + `stateVersion` |
| POST | `/api/v1/rooms/{code}/match/intents` | 200 + projection + `outcome`; `409` with the engine's sentence |
| GET | `/api/v1/rooms/{code}/match/snapshot` | snapshot metadata only — never the state |
| POST | `/api/v1/rooms/{code}/match/abandon` | owner only, `204` |
| GET | `/api/v1/ws` | WebSocket upgrade: `AUTH` → `SUBSCRIBE` → `STATE`/`INTENT`/`CHAT` |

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
7. **`PUBLIC` is gone, not ignored.** The schema used to know the value because the plan names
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

## Decisions taken in Phase 5

1. **One intent route, one engine call.** `POST …/match/intents` takes a `type` and the fields
   that type needs; each type maps to exactly one engine method. The service adds no rule of its
   own — a refusal is the engine's sentence (`submitQuestions` says "Exactly 3 questions are
   required"), and a guess's outcome is read off `GuessValidationResult` rather than inferred.
2. **The player is the session's account, with no request field to override it.** The intent
   body has no `playerId` *and the JSON parser refuses unknown fields*, so smuggling one is a
   `400 INVALID_BODY` rather than a silently ignored key. "Cannot act as another player" stays
   structural.
3. **A snapshot per accepted mutation, in the mutation's transaction.** The version bump
   (`matches.state_version`) and the snapshot insert share one transaction, so the two can never
   disagree about which version is current. A refused intent writes neither.
4. **One lock per match, and it covers the version.** The engine has its own lock per method,
   but read-version → act → write-version is a unit: without a second lock two intents that both
   saw version 7 would both write 8 and one would vanish. `EngineMatch.intentLock` is that lock;
   it is taken before the engine's, never the other way round.
5. **`expectedVersion` is optimistic concurrency, not a session.** Writing with the version a
   client last saw is refused with `409 MATCH_STALE_STATE` when the match has moved. It is
   optional because a first client and a test both benefit from not needing it, and it is
   advisory because the state is authoritative either way.
6. **The snapshot is an explicit codec, because the engine cannot serialise itself.** No
   reflection, no `@Serializable` in `commonMain`: `SnapshotCodec` names every field of
   `GameSessionSnapshot` twice, and a missing field is a refusal (`snapshot is missing
   'questions'`), never a default. A default would restore a match in which nobody ever wrote
   anything, and no checksum could notice.
7. **The checksum is over canonical JSON, so `jsonb` cannot break it.** Keys are sorted
   recursively before hashing; PostgreSQL is entitled to reorder them, so hashing the text a
   process happened to emit would fail on the first read-back. The test reverses the envelope's
   keys and asserts the checksum does not move.
8. **A restore that cannot be trusted ends the match, visibly.** No snapshot, a checksum
   mismatch, or a snapshot from another engine build ⇒ `ABANDONED` with a named `end_reason`
   (`server_restart_no_snapshot`, `snapshot_checksum_mismatch`, `snapshot_rejected: …`) and
   `409 MATCH_UNAVAILABLE`. Refusing a lie is the point of the checksum; restoring on a guess
   would be worse than ending.
9. **The snapshot metadata is public to members, the snapshot is not.** `GET …/match/snapshot`
   answers `{stateVersion, schemaVersion, protocolVersion, engineVersion, snapshots}` for any
   member — enough to resume — and never `engine_state`, which holds the answer key. The route
   exists so a client can tell "the server has a trail" from "the server forgot me".
10. **Round time is evaluated on request, not by a thread.** `ADVANCE_TIMEOUTS` (host only, via
    `evaluateRoundTimeout(currentRound)`) resolves an expired round. The round argument is the
    guard: a late call for a previous round is a no-op, not an out-of-order jump.
11. **Known limits, stated rather than hidden.** `RoundState` stores absolute deadlines, so a match
    restored after a long outage can come back already expired: the state is exact, the clock is
    not re-based. A timer-owned clock is Phase 6's problem, when a socket can push the expiry. The
    snapshot also does not carry `ruleSetVersion` — the engine snapshots its mutable state and
    there is one rule set (`V1_CLASSIC`); introducing a second one must add it to the envelope
    *first*, because a restore that silently picked the default would be a different game. Chat is
    absent from the snapshot for a related reason: the engine does not store it, so a restart loses
    it, and pretending otherwise would need a table this phase does not have. Finally, the intent
    lock is per process: two servers over one database would each hold their own engine state, and
    the unique `(match_id, state_version)` key would turn the second write into a failed insert
    rather than a silent fork. One instance is the deployment assumption, and Phase 9 kept it: nothing
in this repository runs two of them (see [`DEPLOY.md`](DEPLOY.md) §8).

## Decisions taken in Phase 6

1. **The socket is a transport, not an API.** `INTENT` frames call `MatchService.intent` — the same
   function the HTTP route calls — and `STATE` frames carry `WireEncoding`'s projection unchanged.
   There is no second rule path and no second DTO for the engine's view, so the two transports
   cannot drift into different games.
2. **A token never travels in a URL.** The connection opens anonymous and must `AUTH` within 5 s
   (rejected: `?access_token=`, and the `Sec-WebSocket-Protocol` trick). An unauthenticated socket is
   closed with a reason, not left half-open.
3. **A subscriber is a seat, re-checked on every push.** `SUBSCRIBE` runs the HTTP membership check;
   each push re-reads membership, because "removed from the room" must stop the stream rather than
   mute it. A push is *never* a shared payload: the hub sends a nudge, the connection pulls its own
   projection.
4. **Coalescing, not queueing.** The refresh channel is conflated: ten intents in a hundred
   milliseconds produce one push carrying the last state. Chat is the exception — a conversation is
   not a state — and it gets a bounded channel that drops the oldest under backpressure rather than
   growing without end.
5. **Every frame has a budget.** 64 KiB (capped by `maxRequestBytes`), 120 frames per 10 s per
   account, 10 chat lines per 10 s, 200 characters per line, one match per connection. Each refusal
   names its reason in a `CLOSED` frame *and* in the close code — the frame is the contract, because
   a WebSocket close code is best-effort by specification and a client that branches on the frame
   keeps working through a proxy that drops it.
6. **The round clock belongs to the server.** A coroutine ticks every 5 s and calls
   `MatchService.tick()`, which asks the engine `isRoundTimedOut` and, only if the answer is yes,
   pays for a database round trip. `ADVANCE_TIMEOUTS` stays as the manual form — and as the way a
   test drives the same code path without waiting five minutes.
7. **The clock only ticks what it holds — and something fills that set after a restart.** `tick()`
   walks `MatchService.runtimes` — matches this process has loaded, each an engine restored from its
   snapshot — so a tick never acts on unverified state. There is still no query that scans for passed
   deadlines. Two things fill the set: a read restores the match it touched, and `warmUp()` restores
   up to 200 running matches from the table at boot and once a minute (in housekeeping). Before that
   second caller existed, a table whose server rebooted sat frozen until a player opened the board
   (`ONL-16`).
8. **An ending the engine reaches is `FINISHED`, not `ABANDONED`.** When a guess wins the case or a
   round clock decides it, the match row, the room and an audit event (`match.finished`) move in the
   same transaction as the snapshot — because a match that is finished in every projection and
   `IN_PROGRESS` in the table is a bug waiting for a restart to expose it.
9. **Chat is table talk, and it is nowhere.** Every seat of the match receives it; it is written to
   no table, no log line, no audit event, and a restart loses it. Private channels — a will's
   question to one player, anything the Joker alone may read — are *not* in this protocol: they need
   an audience rule the engine does not have yet (`ONL-14`).
10. **Limits, stated rather than hidden.** The hub is in-process, so a socket on instance A does not
    hear about a match on instance B — it learns when it next sends a frame, because every handler
    pulls its own projection (`ONL-15`); rate limits and the loaded-engine cache are per process too
    (`ONL-5`); a restarted process is repaired by housekeeping rather than by a reader, and the snapshot
    trail is bounded to the newest 32 versions with intents budgeted per account per room (the
    operator-hardening pass); and presence (`isConnected`) is
    was nobody's job at the time — Phase 8 gave it an owner (`ONL-13`), and what is left of that item
    is the per-process part, which is `ONL-15`.

## What Phase 8 built: moderation

Phase 3 left a deliberate hole and wrote it down: the host could *remove* a player, and the removed
player could walk straight back in — "no ban list until Phase 8's moderation work"
(`ONLINE_ARCHITECTURE.md` §Phase 3, `ONLINE_API.md`). `ONL-2` (#150) was that hole. It is closed
here, not by renaming the removal but by adding the second object:

| | Remove (a kick) | Ban |
| --- | --- | --- |
| Frees the seat | yes | yes |
| The player may rejoin | **yes** | no, `403 ROOM_BANNED` until lifted |
| Written down | an audit row | a `room_bans` row **and** an audit row |
| The player's socket | `CLOSED reason: removed` | `CLOSED reason: banned` |
| Lifetime | the seat | the room |

The other half of the phase is presence. `isConnected` had been in the API document since Phase 3 and
in no code: the field existed because a client wanted it, and nothing filled it in (`ONL-13`). It is
now answered from the one place that knows — the hub's registry of live subscriptions — which also
gave moderation a way to *end* a socket instead of leaving a kicked player looking at a stale table
until they reloaded.

### Decisions taken in Phase 8

1. **A ban is a row, not a flag on the seat.** The seat and the permission are different lifetimes: a
   player who leaves keeps their ban, and a room that dies takes both with it. Putting `banned` on
   `room_members` would have tied the ban to the row that a rejoin reuses — which is precisely the
   row a ban has to survive.
2. **Room-scoped, and no account-wide list.** The host of one room is not a moderator of an account:
   there is no review process, no appeal and nobody who could read a global list, so shipping one
   would be authority without accountability. A ban also dies with its room
   (`ON DELETE CASCADE`, no `expires_at`), because the room's life is the only lifetime the system
   already understands.
3. **The ban check is inside the join's lock.** `join` already takes `SELECT … FOR UPDATE` on the
   room to make capacity serialisable; the ban read is in the same transaction and *before* the
   "already a member" short-circuit. Without the ordering, a banned player would get their seat back
   by tapping join twice, which is the kind of bug a test with one tap never finds.
4. **Bans are only possible against somebody who was in the room.** An unknown account id is the
   room's own `404 ROOM_NOT_FOUND`, so the endpoint cannot be used to ask whether an account exists
   or to pre-ban a guessed UUID into a room nobody is in.
5. **Presence is the hub's answer, not a column.** "Connected" means a socket holding a subscription
   to this room's *current* match, in the process answering — so a waiting room reports `false` for
   everybody (a poll is not presence) and a second replica cannot see the first's sockets (`ONL-15`).
   That is a weaker claim than "online", and it is the honest one; the alternative was a
   `last_seen_at` column that would have been wrong in a different way.
6. **A removal now closes the socket, and says why.** The socket *is* the seat, so ending one ends the
   other. The three reasons (`removed`, `banned`, `left`) are terminal on purpose: a client that
   retried would be asking the same question again, and `banned` is exactly the answer it would get.
   `RoomPresence` is declared in the room package (what the room needs) and implemented by
   `MatchHub` (who can answer), so the room service never imports the realtime layer.
7. **Lifting a ban that is not there is a 409.** Idempotence here would hide a typo in an account id
   behind a cheerful `200`. Banning twice is likewise `400`, not a second row: one ban per account
   per room is what makes the list a host reads and the check a join makes the same fact.
8. **The client side stays a sentence, not a rules engine.** The banned player sees the server's
   message (which carries the host's reason) and the door says so; nothing in the web client decides
   who may join, and no ban logic exists outside the server.

### Phase 8 (moderation)

| Claim | Evidence |
|---|---|
| A kick frees the seat and the player returns; a ban frees the seat and refuses the next join with the host's reason | `RoomModerationTest` — `a kick is not a ban: the difference is one row`, `a ban frees the seat and refuses the next join with the host's reason` |
| A banned player is never also a member, even after tapping join twice | `RoomModerationTest` — `a ban is checked before the seat, so a banned player is never also a member` |
| Only the host may ban, read the list, or lift; a stranger gets the room's own 404 on all three | `RoomModerationTest` — `only the host can ban, read the ban list, or lift a ban`, `a stranger learns nothing: every ban route answers the room's own 404` |
| Lifting is possible, a missing ban is a 409, a second ban is a 400, a long reason is a 400 | `RoomModerationTest` — the four `unban`/`reason` cases; `DatabaseMigrationTest` — `the ban table refuses a self-ban and a long reason, and dies with its room` |
| A ban ends the player's socket with `banned`, a kick with `removed`, a leave with `left`, and presence follows | `MatchSocketTest` — the three moderation cases (`a kicked player's socket is told why and ends, and presence follows`, `a banned player's socket …`, `a player who leaves loses the socket …`) |
| Presence is real, and honest about a waiting room | `MatchSocketTest` (four sockets → four connected seats, and one fewer after a kick); `RoomModerationTest` — `presence is reported per member and is false without a socket` |
| The trail records both acts, and the room takes its bans with it | `RoomModerationTest` — `the trail records the ban and the lift …`; `DatabaseMigrationTest` |
| CI | run [`51774370605`](https://github.com/Saeidoscar/Detective-Genius/actions/runs/51774370605) — **11/11 jobs green**. Backend: **169 cases in 15 report files** (149 in 14 before this phase — `RoomModerationTest` +16, `MatchSocketTest` +3, `DatabaseMigrationTest` +1). Client: **330 passed, 1 skipped** (311 before), branch coverage **85.09%** against the 84% floor, launch bundle **149.8 KB gz** of 150 with the door still deferred, and `parity` regenerated for the 1131-key corpora |

## What Phase 9 built: hosting, TLS, and a backup that has been restored

Phases 1–8 made a server that is correct. Phase 9 is about the part that decides whether any of it is
reachable, and it is deliberately small in code and large in *refusals*:

```
deploy/
  prod/compose.yaml        edge (Caddy) → api → db; only the edge is published
  prod/Caddyfile           TLS, HSTS, the SPA, and the one proxy hop the API is told to trust
  backend/Dockerfile        two stages: Gradle + JDK build, JRE + jars run as uid 10001
scripts/
  backup-db.sh             pg_dump custom format + SHA-256, umask 077
  restore-db.sh            checksum → empty target → one transaction → schema version → row counts
  ci/restore-drill.sh      dump the CI database, restore it elsewhere, compare every table
```

What is new in the server is one file plus one setting. `ProxyTrust` parses `TRUSTED_PROXIES` into an
allowlist of numeric addresses and CIDR blocks, and `ApplicationCall.clientKey()` returns the client
address **only** as the proxy chain describes it, right to left, skipping hops that are themselves
trusted. A peer that is not in the list gets the pre-Phase-9 behaviour: the header is ignored and the
peer is the client. Every rate-limit bucket that was keyed by address — guest creation, refresh, the
per-address room-join bucket — now goes through that one function, which is why the phase needed a
single seam rather than five.

### Decisions taken in Phase 9

1. **The trust list is all-or-nothing.** A `TRUSTED_PROXIES` value with one bad entry fails startup
   with the offending entry named. A partially parsed allowlist is worse than an empty one: it
   silently trusts a set nobody wrote down.
2. **Hostnames are refused, numeric literals only.** Resolving a name per request would put a
   DNS lookup a deployment controls in the request path, and the failure mode (a proxy that moves)
   is exactly when it would break. An address or a CIDR is a statement; a hostname is a promise.
3. **Right to left, first untrusted hop.** The left-most entry is the one an attacker writes; the
   right-most is the one the nearest proxy appended. Reading from the right is the only way the chain
   is a fact rather than a claim.
4. **TLS belongs to the edge, and the process still refuses a lie.** Caddy owns certificates, HSTS
   and the HTTP→HTTPS redirect; the backend keeps refusing a non-https `PUBLIC_BASE_URL` in
   production, because a deployment that forgets the proxy should fail loudly rather than start on a
   plaintext origin.
5. **The compose network's subnet is pinned.** `TRUSTED_PROXIES` names a CIDR that the compose file
   also declares. A subnet invented at `up` time would silently stop matching, and the symptom is
   `429`s under no load, not an error.
6. **Backups are scripts, not a sidecar.** A dump is three lines of `pg_dump`; the value is in the
   verification. `restore-db.sh` refuses a non-empty target, restores in one transaction, and asserts
   the schema version before it prints row counts, so "the restore worked" is a claim with evidence
   attached. `--no-owner --no-privileges` means a dump restores as a different role than the one that
   wrote it, which is the day it matters.
7. **The restore test runs on every push.** `scripts/ci/restore-drill.sh` in the `Deployment` job:
   dump, restore into a second database, compare the schema version, the table list and every table's
   row count. This is the test `DATABASE.md` said it would not claim durability without.
8. **The image is built and then *run* in CI, not only built.** The job starts it with a production
   environment, waits for `/health/ready` over TCP, asserts every `meta.features` flag including
   `proxyHeaders`, signs in a guest through the container, dumps the database it wrote, and then stops
   it and checks the shutdown hook ran instead of the kernel doing it.
9. **The peer is an address, so a reported name is resolved — narrowly.** Ktor's
   `RequestConnectionPoint.remoteHost` is `InetSocketAddress.hostName` on Netty (a reverse DNS
   answer), and `remoteAddress` is not reliably a literal either: CI saw the same listener report
   `127.0.0.1` on one connection and `localhost` on the next, which made trust work intermittently —
   `ONL-6`'s shared bucket, on some requests only. So a reported name is resolved, but **only a
   single-label one** (`localhost`, a container name): a dotted name is published by the owner of the
   connecting address, and resolving it forward would let that owner choose what their connection
   claims to be. The lookup is cached per name, and a numeric peer — the normal case behind a proxy —
   resolves nothing at all. What is left of the risk is `ONL-18`.
10. **`::ffff:127.0.0.1` is `127.0.0.1`.** A dual-stack listener reports an IPv4 client in its
    mapped IPv6 form, so an allowlist entry written as `127.0.0.1` would never match the proxy — the
    setting would look right and do nothing (`ONL-6`, for the third time in this phase, and each time
    with a different cause). Addresses are folded onto their IPv4 form when they are mapped, both for
    the peer and for a forwarded hop, so one address is one bucket however it is spelled.
11. **One instance, stated as a limit rather than a footnote.** The realtime hub, the rate limiter and
   the engine cache are in-process (`ONL-5`, `ONL-15`). `DEPLOY.md` §8 lists what this deployment is
   not, so nobody reads "production" and invents a second replica.

### Operator hardening (after Phase 9)

The audit is [`V2_AUDIT.md`](V2_AUDIT.md); this is what it changed. Five register items, one theme:
they all only happen when nobody is sending a request, which is exactly the state a laptop server is
in most of the time.

| Claim | Evidence |
|---|---|
| A waiting room expires without anybody opening a room | `HousekeepingTest` — `one pass does both jobs, and reports what it did`; the caller is `Main`'s housekeeping loop, and `RoomService.sweepExpired` is the statement |
| A restart is repaired at boot, not at the first player | `HousekeepingTest` — `the loop runs before it waits, so a restart is repaired at boot`; `MatchUpkeepTest` — `a restart picks the match up itself, and a round does not come back expired` (`warmUp()` answers 1, then 0) |
| One job failing does not stop the other, or the loop | `HousekeepingTest` — `a job that throws does not stop the other one`, `the loop keeps running after a pass that failed` |
| The snapshot trail is bounded, and the newest row still restores | `MatchUpkeepTest` — `the snapshot trail is bounded, and the newest snapshot still restores the match` (retention 3, five versions, the oldest two gone, `min(state_version) = version - 2`) |
| A round whose deadline passed while the process was down comes back with time on it | `MatchUpkeepTest` — the same test: `tick()` answers 0 and the projection's `deadlineEpochMillis` is in the future |
| …and the same restart *does* expire the round with the grace switched off | `MatchUpkeepTest` — `without a grace the same restart still expires the round, which is what the grace changes`; `RoundClockTest` pins `resumeGrace = ZERO` for the same reason |
| A round with time left is not lengthened | `ResumeClockTest` — `a round with time left is not lengthened by a restart` (identity), `a round that has already been resolved is left alone…`, `a round with no clock is not given one` |
| The rebase moves `startedAt` as well as the deadline | `ResumeClockTest` — `a round whose clock ran out while the process was down is given a grace window` (the engine measures elapsed time from both) |
| An intent flood is refused before the match lock, with `Retry-After`, and writes nothing | `MatchUpkeepTest` — `one player's intents are bounded, and a refused one changes nothing` (`429 RATE_LIMITED`, `Retry-After > 0`, version unchanged) |
| A reload lands on the same seat, and a stale offer never becomes a new identity | `online-resume.test.ts` — 9 cases: the record is written by a join, a "reload" offers the room and rejoins with the **remembered account** (`signInGuest` called once, at the original join), a dead access token is refreshed and the rotated pair is what gets remembered, a `ROOM_NOT_FOUND` ends the offer **without** signing in a fresh guest, an unreachable server keeps it, and a leave or a 12-hour-old record is forgotten. `online-api.test.ts` covers the transport's rotation; the `onCredentials` hook is what carries it into the record |
| A wrong room code costs something that survives a restart | `RoomJoinThrottleTest` — `twenty wrong codes block the address, and the block is still there in a new process` (19 × 404, then `429`, then a **new service** still refusing, then the real code also refused), `the block expires, and the next round of guessing is longer` (10 minutes the second time) |
| The escalation is arithmetic a reader can check | `JoinBackoffTest` — 8 cases: threshold, no extension during a block, escalation surviving the window, the cap, a success forgetting everything, and the numbers pinned |
| A player reads their own audit trail, and cannot read anyone else's | `AuditHttpTest` — `a guest reads its own trail, and never another account's` (disjoint ids, no account id in the payload), `the trail pages by cursor without repeating or skipping a row` |
| The trail is cut to the retention window, and `0` means forever | `AuditHttpTest` — `the retention window deletes old events and keeps the rest`; `AppConfigTest` — `the audit retention window has a default, an explicit zero, and a limit` |
| The schema does not offer a visibility the service refuses | migration 8; `RoomCodesTest` pins `RoomVisibility.of("PUBLIC") == null`, and `RoomHttpTest` still pins the `400 UNSUPPORTED` refusal |
| A deploy resumes the live table, and a snapshot the build cannot read ends it with a reason | `MatchUpkeepTest` — `a deploy resumes the live table, and only a snapshot the build cannot read ends one`; `SnapshotCodecTest` — the accepting and refusing cases side by side |

Three decisions were taken here, and each is a trade rather than a rule:

- **A restart forgives the outage, not the round.** A restored round that has already expired gets
  two minutes; a round with time left is returned by identity. The alternative — reset the round — was
  rejected because it would let a deploy hand out fresh thinking time in the middle of a case.
- **The snapshot trail is history, not a ledger.** The newest 32 versions are kept. A walk back
  through the trail is a feature that does not exist, and paying for it forever on a laptop's disk is
  the wrong default.
- **A build is not a compatibility boundary; the snapshot schema and the protocol version are.** This
  reverses the Phase 5 instinct that a different `engineVersion` must be refused: the engine version
  is the commit, so that rule meant every release evicted every live table (`ONL-11`). The discipline
  it moves to is that a change to the state's shape bumps `SnapshotCodec.SCHEMA`, and a change to the
  rules bumps `CURRENT_PROTOCOL_VERSION`.

### Phase 9 (hosting, backups, and the deployment)

| Claim | Evidence |
|---|---|
| Only a configured proxy's forwarded address is believed; everyone else is a peer | `ProxyTrustTest` — `an untrusted peer cannot name itself`, `a trusted peer's chain is read from the right, and the client's own prefix is ignored` |
| The chain is read right-to-left and a fully trusted chain falls back to its left end | `ProxyTrustTest` — `a trusted peer's chain is read from the right, and the client's own prefix is ignored` (several hops, and repeated headers), `when every hop is a proxy the leftmost is the best answer available` |
| Ports, brackets and quotes are stripped; garbage falls back to the peer, never to the header | `ProxyTrustTest` — `ports, brackets and quoting are not part of an address`, `a malformed hop falls back to a safe answer rather than a guess` |
| One bad entry refuses the whole list, and the server does not start | `ProxyTrustTest` — `a bad entry fails the whole value, so a typo cannot widen what is trusted`; `AppConfigTest` — `a trust list with one bad entry refuses to start instead of trusting a different set` |
| Production without a proxy still starts; production with one believes it | `AppConfigTest` — `a production deployment may run behind no proxy at all`, `nothing is trusted by default, and a proxy list is read exactly as written` |
| Two clients behind a trusted proxy get independent buckets, and an untrusted header buys nothing | `LocalServerTest` — `behind a trusted proxy the forwarded address is the rate-limit bucket`, `without trust the same header changes nothing, which is why it is opt-in` |
| The running server says whether the trust list is in effect | `LocalServerTest` — `meta tells an operator whether forwarded headers are trusted`; `Routes.kt` derives the flag from the same object the trust decision uses |
| A dump restores into an empty database with the same schema and the same rows | `scripts/ci/restore-drill.sh` in the `Deployment` job |
| The image starts in a production environment, migrates, serves, and stops cleanly | `Deployment` job steps 2–6 |
| The production compose file is valid | `Deployment` job, `docker compose config --quiet` |

What it does **not** prove: that a certificate was ever issued for a real domain (no domain exists —
that is the owner's DNS, `OWNER_ACTIONS.md`), that the backup runs on a schedule or leaves the host,
that the image was pushed to a registry or scanned, or that this deployment survives a host failure.
[`DEPLOY.md`](DEPLOY.md) §8 says the same thing to the operator.

## Evidence

### Phase 6 (the socket and the clock)

| Claim | Evidence |
|---|---|
| Every criterion is a test, against a real PostgreSQL and the real engine | CI run [`51687421464`](https://github.com/Saeidoscar/Detective-Genius/actions/runs/51687421464) — 11/11 jobs green; the backend suite is now **147 cases in 13 report files** (135 in 11 before this phase): `MatchSocketTest` +9, `RoundClockTest` +3 |
| An anonymous connection is closed, not left waiting | `MatchSocketTest.a connection that never authenticates is closed instead of waiting forever` — `ERROR AUTH_REQUIRED`, `CLOSED auth_required`, then the socket is gone |
| A bad token gets the HTTP refusal, not a new one | `…a token that is not a session is refused…` — `SESSION_INVALID`, `CLOSED auth_failed`, socket gone |
| The socket is not a way around the room's door | `…authenticating is not subscribing, and a stranger cannot subscribe` — `ROOM_NOT_FOUND`, and `NOT_SUBSCRIBED` for an intent before subscribing |
| A subscriber sees its own view, and its intent moves the match | `…a subscriber sees its own state, and its intent moves the match` — `SUBSCRIBED` at version 1, `STATE` at 2 with `outcome: questions_submitted`, `matches.state_version = 2`, and the duplicate publish carries the same version |
| An intent over HTTP wakes the sockets | `…an intent sent over HTTP wakes the sockets watching that match` — the watcher receives version 2 with *its own* empty `myQuestions` |
| Chat reaches the table and is written nowhere | `…chat reaches the table and is written nowhere` — two sockets, trimmed text, the seat's nickname, and no audit row containing the line |
| A frame flood is refused with a reason and a close | `…a frame flood is answered with the reason and then a close` — three `PONG`s, then `RATE_LIMITED`, `CLOSED rate_limited`, socket gone |
| A frame over the cap is refused before parsing | `…a frame over the character cap is refused before it is parsed` — `FRAME_TOO_LARGE` in both the error and the `CLOSED` frame |
| A match that ends is pushed as final, then the socket closes | `…a match that ends is pushed as final and then the socket closes` — `STATE finished: true`, then `CLOSED match_over` |
| An idle tick writes nothing and wakes nobody | `RoundClockTest.a tick with nothing expired writes nothing and tells nobody` — version and snapshot count unchanged, zero publications |
| An expired round is resolved exactly once, from a restore | `RoundClockTest.an expired round is resolved exactly once, by a service that had to restore it` — the snapshot's deadline is doctored (and re-checksummed), a fresh service restores it, `tick()` answers 1 then 0, one version, one snapshot, one push |
| A case the clock ends is `FINISHED`, not `ABANDONED` | `RoundClockTest.a case the clock ends is finished, not abandoned` — `matches.status = FINISHED` with the engine's reason, room `FINISHED`, one `match.finished` audit event, and the HTTP read refuses with `MATCH_NOT_ACTIVE` |

What it does **not** prove: that a browser client can hold a socket open (no client yet — Phase 7),
that a second server instance would push to a socket on the first (`ONL-15`), that a disconnected
player is treated as absent (`ONL-13`), or that private chat can be implemented without an audience
rule the engine does not have (`ONL-14`). That a restarted process notices a match nobody has read is
no longer in this list: the operator-hardening pass made the process read it itself (`ONL-16`).

### Phase 5 (intents and resume)

| Claim | Evidence |
|---|---|
| Every criterion is a test, against a real PostgreSQL and the real engine | CI run `51678872251`, job `Backend (Ktor + PostgreSQL)`: **135 cases, 0 failed, 0 skipped** in 11 report files — Phase 4's 123 plus `SnapshotCodecTest` 5 and `MatchIntentHttpTest` 6, with `DatabaseMigrationTest` now 6. All 11 CI jobs green on the first run of the branch |
| A snapshot round-trips the whole engine state, secrets included | `SnapshotCodecTest.a snapshot after play round-trips exactly, secrets included` — the fixture plays four seats to `INVESTIGATION` (12 questions, 12 answers, 4 packages, the Joker and the answer key), then asserts `decode(envelope(state)) == state` on the data class |
| The checksum survives `jsonb`'s key reordering | `SnapshotCodecTest.the checksum does not depend on key order` — the envelope's keys are reversed and both the checksum and the decode are unchanged |
| A tampered snapshot is refused, not restored | `SnapshotCodecTest.a tampered snapshot is refused` — flipping `jokerTarget` produces `snapshot checksum does not match its contents` |
| A foreign snapshot is refused by name | `SnapshotCodecTest.a snapshot from another schema, protocol or engine is refused by name` — three refusals naming schema, protocol and engine |
| A missing field is a refusal, not a default | `SnapshotCodecTest.a truncated snapshot fails on the missing field` — the envelope is re-checksummed so the *only* defect is the absent key |
| An intent is one engine call, and a refusal is the engine's sentence | `MatchIntentHttpTest.questions move the match to answering…` — four `SUBMIT_QUESTIONS` take the match to `ANSWERING`; a second submission for the same author is `409 MATCH_REJECTED` with the engine's "already" sentence |
| Every accepted intent is a new state version with its own snapshot | same test — versions 2..5 as the response says, `matches.state_version` = 5, five snapshot rows, `min(state_version)` = 1 (the start's) |
| A refused intent writes nothing | `MatchIntentHttpTest.an intent is refused by the engine, by its shape, and by a stale version` — five refusals, then `state_version` = 1 and one snapshot row |
| A stale `expectedVersion` is a conflict | same test — `409 MATCH_STALE_STATE` |
| A caller cannot act as another player | same test — an unknown field (`playerId`) is `400 INVALID_BODY`; the intent model has no actor field |
| Outsiders and anonymous callers cannot act | `MatchIntentHttpTest.a stranger cannot send an intent…` — `404 ROOM_NOT_FOUND`, `401 AUTH_REQUIRED`, and a player's `ADVANCE_TIMEOUTS` is `403 MATCH_FORBIDDEN` |
| A match survives a restart and keeps playing | `MatchIntentHttpTest.a match survives a restart with its state and can keep playing` — a second service graph, the phase and the host's papers come back from the snapshot, all four seats answer their restored assignments, the match reaches `INVESTIGATION` at version `5 + 4`, and the room is still `IN_PROGRESS` |
| A match with nothing to restore is ended, not faked | `MatchHttpTest.a match with nothing to restore from is ended, not faked` — snapshots deleted, then `409 MATCH_UNAVAILABLE`, `ABANDONED`/`server_restart_no_snapshot`, room `FINISHED` |
| An ended match takes no intents | `MatchIntentHttpTest.an ended match takes no intents` — `409 MATCH_NOT_ACTIVE`, no snapshot after the end |
| The metadata route describes the trail and never leaks the state | `MatchIntentHttpTest.the snapshot route describes the trail and never carries the state` — versions, build and count; `engineState`/`state` absent; members may read it, strangers may not |
| The schema enforces the trail | `DatabaseMigrationTest.the snapshot table refuses a duplicate version and a checksum that is not one` — duplicate PK, non-hex and short checksums, version zero, and `state_version` defaulting to 0 |

What it does **not** prove: that a round's clock survives an outage (the state is exact, the
deadline is absolute — see decision 11), that two devices see each other live (no socket until
Phase 6), or that snapshot retention is affordable (nothing deletes rows yet).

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
| A restart ends the match instead of pretending (Phase 4 behaviour) | `MatchHttpTest.a match with nothing to restore from is ended, not faked` — a second service graph over the same database answers `MATCH_UNAVAILABLE` and writes `ABANDONED`/`server_restart_no_snapshot` + `FINISHED`. Superseded by the Phase 5 restore below; the test now runs with the snapshots deleted, so it documents the branch that still exists |
| The capability flag is wired, not claimed | `MatchHttpTest.meta claims matches only when the surface is wired` |
| The schema enforces one running match and a coherent end | `DatabaseMigrationTest.the match schema allows one running match per room and refuses a self-contradicting row` |

What Phase 4 did not prove (Phase 5 answers the first two): that a match survives the process, that a
round can be played, that two devices see each other live (no socket until Phase 6), or that the
Joker's key stays secret under a real game's traffic (there is no traffic yet).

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

## What Phase 7 built

The client, finally: the web app signs in as a guest, opens or joins a room, readies up, starts a
case, and plays it over `/api/v1` and `/api/v1/ws` — the lobby, the question phase, the answering
phase, the investigation and the ending — on the screens that already existed for the LAN host and
the pass-the-phone table. `ONL-1` (#149) is the issue this phase closes.

The seams Phase 6 left were the whole job: `STATE` frames already carried exactly what a client
renders (`WireEncoding`'s projection), so the new transport parses them with the same defensive
parser the LAN host uses; `stateVersion` is the key a client dedupes on; and the `CLOSED` reasons
(`match_over`, `rate_limited`, `auth_required`) are the three reconnect decisions that had to be
wired to real behaviour rather than described.

### Decisions taken in Phase 7

1. **The online client is a third `HostLink`, not a second set of screens.** `OnlineTransport`
   implements the same interface as `HostApiTransport` (LAN) and `LocalPassAndPlayHost` (one
   device), so every game screen renders a `HostView` it did not have to learn to read. The
   alternative — online-only screens — would have put the question/answer/investigation layout in
   two places, and the second copy is where a rule would eventually be written.
2. **Identity is a guest session in memory, never in storage.** `POST /auth/guest` returns a
   15-minute access token and a 30-day refresh token; both live in the store's memory and die on
   reload. A refresh happens **once** per `401` — a second presentation of a refresh token is treated
   by the server as theft and revokes the family, so retrying is not free.
3. **The socket opens when the match starts, not when the room is opened.** Before a match there is
   no `STATE` to subscribe to, so the lobby polls `GET /rooms/{code}` once a second (the cadence the
   LAN host already uses) and `POST /start` is what turns the socket on.
4. **The door computes no rules.** The owner sees Start; whether a table may start is the engine's
   answer, refused with its own sentence and shown verbatim. The screen does not count seats and
   does not check for an even number, because that would be a second copy of `ValidationRules`.
5. **`meta` had to become true before a client could trust it.** Phase 6 left
   `features.realtime: false` and `protocolVersions: [1]`; both were unreachable until a client
   existed to read them. They now follow the wiring, and `LocalServerTest` asserts what a browser
   sees over TCP.
6. **A local run is a path, not a paragraph.** `scripts/run-local-server.sh` derives the JDBC values
   from the compose ones, sets the two development defaults that a first run always needs
   (`APP_ENV=development`, the Vite origin in `CORS_ALLOWED_ORIGINS`) and starts the server.
   [`RUN_LOCAL.md`](RUN_LOCAL.md) is the rest of it, including the four-seat table.

### Phase 7 (the client, and a machine that runs it)

| Claim | Evidence |
|---|---|
| The client reads the documented API contract, including its refusals | `apps/client/src/test/online-api.test.ts` (12) — `toServerIntent` against the `ONLINE_API.md` table; a 429 carrying `Retry-After`; an unreachable server as `UNREACHABLE` rather than a `TypeError`; a `401` that refreshes **once** and repeats the intent with the new token; a drop that re-`AUTH`s instead of assuming the handshake survived; `CLOSED match_over` that schedules no retry |
| The door signs in, opens or joins, readies, and starts — and says why when refused | `apps/client/src/test/online-lobby.test.tsx` (4) — the room code and seats the server listed are what render; the ready toggle PATCHes this seat only; Start opens the socket and hands the first projection to the session; a refusal shows the server's sentence and stays on the door |
| The locale corpus still holds in both languages | `apps/client/src/test/locales.test.ts` — identical key sets, identical placeholders, no Latin words in Persian beyond the declared allowlist (23 new keys, en + fa) |
| A real listener, a real CORS answer, a real WebSocket upgrade | `LocalServerTest` (Kotlin, 2) — Netty on a free port; the browser preflight for `POST /rooms` with an `Authorization` header; `meta` answering `realtime: true`, `protocolVersions: [2]`; four guests signing in, seating a room, starting a match, and receiving a `STATE` pushed by an HTTP intent over a negotiated socket |
| `meta` tells the truth about what is wired | `ServerHttpTest.meta names the API version and claims no capability it does not have` — protocol `2`, every flag false without surfaces — and `LocalServerTest` for the flags with them |
| CI | run [`51739020929`](https://github.com/Saeidoscar/Detective-Genius/actions/runs/51739020929) — **11/11 jobs green**. Backend: **149 cases in 14 report files** (147 in 13 before this phase — `LocalServerTest` +2, and `ServerHttpTest`'s meta assertion rewritten). Client: **311 passed, 1 skipped** (295 before — `online-api.test.ts` 33, `online-state.test.ts` 10, `online-lobby.test.tsx` 4, and the first version of each already counted), branch coverage 85.05% against an 84% floor, launch bundle back under its 150 KB budget by deferring the door |

What it does **not** prove: that a phone browser keeps a socket alive through a background tab (a
device run, `PAR-1`), that a second server instance pushes to a socket on the first (`ONL-15`), that
the web client resumes a match after a reload (no resume list yet — tokens are memory-only), or that
two people on two networks can find each other (hosting and TLS are Phase 9).
