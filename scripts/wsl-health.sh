#!/usr/bin/env bash
#
# Ask the three questions that matter, and say which one is broken.
#
#   scripts/wsl-health.sh                 # http://127.0.0.1:8080
#   scripts/wsl-health.sh --port 9000
#   scripts/wsl-health.sh --base http://192.168.1.20:8080   # the address a phone would use
#
# The three answers are deliberately separate endpoints (docs/online/ONLINE_ARCHITECTURE.md):
#
#   /health/live   the process is alive. It touches nothing — no database, no disk. A 503 here
#                  means the server is not running at all.
#   /health/ready  200 only when the schema is current and the database answers; 503 with
#                  `"database":"unreachable"` or `migrations-pending:N` when it is not. This is
#                  the one to trust; a live server that cannot read a row will fail every click.
#   /api/v1/meta   what this deployment can do: protocol versions and feature flags. A flag is
#                  true only where the route exists, so this is how you tell an old server from a
#                  misconfigured client.
#
# Exit codes: 0 live and ready; 1 up but not ready, or nothing answered; 2 bad usage.
#
# Written to be usable when you are debugging: every check prints what it asked and what came
# back, and nothing here needs jq or python.

set -uo pipefail

port="${APP_PORT:-8080}"
base=""
timeout=3

while [ $# -gt 0 ]; do
    case "$1" in
        --port) port="${2:?--port needs a number}"; shift ;;
        --base) base="${2:?--base needs a URL}"; shift ;;
        --timeout) timeout="${2:-3}"; shift ;;
        -h|--help) sed -n '3,8p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
        *) echo "wsl-health: unknown option $1" >&2; exit 2 ;;
    esac
    shift
done

[ -n "$base" ] || base="http://127.0.0.1:$port"
base="${base%/}"

say() { printf '%s\n' "$*"; }

# ask URL → prints "<status>\n<body>", exit code 0 when a response arrived at all.
ask() {
    curl -sS --max-time "$timeout" -w '\n%{http_code}' "$1" 2>/dev/null
}

live_ok=0
ready_ok=0
meta_ok=0

say "asking $base"
say ""

# ------------------------------------------------------------------------ liveness ---
answer="$(ask "$base/health/live")"
code="$(printf '%s' "$answer" | tail -n1)"
body="$(printf '%s' "$answer" | sed '$d')"

if [ "$code" = "200" ] && printf '%s' "$body" | tr -d ' \n' | grep -q '"status":"alive"'; then
    live_ok=1
    say "  live    200  $body"
elif [ -z "$code" ] || [ "$code" = "000" ]; then
    say "  live    no answer from $base/health/live"
    say "          the server is not running, or nothing is listening on that address."
    say "          start it: scripts/wsl-dev-up.sh      log: .wsl-dev/server.log"
else
    say "  live    $code  ${body:-(no body)}"
    say "          the process is answering but not with the shape this repository expects."
fi

# ------------------------------------------------------------------------- readiness ---
answer="$(ask "$base/health/ready")"
code="$(printf '%s' "$answer" | tail -n1)"
body="$(printf '%s' "$answer" | sed '$d')"

if [ "$code" = "200" ] && printf '%s' "$body" | tr -d ' \n' | grep -q '"status":"ready"'; then
    ready_ok=1
    say "  ready   200  $body"
elif [ -z "$code" ] || [ "$code" = "000" ]; then
    say "  ready   no answer"
elif [ "$code" = "503" ]; then
    say "  ready   503  ${body:-(no body)}"
    if printf '%s' "$body" | tr -d ' ' | grep -q 'migrations-pending'; then
        say "          the schema is behind: restart with DB_MIGRATE_ON_START=true, or run the migrations."
    elif printf '%s' "$body" | tr -d ' ' | grep -q 'unreachable'; then
        say "          the database is not answering. docker compose --env-file deploy/.env -f deploy/compose.yaml ps"
    fi
else
    say "  ready   $code  ${body:-(no body)}"
fi

# ------------------------------------------------------------------------------ meta ---
answer="$(ask "$base/api/v1/meta")"
code="$(printf '%s' "$answer" | tail -n1)"
body="$(printf '%s' "$answer" | sed '$d')"

if [ "$code" = "200" ]; then
    meta_ok=1
    # Print the flags, not the whole document: this is a status line, not a debugger.
    flags="$(printf '%s' "$body" | tr -d ' \n' | sed 's/.*"features":{//; s/}.*//')"
    protocol="$(printf '%s' "$body" | tr -d ' \n' | sed 's/.*"protocolVersions":\[\([^]]*\)\].*/\1/')"
    say "  meta    200  protocol [$protocol]"
    say "               features {$flags}"
else
    case "$code" in
        ""|"000") say "  meta    no answer" ;;
        *) say "  meta    $code" ;;
    esac
fi

say ""
if [ "$live_ok" -eq 1 ] && [ "$ready_ok" -eq 1 ] && [ "$meta_ok" -eq 1 ]; then
    say "healthy: live, ready, meta"
    exit 0
fi
if [ "$live_ok" -eq 1 ] && [ "$ready_ok" -ne 1 ]; then
    say "not ready: the process is alive, but it cannot serve a room yet — that is the check to fix."
    exit 1
fi
say "not healthy"
exit 1
