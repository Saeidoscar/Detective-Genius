# Runbook — the backend in WSL2

**Status:** first written against Phase 2 and re-checked against `main@358b70c` (the internet
multiplayer milestone). It has been executed in CI (PostgreSQL service container + Gradle tests +
a production-configuration refusal check), but **not** end-to-end on a WSL2 machine by the agent
that wrote it, which is why every step below is a copy-paste command with an expected result rather
than a paragraph of advice.

**Fast path.** The sequence in this file is wrapped by four scripts, so you rarely type it:

```bash
scripts/wsl-dev-up.sh [--lan]   # database, server, health, LAN address
scripts/wsl-health.sh           # live / ready / meta, and which one is broken
scripts/wsl-test.sh [--backend] # the ladder: rules, client, gates, backend
scripts/wsl-dev-down.sh         # stop both; the data volume is kept
```

Read on when you want to know what those scripts do, when a step fails, or when you are debugging
the sequence itself. Commands below that differ from the scripts say so.

The plan's WSL2 section is the source of truth for the environment (`plan §3`); this file is the
sequence that works.

## 0. Where the checkout lives

Keep the working tree in the Linux filesystem. `/mnt/c/...` is dramatically slower for Gradle and
for file watching, and it loses POSIX permissions.

```bash
mkdir -p ~/projects && cd ~/projects
git clone https://github.com/Saeidoscar/Detective-Genius.git
cd Detective-Genius
```

## 1. Look before installing

```bash
uname -a
java -version || true
node --version || true
docker --version || true
docker compose version || true
git status --short && git branch --show-current && git rev-parse HEAD
```

What Phase 1 needs: **JDK 21** (the Gradle toolchain), **Docker** (PostgreSQL), and nothing else
for the backend. Node is only needed if you are also building the client.

## 2. Start PostgreSQL

```bash
cd deploy
cp .env.example .env
# edit .env: POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD (local values only)
docker compose --env-file .env up -d postgres
docker compose ps                     # postgres must be "healthy"
```

The port is published on `127.0.0.1:5432` only. If it is not healthy, read
`docker compose logs postgres`; do not "fix" it by publishing the port elsewhere.

## 3. Run the backend

```bash
export APP_ENV=development
export APP_HOST=127.0.0.1
export APP_PORT=8080
export DATABASE_URL="jdbc:postgresql://127.0.0.1:5432/detective_genius"
export DATABASE_USER="dg_dev"
export DATABASE_PASSWORD="<the value from .env>"
export DB_MIGRATE_ON_START=true

scripts/run-local-server.sh          # from the repository root; reads deploy/.env
# or, equivalently, by hand:
cd backend && gradle --no-daemon :server:run
```

Expected log lines: `flyway: N migration(s) applied, schema now 2`, then
`detective-genius backend listening on 127.0.0.1:8080 (env development, migrations on start: true,
database: configured, identity: guest sessions)`.

`identity: disabled` means no database was configured: the process still serves health and meta,
and `meta` reports `guestAccounts: false` instead of pretending.

## 4. Prove it answers

```bash
curl -fsS http://127.0.0.1:8080/health/live            # {"status":"alive"}
curl -fsS http://127.0.0.1:8080/health/ready           # {"status":"ready","checks":{"database":"ok"}}
curl -fsS http://127.0.0.1:8080/api/v1/meta            # guestAccounts, rooms, matches, realtime all true
#   features.matchHistory is still false on purpose: a flag is true only where a route exists
#   features.proxyHeaders is false unless TRUSTED_PROXIES names your proxy
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/nope   # 404
```

To play from a browser without a second dev server, let Ktor serve the built client — one
origin, so no CORS entry is needed (this is what the Windows internet launcher does):

```bash
cd apps/client && npm ci && npm run build && cd ../..
DG_WEB_DIR="$PWD/apps/client/dist" scripts/run-local-server.sh    # open http://127.0.0.1:8080
```

Stop PostgreSQL (`docker compose stop postgres`) and call readiness again: it must answer **503**
with `"database":"unreachable"` while liveness stays **200**. That contrast is the point of having
two endpoints.

## 4b. Walk the identity flow by hand

This is the Phase 2 acceptance path, as five commands. Paste them one at a time and read the
answers; the third one is the interesting one.

```bash
BASE=http://127.0.0.1:8080

# 1. Become a guest. Note accountId, accessToken, refreshToken.
GUEST=$(curl -sS -X POST "$BASE/api/v1/auth/guest" \
  -H 'content-type: application/json' -d '{"deviceLabel":"wsl2 curl","locale":"en"}')
echo "$GUEST" | python3 -m json.tool
ACCESS=$(echo "$GUEST" | python3 -c 'import json,sys;print(json.load(sys.stdin)["accessToken"])')
REFRESH=$(echo "$GUEST" | python3 -c 'import json,sys;print(json.load(sys.stdin)["refreshToken"])')

# 2. The token is identity: no account id anywhere in this request.
curl -sS "$BASE/api/v1/me" -H "authorization: Bearer $ACCESS" | python3 -m json.tool

# 3. Rotate. Keep the OLD refresh token for the next step.
NEW=$(curl -sS -X POST "$BASE/api/v1/auth/refresh" \
  -H 'content-type: application/json' -d "{\"refreshToken\":\"$REFRESH\"}")
echo "$NEW" | python3 -m json.tool

# 4. Replay the consumed token. Expect 401 SESSION_INVALID — and the *new* token is
#    dead too, because reuse revokes the family. That is the security property, not a bug.
curl -sS -i -X POST "$BASE/api/v1/auth/refresh" \
  -H 'content-type: application/json' -d "{\"refreshToken\":\"$REFRESH\"}" | head -1

# 5. Prove it: the pair from step 3 no longer refreshes.
NEWREFRESH=$(echo "$NEW" | python3 -c 'import json,sys;print(json.load(sys.stdin)["refreshToken"])')
curl -sS -i -X POST "$BASE/api/v1/auth/refresh" \
  -H 'content-type: application/json' -d "{\"refreshToken\":\"$NEWREFRESH\"}" | head -1
```

Then confirm the rules at the database, where they are facts rather than claims:

```bash
docker compose exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
  "SELECT revoked_reason, count(*) FROM auth_sessions GROUP BY 1 ORDER BY 1;"
docker compose exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
  "SELECT event_type, count(*) FROM audit_events GROUP BY 1 ORDER BY 1;"
```

Expected after the five steps: `rotated` 1, `reuse` 1; `account.guest_created` 1,
`session.refreshed` 1, `session.reuse_detected` 1 or 2 (every presentation of a dead token is
recorded). No column in `auth_sessions` contains anything starting with `dga_` or `dgr_`:

```bash
docker compose exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
  "SELECT count(*) FROM auth_sessions WHERE refresh_token_hash LIKE 'dgr_%' OR access_token_hash LIKE 'dga_%';"
```

Rate limits are visible too: the fourth guest within an hour answers **429** with `Retry-After`.

## 5. Run the tests

```bash
scripts/wsl-test.sh --backend      # rules, client, gates, then the backend on a scratch database
```

By hand, with the same caution — `TestDatabase` **truncates every mutable table**, so do not
point it at the database your local game is using:

```bash
export DATABASE_URL="jdbc:postgresql://127.0.0.1:5432/detective_genius_test"
export DATABASE_USER=dg_dev DATABASE_PASSWORD="<from .env>"
cd backend && gradle test --no-daemon
```

Without the three variables the database test is skipped and says so; with them it migrates a real
database and asserts the schema, constraints and the no-op re-run.

The rest of the repository's gates are unchanged and must stay green:

```bash
scripts/verify-suites.sh
node scripts/check-local-engine.mjs
node scripts/check-parity.mjs
bash scripts/check-secrets.sh
cd apps/client && npm ci && npm test && npm run typecheck && npm run build
```

## 6. Reaching it from a phone, and reaching it from the internet

There are two different things here, and they are not the same machine.

**A phone on your own network.** Point the phone at the laptop's LAN address
(`http://192.168.x.y:8080`) and add that origin to `CORS_ALLOWED_ORIGINS`. This is a development
convenience: plain HTTP, no certificate, and it works because you are on the same network. The LAN
game host on `8099` stays a separate, cleartext, home-network tool — never exposed.

**Anyone on the internet — for invited testers.** This now has a supported launcher:
`windows-server/start-local-server.bat` starts the backend in Docker, serves the built client from
the same origin and opens a Cloudflare tunnel, terminating TLS at the edge; the invitation carries a
six-character code in the URL fragment, never a session token. It checks local Ktor, remote
readiness, a per-copy marker and a WSS upgrade before it prints the link, and it keeps the database
on the loopback. Read [`PC_INTERNET.md`](PC_INTERNET.md) before using it, and keep it to invited
players: anyone with the link can obtain a guest account and see listed rooms.

A **permanent** address is still a deployment, not a tunnel to a laptop you close at night: TLS at
an edge, the backend behind it with `TRUSTED_PROXIES` set, PostgreSQL with no published port. The
procedure is [`DEPLOY.md`](DEPLOY.md).

Do not invent a third path by opening a port on your router. If you point a tunnel of your own at
this backend: port **8080 only**, never 5432, set `PUBLIC_BASE_URL` and `CORS_ALLOWED_ORIGINS` to
the tunnel's https origin (production refuses anything else), and set `TRUSTED_PROXIES` to the
tunnel's address — otherwise every visitor shares one rate-limit bucket.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Exit code 2, "refusing to start — the environment is not valid" | one or more of the listed variables is missing or malformed | read the list; it names every problem at once |
| Exit code 3, "migrations failed" | database unreachable, or a changed migration checksum | check `docker compose ps`; never edit an applied migration — add a new one |
| `/health/ready` says `migrations-pending:N` | the process started with `DB_MIGRATE_ON_START=false` | migrate deliberately, or restart with it true |
| `identity: disabled` in the startup line | no database configured | set `DATABASE_URL`; identity needs storage |
| `features.rooms` is `false` | the surface is not wired — usually no database configured | set `DATABASE_*`; a flag is true only where the route exists |
| A refresh answers 401 right after a successful one | the first token was already consumed | rotation is single-use by design; use the token from the latest response |
| 429 on guest creation | rate limit (10/hour by default) | wait, or raise `RATE_LIMIT_GUEST_PER_HOUR` locally |
| 429 under almost no load, right after putting a proxy in front | `TRUSTED_PROXIES` does not name the proxy, so every client shares the proxy's address as its bucket | set it to the proxy's address or subnet; `/api/v1/meta` reports `proxyHeaders: false` while this is true |
| `meta.features.proxyHeaders` is `true` but addresses still look identical | the allowlist matches the *wrong* peer: a subnet that does not contain the proxy | check the proxy's actual address on the network, not the one you expected |
