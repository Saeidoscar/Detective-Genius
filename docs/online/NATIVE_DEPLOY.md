# The Docker-free deployment path (REL-01)

A second, supported way to run the same backend: the JVM on the host, PostgreSQL
and Caddy from the distribution, no container runtime, no image registry, and no
orchestrator. The Docker path in [`DEPLOY.md`](DEPLOY.md) remains the default and
is unchanged; this document exists because the release test in REL-01 has to be
reproducible on a machine where Docker is not available or not wanted — including
a laptop, a CI runner and a single small VM.

Two things this page is **not**: it is not a promise of a permanently free public
host (that is a provider question, answered in
[`REL01_PROVIDER_DECISION.md`](REL01_PROVIDER_DECISION.md)), and it is not a
change to the game. It moves the same artifact to a different supervisor.

> **Status.** Every step below is written against the code in this repository at
> commit `aadb705`, and the parts that can be checked without a host have been
> checked: the unit file passes `systemd-analyze verify`, the scripts are
> exercised by `scripts/rel01/selftest.sh` (46 checks, including deliberate
> failures), and the layout matches `AppConfig`, `Database.kt` and the routes as
> they actually are. **No step that needs a JVM, a PostgreSQL server or a
> container runtime has been executed** — this environment has none. §12 is the
> matrix that says so row by row. Do not read "documented" as "run".

---

## 1. What is different from the compose path

| Concern | Compose (default) | Native (this page) |
| --- | --- | --- |
| Process supervision | Docker restarts the container | `systemd`, unit in [`deploy/native/detective-genius.service`](../../deploy/native/detective-genius.service) |
| Artifact | image built from `backend/Dockerfile`, pinned by tag/digest | `installDist` tarball, pinned by git commit, checksummed |
| Release switch | `docker compose up -d` with a new image | `install-release.sh` moves a `current` symlink |
| Rollback | retag and `up -d` | `rollback.sh` moves the symlink back |
| Database | `postgres:17.2-alpine` container | distribution PostgreSQL 17, local socket/loopback only |
| TLS front end | `caddy:2.8-alpine` service | `caddy` package, `deploy/native/Caddyfile` |
| Where the app binds | `0.0.0.0:8080` inside the compose network | `0.0.0.0:8080`, closed at the firewall |
| Proxy trust | `TRUSTED_PROXIES=172.30.0.0/24` | `TRUSTED_PROXIES=127.0.0.1` |

The one durable difference is the last two rows: in compose the backend sits on a
private network and only Caddy can reach it, while natively the backend binds a
public interface and the **firewall** is what keeps it private. Losing that rule
is the single way to get this deployment wrong, which is why `doctor.sh` fails on
a loopback `APP_HOST` and why §5.5 is not optional.

## 2. Topology

```
players ──https/wss──▶ Caddy :443 (TLS, headers, SPA)
                            │  reverse_proxy 127.0.0.1:8080
                            ▼
                      server :8080  (JVM, APP_HOST=0.0.0.0, TRUSTED_PROXIES=127.0.0.1)
                            │  jdbc:postgresql://127.0.0.1:5432/detective_genius
                            ▼
                      PostgreSQL :5432 (listen_addresses=localhost, SCRAM)
```

| Port | Listener | Reachable from | Why |
| --- | --- | --- | --- |
| 80 | Caddy | the internet | ACME HTTP-01 challenge, redirect to https |
| 443 | Caddy | the internet | the game, and the WebSocket at `/api/v1/ws` |
| 8080 | `server` | loopback only, by firewall | the API. Caddy is the only client it should ever have |
| 5432 | PostgreSQL | loopback only | the database |

## 3. Host prerequisites

Audited against the backend's own requirements, not guessed:

| Requirement | Value | Where it comes from |
| --- | --- | --- |
| CPU / RAM | 2 vCPU, 2 GB minimum (4 GB comfortable) | JVM heap 512 MB + PostgreSQL shared buffers + page cache |
| Disk | 25 GB (40 GB comfortable) | two releases (~90 MB each) + database + dumps |
| OS | any systemd distribution with OpenJDK 21 (Debian 12, Ubuntu 24.04, Rocky 9) | `systemd-analyze verify` on the unit, `jvmToolchain(21)` |
| JDK | 21 | `backend/server/build.gradle.kts:24` — `jvmToolchain(21)` |
| Gradle | 8.14, on `PATH` | there is no wrapper jar in the repository, on purpose (`backend/README.md`) |
| PostgreSQL | 17 (`17.2` is what compose pins) | `deploy/prod/compose.yaml:23` |
| Caddy | 2.8 | `deploy/prod/compose.yaml:70` |
| Node | 20+ (22 recommended) | `scripts/rel01/smoke-test.mjs` needs global `fetch` and `WebSocket` |
| curl, openssl, git, tar | any current version | `install-release.sh`, `doctor.sh` |

Build and run may be two different machines. The build host needs JDK 21 + Gradle;
the run host needs only a JRE 21, `curl`, `tar` and `systemd`. That split is how a
laptop builds for a small VM without either downloading a container runtime.

## 4. Build the artifact

```bash
# on a host with JDK 21 and Gradle 8.14, from the repository root
scripts/rel01/build-dist.sh
# dist/rel01/server-<commit>.tar.gz
# dist/rel01/server-<commit>.tar.gz.sha256
```

What it does: runs `gradle -p backend :server:installDist` (the same task the
Dockerfile's runtime stage copies), drops the Windows launcher, writes
`manifest.txt` — commit, dirty flag, build time, Java and Gradle versions, the
migration head, and a `sha256sum` of every file — and archives the result.

Guarantees worth knowing:

- **Refuses a dirty worktree** unless `--allow-dirty`: an artifact has to name a
  commit that exists, or the host cannot answer "which build is this?" later.
- **Refuses without the pinned toolchain** and exits **2** (prerequisites), not 1:
  nothing was built, so nothing may look like a build failure to retry.
- The manifest is what `install-release.sh` names the release directory after, so
  `/opt/detective-genius/releases/<sha>` and `BUILD_VERSION` and
  `GET /api/v1/meta` all point at the same commit.
- `--with-tests` does not exist to make releases convenient; the suite is
  `verify-native.sh`'s job (§9), because `installDist` does not depend on it and a
  release build must never silently decide that a skipped database suite passed.

`dist/` is ignored by git. Transfer the tarball and its `.sha256` to the host.

## 5. Stand the host up (once)

All of §5 is one-time; §6 is what a deploy after that repeats.

### 5.1 User and directories

```bash
sudo useradd --system --no-create-home --home-dir /opt/detective-genius \
     --shell /usr/sbin/nologin detective
sudo install -d -o root -g root -m 0755 /opt/detective-genius /opt/detective-genius/releases
sudo install -d -o root -g detective -m 0750 /etc/detective-genius
sudo install -d -o root -g root -m 0755 /var/backups/detective-genius
```

### 5.2 PostgreSQL

```bash
sudo apt install postgresql-17
sudo -u postgres psql <<'SQL'
CREATE ROLE dg LOGIN;
CREATE DATABASE detective_genius OWNER dg;
SQL
# `\password` is a psql meta-command, so it needs an interactive session; it prompts
# and the value never reaches the shell history or a process list.
sudo -u postgres psql -d detective_genius
#   \password dg
```

`/etc/postgresql/17/main/postgresql.conf`:

```
listen_addresses = 'localhost'
password_encryption = 'scram-sha-256'
```

`/etc/postgresql/17/main/pg_hba.conf` — keep `local` for administration, add only
this line for the application:

```
host    detective_genius    dg    127.0.0.1/32    scram-sha-256
```

`sudo systemctl restart postgresql`. The server needs nothing else; migrations are
applied by the application (`DB_MIGRATE_ON_START=true`) on first boot, from
`backend/server/src/main/resources/db/migration` (head: **V10**).

### 5.3 Environment file

```bash
sudo cp deploy/native/server.env.example /etc/detective-genius/server.env
sudo chown root:detective /etc/detective-genius/server.env
sudo chmod 640 /etc/detective-genius/server.env
sudoedit /etc/detective-genius/server.env
```

Fill `PUBLIC_BASE_URL`, `BUILD_VERSION`, the three `DATABASE_*` values, and the
`JAVA_OPTS` heap if the host is not the 2 GB one. Five values are load-bearing and
`AppConfig` refuses to boot without them in production
(`backend/server/src/main/kotlin/com/detectivegenius/backend/AppConfig.kt`):

| Setting | Required value in production | Source of the rule |
| --- | --- | --- |
| `APP_HOST` | anything but `127.0.0.1` / `localhost` — use `0.0.0.0` | line 197: *"behind the proxy, bind 0.0.0.0"* |
| `PUBLIC_BASE_URL` | `https://…` | line 191 |
| `CORS_ALLOWED_ORIGINS` | empty, or every entry `https://…` | line 194 |
| `DB_MIGRATE_ON_START` | stated explicitly, `true` or `false` | line 177 |
| `DATABASE_URL` | `jdbc:postgresql://…` | line 136 |

`DB_POOL_MAX=4` with `JAVA_OPTS=-Xms128m -Xmx512m -XX:+ExitOnOutOfMemoryError` is
the pair sized for 2 GB: four connections and half a gigabyte of heap. Raising one
without the other only moves the bottleneck.

### 5.4 Unit and front end

```bash
sudo install -m 0644 deploy/native/detective-genius.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable detective-genius       # starts on the next boot, not yet

sudo apt install caddy
sudo install -m 0644 deploy/native/Caddyfile /etc/caddy/Caddyfile
# DOMAIN and ACME_EMAIL, via a drop-in so the file stays as shipped:
sudo install -d /etc/systemd/system/caddy.service.d
sudo tee /etc/systemd/system/caddy.service.d/override.conf >/dev/null <<'EOF'
[Service]
EnvironmentFile=/etc/detective-genius/caddy.env
EOF
sudo install -o root -g root -m 0640 /dev/null /etc/detective-genius/caddy.env
# DOMAIN=game.example  /  ACME_EMAIL=ops@example
sudo systemctl daemon-reload && sudo systemctl reload-or-restart caddy
```

Caddy obtains the certificate on the first request to the domain, so DNS must
already point at the host and ports 80/443 must be open before this step. The
WebSocket needs no extra configuration — `flush_interval -1` on
`path /api/v1/ws` is the whole of it, and it is the reason a pushed `STATE` frame
is not buffered into invisibility.

### 5.5 Firewall — the step that replaces the compose network

```bash
# ufw
sudo ufw allow 80/tcp && sudo ufw allow 443/tcp
sudo ufw deny 8080/tcp && sudo ufw deny 5432/tcp
sudo ufw enable
# firewalld
sudo firewall-cmd --permanent --add-service=http --add-service=https
sudo firewall-cmd --permanent --remove-port=8080/tcp --remove-port=5432/tcp
sudo firewall-cmd --reload
# cloud security group: the same three rules, inbound 22 from your address only
```

Verify from a machine that is not the host — a `curl` that fails is the pass:

```bash
curl -m 5 http://<host>:8080/health/live   # must time out
psql "host=<host> port=5432 dbname=detective_genius" -c 'select 1'   # must fail
```

## 6. Deploy a release, and verify it

```bash
# on the host, from a checkout of this repository (or after copying deploy/native/
# and the artifact over), artifact already transferred:
sudo deploy/native/install-release.sh dist/rel01/server-<commit>.tar.gz \
     --client-dist /srv/client-dist          # optional: the built web client (§7)

scripts/rel01/doctor.sh --env /etc/detective-genius/server.env --probe-db --probe-http
node scripts/rel01/smoke-test.mjs --base https://game.example
```

`install-release.sh` verifies the checksum, unpacks to
`/opt/detective-genius/releases/<commit>`, moves the `current` symlink atomically,
restarts the unit, and waits up to 60 s for `/health/live`. If that gate fails it
puts the previous release back and says so — a half-succeeded deploy is worse than
a refused one.

`doctor.sh` is the preflight, and its exit status is the point:

| Exit | Meaning |
| --- | --- |
| `0` | every check ran and passed |
| `1` | something failed |
| `2` | nothing failed, but something **could not be checked here** — not a pass |

`smoke-test.mjs` is the end-to-end proof, and it can fail: it checks liveness,
readiness, the meta document, guest bootstrap, bearer auth (401 without, own
account with), room create + join, the WebSocket upgrade with a real `AUTH` frame,
that a token in the query string does **not** authenticate, and that an
unauthenticated socket is closed `auth_required`. Pointed at the public URL it
tests the TLS certificate, the proxy, the upgrade and the process in one run.

The manual check the scripts cannot do: open the URL in two browsers, create a
4-seat room, join from both, and confirm a chat line and a state change arrive
without a refresh. A green smoke test and a dead table would mean the smoke test
is wrong, and it is better to find that with two people than with eight.

## 7. The web client

Same-origin as the API, so no CORS entry is needed:

```bash
cd apps/client
VITE_ONLINE_API=https://game.example npm ci && VITE_ONLINE_API=https://game.example npm run build
# then, on the host:
sudo rsync -a --delete dist/ /opt/detective-genius/client/
```

`install-release.sh --client-dist DIR` does the copy atomically if you prefer it
in the same step. The Caddyfile serves `/opt/detective-genius/client` with
`try_files {path} /index.html`, so a deep link or a reload renders the app.

## 8. Operations

| Task | Command |
| --- | --- |
| Logs | `journalctl -u detective-genius -f` (stdout only; no file to rotate) |
| Restart | `sudo systemctl restart detective-genius` |
| Is it up? | `curl -fsS http://127.0.0.1:8080/health/live` |
| Is it ready? | `curl -fsS http://127.0.0.1:8080/health/ready` — 503 names the check (`unreachable`, `migrations-pending:N`) |
| Which build? | `curl -fsS https://game.example/api/v1/meta` → `buildVersion`, and `readlink /opt/detective-genius/current` |
| Releases on disk | `sudo deploy/native/rollback.sh --list` |
| Roll back a build | `sudo deploy/native/rollback.sh [--to <sha>]` |

**Rollback is for a bad build, not for an undone migration.** Flyway only moves
forward and an older binary runs against a schema that is at least as new; the
dangerous direction — a new binary against an old schema — is what
`DB_MIGRATE_ON_START=false` plus a separate migration step would protect, and the
default here migrates on boot. Keep two releases on disk; delete older ones only
after the new one has served a real session.

Housekeeping: `AUDIT_RETENTION_DAYS=90` (default) prunes `audit_events`; the
housekeeping task runs inside the process. Nothing writes files, which is why the
unit can run with `ProtectSystem=strict` and an empty write path.

## 9. The test lane without a host

The point of REL-01: the same checks run on a laptop or a CI runner, with no
container runtime, and cost nothing.

```bash
scripts/rel01/doctor.sh --json                     # what this machine can and cannot answer
scripts/rel01/build-dist.sh                        # artifact, or exit 2 with the reason
scripts/rel01/verify-native.sh --env FILE          # the backend's JUnit suite, skips counted
node scripts/rel01/smoke-test.mjs --base URL       # protocol smoke, PASS/FAIL/NOT RUN
scripts/rel01/selftest.sh                          # proves the four above fail when they should
```

`verify-native.sh` exists because `backend/server/build.gradle.kts:74` says the
database suites are *skipped* when `DATABASE_*` is absent — "skipped rather than
passing vacuously". Gradle therefore exits 0 on a run that exercised none of the
database path. The wrapper reads the JUnit XML and exits **2** if anything was
skipped, so a partial run cannot be quoted as a pass. Point it at a scratch
database the suite may truncate.

`selftest.sh` is the part that keeps the rest honest: it runs the smoke test
against a stub that speaks the contract (must pass) and against a stub whose
readiness is 503, whose socket never answers and whose room join 500s (must
fail), and it checks that `doctor`, `build-dist` and `verify-native` exit 2 — not
0 — when their prerequisites are missing. A probe never seen to fail is a probe
that may always pass. The stub shares no code with the backend: this proves the
harness, not the server.

Two ways to run the server locally, both unchanged by this page:

```bash
# 1. the existing development loop (Docker for PostgreSQL, Gradle for the server)
scripts/run-local-server.sh

# 2. native, without a container: PostgreSQL from the distribution, then the same
#    binary the release ships (after build-dist.sh, or gradle :server:installDist)
APP_ENV=development \
DATABASE_URL=jdbc:postgresql://127.0.0.1:5432/detective_genius \
DATABASE_USER=dg DATABASE_PASSWORD=… \
  backend/server/build/install/server/bin/server
```

`APP_ENV=development` here is deliberate: the production rules in §5.3 (https
base URL, non-loopback bind) apply to a profile that is about to face the
internet, and a localhost-only run is not that. The flags themselves are not
optional in production — that is the whole point of the check at `AppConfig.kt:189`.

## 10. Backups and the restore you have actually run

The scripts already exist and are not modified by this path:

```bash
PGHOST=127.0.0.1 PGUSER=dg PGDATABASE=detective_genius PGPASSWORD=… \
  scripts/backup-db.sh /var/backups/detective-genius
# restore into an EMPTY database, verifying checksum, emptiness, one transaction,
# schema version and row counts:
PGHOST=127.0.0.1 PGUSER=dg PGDATABASE=detective_genius_restored PGPASSWORD=… \
  scripts/restore-db.sh /var/backups/detective-genius/dg-…Z.dump --expect-version 10
```

A backup nobody has restored is a hope. Do the drill once before the first real
table, and again before anything risky. `scripts/ci/restore-drill.sh` is the same
drill wired for CI.

## 11. Teardown, and proving the cost is zero

In this order, so nothing is left billing:

1. `sudo systemctl disable --now detective-genius caddy`
2. export one last backup, and copy it somewhere off the host
3. delete the provider instance (not merely stop it — a stopped instance still
   holds the disk it is billed for)
4. delete the reserved IP, the DNS record and any snapshot
5. confirm in the provider's billing page that the current month is 0 and no
   subscription is scheduled
6. revoke the API keys/tokens that were used to create it

Write the deletion confirmation down with the date. "It was free" is a claim;
"the billing page shows 0.00 and the resource list is empty" is evidence.

## 12. Verified, and not

Detected facts (read or measured in this repository, today):

| Claim | Evidence |
| --- | --- |
| Production refuses a loopback bind | `AppConfig.kt:197` — `APP_HOST must not be a loopback address in production` |
| Production requires https and an explicit migration policy | `AppConfig.kt:191`, `:177` |
| The backend talks JDBC + Hikari + Flyway, not Exposed | `Database.kt:3–9`; readiness probes `SELECT 1` then Flyway's history (`Database.kt:91–119`) |
| The socket is native WS at `/api/v1/ws`, authenticated by an `AUTH` frame | `docs/online/ONLINE_API.md` §WebSocket; no Socket.IO anywhere in `backend/` |
| The artifact path is `build/install/server/bin/server` | `application` plugin, `mainClass=MainKt`, `backend/server/build.gradle.kts:31` |
| Schema head is V10 | `backend/server/src/main/resources/db/migration/` |
| The unit is syntactically valid and carries the hardening claimed | `systemd-analyze verify` → no output (in `selftest.sh`) |
| The native Caddyfile proxies the socket path to `127.0.0.1:8080` | structural checks in `selftest.sh` |
| The harness fails when it should | `scripts/rel01/selftest.sh` → 46/46, including a stub that fails readiness, socket and join |
| The scripts exit 2 rather than 0 without prerequisites | same run: `build-dist`, `verify-native`, `doctor`, `smoke-test` against a closed port |

Not run — and therefore **not** evidence of anything (matrix for the release
record; every row starts NOT RUN and only a real run may change it):

| # | Check | Status |
| --- | --- | --- |
| T01 | Host provisioned to §3 (size, OS, user, directories) | NOT RUN |
| T02 | Toolchain installed and pinned (JDK 21, Gradle 8.14, Node 20+, PostgreSQL 17, Caddy 2.8) | NOT RUN |
| T03 | Repository checked out at the release commit on the host | NOT RUN |
| T04 | `build-dist.sh` produced an artifact on a JDK-capable host | NOT RUN |
| T05 | Artifact checksum and `manifest.txt` match the transfer | NOT RUN |
| T06 | Database and SCRAM role created; server listens on loopback only | NOT RUN |
| T07 | Migrations applied to V10 by `DB_MIGRATE_ON_START=true` | NOT RUN |
| T08 | Unit installed, enabled, and survives a reboot | NOT RUN |
| T09 | `doctor.sh --probe-db --probe-http` exits 0 on the host | NOT RUN |
| T10 | `/health/live` 200 and `/health/ready` 200 (`database: ok`) | NOT RUN |
| T11 | `smoke-test.mjs` passes against `http://127.0.0.1:8080` | NOT RUN |
| T12 | `smoke-test.mjs` passes against `https://<domain>` (TLS + proxy) | NOT RUN |
| T13 | WebSocket upgrade survives the proxy: `AUTHENTICATED`, `SUBSCRIBE`, pushed `STATE` | NOT RUN |
| T14 | Two browsers, 4 seats, chat and a state change without a refresh | NOT RUN |
| T15 | Backup taken, and restored into a scratch database with `--expect-version 10` | NOT RUN |
| T16 | 8080 and 5432 closed from outside | NOT RUN |
| T17 | 30-minute soak at peak table: RSS flat, no OOM restart, readiness stays 200 | NOT RUN |
| T18 | Teardown complete: services disabled, instance deleted, billing page at 0 | NOT RUN |

T11 is the row that matters most for REL-01: it is the Docker-free lane's own
deliverable, and it stays NOT RUN until it has been run against a real process —
the stub above proves the checker, not the server.

## 13. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Unit exits immediately, `ConfigException` in the journal | a production rule in §5.3 is unmet (loopback bind, http URL, missing `DB_MIGRATE_ON_START`) | the exception names every problem at once; fix the env file, `systemctl restart` |
| `/health/live` 200, `/health/ready` 503 `unreachable` | PostgreSQL down, or SCRAM rejected | `systemctl status postgresql`; `psql` by hand with the same role |
| `/health/ready` 503 `migrations-pending:N` | `DB_MIGRATE_ON_START=false` and the schema is behind | set it true for a deploy, or run the migrations deliberately |
| `smoke-test` fails at `health-live` with a connection error | wrong base URL, or the firewall is closing 443 | `curl -v` the URL; check Caddy's log |
| `smoke-test` passes locally, fails at `ws-upgrade` through the domain | a proxy that buffers, or a path rule that misses `/api/v1/ws` | `flush_interval -1`; the `@ws` matcher must come before `handle /api/v1/*` |
| `101` reaches the browser but no frame ever arrives | the client sent the token in the query string | tokens travel in the `AUTH` frame only (`ONLINE_API.md`) |
| `install-release.sh` exits 1 and restored the previous release | the new build failed its own health gate | `journalctl -u detective-genius -n 50`; the release directory is kept for inspection |
| `403`/`429` from the API for everyone at once | `TRUSTED_PROXIES` wrong, so every client shares Caddy's address | must be `127.0.0.1` on this path |
| Caddy will not issue a certificate | DNS not pointing at the host, or 80/443 closed | `dig +short <domain>`; open 80, then `systemctl reload caddy` |

## 14. Limits, stated rather than implied

- **One instance.** Presence, rate limits and rotation are in-process
  (`ONL-15`); this path does not change that, and a second copy behind the same
  domain would give two half-truths.
- **No high availability.** `Restart=on-failure` and a health gate are not a
  cluster; a host failure is downtime until someone acts.
- **No monitoring service.** Readiness is the truth, but something has to ask.
  A cron `curl` plus an alert is the minimum and is deliberately not built here.
- **No automatic DNS, certificate backup or off-host backup.** Those are the
  operator's, and §11 says why they matter at teardown time.
- **No provider.** This page says how to run on a host; whether a host can be had
  for no money is a separate decision with its own record — and today the answer
  is that none has been confirmed.
- **No change to the game.** No gameplay, economy, role, auth or database change
  is part of this path; the only code it touches is deployment tooling.
