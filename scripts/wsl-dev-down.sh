#!/usr/bin/env bash
#
# Stop what `wsl-dev-up.sh` started, in the reverse order it started it.
#
#   scripts/wsl-dev-down.sh            # backend, then the database (data volume kept)
#   scripts/wsl-dev-down.sh --keep-db  # backend only; leave PostgreSQL running
#
# The backend runs in its own session, so one signal reaches gradle *and* the JVM it
# forks. The database volume (`dg_postgres_data`) is never removed here: dropping it
# would delete the accounts and rooms a local test was using, and "start over" should
# be a command somebody types on purpose:
#
#   docker compose --env-file deploy/.env -f deploy/compose.yaml down -v
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

run_dir="$root/.wsl-dev"
pid_file="$run_dir/server.pid"
keep_db=0

case "${1:-}" in
    --keep-db) keep_db=1 ;;
    -h|--help) sed -n '2,14p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    "") ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
esac

say() { printf '%s\n' "$*"; }

# --------------------------------------------------------------------- backend
if [ -f "$pid_file" ]; then
    pid="$(cat "$pid_file")"
    if kill -0 "$pid" 2>/dev/null; then
        say "==> stopping the backend (pid $pid)"
        # Negative PID targets the process group `setsid` created; the plain PID is the
        # fallback when setsid was unavailable.
        kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
        for _ in $(seq 1 20); do
            kill -0 "$pid" 2>/dev/null || break
            sleep 0.5
        done
        if kill -0 "$pid" 2>/dev/null; then
            say "    still alive after 10s; killing the group"
            kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
        fi
        say "    stopped"
    else
        say "==> backend was not running (stale pid file)"
    fi
    rm -f "$pid_file"
else
    say "==> backend: no pid file, nothing to stop"
fi

# -------------------------------------------------------------------- database
if [ "$keep_db" = 1 ]; then
    say "==> database: left running (--keep-db)"
    exit 0
fi

if [ -f deploy/.env ] && command -v docker >/dev/null 2>&1; then
    say "==> stopping PostgreSQL (volume kept)"
    docker compose --env-file deploy/.env -f deploy/compose.yaml stop postgres >/dev/null
    say "    stopped; data still in the dg_postgres_data volume"
else
    say "==> database: deploy/.env or docker missing, nothing to stop"
fi
