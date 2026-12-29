#!/usr/bin/env bash
#
# Stop what wsl-dev-up.sh started.
#
#   scripts/wsl-dev-down.sh             # the server, then the database (the data volume is kept)
#   scripts/wsl-dev-down.sh --keep-db   # the server only; leave PostgreSQL running for the next run
#
# Why this is a script and not `Ctrl-C`: `run-local-server.sh` execs `gradle :server:run`, and
# Gradle forks the application JVM. Killing the shell's child leaves that JVM listening on 8080
# while the next start fails with "address already in use" — the exact kind of half-stopped state
# that makes a developer distrust their own machine. So: stop the process group, then look for a
# surviving backend JVM and say plainly whether one is still there.
#
# The database is stopped, not removed: `deploy/compose.yaml` gives PostgreSQL a named volume, so
# the data, the accounts and the rooms you were testing with are still there next time.

set -uo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

state_dir="$root/.wsl-dev"
pid_file="$state_dir/server.pid"

keep_db=0
while [ $# -gt 0 ]; do
    case "$1" in
        --keep-db) keep_db=1 ;;
        -h|--help) sed -n '3,8p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
        *) echo "wsl-dev-down: unknown option $1" >&2; exit 2 ;;
    esac
    shift
done

say() { printf '%s\n' "$*"; }
problem=0

say "== the server"

if [ -f "$pid_file" ]; then
    pid="$(cat "$pid_file")"
    if kill -0 "$pid" 2>/dev/null; then
        # Negative pid: the whole process group, which `setsid` made just for this run.
        kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
        for _ in $(seq 1 20); do
            kill -0 "$pid" 2>/dev/null || break
            sleep 0.5
        done
        if kill -0 "$pid" 2>/dev/null; then
            say "  gradle did not stop in 10 s; sending SIGKILL to its group"
            kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
        fi
        say "  stopped (pid $pid)"
    else
        say "  the recorded pid ($pid) was not running"
    fi
    rm -f "$pid_file"
else
    say "  no .wsl-dev/server.pid — nothing recorded as running"
fi

# A backend JVM can outlive a gradle that was killed from another terminal. Find it by its main
# class rather than by port, so the message names what it found instead of guessing.
survivors="$(pgrep -f 'com\.detectivegenius\.backend\.MainKt' 2>/dev/null || true)"
if [ -n "$survivors" ]; then
    say "  stopping a backend JVM that outlived its gradle: $(echo "$survivors" | tr '\n' ' ')"
    # shellcheck disable=SC2086
    kill -TERM $survivors 2>/dev/null || true
    sleep 1
    survivors="$(pgrep -f 'com\.detectivegenius\.backend\.MainKt' 2>/dev/null || true)"
    if [ -n "$survivors" ]; then
        say "  it ignored SIGTERM; SIGKILL: $(echo "$survivors" | tr '\n' ' ')"
        # shellcheck disable=SC2086
        kill -KILL $survivors 2>/dev/null || true
        problem=1
    fi
fi

if command -v curl >/dev/null 2>&1 && curl -fsS --max-time 2 "http://127.0.0.1:${APP_PORT:-8080}/health/live" >/dev/null 2>&1; then
    say "  something still answers /health/live on ${APP_PORT:-8080} — it is not from this script"
    problem=1
fi

say ""
say "== the database"

if [ "$keep_db" -eq 1 ]; then
    say "  left running (--keep-db); stop it later with: docker compose --env-file deploy/.env -f deploy/compose.yaml stop postgres"
elif [ ! -f "$root/deploy/.env" ]; then
    say "  deploy/.env is missing, so docker compose cannot be addressed; nothing stopped"
else
    docker compose --env-file deploy/.env -f deploy/compose.yaml stop postgres >/dev/null 2>&1
    if [ $? -eq 0 ]; then
        say "  stopped; the data volume is kept (docker compose … down -v would delete it)"
    else
        say "  could not stop it — is Docker running? (\`docker compose --env-file deploy/.env -f deploy/compose.yaml ps\`)"
        problem=1
    fi
fi

say ""
say "the server log is still at .wsl-dev/server.log (git-ignored); it is overwritten by the next start"
exit "$problem"
