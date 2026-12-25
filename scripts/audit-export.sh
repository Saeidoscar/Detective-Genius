#!/usr/bin/env bash
#
# Read the audit trail (`ONL-7`).
#
#   PGHOST=db PGUSER=dg PGPASSWORD=… PGDATABASE=detective_genius \
#     scripts/audit-export.sh --account <uuid> --type room.member_removed --since 2026-12-01
#
# The server has a reader for the *subject*: `GET /api/v1/me/audit` returns the caller's own events.
# This is the other half — the **operator's** reader, for the whole trail: an incident report, a
# support question about an account that is not yours, or an export before a retention window takes
# the rows away. It needs no auth surface in the server because it needs no server: it reads the
# database the operator already holds the password for.
#
# Filters (all optional, all combined with AND):
#
#   --account <uuid>     one account's events
#   --type <event.type>  one event type; repeatable, OR-ed (e.g. --type session.reuse_detected)
#   --since <timestamp>  created_at >= this (ISO-8601, e.g. 2026-12-01T00:00:00Z)
#   --until <timestamp>  created_at <  this
#   --limit <n>          rows (default 200, max 10000)
#   --json               one JSON object per line (default: a table with the metadata last)
#
# Exit codes: 0 some rows, 1 nothing matched, 2 the environment or arguments are not usable. "No rows"
# is not an error worth an operator's alarm, but it is worth a different exit code than success: a
# `--account` that is a typo should not look like an account with a clean history.
if [ -z "${BASH_VERSION:-}" ]; then
    echo "audit-export: run this with bash, not sh (bash scripts/audit-export.sh ...)" >&2
    exit 2
fi

set -euo pipefail

usage() {
    sed -n '2,30p' "$0" | sed 's/^# \{0,1\}//'
}

ACCOUNT=""
LIMIT=200
JSON=0
TYPES=()
WHERE=()

while [[ $# -gt 0 ]]; do
    case "$1" in
        --account) ACCOUNT=${2:-}; shift 2 ;;
        --type)    TYPES+=("${2:-}"); shift 2 ;;
        --since)   WHERE+=("created_at >= '${2:-}'::timestamptz"); shift 2 ;;
        --until)   WHERE+=("created_at <  '${2:-}'::timestamptz"); shift 2 ;;
        --limit)   LIMIT=${2:-}; shift 2 ;;
        --json)    JSON=1; shift ;;
        --help|-h) usage; exit 0 ;;
        *) echo "audit-export: unknown argument '$1' (try --help)" >&2; exit 2 ;;
    esac
done

for name in PGHOST PGDATABASE PGUSER; do
    if [ -z "${!name:-}" ]; then
        echo "audit-export: $name is not set" >&2
        exit 2
    fi
done
if ! command -v psql >/dev/null 2>&1; then
    echo "audit-export: psql is not on PATH (the postgres image has it: see DEPLOY.md §5)" >&2
    exit 2
fi

if [[ -n "$ACCOUNT" ]] && ! [[ "$ACCOUNT" =~ ^[0-9a-fA-F-]{36}$ ]]; then
    echo "audit-export: --account must be a UUID" >&2
    exit 2
fi
if ! [[ "$LIMIT" =~ ^[0-9]+$ ]] || (( LIMIT < 1 || LIMIT > 10000 )); then
    echo "audit-export: --limit must be between 1 and 10000" >&2
    exit 2
fi

[[ -n "$ACCOUNT" ]] && WHERE+=("account_id = '$ACCOUNT'::uuid")
if (( ${#TYPES[@]} > 0 )); then
    quoted=""
    for type in "${TYPES[@]}"; do
        # A type is `word.word` by convention; anything else is a typo, not a pattern.
        if ! [[ "$type" =~ ^[a-z0-9_.]+$ ]]; then
            echo "audit-export: --type '$type' is not an event type" >&2
            exit 2
        fi
        quoted+="${quoted:+,}'$type'"
    done
    WHERE+=("event_type IN ($quoted)")
fi

FILTER="TRUE"
if (( ${#WHERE[@]} > 0 )); then
    FILTER=""
    for clause in "${WHERE[@]}"; do
        FILTER+="${FILTER:+ AND }$clause"
    done
fi

if (( JSON == 1 )); then
    SELECT="SELECT json_build_object(
                'id', id,
                'accountId', account_id,
                'type', event_type,
                'requestId', request_id,
                'createdAt', created_at,
                'metadata', metadata
            )::text"
else
    SELECT="SELECT id, account_id, event_type, coalesce(request_id, '-'), created_at, metadata::text"
fi

# `-t -A` is deliberate: this output is piped into other tools more often than it is read, and psql's
# default decoration makes a JSONL export unparseable. One query, one snapshot of the trail: a second
# `count(*)` would describe a different moment than the rows it is counting.
OUT=$(mktemp)
trap 'rm -f "$OUT"' EXIT

if ! psql -v ON_ERROR_STOP=1 -t -A -F $'\t' -c \
    "$SELECT FROM audit_events WHERE $FILTER ORDER BY created_at DESC, id DESC LIMIT $LIMIT" >"$OUT"; then
    echo "audit-export: the query failed" >&2
    exit 1
fi

ROWS=$(wc -l <"$OUT" | tr -d ' ')
if [[ "$ROWS" == "0" ]]; then
    echo "audit-export: no events match that filter" >&2
    exit 1
fi

if (( JSON == 1 )); then
    cat "$OUT"
else
    # A header, because a table without one is a puzzle. `-t` means we add it ourselves.
    printf 'id\taccount\ttype\trequest\tcreated_at\tmetadata\n'
    cat "$OUT"
fi

echo "audit-export: $ROWS event(s) shown (limit $LIMIT)" >&2
