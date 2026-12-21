#!/usr/bin/env bash
# Proves the M8 parity gate can fail.
#
# A check that has never been seen to fail is a decoration. This script mutates a
# copy of the checklist in nine specific ways — the ways a tired person actually
# breaks it — and requires the checker to reject every one. It also requires the
# untouched copy to pass, so the test cannot succeed by rejecting everything.
#
# Usage: scripts/test-parity-gate.sh
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CHECKLIST="$ROOT/docs/qa/parity-checklist.json"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

FAILED=0
CASES=0

mutate() {  # case-name, output-path
    python3 - "$CHECKLIST" "$2" "$1" <<'PY'
import json
import sys

source, target, case = sys.argv[1], sys.argv[2], sys.argv[3]
plan = json.load(open(source, encoding="utf-8"))
rows = plan["rows"]


def row(rid):
    return next(item for item in rows if item["id"] == rid)


if case == "claim-parity":
    row("Q-1")["status"] = "parity"
elif case == "partial-without-evidence":
    row("ROOM-2")["status"] = "partial"
    row("ROOM-2")["v2"]["evidence"] = []
elif case == "phantom-evidence":
    row("HOME-1")["v2"]["evidence"][0]["path"] = "apps/client/src/ui/screens/ImaginaryScreen.tsx"
elif case == "phantom-ci-job":
    row("LANG-1")["v2"]["evidence"][0]["job"] = "React client (renamed job)"
elif case == "dropped-mechanic":
    rows[:] = [item for item in rows if item["id"] != "Q-1"]
elif case == "duplicate-row":
    clone = json.loads(json.dumps(row("Q-2")))
    rows.append(clone)
elif case == "v1-edited":
    plan["v1"]["frozenSha256"] = "0" * 64
elif case == "unknown-register-item":
    row("WIN-1")["register"] = "CLI-99"
elif case == "missing-needs-register":
    del row("Q-2")["register"]
else:
    raise SystemExit(f"unknown case {case}")

json.dump(plan, open(target, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PY
}

expect() {  # case-name, expected-exit, expected-regex
    local name="$1" expected="$2" pattern="$3" copy="$TMP/$1.json"
    mutate "$name" "$copy"
    local output status
    output="$(DG_PARITY_CHECKLIST="$copy" node "$ROOT/scripts/check-parity.mjs" 2>&1)"
    status=$?
    CASES=$((CASES + 1))
    if [ "$status" -ne "$expected" ]; then
        echo "  ✗ $name: exit $status, expected $expected"
        echo "$output" | sed 's/^/      /' | head -5
        FAILED=1
        return
    fi
    if ! printf '%s' "$output" | grep -Eq "$pattern"; then
        echo "  ✗ $name: output did not match /$pattern/"
        echo "$output" | sed 's/^/      /' | head -5
        FAILED=1
        return
    fi
    echo "  ✓ $name"
}

echo "The gate must accept the real checklist:"
CASES=$((CASES + 1))
if node "$ROOT/scripts/check-parity.mjs" >/dev/null 2>&1; then
    echo "  ✓ baseline"
else
    echo "  ✗ baseline: the committed checklist does not pass its own gate"
    FAILED=1
fi

echo "The gate must reject each mutation:"
expect claim-parity 1 'claims parity but has no recorded device run'
expect partial-without-evidence 1 'says partial but cites no v2 evidence'
expect phantom-evidence 1 'does not exist'
expect phantom-ci-job 1 'is not a job in'
expect dropped-mechanic 1 'silently dropped mechanic'
expect duplicate-row 1 'duplicate id'
expect v1-edited 1 'V1 is frozen'
expect unknown-register-item 1 'does not appear in'
expect missing-needs-register 1 'must name an open register item'

echo
if [ "$FAILED" -ne 0 ]; then
    echo "parity gate self-test: FAILED (${CASES} cases)"
    exit 1
fi
echo "parity gate self-test: ${CASES}/${CASES} cases behaved correctly"
