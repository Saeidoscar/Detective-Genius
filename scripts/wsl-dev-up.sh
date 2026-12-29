#!/usr/bin/env bash
#
# Bring the online backend up on WSL2 Ubuntu: database first, then the server, then
# the two addresses you actually need — the health URL and the LAN address a phone
# uses.
#
#   scripts/wsl-dev-up.sh                 # loopback only (this machine)
#   scripts/wsl-dev-up.sh --lan           # bind 0.0.0.0 so a phone on the Wi-Fi can join
#   scripts/wsl-dev-up.sh --no-db         # database you already started yourself
#   scripts/wsl-dev-up.sh --lan --port 8081
#
# What it does, in order, and refuses to skip:
#   1. tool check      java 21+, gradle, docker compose (unless --no-db)
#   2. deploy/.env     exists and carries a password — it never invents one
#   3. database        docker compose up -d postgres, then wait for pg_isready
#   4. server          scripts/run-local-server.sh in its own session, log to .wsl-dev/
#   5. health          wait for /health/ready, then print the addresses
#
# The database is never published beyond 127.0.0.1 (deploy/compose.yaml). Binding the
# *server* to 0.0.0.0 is a deliberate, local-only act; §5 of docs/ONLINE_BACKEND_STATUS.md
# says what you accept by doing it. Ctrl-C is not how you stop this — `wsl-dev-down.sh`
# is, because processes started here keep running after this script exits.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

run_dir="$root/.wsl-dev"
log_file="$run_dir/server.log"
pid_file="$run_dir/server.pid"
compose=(docker compose --env-file deploy/.env -f deploy/compose.yaml)

lan=0
with_db=1
port=""

usage() {
    sed -n '2,20p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
    exit "${1:-0}"
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --lan) lan=1 ;;
        --no-db) with_db=0 ;;
        --port)
            shift
            [ "$#" -gt 0 ] || { echo "--port needs a number" >&2; exit 2; }
            port="$1"
            ;;
        -h|--help) usage 0 ;;
        *) echo "unknown option: $1" >&2; usage 2 ;;
    esac
    shift
done

say() { printf '%s\n' "$*"; }
fail() { printf 'error: %s\n' "$*" >&2; exit 2; }

# ------------------------------------------------------------------ 0. already up
if [ -f "$pid_file" ] && kill -0 "$(cat "$pid_file")" 2>/dev/null; then
    say "The backend is already running (pid $(cat "$pid_file"))."
    say "  log     $log_file"
    say "  stop    scripts/wsl-dev-down.sh"
    if [ -f "$run_dir/addresses" ]; then
        say ""
        cat "$run_dir/addresses"
    fi
    exit 0
fi

# --------------------------------------------------------------- 1. tool check
# A JDK that is installed but not on PATH is a common WSL state (SDKMAN, jdk4py, a
# tarball under /opt), so JAVA_HOME is honoured the same way build-local-engine.sh
# honours it.
if ! command -v java >/dev/null 2>&1 && [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ]; then
    export PATH="$JAVA_HOME/bin:$PATH"
fi

missing=()
command -v java >/dev/null 2>&1 || missing+=("java (JDK 21: sudo apt install openjdk-21-jdk)")
command -v gradle >/dev/null 2>&1 || missing+=("gradle (8.14; this repo tracks no wrapper jar)")
if [ "$with_db" = 1 ]; then
    command -v docker >/dev/null 2>&1 || missing+=("docker (with the compose plugin)")
fi
if [ "${#missing[@]}" -gt 0 ]; then
    say "Missing tools:"
    printf '  - %s\n' "${missing[@]}" >&2
    exit 2
fi

if command -v java >/dev/null 2>&1; then
    java_major="$(java -version 2>&1 | sed -n 's/.*version "\([0-9][0-9]*\).*/\1/p' | head -1)"
    if [ -n "$java_major" ] && [ "$java_major" -lt 21 ]; then
        fail "Java $java_major found; the backend's toolchain is 21. Install openjdk-21-jdk and put it first on PATH."
    fi
fi

# ------------------------------------------------------------------ 2. deploy/.env
if [ ! -f deploy/.env ]; then
    cat >&2 <<'EOF'
error: deploy/.env is missing, and this script will not invent a password.

  cp deploy/.env.example deploy/.env
  # then set POSTGRES_PASSWORD (and DATABASE_* only if PostgreSQL runs elsewhere)

deploy/.env is untracked and holds the database password and nothing else.
EOF
    exit 2
fi

# Read it the same way run-local-server.sh does: exported values win.
set -a
# shellcheck disable=SC1091
. deploy/.env
set +a

if [ -z "${POSTGRES_PASSWORD:-}" ] && [ -z "${DATABASE_PASSWORD:-}" ]; then
    fail "deploy/.env sets neither POSTGRES_PASSWORD nor DATABASE_PASSWORD."
fi

postgres_user="${POSTGRES_USER:-dg_dev}"
postgres_db="${POSTGRES_DB:-detective_genius}"
app_port="${port:-${APP_PORT:-8080}}"

# -------------------------------------------------------------------- 3. database
if [ "$with_db" = 1 ]; then
    say "==> PostgreSQL (docker compose, loopback only)"
    "${compose[@]}" up -d postgres

    say "    waiting for pg_isready"
    deadline=$((SECONDS + 90))
    until "${compose[@]}" exec -T postgres \
            pg_isready -U "$postgres_user" -d "$postgres_db" >/dev/null 2>&1; do
        if [ "$SECONDS" -ge "$deadline" ]; then
            say "    the database did not become ready in 90s; its log is the next thing to read:"
            say "      ${compose[*]} logs --tail 50 postgres"
            exit 3
        fi
        sleep 2
    done
    say "    ready"
else
    say "==> database: skipped (--no-db)"
fi

# ---------------------------------------------------------------------- 4. server
mkdir -p "$run_dir"
: > "$log_file"

if [ "$lan" = 1 ]; then
    export APP_HOST="0.0.0.0"
    # The dev client's origin, named for the address the phone will use.
    lan_ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
    if [ -n "$lan_ip" ]; then
        export CORS_ALLOWED_ORIGINS="${CORS_ALLOWED_ORIGINS:-http://localhost:5173,http://127.0.0.1:5173,http://$lan_ip:5173}"
    fi
fi
export APP_PORT="$app_port"

say "==> backend (gradle :server:run, log: $log_file)"
# A new session, so `wsl-dev-down.sh` can stop gradle *and* the JVM it forks with one signal.
if command -v setsid >/dev/null 2>&1; then
    setsid nohup scripts/run-local-server.sh >>"$log_file" 2>&1 &
else
    nohup scripts/run-local-server.sh >>"$log_file" 2>&1 &
fi
server_pid=$!
echo "$server_pid" > "$pid_file"

say "    pid $server_pid; first run compiles, so this can take a minute"
deadline=$((SECONDS + 300))
until curl -fsS "http://127.0.0.1:$app_port/health/ready" >/dev/null 2>&1; do
    if ! kill -0 "$server_pid" 2>/dev/null; then
        say ""
        say "The server exited. Last 30 lines of $log_file:"
        tail -30 "$log_file" >&2 || true
        rm -f "$pid_file"
        exit 1
    fi
    if [ "$SECONDS" -ge "$deadline" ]; then
        say ""
        say "Not ready after 300s. Tail $log_file; exit code 3 there means migrations."
        exit 1
    fi
    sleep 3
done
say "    ready"

# ------------------------------------------------------------------- 5. addresses
lan_ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
{
    say "health (this machine)   http://127.0.0.1:$app_port/health/ready"
    say "meta   (this machine)   http://127.0.0.1:$app_port/api/v1/meta"
    if [ "$lan" = 1 ] && [ -n "$lan_ip" ]; then
        say ""
        say "bound to 0.0.0.0 — this machine answers on:"
        say "  http://$lan_ip:$app_port"
        say ""
        say "A phone is not on this machine. Either:"
        say "  WSL2 mirrored networking (Windows 11 22H2+): works as-is; nothing to forward."
        say "  NAT mode: forward the port from Windows, then use the *Windows* LAN IPv4:"
        say "    netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=$app_port \\"
        say "      connectaddress=$lan_ip connectport=$app_port"
        say "    netsh advfirewall firewall add rule name=\"DG backend $app_port\" dir=in action=allow protocol=TCP localport=$app_port"
        say "  Then open the Windows address from the phone. UDP discovery beacons do not cross"
        say "  a port proxy: that only affects the *offline* LAN game, which keeps working on a"
        say "  plain hotspot."
    fi
    say ""
    say "web client, either of these:"
    say "  dev server (hot reload)   cd apps/client && npm run dev   # then open :5173"
    say "  one origin, no CORS       npm run build in apps/client, restart with:"
    say "                              DG_WEB_DIR=\$PWD/apps/client/dist scripts/wsl-dev-up.sh"
    say "stop everything:            scripts/wsl-dev-down.sh"
} | tee "$run_dir/addresses"

say ""
say "log: $log_file"
