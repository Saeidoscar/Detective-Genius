# `backend/` — the online service

Ktor on Netty, PostgreSQL through Exposed + Flyway, and **no game rules of its own**: every rule
lives in `packages/engine-core`, the same engine the browser and the APK run. The server validates
and applies commands, persists snapshots, and projects a different view for each recipient.

This module is the answer to the handoff brief's `server/README.md`. It is named `backend/`
because that is what the module is called; creating a second `server/` tree would have meant two
places to keep in step.

| | |
|---|---|
| Language / runtime | Kotlin, JVM 21 |
| HTTP | Ktor 2.3.11, Netty |
| Database | PostgreSQL 17, Exposed, Flyway (`V1..V10`) |
| Tests | 24 classes; the database-backed ones need a real PostgreSQL |
| Container | `backend/Dockerfile`, built by the "Deployment" CI job |

## Run it

```bash
# from the repository root
cp deploy/.env.example deploy/.env        # set POSTGRES_PASSWORD
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d postgres
scripts/run-local-server.sh               # migrations run on start; Ctrl-C stops the server
```

On Windows the same server is started by `windows-server/START_SERVER.bat`; in WSL2 the wrapper is
`scripts/wsl-dev-up.sh`, which also prints the address a phone needs. Long form:
[`docs/online/RUN_LOCAL.md`](../docs/online/RUN_LOCAL.md) and
[`docs/online/RUNBOOK_WSL2.md`](../docs/online/RUNBOOK_WSL2.md).

There is **no Gradle wrapper jar** in this repository on purpose (an unverified binary in git);
`gradle` 8.14 must be on `PATH`. `backend/` is its own build — run `gradle` from inside it, or use
a script above.

## What it answers

| Path | Meaning |
|---|---|
| `GET /health/live` | the process is up. Touches nothing. |
| `GET /health/ready` | 200 only when the schema is current and the database answers; 503 names which. |
| `GET /api/v1/meta` | protocol versions and feature flags. A flag is true only where the route exists. |
| `POST /api/v1/auth/guest`, `/auth/refresh`, `GET /api/v1/me`, `PATCH /me/profile`, `GET /me/audit` | identity: guest accounts, rotating single-use refresh tokens, own profile, own audit trail |
| `GET /api/v1/desk`, `POST /api/v1/desk/create|join|quick` | the waiting-table directory: opt-in listing, six-character code, 8–96-character password kept as a salted PBKDF2 verifier, 100-table cap, Quick Match serialised per account |
| `POST /api/v1/rooms`, `…/{code}/join|leave|close`, `…/members` | rooms, capacity, owner rules, bans |
| `POST /api/v1/rooms/{code}/match/start`, `…/match/intents`, `GET …/match`, `GET …/match/snapshot` | matches: start, validate and apply an intent, own projection, resume metadata |
| `GET /api/v1/ws` | one authenticated socket per seat; frames `AUTH`, `SUBSCRIBE`, `INTENT`, `CHAT`, `PING` in, `AUTHENTICATED`, `SUBSCRIBED`, `STATE`, `PONG`, `ERROR`, `CLOSED` out |

The exact envelopes are in [`docs/online/ONLINE_API.md`](../docs/online/ONLINE_API.md); the
architecture and the reasons are in
[`docs/online/ONLINE_ARCHITECTURE.md`](../docs/online/ONLINE_ARCHITECTURE.md).

Set `DG_WEB_DIR` to a built client (`apps/client/dist`) and the server serves it from the same
origin — one URL, no CORS step. The Windows internet launcher uses exactly this.

## Configuration

Environment only; there is no config file and no secret in the repository. The full list with
defaults and validation is [`docs/online/ONLINE_ARCHITECTURE.md`](../docs/online/ONLINE_ARCHITECTURE.md);
the ones that matter day to day:

| Variable | Default | Note |
|---|---|---|
| `APP_ENV` | `development` | `production` refuses to start without its secrets, and demands an https `PUBLIC_BASE_URL` |
| `APP_HOST` / `APP_PORT` | `0.0.0.0` / `8080` | `scripts/run-local-server.sh` narrows the host to `127.0.0.1`; `wsl-dev-up.sh --lan` widens it deliberately |
| `DATABASE_URL` / `_USER` / `_PASSWORD` | — | without them identity is disabled and the log says so; there is no in-memory pretend mode |
| `DB_MIGRATE_ON_START` | `true` | set false to migrate deliberately |
| `CORS_ALLOWED_ORIGINS` | empty | comma-separated; https required in production |
| `TRUSTED_PROXIES` | empty | without it, every visitor behind a proxy shares one rate-limit bucket |
| `DG_WEB_DIR` | unset | serve a built client from this server's origin |

`deploy/.env` is untracked and holds the database password. `deploy/.env.example` lists names
only, and `scripts/check-secrets.sh` plus gitleaks keep it that way.

## Migrations

`server/src/main/resources/db/migration/` — `V1..V10`, applied in order at start-up:

| Version | What it adds |
|---|---|
| V1–V2 | accounts, profiles, sessions, audit trail |
| V3–V5 | rooms and members, matches, match snapshots |
| V6–V7 | room bans, the audit index by age |
| V8 | drops `PUBLIC` visibility: `CODE` is the only visibility, because no route honoured a public room |
| V9 | the durable room-join throttle |
| V10 | profile title and signature style |

Never edit an applied migration — add a new one. The migration test (`DatabaseMigrationTest`)
asserts the resulting version and that a second run is a no-op.

## Tests

```bash
# the database-free half: rules, networking, LAN HTTP server, host HTTP API
scripts/verify-suites.sh --kotlin

# the backend itself — needs PostgreSQL, and truncates every mutable table
scripts/wsl-test.sh --backend        # scratch database, created for you
```

APIs the suites lean on: `AuthHttpTest`, `AuditHttpTest`, `RoomModerationTest`, `MatchHttpTest`,
`MatchIntentHttpTest`, `MatchSocketTest`, `RoomJoinThrottleTest`, `LocalServerTest` (a real
listener, a real CORS answer, a real upgrade), `DatabaseMigrationTest`.

## Container

`backend/Dockerfile` builds a runnable image; the "Deployment (image, proxy, restore drill)" CI job
builds it, proxies it and performs a restore drill. PostgreSQL is **not** in that image and never
publishes a port beyond loopback in development. What a real deployment still needs (TLS at the
edge, `TRUSTED_PROXIES`, no ad-hoc tunnel) is [`docs/online/DEPLOY.md`](../docs/online/DEPLOY.md).
