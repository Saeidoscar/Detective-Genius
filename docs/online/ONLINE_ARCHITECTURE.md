# Online architecture

**Status:** Phase 1 implemented and CI-verified (`backend` job). Phases 2–10 are not built; every
capability below is marked with what actually exists. The plan of record is
`DETECTIVE_GENIUS_ONLINE_MULTIPLAYER_WSL2_MASTER_PLAN.md`; the reconnaissance is
[`BASELINE_AUDIT.md`](BASELINE_AUDIT.md).

## What exists after Phase 1

```
backend/server/                     Gradle module `:backend` (the only backend module so far)
  src/main/kotlin/com/detectivegenius/backend/
    Main.kt                         process entry: validate config → migrate → serve → graceful stop
    AppConfig.kt                    environment → validated AppConfig, all problems reported at once
    Database.kt                     Hikari pool, Flyway migrations, readiness probe
    Server.kt                       Ktor module: plugins, request cap, CORS, call ids, status pages
    Routes.kt                       /health/live, /health/ready, /api/v1/meta
    Errors.kt                       the one error envelope + the readiness probe contract
  src/main/resources/
    logback.xml                     one line per event, request id beside the message
    db/migration/V1__accounts_and_profiles.sql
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
| Accounts, guest sessions, tokens, rooms, matches, WebSocket, recovery, client online mode | ❌ not built (Phases 2–8) |
| Dockerfile / Compose service for the backend | ❌ deliberately absent — added when the image builds and its health check passes (plan §12) |

`/api/v1/meta` answers with `features` all `false` on purpose. A client must be able to tell
"unimplemented" from "broken", and the plan forbids claiming a system that does not exist.

## Decisions taken in Phase 1

1. **The backend is a Gradle module of this repository** (`:backend`, directory `backend/server`,
   added to `settings.gradle.kts`). Gradle already builds the shell and the engine targets, and it
   is the only build in the tree that resolves Ktor; adding a second build system is forbidden by
   the plan (§2.3). The Kotlin/JVM plugin comes from the version catalog, like `networking/`.
2. **Ktor 2.3.11** — the version the catalog has pinned since the Android shell work, not a new
   pin invented for this phase. Netty engine; no WebSocket plugin is wired yet (Phase 6).
3. **Flyway for migrations, HikariCP for pooling, plain JDBC behind them.** One data layer, SQL
   files under `db/migration`, checksums validated on every start, `cleanDisabled`. Nothing mutates
   the schema by inference (plan §8.1).
4. **Java 21 toolchain**, the JDK the Android shell job already uses in CI.
5. **The LAN host is not reused as a server.** `networking/` stays as it is: it binds cleartext on
   `0.0.0.0:8099` for a home network and must never be the internet entry point (plan §13.2). Phase
   4 is where the backend consumes `DetectiveHostServer` as a library and the rules stay in
   `packages/engine-core`.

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
| `BUILD_VERSION` | `dev` | Echoed by `/api/v1/meta` |

Exit codes are part of the supervisor contract: **2** = invalid environment (no retry helps),
**3** = migrations failed, anything else = crash.

## The API surface as it stands

| Method | Path | Answer |
|---|---|---|
| GET | `/health/live` | `200 {"status":"alive"}` — never touches the database |
| GET | `/health/ready` | `200` ready / `503` not ready, with `checks.database` ∈ `ok`, `unreachable`, `migrations-pending:N`, `migrations-failed:N`, `migration-state-unreadable`, `no-database-configured`, `probe-failed` |
| GET | `/api/v1/meta` | service, `apiVersion: v1`, `protocolVersions: [1]`, `buildVersion`, `features` (all false) |
| any | anything else | `404` + `{"error":{"code":"NOT_FOUND",…}}` |

Errors never carry a stack trace, SQL, DSN or environment dump. An unexpected failure answers with
a request id that also appears in the log line (`plan §11.1`).

The LAN host's `/api/v2/*` keeps its meaning; the internet API is `/api/v1/` so no client has to
guess which contract it is talking to (`plan §4.3`).

## What Phase 2 adds

Guest identity and sessions: `accounts` and `player_profiles` already exist as schema; Phase 2 adds
`auth_sessions`, the rotation/reuse-detection rules, rate limits on the identity routes, and the
integration tests the plan lists in §14.2. It does not touch rooms, matches or the engine.
