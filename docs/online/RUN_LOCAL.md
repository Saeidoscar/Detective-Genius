# Running the online server on your machine

This is the path from a clone to a browser playing a case against the real backend: a PostgreSQL in
Docker, the Ktor server from source, and the web client from Vite. It is what `LocalServerTest`
proves in CI — a real listener, a real CORS answer, a real WebSocket upgrade — with a database and a
client on top.

Everything here is loopback. Nothing binds a public interface, and no secret leaves your machine.

## What you need

| | Why | Check |
|---|---|---|
| JDK 21 | the backend's toolchain | `java -version` |
| Gradle 8.14 | `backend/` is its own build and tracks **no wrapper jar** | `gradle --version` |
| Docker + compose | the database | `docker compose version` |

On WSL2 the four steps below are wrapped: `scripts/wsl-dev-up.sh` (database, server,
health, LAN address), `scripts/wsl-dev-down.sh`, `scripts/wsl-health.sh` and
`scripts/wsl-test.sh`. They run the same commands this page lists, in this order — read on
if you want to know what they do.
| Node 20+ | the web client | `node --version` |

## 1. The database

```bash
cp deploy/.env.example deploy/.env
# edit deploy/.env: set POSTGRES_PASSWORD (and POSTGRES_DB / POSTGRES_USER if you like)

docker compose --env-file deploy/.env -f deploy/compose.yaml up -d postgres
docker compose --env-file deploy/.env -f deploy/compose.yaml ps      # wait for (healthy)
```

`deploy/.env` is untracked. It holds the database password and nothing else.

## 2. The server

```bash
scripts/run-local-server.sh
```

The script reads `deploy/.env`, derives `DATABASE_URL`/`DATABASE_USER`/`DATABASE_PASSWORD` from the
compose values, sets the two development defaults that matter — `APP_ENV=development` and
`CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173` — and runs
`gradle :server:run` from `backend/`. It prints the URLs it is listening on.

Migrations run on start (`DB_MIGRATE_ON_START=true`), so the first boot creates the schema.

```bash
curl -sS http://localhost:8080/health/ready
# {"status":"ready","checks":{"database":"ok"}}

curl -sS http://localhost:8080/api/v1/meta
# {"service":"detective-genius-backend","apiVersion":"v1","protocolVersions":[3],
#  "buildVersion":"dev","features":{"guestAccounts":true,"rooms":true,"matches":true,
#  "realtime":true,"matchHistory":false,"proxyHeaders":false}}
```

`features.realtime: true` means Phase 6's socket is wired, and `protocolVersions: [3]` says which
projection shape the server sends. A client that cannot render `3` should stop, not guess.

A guest session, by hand (the client does this for you):

```bash
curl -sS -X POST http://localhost:8080/api/v1/auth/guest \
  -H 'Content-Type: application/json' -d '{"deviceLabel":"laptop"}' | head -c 400
```

## 3. The client

```bash
cd apps/client
npm ci
npm run dev          # http://localhost:5173
```

Open `http://localhost:5173`, choose **Play online**, leave the address at `http://localhost:8080`,
and pick **Open a room**. The screen shows the room code.

To set the default address for a build instead of typing it:

```bash
VITE_ONLINE_API=http://localhost:8080 npm run dev
```

`VITE_*` values are public build data — an origin, never a token.

## 4. Four seats

The engine needs **four** seats, an **even** number, and every seat ready. The server says so itself
if you try earlier, and its refusal is the engine's sentence — the client shows it verbatim.

The cheapest way to fill a table on one machine: four browser profiles (or one normal window plus
three private windows), because each profile gets its own guest session. Each window opens the room
code from the first, presses **I am ready**, and the owner presses **Start the game**.

A socket is opened per seat at start. If you want to watch the server work, the log prints one line
per accepted intent and one per resolved round.

## 5. A phone on the same Wi-Fi (still loopback-class, still no TLS)

The defaults above bind `127.0.0.1`, which is right for one machine and useless for a phone. To let a
phone on your own network join, you are changing two things and accepting one:

```bash
# the server: listen on the LAN, and name the origin the phone will actually be on
APP_HOST=0.0.0.0 \
CORS_ALLOWED_ORIGINS="http://localhost:5173,http://<laptop-ip>:5173" \
scripts/run-local-server.sh

# the client, in a second terminal, served to the network
cd apps/client && npm run dev -- --host 0.0.0.0
```

The phone opens `http://<laptop-ip>:5173`, leaves the door's address at `http://<laptop-ip>:8080`, and
opens a room. The V2 test APK works too — it is the same client — and because the shell permits
cleartext (`SEC-03`) it can reach `http://<laptop-ip>:8080` where a browser tab could not.

What you are accepting: **no TLS**, so guest tokens cross your Wi-Fi in clear text, and your firewall
now has to allow 8080 and 5173 on that interface. What you are *not* doing: publishing anything. The
server still has no public port, `TRUSTED_PROXIES` is empty so each phone is its own rate-limit bucket
(the durable room-code guard included), and pulling the plug ends it. Turning this into something a
stranger can reach is a different document: [`DEPLOY.md`](DEPLOY.md).

If the phone cannot reach it, it is almost always the host firewall, then `CORS_ALLOWED_ORIGINS`
(the exact origin, including the port), then `APP_HOST` still being `127.0.0.1`.

## Troubleshooting

| What you see | What it is |
|---|---|
| `Could not reach that host` / `UNREACHABLE` in the client | the server is not running, or `APP_PORT` is not 8080 and the door still points at 8080 |
| The browser console reports a CORS failure on `POST /api/v1/auth/guest` | the page's origin is not in `CORS_ALLOWED_ORIGINS`. `npm run dev` is `http://localhost:5173`; a preview build on another port needs its own entry |
| `exit code 2` from the script | the environment is invalid and no retry fixes it — the server prints every problem, one per line |
| `exit code 3` | migrations failed; usually `DATABASE_URL` names a different database than compose created |
| `ROOM_NOT_FOUND` when joining | the code is wrong, the room expired (`ROOM_TTL_MINUTES`, default 120), or its owner left (a room cannot outlive its owner) |
| `409` on `POST /rooms` | three rooms owned, or five joined, per account |
| `RATE_LIMITED` | 10 guests/hour per client, 10 room creates/hour, 30 joins/minute, 120 intents/minute per room — all in-process, so restarting the server clears them. An intent refusal carries `Retry-After`. **Wrong room codes are the exception**: 20 misses in 10 minutes blocks the address for 5 (then 10, 20, 40, 60) minutes, and restarting does not clear it |

## What this does **not** do

- **One process.** The hub and the round clock are in memory, so a second replica would not push to
  a socket on the first (`ONL-15`), and rate limits would double (`ONL-5`).
- **A restart is repaired by the server, not by a player.** Housekeeping runs once at boot and then
  every 60 s: it restores running matches (so their round clocks tick again) and expires waiting
  rooms nobody is coming back to. The boot log says `housekeeping: every 60s`, and a pass that
  restored something says so. A round whose clock ran out during the downtime comes back with a
  two-minute grace rather than arriving already expired (`ONL-10`).
- **A deploy keeps the table, as long as nothing about the state changed shape.** An update that
  leaves the snapshot schema and protocol version alone resumes the running matches; one that changes
  either ends them with `snapshot_rejected` instead of restoring them under different rules.
- **Chat is table talk.** It reaches every seat of the match and is written to no table, no log and
  no audit row (`ONL-14` covers private audiences).
- **A reload keeps your seat, in this tab only.** The door writes one tab-scoped record — session and
  room code together — and offers the room back after a reload, re-joining the *same* account
  (`ONL-17`). It dies with the tab, expires after twelve hours, is rewritten whenever a refresh token
  rotates, and is deleted when you leave. Closing the tab is the same as signing out; nothing is
  written to `localStorage`.
- **A room is not publishable.** `visibility: PUBLIC` is refused, and the column no longer accepts it
  either: there is no lobby, so nothing lists a room (`ONL-3`). Share the code instead.
- **Your own audit trail is readable.** `GET /api/v1/me/audit` returns what this account did (and
  what was done to it), newest first; the operator's whole-trail reader is
  `scripts/audit-export.sh`, and `AUDIT_RETENTION_DAYS` (default 90, `0` = forever) says how long it
  is kept.
