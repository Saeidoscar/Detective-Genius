#!/usr/bin/env bash
# Applies labels and milestones to the register's issues (docs/KNOWN_ISSUES.md).
#
# Why a workflow and not a local `gh` command: the token that filed these issues
# can create them but not modify them (HTTP 403 on PATCH and on comments). The
# repository's own Actions token can, so the metadata is applied here once and is
# then filterable like any other issue.
#
# Record format: issue|severity|area|milestone|register-id
set -uo pipefail

REPO="${GITHUB_REPOSITORY:-Saeidoscar/Detective-Genius}"
FAILED=0

echo "Applying labels and milestones:"
while IFS='|' read -r num sev area ms id; do
  [ -z "${num:-}" ] && continue
  if gh issue edit "$num" --repo "$REPO" \
       --add-label "severity:$sev" --add-label "area:$area" --milestone "$ms" >/dev/null 2>&1; then
    echo "  #$num  $id  severity:$sev  area:$area  $ms"
  else
    echo "  #$num  $id  FAILED"
    FAILED=1
  fi
done <<'MAPPING'
48|blocker|security|M7 — release readiness|SEC-01
49|high|security|M7 — release readiness|SEC-02
50|medium|security|backlog|SEC-03
51|medium|security|backlog|SEC-04
52|blocker|decisions|M7 — release readiness|D-2
53|high|decisions|backlog|D-3
54|low|decisions|backlog|D-5
55|blocker|verification|M5 — shell device gate|V-2
56|high|verification|backlog|V-3
57|high|verification|M6 — PWA|V-4
58|medium|verification|backlog|V-5
59|medium|verification|backlog|V-6
60|medium|engine|backlog|ENG-1
61|low|engine|backlog|ENG-2
62|high|engine|backlog|ENG-3
63|medium|engine|backlog|ENG-4
64|high|engine|M8 — parity & retire V1|ENG-5
65|low|client|backlog|CLI-1
66|high|client|backlog|CLI-2
67|high|client|backlog|CLI-3
68|medium|client|backlog|CLI-4
69|low|client|backlog|CLI-5
70|high|client|backlog|CLI-6
71|medium|client|backlog|CLI-7
72|low|client|backlog|CLI-8
73|medium|client|backlog|CLI-9
74|low|client|backlog|CLI-10
75|medium|language|backlog|I18N-1
76|medium|language|backlog|I18N-2
77|medium|language|backlog|I18N-3
78|low|language|backlog|I18N-4
79|low|repo|M8 — parity & retire V1|REPO-1
80|medium|repo|M8 — parity & retire V1|REPO-2
81|low|repo|backlog|REPO-3
82|low|repo|backlog|REPO-4
83|low|repo|backlog|REPO-5
84|medium|testing|backlog|TEST-1
85|medium|testing|backlog|TEST-2
86|low|testing|backlog|TEST-3
87|medium|testing|M7 — release readiness|TEST-4
88|low|testing|backlog|TEST-5
89|medium|testing|backlog|TEST-6
90|high|platform|backlog|PLAT-1
91|low|platform|backlog|PLAT-2
95|medium|testing|backlog|TEST-7
98|high|engine|backlog|HOST-01
101|blocker|verification|M8 — parity & retire V1|PAR-1
102|high|repo|M8 — parity & retire V1|D-6
MAPPING

# The tracker itself is not a work item: area only, no severity and no milestone.
if gh issue edit 92 --repo "$REPO" --add-label "area:repo" >/dev/null 2>&1; then
  echo "  #92  tracker  area:repo (no severity, no milestone)"
else
  echo "  #92  tracker  FAILED"
  FAILED=1
fi

# Three register entries described one iOS gap: D-3 (#53) is the scope decision,
# V-3 (#56) the verification gap, PLAT-1 (#90) platform coverage. Close the third.
if gh issue close 90 --repo "$REPO" --reason "not planned" \
     --comment "Duplicate of #56. D-3 (#53) is the scope decision and V-3 (#56) is the verification gap; this entry was the same absence described as platform coverage. Closing so one problem is not counted three times." >/dev/null 2>&1; then
  echo "Closed #90 as duplicate of #56."
else
  echo "Could not close #90 — leaving it open."
fi

echo
echo "Blockers still open:"
gh issue list --repo "$REPO" --label "severity:blocker" --state open --limit 20 --json number,title \
  --jq '.[] | "  #\(.number) \(.title)"' 2>/dev/null || true

exit "$FAILED"
