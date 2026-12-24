# Runbook — the backend in WSL2

**Status:** written against Phase 1. It has been executed in CI (PostgreSQL service container +
Gradle test + a production-configuration refusal check), but **not** end-to-end on a WSL2 machine
by the agent that wrote it, which is why every step below is a copy-paste command with an expected
result rather than a paragraph of advice.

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

cd backend && gradle run --no-daemon
```

Expected log lines: `flyway: N migration(s) applied, schema now 1`, then
`detective-genius backend listening on 127.0.0.1:8080 (env development, migrations on start: true,
database: configured)`.

## 4. Prove it answers

```bash
curl -fsS http://127.0.0.1:8080/health/live            # {"status":"alive"}
curl -fsS http://127.0.0.1:8080/health/ready           # {"status":"ready","checks":{"database":"ok"}}
curl -fsS http://127.0.0.1:8080/api/v1/meta            # features are all false in Phase 1
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/nope   # 404
```

Stop PostgreSQL (`docker compose stop postgres`) and call readiness again: it must answer **503**
with `"database":"unreachable"` while liveness stays **200**. That contrast is the point of having
two endpoints.

## 5. Run the tests

```bash
export DATABASE_URL="jdbc:postgresql://127.0.0.1:5432/detective_genius"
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

## 6. Reaching it from a phone (later phases)

Nothing in Phase 1 is reachable by a client: there are no rooms, no sessions, no socket. When
Phases 2–3 land, the plan's tunnel checklist applies (`plan §13.3`): an HTTPS tunnel to **8080
only**, PostgreSQL never exposed, CORS from the real origin, and a second device on mobile data.
The LAN host on `8099` stays a separate, cleartext, home-network tool — never the tunnel target.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Exit code 2, "refusing to start — the environment is not valid" | one or more of the listed variables is missing or malformed | read the list; it names every problem at once |
| Exit code 3, "migrations failed" | database unreachable, or a changed migration checksum | check `docker compose ps`; never edit an applied migration — add a new one |
| `/health/ready` says `migrations-pending:N` | the process started with `DB_MIGRATE_ON_START=false` | migrate deliberately, or restart with it true |
| `auth_sessions`/`rooms` missing | they do not exist yet | Phases 2–3; not a bug |
