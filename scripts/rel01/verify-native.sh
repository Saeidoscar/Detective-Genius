#!/usr/bin/env bash
# Run the backend's own JUnit suite the way the native host will, and report what
# actually ran.
#
#   scripts/rel01/verify-native.sh --env /etc/detective-genius/server.env
#   DATABASE_URL=jdbc:postgresql://127.0.0.1:5432/dg_test DATABASE_USER=… \
#     DATABASE_PASSWORD=… scripts/rel01/verify-native.sh --no-env
#
# Why a wrapper rather than `gradle :server:test`: the suite *skips* the database
# tests when DATABASE_* is absent (backend/server/build.gradle.kts:74 — "skipped
# rather than passing vacuously"). A green Gradle exit code therefore does not mean
# the database path was tested. This script reads the JUnit XML and refuses to call
# a run with skips a pass, so "0 failures" cannot stand in for "everything ran".
#
# Exit status: 0 everything ran and passed, 1 a test failed, 2 prerequisites
# missing or the run contained skips (NOT VERIFIED).
set -euo pipefail
LC_ALL=C

REPO_ROOT=$(cd "$(dirname "$0")/../.." && pwd)
ENV_FILE=""
USE_ENV=1
EXTRA_ARGS=()

while [ $# -gt 0 ]; do
  case "$1" in
    --env) ENV_FILE="${2:-}"; shift 2 ;;
    --no-env) USE_ENV=0; shift ;;
    -h|--help) sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) EXTRA_ARGS+=("$1"); shift ;;
  esac
done

missing() { printf 'verify-native: NOT RUN — %s\n' "$*" >&2; exit 2; }

command -v java >/dev/null 2>&1 || missing "no java on PATH (JDK 21 required)"
command -v gradle >/dev/null 2>&1 || missing "no gradle on PATH (8.14 pinned)"

# Environment: parsed as data, never sourced. Only the three keys the build passes
# into the test JVM are read, and their values never reach stdout.
env_get() {
  local line
  line=$(grep -E "^[[:space:]]*$1=" "$ENV_FILE" 2>/dev/null | tail -n1) || true
  [ -n "$line" ] || return 1
  printf '%s' "${line#*=}"
}

if [ "$USE_ENV" -eq 1 ] && [ -z "$ENV_FILE" ] && [ -f /etc/detective-genius/server.env ]; then
  ENV_FILE=/etc/detective-genius/server.env
fi
if [ "$USE_ENV" -eq 1 ] && [ -n "$ENV_FILE" ]; then
  [ -f "$ENV_FILE" ] || missing "no environment file at $ENV_FILE"
  for key in DATABASE_URL DATABASE_USER DATABASE_PASSWORD; do
    if ! v=$(env_get "$key") || [ -z "$v" ]; then
      missing "$key is not set in $ENV_FILE — the database suites would skip, and a skip is not a pass"
    fi
    export "$key=$v"
  done
  printf 'verify-native: database settings taken from %s (values not printed)\n' "$ENV_FILE"
fi

for key in DATABASE_URL DATABASE_USER DATABASE_PASSWORD; do
  if [ -z "${!key:-}" ]; then
    missing "$key is unset — the database suites would skip; pass --env FILE or export the three keys"
  fi
done

cd "$REPO_ROOT"
RESULTS="$REPO_ROOT/backend/server/build/test-results/test"
rm -rf "$RESULTS"

printf 'verify-native: gradle :server:test (DB supplied) — this takes minutes\n'
if ! gradle --no-daemon --console=plain -p backend :server:test "${EXTRA_ARGS[@]}"; then
  printf 'verify-native: FAILED — gradle reported a test failure; see the XML under %s\n' "$RESULTS" >&2
  exit 1
fi

[ -d "$RESULTS" ] || missing "no JUnit XML at $RESULTS — the test task did not run"

# Gradle writes one <testsuite> per class with tests=, failures=, errors=, skipped=.
read -r TESTS FAILURES ERRORS SKIPPED < <(
  awk '
    /<testsuite / {
      for (i = 1; i <= NF; i++) {
        if ($i ~ /^tests=/)     { gsub(/[^0-9]/, "", $i); t += $i }
        if ($i ~ /^failures=/)  { gsub(/[^0-9]/, "", $i); f += $i }
        if ($i ~ /^errors=/)    { gsub(/[^0-9]/, "", $i); e += $i }
        if ($i ~ /^skipped=/)   { gsub(/[^0-9]/, "", $i); s += $i }
      }
    }
    END { printf "%d %d %d %d\n", t, f, e, s }
  ' "$RESULTS"/*.xml
)

printf '\nverify-native: %s tests, %s failures, %s errors, %s skipped\n' "$TESTS" "$FAILURES" "$ERRORS" "$SKIPPED"

if [ "${FAILURES:-0}" -gt 0 ] || [ "${ERRORS:-0}" -gt 0 ]; then
  printf 'verify-native: FAIL — %s failing, %s erroring\n' "$FAILURES" "$ERRORS" >&2
  exit 1
fi
if [ "${SKIPPED:-0}" -gt 0 ]; then
  printf 'verify-native: NOT VERIFIED — %s test(s) were skipped.\n' "$SKIPPED" >&2
  printf 'verify-native: a skipped database suite is why this is not a pass. Point DATABASE_* at a\n' >&2
  printf 'verify-native: scratch database the suite may truncate, then run again.\n' >&2
  exit 2
fi
if [ "${TESTS:-0}" -eq 0 ]; then
  missing "zero tests ran — better to say so than to report a green run"
fi

printf 'verify-native: PASS — %s tests ran, none skipped\n' "$TESTS"
