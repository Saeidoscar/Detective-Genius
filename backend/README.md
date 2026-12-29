# `backend/` — the online server

Ktor + PostgreSQL, one process, authoritative. This is the module the WSL brief calls
`server/`; it is `backend/server` here and it has been running in CI since Phase 1.

**Full runbooks:** [`docs/online/RUN_LOCAL.md`](../docs/online/RUN_LOCAL.md) (a case on
your machine), [`docs/online/DEPLOY.md`](../docs/online/DEPLOY.md) (a server somebody
else can reach), [`docs/ONLINE_BACKEND_STATUS.md`](../docs/ONLINE_BACKEND_STATUS.md)
(what is implemented, what is tested, what is left).

## What is in here

```
server/src/main/kotlin/com/detectivegenius/backend/
  Main.kt          process entry; config → wiring; 64 KB socket frame cap
  Server.kt        Ktor install order, CORS, socket, graceful shutdown
  Routes.kt        /health/live, /health/ready, /api/v1/meta
  AppConfig.kt     every knob, validated; production refuses to start without secrets
  Database.kt      Hikari + Flyway (migrations on start, toggleable)
  Housekeeping.kt  restores running matches, expires rooms, retention
  auth/            guest accounts, refresh rotation, sessions, audit, rate limits
  room/            create/join/leave/close/ban, durable room-code throttle
  match/           intents, projections, snapshots, resume clock, upkeep
  realtime/        socket frames, per-recipient fan-out, round clock, budgets
server/src/main/resources/db/migration/   Flyway V1..V9
```

The game rules are **not** here: they are in `packages/engine-core` and this module only
drives them (`match/EngineMatch.kt`) and projects their state per recipient.

## Run it

```bash
# once
cp deploy/.env.example deploy/.env    # then set POSTGRES_PASSWORD
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d postgres

# from the repository root
scripts/run-local-server.sh                        # loopback, development defaults
scripts/wsl-dev-up.sh [--lan]                      # WSL: database + server + addresses
scripts/wsl-health.sh                              # live / ready / meta in one answer
```

`gradle` must be on PATH (8.14) — this repository tracks no wrapper jar — and the
toolchain is JDK 21.

## Test it

```bash
# from backend/ (its own Gradle build)
gradle --no-daemon test                 # 23 test classes; database tests skip without DATABASE_URL

# from the repository root, cheapest first
scripts/wsl-test.sh                     # rules + client + gates, no database
scripts/wsl-test.sh --backend           # adds the Ktor suite on a scratch database
```

The database-backed tests use `TestDatabase`, which **truncates every mutable table**.
`scripts/wsl-test.sh --backend` therefore points them at a scratch database
(`detective_genius_test`), never at the one a local game is using. If you run
`gradle test` by hand with `DATABASE_URL` set, know which database you named.

## Configuration

Every setting is an environment variable, validated at boot, named in
[`deploy/.env.example`](../deploy/.env.example). Nothing is committed: no password, no
token, no DSN. A production start (`APP_ENV=production`) refuses to run without
`DATABASE_*`, `AUTH_*` secrets and an https `PUBLIC_BASE_URL`.

Two settings bite locally:

- `APP_HOST` — `127.0.0.1` by default. `0.0.0.0` is a deliberate act, and
  `scripts/wsl-dev-up.sh --lan` says what it exposes.
- `CORS_ALLOWED_ORIGINS` — the exact origin of the client (including the port), or the
  browser refuses the first request and it looks like the server is down.

## Not here

- No TLS, no reverse proxy, no second replica. One process owns the hub and the round
  clock, so a second replica would push to nobody. `docs/online/DEPLOY.md`.
- No `GET /game-state`. Every match route resolves the caller's seat and returns that
  seat's projection.
