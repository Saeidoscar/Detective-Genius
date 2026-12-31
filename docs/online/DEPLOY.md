# Deploying the online service

This is the deployment story for the internet half of Detective Genius: one host, one compose file,
Caddy in front, PostgreSQL behind, and a backup you have actually restored. It is written for the
person running it, and it says what is **not** covered as clearly as what is.

The local machine — a laptop, WSL2, `scripts/run-local-server.sh` — is [`RUN_LOCAL.md`](RUN_LOCAL.md).
Nothing here is needed for that, and none of it makes a laptop server public.

If the host cannot or should not run Docker, [`NATIVE_DEPLOY.md`](NATIVE_DEPLOY.md) is the same
service supervised by `systemd` with PostgreSQL and Caddy from the distribution: one artifact pinned
by commit, one symlink to roll back, the same database, the same socket, the same backup scripts.
Which host to use, and whether one can be had for no money, is
[`REL01_PROVIDER_DECISION.md`](REL01_PROVIDER_DECISION.md) — it is a decision record, not a promise.

## 1. The shape

```
        internet
           │  80 / 443
           ▼
   ┌───────────────┐        compose network 172.30.0.0/24
   │  edge (Caddy) │──────► api (Ktor, :8080) ──────► db (PostgreSQL, :5432)
   └───────────────┘        no published port        no published port
     TLS, HSTS, SPA          TRUSTED_PROXIES=172.30.0.0/24
```

Three properties are the whole design, and each is enforced rather than described:

| Property | Where it is enforced |
|---|---|
| Only the proxy is reachable from outside | `deploy/prod/compose.yaml` publishes ports on `edge` only |
| The backend believes the proxy and nobody else | `TRUSTED_PROXIES=172.30.0.0/24`; a header from anywhere else is ignored (`ProxyTrust`) |
| The schema matches the code that is running | `DB_MIGRATE_ON_START` must be stated in production, and the process refuses to start without it |

The compose network's subnet is **pinned** (`172.30.0.0/24`). If it changed, the backend would stop
trusting the proxy and every client would share one rate-limit bucket — the exact failure `ONL-6`
describes, and one that looks like "the server randomly says 429". `meta.features.proxyHeaders`
tells you whether the trust list is in effect on the running instance.

## 2. What you need before the first deploy

- A **host** with Docker and the compose plugin, 2 GB of RAM and 10 GB of disk (PostgreSQL grows
  slowly; the dump files are the thing to watch).
- A **domain** whose `A`/`AAAA` record points at that host.
- Ports **80 and 443** reachable from the internet. Caddy needs 80 for the ACME challenge and for
  the HTTP→HTTPS redirect; without it, certificate issuance fails.
- An **email** for the certificate authority.

Nothing else. There is no build step on the server: the image is built elsewhere and pinned by tag.

## 3. Build and pin the image

```bash
# On a machine with the repository (or in CI, which does exactly this):
docker build -f backend/Dockerfile -t detective-genius-backend:$(git rev-parse --short HEAD) .
docker tag  detective-genius-backend:$(git rev-parse --short HEAD) \
            registry.example/detective-genius-backend:$(git rev-parse --short HEAD)
docker push registry.example/detective-genius-backend:$(git rev-parse --short HEAD)
```

Then `SERVER_IMAGE=registry.example/detective-genius-backend:<sha>` in the server's `.env`.

**Pin by tag, never `latest`.** A rollback is then "put the previous tag back and restart", which is
a one-line change instead of an archaeology exercise. The image is a two-stage build: the JDK, the
Gradle and the sources stay in the build stage, and the shipped layer is a JRE and `lib/*.jar` run
by an unprivileged user (`10001`).

The image carries a `HEALTHCHECK` on `/health/live`. Liveness only, on purpose: `/health/ready`
answers `503` while migrations run, which is a reason for the *proxy* to keep traffic away, not a
reason for Docker to restart the container.

## 4. First deploy

```bash
git clone <this repository> /srv/detective-genius && cd /srv/detective-genius
cd deploy/prod
cp ../.env.example .env
$EDITOR .env          # DOMAIN, ACME_EMAIL, POSTGRES_*, SERVER_IMAGE, BUILD_VERSION
chmod 600 .env

# The web client, built with the deployment's own API origin baked in (public data only):
cd ../../apps/client
VITE_ONLINE_API=https://$DOMAIN npm ci && VITE_ONLINE_API=https://$DOMAIN npm run build
mkdir -p /srv/detective-genius/deploy/prod/client-dist
cp -r dist/* /srv/detective-genius/deploy/prod/client-dist/

cd /srv/detective-genius/deploy/prod
docker compose -f compose.yaml up -d
docker compose -f compose.yaml ps        # everything healthy, eventually
```

Certificates are obtained on the first request to the domain; the first `https://` call may take a
few seconds. Watch it happen:

```bash
docker compose -f compose.yaml logs -f edge
```

### Verify the deployment

```bash
curl -fsS https://$DOMAIN/health/ready                 # {"status":"ready",...}
curl -fsS https://$DOMAIN/api/v1/meta | jq '.features' # every flag true, proxyHeaders true
curl -sSI https://$DOMAIN | grep -i strict-transport    # HSTS is set by Caddy, not the app
curl -sS -o /dev/null -w '%{http_code}\n' http://$DOMAIN/   # 308 — plain HTTP redirects
```

And the one thing a browser is needed for: open `https://$DOMAIN`, create a room, join it from a
second device, start the case. A socket that does not upgrade shows up here and nowhere else.

## 5. Backups, and the restore you have actually run

Two scripts, no sidecar container:

```bash
# Dump (custom format + SHA-256 next to it), from any host that can reach the database:
PGHOST=db PGUSER=dg PGPASSWORD=… PGDATABASE=detective_genius \
  scripts/backup-db.sh /var/backups/detective-genius

# Restore into an EMPTY database, verifying the checksum and the schema version:
PGHOST=db PGUSER=dg PGPASSWORD=… PGDATABASE=detective_genius_restored \
  scripts/restore-db.sh /var/backups/detective-genius/dg-20261225T101500Z.dump --expect-version 10
```

On the deployment host, the tools live in the PostgreSQL image, which is also the only `pg_dump`
whose version is guaranteed to match the server:

```bash
docker compose -f compose.yaml exec -T db sh -c \
  'PGPASSWORD=$POSTGRES_PASSWORD pg_dump -U $POSTGRES_USER -Fc -f /tmp/dg.dump $POSTGRES_DB' \
  && docker compose -f compose.yaml cp db:/tmp/dg.dump ./backups/
```

The scripts do the same thing with a checksum and a verification step; either way the rule is:

- **A dump you have never restored is not a backup.** `scripts/ci/restore-drill.sh` is that test,
  and CI runs it on every push: it dumps a real database, restores it into an empty one, and
  compares the schema version, the table list and every table's row count.
- **Copy the dump off the host.** A backup on the same disk as the database survives exactly the
  failures you did not have in mind. `scp`, object storage, or a second machine.
- **Schedule it.** One line of cron is enough to start:
  `17 3 * * * /srv/detective-genius/scripts/backup-db.sh /var/backups/detective-genius`
- **Keep a window.** Thirty daily dumps is a policy; "whenever I remember" is not. Prune with
  `find /var/backups/detective-genius -name 'dg-*.dump*' -mtime +30 -delete`.

### Restore drill on the live host (quarterly, or before anything risky)

```bash
docker compose -f compose.yaml exec -T db sh -c \
  'createdb -U $POSTGRES_USER detective_genius_restored'
# then restore the newest dump into it and compare row counts with the live database
```

The drill does not touch the running database: it restores into a second one, compares, and drops
it. Practising a restore on the server that needs it is the only way to find out that the dump was
being written to a full disk.

## 6. Rollback

Application rollback is a tag change:

```bash
cd deploy/prod
sed -i 's|^SERVER_IMAGE=.*|SERVER_IMAGE=registry.example/detective-genius-backend:<previous-sha>|' .env
docker compose -f compose.yaml up -d api
```

**Migrations do not roll back**, and that is deliberate: a down-migration is a data-destroying
program written in a hurry. Two rules follow:

1. A schema change must be **forward-compatible with the previous image** for one deploy (add a
   column with a default, never rename in place). If it cannot be, the deploy is a maintenance
   window, not a rollback candidate.
2. `DB_MIGRATE_ON_START=false` makes the deploy purely application-level: run migrations as their
   own step (`docker compose run --rm api …` or a one-off `gradle flywayMigrate`), then roll the
   container. That is the shape to use when the migration is large.

A deploy does not end the matches that are running: a snapshot written by the previous build is
restored as long as the snapshot schema and protocol version match, and the log says which build wrote
it (`match … resumed a snapshot written by engine <build> into <build>`). A release that changes the
shape of the engine state — or the rules — bumps those two numbers, and then the in-flight matches are
ended with `snapshot_rejected: …` rather than restored under rules they were not played with. Update
between games if you can; if you cannot, the table you interrupt is the only thing lost.

## 7. Operating it

| Task | How |
|---|---|
| Is it healthy? | `curl -fsS https://$DOMAIN/health/ready`; `docker compose ps` |
| Is the proxy list in effect? | `meta.features.proxyHeaders` must be `true` |
| What is it doing? | `docker compose logs -f api` — JSON-structured request lines with a `requestId`; errors echo the id back to the client |
| What version is running? | `meta.buildVersion` (the commit the image was built from) |
| Certificate renewal | Caddy's job; `docker compose logs edge \| grep -i certificate` |
| Restart one service | `docker compose restart api` (the socket closes; clients reconnect) |
| Is housekeeping running? | the boot log says `housekeeping: every 60s … audit retention 90d`; a restart during a match logs `housekeeping restored N running match(es)` |
| Who did what? | `PGHOST=db PGUSER=… PGDATABASE=… scripts/audit-export.sh --account <uuid> --since 2026-12-01` (or `--json` for one object per line). A player's own trail is `GET /api/v1/me/audit` |
| How long is that kept? | `AUDIT_RETENTION_DAYS` (default 90; `0` keeps everything, and the boot log says so). The sweep runs in housekeeping, against the `created_at` index migration 7 adds |

Shutdown is graceful: SIGTERM stops the listener, ends in-flight requests (5 s grace), closes the
database pool, and logs `shutting down`. A container that needs to be killed after the timeout is a
bug worth reporting, and CI asserts the hook runs.

## 8. What this deployment is not

Stated plainly, because a runbook that oversells itself is worse than none:

- **One instance.** The realtime hub, the rate limiter and the loaded-engine cache are in-process,
  so a second replica would split rooms across processes: a socket on replica A never hears about a
  match on replica B (`ONL-15`), and every rate limit doubles (`ONL-5`). Horizontal scaling needs a
  shared hub and a shared limiter, not a second container.
- **No metrics or tracing.** Health endpoints and structured logs only. Nothing here scrapes
  Prometheus or ships logs off the host; that is deployment work this repository has not done.
- **No automated failover.** One database, one volume. A host failure is a restore from backup, and
  the size of that loss is the backup interval.
- **No WAF, no DDoS protection, no global CDN.** Caddy terminates TLS and enforces body limits
  (`MAX_REQUEST_BYTES`); volumetric attacks are the hosting provider's problem.
- **Secrets are files.** `deploy/prod/.env`, mode 600, on one host. That is a real limit: rotating a
  secret is an edit and a restart, and anyone with root on the host has everything. A secret manager
  is a later decision, not something this file pretends to have.
- **The image is not published anywhere.** CI builds and smoke-tests it; pushing to a registry and
  signing it is the remaining step (§3 shows the commands it would run).
