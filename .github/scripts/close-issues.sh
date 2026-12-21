#!/usr/bin/env bash
# Closes the register items that a merged change actually resolved.
#
# The token that filed the issues can create them but not modify them (HTTP 403
# on PATCH and on comments), so closing is done by the repository's own Actions
# token — the same reason apply-triage.sh exists.
#
# Input: docs/qa/issue-closures.tsv — "issue<TAB>register-id<TAB>evidence".
# Idempotent: closing an already-closed issue is reported and skipped.
set -uo pipefail

REPO="${GITHUB_REPOSITORY:-Saeidoscar/Detective-Genius}"
FILE="docs/qa/issue-closures.tsv"
FAILED=0

if [ ! -f "$FILE" ]; then
  echo "No closure file at $FILE — nothing to do."
  exit 0
fi

echo "Closing resolved register items:"
while IFS=$'\t' read -r num id evidence; do
  case "${num:-}" in ''|'#'*) continue ;; esac
  state="$(gh issue view "$num" --repo "$REPO" --json state -q .state 2>/dev/null || echo UNKNOWN)"
  if [ "$state" = "CLOSED" ]; then
    echo "  #$num  $id  already closed"
    continue
  fi
  if [ "$state" = "UNKNOWN" ]; then
    echo "  #$num  $id  FAILED (cannot read issue)"
    FAILED=1
    continue
  fi
  body="Resolved by a merged change. $evidence

Register entry: $id in docs/KNOWN_ISSUES.md (now marked CLOSED with the evidence line).
If this looks wrong, reopen — the register is the source of truth, not this comment."
  if gh issue close "$num" --repo "$REPO" --reason completed --comment "$body" >/dev/null 2>&1; then
    echo "  #$num  $id  closed"
  else
    echo "  #$num  $id  FAILED"
    FAILED=1
  fi
done < "$FILE"

exit "$FAILED"
