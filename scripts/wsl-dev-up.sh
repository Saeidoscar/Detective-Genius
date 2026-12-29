#!/usr/bin/env bash
#
# Start the online backend under WSL2: database, server, proof that it answers, and the
# addresses a phone on the same Wi-Fi needs.
#
#   scripts/wsl-dev-up.sh              # database + server on 127.0.0.1:8080
#   scripts/wsl-dev-up.sh --lan        # the same, bound to 0.0.0.0 so a phone can reach it
#   scripts/wsl-dev-up.sh --port 9000  # a different port
#
# What it does, in the order the brief asks for (Checkpoint/goal: "check the runtime, check
# PostgreSQL, apply migrations, start bound to an intentional interface, print the health URL
# and the LAN address"):
#
#   1. checks docker, gradle and curl, and that `deploy/.env` exists;
#   2. brings PostgreSQL up from `deploy/compose.yaml` and waits for `(healthy)` — the database
#      stays on `127.0.0.1:5432`, which is why nothing here can expose it;
#   3. starts the server through `scripts/run-local-server.sh` (migrations run on start, because
#      that script sets DB_MIGRATE_ON_START=true), writing to `.wsl-dev/server.log`;
#   4. waits for `/health/ready` to answer 200 — not just for a process to exist;
#   5. prints the health URL, and with `--lan` the LAN IPv4 plus the exact Windows commands that
#      make it reachable, filled in with that address.
#
# It is idempotent: a second run with the server already up prints the addresses and exits 0.
# State lives in `.wsl-dev/` (git-ignored): `server.pid`, `server.log`.
#
# Never assume `localhost` on the phone is WSL. It is the phone. That is what step 5 is for.
#
# Exit codes: 0 up, 1 something did not come up, 2 a precondition is missing (nothing started).
#
# Optionally serve the built client from the same origin, which removes the CORS step entirely
# (this is what the Windows internet launcher does):
#   cd apps/client && npm ci && npm run build && cd ../..
#   DG_WEB_DIR="$PWD/apps/client/dist" scripts/wsl-dev-up.sh --lan

set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

state_dir="$root/.wsl-dev"
pid_file="$state_dir/server.pid"
log_file="$state_dir/server.log"

port="${APP_PORT:-8080}"
lan=0
wait_seconds="${WSL_UP_WAIT_SECONDS:-150}"

usage() {
    sed -n '3,12p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
    exit "${1:-0}"
}

while [ $# -gt 0 ]; do
    case "$1" in
        --lan) lan=1 ;;
        --port) port="${2:?--port needs a number}"; shift ;;
        --wait) wait_seconds="${2:?--wait needs seconds}"; shift ;;
        -h|--help) usage 0 ;;
        *) echo "wsl-dev-up: unknown option $1" >&2; usage 2 ;;
    esac
    shift
done

say() { printf '%s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
die() { printf 'wsl-dev-up: %s\n' "$*" >&2; exit "${2:-2}"; }

# ------------------------------------------------------------------ preconditions ---
step "1/5 preconditions"

for tool in docker gradle curl; do
    command -v "$tool" >/dev/null 2>&1 || die "$tool is not on PATH. Install it (Docker Desktop with WSL integration, Gradle 8.14, curl)." 2
done
say "  docker, gradle, curl: present"

[ -f "$root/deploy/.env" ] || die "deploy/.env is missing. Run: cp deploy/.env.example deploy/.env, then set POSTGRES_PASSWORD." 2
say "  deploy/.env: present"

# ------------------------------------------------------------------- the database ---
step "2/5 PostgreSQL"

if ! docker info >/dev/null 2>&1; then
    die "the Docker daemon is not reachable from this WSL distribution. Start Docker Desktop and enable its WSL integration." 2
fi

docker compose --env-file deploy/.env -f deploy/compose.yaml up -d postgres >/dev/null
say "  started (or already running) from deploy/compose.yaml"

healthy=0
for _ in $(seq 1 60); do
    status="$(docker compose --env-file deploy/.env -f deploy/compose.yaml ps --format '{{.Health}}' postgres 2>/dev/null | head -1)"
    if [ "$status" = "healthy" ]; then
        healthy=1
        break
    fi
    sleep 1
done
if [ "$healthy" -ne 1 ]; then
    docker compose --env-file deploy/.env -f deploy/compose.yaml ps postgres >&2 || true
    die "PostgreSQL did not report (healthy) within 60 s. See the line above; the container log is \`docker compose --env-file deploy/.env -f deploy/compose.yaml logs postgres\`." 1
fi
say "  (healthy) on 127.0.0.1:5432 — never published beyond loopback"

# --------------------------------------------------------------------- the server ---
step "3/5 the server"

mkdir -p "$state_dir"

if [ -f "$pid_file" ] && kill -0 "$(cat "$pid_file")" 2>/dev/null; then
    say "  already running (pid $(cat "$pid_file")); leaving it alone"
else
    if [ "$lan" -eq 1 ]; then
        export APP_HOST=0.0.0.0
    else
        export APP_HOST="${APP_HOST:-127.0.0.1}"
    fi
    export APP_PORT="$port"
    if [ "$lan" -eq 1 ]; then
        # A browser on another origin (a phone loading the dev server, or a second port) needs
        # its origin named. An empty list would be a silent CORS refusal that reads as "down".
        if [ -z "${CORS_ALLOWED_ORIGINS:-}" ]; then
            lan_ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
            export CORS_ALLOWED_ORIGINS="http://localhost:5173,http://127.0.0.1:5173,http://${lan_ip:-127.0.0.1}:$port"
        fi
    fi
    # `setsid` gives the server its own process group, so `wsl-dev-down.sh` can stop gradle and
    # the JVM it forks together instead of orphaning a listener on the port.
    setsid "$root/scripts/run-local-server.sh" >"$log_file" 2>&1 &
    echo $! >"$pid_file"
    say "  starting on ${APP_HOST}:${port} (pid $(cat "$pid_file")) — log: .wsl-dev/server.log"
fi

# ---------------------------------------------------------------- prove it answers ---
step "4/5 health"

ready=0
deadline=$((SECONDS + wait_seconds))
while [ "$SECONDS" -lt "$deadline" ]; do
    if curl -fsS --max-time 2 "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1; then
        ready=1
        break
    fi
    if [ -f "$pid_file" ] && ! kill -0 "$(cat "$pid_file")" 2>/dev/null; then
        break
    fi
    sleep 2
done

if [ "$ready" -ne 1 ]; then
    say "  /health/ready did not answer in ${wait_seconds}s. Last lines of .wsl-dev/server.log:"
    tail -n 25 "$log_file" 2>/dev/null | sed 's/^/    /' || true
    die "the server is not ready — fix the error above, then run this script again" 1
fi

"$root/scripts/wsl-health.sh" --port "$port" || die "health answered but not in the shape this repository expects — read the lines above" 1

# ------------------------------------------------------------------- the addresses ---
step "5/5 addresses"

say "  health      http://127.0.0.1:$port/health/ready"
say "  meta        http://127.0.0.1:$port/api/v1/meta"

if [ "$lan" -eq 1 ]; then
    lan_ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
    if [ -z "$lan_ip" ]; then
        say ""
        say "  could not work out this machine's LAN IPv4 (hostname -I gave nothing)."
        say "  Run 'ip addr' and use the 192.168.x.y / 10.x.y.z address of eth0."
    else
        say ""
        say "  LAN address (use this on the phone — never localhost):"
        say "    http://$lan_ip:$port"
        say ""
        say "  WSL2 NAT mode needs two Windows commands, or nothing will reach this port."
        say "  In an *Administrator* PowerShell:"
        say ""
        say "    netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=$port \\"
        say "      connectaddress=$lan_ip connectport=$port"
        say "    New-NetFirewallRule -DisplayName \"Detective Genius $port\" -Direction Inbound \\"
        say "      -Action Allow -Protocol TCP -LocalPort $port -Profile Private"
        say ""
        say "  In mirrored networking mode (Windows 11 22H2+, .wslconfig networkingMode=mirrored)"
        say "  neither command is needed — the port is already the Windows host's."
        say ""
        say "  Undo the proxy later with: netsh interface portproxy delete v4tov4 \\"
        say "      listenaddress=0.0.0.0 listenport=$port"
    fi
fi

say ""
say "  web client, either of these:"
say "    dev server (hot reload)   cd apps/client && npm run dev   # then open :5173"
say "    one origin, no CORS       npm run build in apps/client, restart with:"
say "                                DG_WEB_DIR=\$PWD/apps/client/dist scripts/wsl-dev-up.sh"
say "  stop everything:            scripts/wsl-dev-down.sh"
