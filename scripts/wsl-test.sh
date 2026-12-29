#!/usr/bin/env bash
#
# The brief's test ladder, in one command, stopping at the first failure.
#
#   scripts/wsl-test.sh                # rules + client + gates (no database needed)
#   scripts/wsl-test.sh --backend      # the same, then the Ktor/PostgreSQL suite
#   scripts/wsl-test.sh --only rules   # one stage: rules | client | gates | backend
#   scripts/wsl-test.sh --list         # what each stage runs
#
# The stages, and why they are in this order:
#
#   1. rules    `scripts/verify-suites.sh --kotlin` — engine, LAN networking, LAN HTTP server,
#               host HTTP API. No database, no browser: a rules regression should fail in seconds,
#               with a message about a rule.
#   2. client   `scripts/verify-suites.sh --js` — the client and local multiplayer suites in jsdom.
#   3. gates    engine fingerprint, parity, secrets. These are the checks that catch the mistakes
#               the unit tests cannot see: a stale committed engine build, a checklist that drifted
#               from the screens, a secret in a tracked file.
#   4. backend  `gradle test` in `backend/` — 23 classes against a real PostgreSQL. Off unless
#               asked for, because it needs Docker and it truncates.
#
# **`--backend` runs on a scratch database.** `TestDatabase` truncates every mutable table, so
# pointing it at `detective_genius` would delete the rooms and accounts you were testing with. The
# default target is `detective_genius_test`, created if it does not exist; if you set DATABASE_URL
# yourself it must name a database other than the compose one, and the script refuses otherwise.
#
# **There is no APK stage, and that is deliberate.** The brief's checkpoint also lists "the APK
# still builds", but `scripts/phase-m8-retire-v1.mjs` treats a *live* script that calls
# `build-apk.sh` as evidence the V1 app is still shipped — the M8 parity gate fails on it, because
# that script moves to `legacy/`. The APK build is still gated where it belongs: the
# "APK build + reproducibility" CI job, and `./legacy/build-apk.sh` by hand. Adding it here would
# have meant widening a gate to make a wrapper pass, which is how gates stop meaning anything.
#
# Exit codes: 0 all requested stages passed, 1 a stage failed, 2 bad usage or missing precondition.

set -uo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

run_backend=0
only=""

usage() {
    sed -n '3,9p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
    exit "${1:-0}"
}

while [ $# -gt 0 ]; do
    case "$1" in
        --backend) run_backend=1 ;;
        --only) only="${2:?--only needs a stage name}"; shift ;;
        --list)
            cat <<'EOF'
rules    scripts/verify-suites.sh --kotlin
client   scripts/verify-suites.sh --js
gates    node scripts/check-local-engine.mjs
         node scripts/check-parity.mjs
         bash scripts/check-secrets.sh
backend  cd backend && gradle test          (needs PostgreSQL; truncates — scratch database)
EOF
            exit 0
            ;;
        -h|--help) usage 0 ;;
        *) echo "wsl-test: unknown option $1" >&2; usage 2 ;;
    esac
    shift
done

case "$only" in
    ""|rules|client|gates|backend) ;;
    *) echo "wsl-test: --only takes rules, client, gates or backend (got '$only')" >&2; exit 2 ;;
esac

say() { printf '%s\n' "$*"; }
stage() { printf '\n== %s\n' "$*"; }
noise() { sed 's/^/    /'; }

declare -a RESULTS=()
failures=0

wants() {  # stage name
    if [ -n "$only" ]; then
        [ "$only" = "$1" ]
    else
        case "$1" in
            backend) [ "$run_backend" -eq 1 ] ;;
            *) return 0 ;;
        esac
    fi
}

run_stage() {  # name, then the command and its arguments
    local name="$1"
    shift
    if ! wants "$name"; then
        return 0
    fi
    stage "$name: $*"
    local started=$SECONDS
    if "$@" 2>&1 | noise; then
        RESULTS+=("PASS  $name  ($((SECONDS - started))s)")
    else
        RESULTS+=("FAIL  $name  ($((SECONDS - started))s)")
        failures=$((failures + 1))
    fi
    # Stop at the first failure unless a single stage was asked for: a later stage's output on a
    # broken earlier one is noise, and the brief asks for one honest answer.
    if [ "$failures" -gt 0 ] && [ -z "$only" ]; then
        say ""
        say "stopping: '$name' failed, later stages would be testing a broken tree"
        return 1
    fi
    return 0
}

say "detective-genius — WSL test ladder"
say "tree: $root"

if wants rules; then
    run_stage rules scripts/verify-suites.sh --kotlin || true
fi
if [ "$failures" -eq 0 ] && wants client; then
    run_stage client scripts/verify-suites.sh --js || true
fi
if [ "$failures" -eq 0 ] && wants gates; then
    run_stage gates node scripts/check-local-engine.mjs || true
    if [ "$failures" -eq 0 ]; then
        run_stage gates node scripts/check-parity.mjs || true
    fi
    if [ "$failures" -eq 0 ]; then
        run_stage gates bash scripts/check-secrets.sh || true
    fi
fi

# --------------------------------------------------------------------------- backend ---
backend_stage() {
    if [ ! -f deploy/.env ]; then
        say "deploy/.env is missing: cp deploy/.env.example deploy/.env, then set POSTGRES_PASSWORD"
        return 2
    fi

    # shellcheck disable=SC1091
    set -a; . deploy/.env; set +a

    local compose_db="${POSTGRES_DB:-detective_genius}"
    local compose_user="${POSTGRES_USER:-dg_dev}"
    local target_db="detective_genius_test"

    if [ -n "${DATABASE_URL:-}" ]; then
        # Refuse to truncate the database the local game is using.
        case "$DATABASE_URL" in
            */"$compose_db") say "refusing: DATABASE_URL names '$compose_db', which TestDatabase truncates."
                             say "unset DATABASE_URL to let this script pick the scratch database '$target_db'."
                             return 2 ;;
        esac
    fi

    export DATABASE_URL="${DATABASE_URL:-jdbc:postgresql://127.0.0.1:5432/$target_db}"
    export DATABASE_USER="${DATABASE_USER:-$compose_user}"
    export DATABASE_PASSWORD="${DATABASE_PASSWORD:-${POSTGRES_PASSWORD:-}}"

    if [ -z "$DATABASE_PASSWORD" ]; then
        say "no DATABASE_PASSWORD and no POSTGRES_PASSWORD in deploy/.env — the database suite cannot authenticate."
        return 2
    fi

    # Create the scratch database the first time. `psql` lives in the container, so there is
    # nothing to install on the host.
    if docker compose --env-file deploy/.env -f deploy/compose.yaml ps --status running postgres 2>/dev/null | grep -q postgres; then
        exists="$(docker compose --env-file deploy/.env -f deploy/compose.yaml exec -T postgres \
            psql --no-psqlrc --tuples-only --no-align -U "$compose_user" -d postgres \
            -c "SELECT 1 FROM pg_database WHERE datname = '$target_db';" 2>/dev/null | tr -d '[:space:]')"
        if [ "$exists" != "1" ]; then
            say "creating scratch database $target_db"
            docker compose --env-file deploy/.env -f deploy/compose.yaml exec -T postgres \
                createdb -U "$compose_user" "$target_db" || {
                    say "could not create $target_db"; return 2;
                }
        fi
    else
        say "PostgreSQL is not running; start it with scripts/wsl-dev-up.sh (or --keep-db left it stopped)"
        return 2
    fi

    say "target: $DATABASE_URL (truncated by TestDatabase — hence the scratch name)"
    ( cd backend && gradle test --no-daemon )
}

if [ "$failures" -eq 0 ] && wants backend; then
    stage "backend: gradle test"
    started=$SECONDS
    if backend_stage 2>&1 | noise; then
        RESULTS+=("PASS  backend  ($((SECONDS - started))s)")
    else
        RESULTS+=("FAIL  backend  ($((SECONDS - started))s)")
        failures=$((failures + 1))
    fi
fi

say ""
say "summary"
for line in "${RESULTS[@]}"; do
    say "  $line"
done
if [ "${#RESULTS[@]}" -eq 0 ]; then
    say "  nothing ran"
fi

if [ "$failures" -gt 0 ]; then
    exit 1
fi
exit 0
