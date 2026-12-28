#!/usr/bin/env bash
#
# The brief's testing ladder, cheapest first, stopping at the first actionable
# failure. Every stage records PASS/FAIL and the summary is the exit code.
#
#   scripts/wsl-test.sh               # 1-3: rules, JS suites, parity+budget (no database)
#   scripts/wsl-test.sh --backend     # 1-4: adds the Ktor suite on a scratch database
#   scripts/wsl-test.sh --all         # 1-5: adds the APK build (needs the Android SDK)
#
# Stages:
#   1. rules          the Kotlin engine + LAN networking suites (no JVM, no Gradle, no DB)
#   2. javascript     the client and local-multiplayer suites (jsdom)
#   3. gates          engine-artifact reproducibility, parity matrix, launch budget
#   4. backend        Ktor tests against real PostgreSQL, on a scratch database —
#                     never against the one your local game is using
#   5. apk            build-apk.sh, the frozen V1 artifact's reproducibility gate
#
# What this cannot do: prove an Android client on a phone reaches the server. That is
# one manual step, written down in docs/ONLINE_BACKEND_STATUS.md §4.
set -uo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

with_backend=0
with_apk=0
case "${1:-}" in
    "") ;;
    --backend) with_backend=1 ;;
    --all) with_backend=1; with_apk=1 ;;
    -h|--help) sed -n '2,20p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
esac

failures=0
declare -a summary=()

record() { # name, status, detail
    summary+=("$(printf '%-9s %-14s %s' "$2" "$1" "${3:-}")")
    [ "$2" = "FAIL" ] && failures=$((failures + 1))
    return 0
}

stage() { printf '\n=== %s\n' "$*"; }

# --------------------------------------------------------------- 1. the rules
stage "1. engine + networking (Kotlin, no database)"
if scripts/verify-suites.sh --kotlin >/tmp/dg-wsl-kotlin.log 2>&1; then
    record rules PASS "$(grep -c '^PASS' /tmp/dg-wsl-kotlin.log 2>/dev/null || echo '') suite(s)"
else
    record rules FAIL "see /tmp/dg-wsl-kotlin.log — stopping here, the rules come first"
    printf '\n'
    tail -25 /tmp/dg-wsl-kotlin.log
    printf '\nFAILED at stage 1. Nothing after this point is worth reading yet.\n'
    exit 1
fi

# ---------------------------------------------------------- 2. the client
stage "2. JavaScript (client + local multiplayer)"
if scripts/verify-suites.sh --js >/tmp/dg-wsl-js.log 2>&1; then
    record javascript PASS
else
    record javascript FAIL "see /tmp/dg-wsl-js.log"
    printf '\n'
    tail -25 /tmp/dg-wsl-js.log
fi

# ------------------------------------------------------------- 3. the gates
stage "3. artifact, parity and budget gates"
if node scripts/check-local-engine.mjs >/tmp/dg-wsl-engine.log 2>&1; then
    record engine-artifact PASS "$(sed -n 's/^PASS: the offline engine matches \([0-9]*\) engine sources.*/\1 sources/p' /tmp/dg-wsl-engine.log)"
else
    record engine-artifact FAIL "run ./scripts/build-local-engine.sh — see /tmp/dg-wsl-engine.log"
fi

if node scripts/check-parity.mjs >/tmp/dg-wsl-parity.log 2>&1; then
    record parity PASS "$(grep -o 'gate [A-Z]*' /tmp/dg-wsl-parity.log | tail -1)"
else
    record parity FAIL "see /tmp/dg-wsl-parity.log"
fi

if [ -d apps/client/dist ] && node apps/client/scripts/check-budget.mjs >/tmp/dg-wsl-budget.log 2>&1; then
    record budget PASS "$(grep -o 'launch payload (budget [0-9]* KB)' /tmp/dg-wsl-budget.log | tail -1)"
elif [ -d apps/client/dist ]; then
    record budget FAIL "see /tmp/dg-wsl-budget.log"
else
    record budget SKIP "no apps/client/dist yet (npm run build)"
fi

# ------------------------------------------------------------- 4. the backend
if [ "$with_backend" = 1 ]; then
    stage "4. backend (Ktor + PostgreSQL)"
    if ! command -v docker >/dev/null 2>&1 || ! command -v gradle >/dev/null 2>&1; then
        record backend FAIL "needs docker and gradle"
    elif [ ! -f deploy/.env ]; then
        record backend FAIL "needs deploy/.env (cp deploy/.env.example deploy/.env)"
    else
        set -a
        # shellcheck disable=SC1091
        . deploy/.env
        set +a
        compose=(docker compose --env-file deploy/.env -f deploy/compose.yaml)
        pg_user="${POSTGRES_USER:-dg_dev}"

        if ! "${compose[@]}" up -d postgres >/dev/null 2>&1; then
            record backend FAIL "docker compose could not start postgres"
        else
            # A scratch database, because TestDatabase truncates every mutable table.
            # Pointing the suite at the development database would delete the rooms and
            # accounts a local test was using.
            scratch="${POSTGRES_TEST_DB:-detective_genius_test}"
            "${compose[@]}" exec -T postgres \
                psql -U "$pg_user" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$scratch'" 2>/dev/null \
                | grep -q 1 || "${compose[@]}" exec -T postgres \
                psql -U "$pg_user" -d postgres -c "CREATE DATABASE $scratch" >/dev/null 2>&1 || true

            export DATABASE_URL="jdbc:postgresql://127.0.0.1:5432/$scratch"
            export DATABASE_USER="$pg_user"
            export DATABASE_PASSWORD="${DATABASE_PASSWORD:-$POSTGRES_PASSWORD}"

            if ( cd backend && gradle --no-daemon test >/tmp/dg-wsl-backend.log 2>&1 ); then
                record backend PASS "scratch db: $scratch; report: backend/server/build/reports/tests/test/index.html"
            else
                record backend FAIL "see /tmp/dg-wsl-backend.log and the HTML report"
            fi
        fi
    fi
fi

# ----------------------------------------------------------------- 5. the APK
if [ "$with_apk" = 1 ]; then
    stage "5. APK build + reproducibility"
    if [ -z "${ANDROID_HOME:-}${ANDROID_SDK_ROOT:-}" ]; then
        record apk FAIL "ANDROID_HOME/ANDROID_SDK_ROOT is not set"
    elif ./build-apk.sh >/tmp/dg-wsl-apk.log 2>&1; then
        record apk PASS "see /tmp/dg-wsl-apk.log"
    else
        record apk FAIL "see /tmp/dg-wsl-apk.log"
    fi
fi

printf '\n=== summary\n'
printf '%s\n' "${summary[@]}"

if [ "$failures" -gt 0 ]; then
    printf '\n%d stage(s) failed. The first failure is the only one worth reading.\n' "$failures"
    exit 1
fi

printf '\nAll stages passed.\n'
if [ "$with_backend" = 0 ]; then
    printf 'The backend suite was not run; add --backend (needs docker + a scratch database).\n'
fi
