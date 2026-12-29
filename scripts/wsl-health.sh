#!/usr/bin/env bash
#
# One command that answers "is it up, is the database reachable, what is my phone
# supposed to open?" — the three questions asked between two terminals.
#
#   scripts/wsl-health.sh              # localhost:8080
#   scripts/wsl-health.sh --port 8081
#   scripts/wsl-health.sh --url http://192.168.1.20:8080   # check what a phone sees
#
# Exit codes: 0 healthy, 1 not ready (the process answered "not ready" or did not
# answer at all), 2 the environment is wrong (no curl, a URL that is not a URL).
#
# It reads `/health/live`, `/health/ready` and `/api/v1/meta` and prints them. Those
# are the only endpoints it touches: none of them names a host, a DSN or a player.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

base_url=""
port=""

usage() { sed -n '2,15p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

while [ "$#" -gt 0 ]; do
    case "$1" in
        --port) shift; [ "$#" -gt 0 ] || { echo "--port needs a number" >&2; exit 2; }; port="$1" ;;
        --url)  shift; [ "$#" -gt 0 ] || { echo "--url needs a value" >&2; exit 2; }; base_url="$1" ;;
        -h|--help) usage 0 ;;
        *) echo "unknown option: $1" >&2; usage 2 ;;
    esac
    shift
done

command -v curl >/dev/null 2>&1 || { echo "curl is not installed (sudo apt install curl)" >&2; exit 2; }

if [ -z "$base_url" ]; then
    if [ -z "$port" ] && [ -f deploy/.env ]; then
        # shellcheck disable=SC1091
        port="$(sed -n 's/^APP_PORT=\([0-9]\{1,5\}\).*/\1/p' deploy/.env | tail -1)"
    fi
    base_url="http://127.0.0.1:${port:-8080}"
fi

case "$base_url" in
    http://*|https://*) ;;
    *) echo "--url must start with http:// or https://" >&2; exit 2 ;;
esac

say() { printf '%s\n' "$*"; }

live_body="$(curl -fsS --max-time 5 "$base_url/health/live" 2>/dev/null || true)"
if [ -z "$live_body" ]; then
    say "live    DOWN     $base_url/health/live did not answer"
    say ""
    say "Nothing is listening there. Start it with scripts/wsl-dev-up.sh, or check"
    say "APP_PORT — the client's door defaults to 8080."
    exit 1
fi
say "live    ok       $live_body"

ready_status="$(curl -sS --max-time 10 -o /tmp/dg-ready.json -w '%{http_code}' "$base_url/health/ready" 2>/dev/null || echo 000)"
ready_body="$(cat /tmp/dg-ready.json 2>/dev/null || true)"
rm -f /tmp/dg-ready.json

if [ "$ready_status" = "200" ]; then
    say "ready   ok       $ready_body"
else
    say "ready   NOT OK   HTTP $ready_status ${ready_body:-(no body)}"
    say ""
    say "The process is alive but cannot take work. In order of likelihood:"
    say "  * PostgreSQL is not running    scripts/wsl-dev-up.sh  (or: docker compose --env-file deploy/.env -f deploy/compose.yaml up -d postgres)"
    say "  * migrations failed            the server log says so; exit code 3 is the schema"
    say "  * DATABASE_URL names another database than compose created"
    exit 1
fi

meta="$(curl -fsS --max-time 5 "$base_url/api/v1/meta" 2>/dev/null || true)"
if [ -n "$meta" ]; then
    if command -v python3 >/dev/null 2>&1; then
        say "meta    ok"
        python3 -c 'import json,sys; d=json.loads(sys.argv[1]); print("        protocolVersions", d.get("protocolVersions"), "features", {k: v for k, v in (d.get("features") or {}).items() if v})' "$meta"
    else
        say "meta    ok       $meta"
    fi
fi

lan_ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
if [ -n "$lan_ip" ]; then
    say ""
    say "lan     this machine is $lan_ip"
    if curl -fsS --max-time 3 "http://$lan_ip:${port:-8080}/health/live" >/dev/null 2>&1; then
        say "        the server answers on the LAN address — a phone reaches it after the"
        say "        Windows firewall allows the port (see wsl-dev-up.sh --lan)"
    else
        say "        the server does not answer on $lan_ip — it is bound to loopback."
        say "        Re-run scripts/wsl-dev-up.sh --lan to accept LAN connections."
    fi
fi
