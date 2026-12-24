# History — documents that were retired, and where they went

The repository root used to carry seventeen loose Markdown files. Most of them described the
**V1 Android app as it was planned in November 2026**, not the code that ships today: a Compose
architecture that was never built, a Play Store roadmap with billing and campaign modes, an
implementation-status page pinned to a commit from the middle of the migration, and several
agent-facing to-do lists that had already been answered. Keeping them meant every reader had to
work out which of two contradictory documents was the true one — so they were removed on
**2026-12-17** (the commit that added this file), and everything they still owed the present is
covered by a live document.

Nothing was lost: every removed file is one `git show` away.

| Removed from the root | What it was | Read instead |
|---|---|---|
| `GAME_DESIGN.md` | 1,598-line V1 product + tech spec: Compose screens, Play billing, campaign mode, coin economy | [`../product/PRODUCT_OVERVIEW.md`](../product/PRODUCT_OVERVIEW.md), [`../product/INFORMATION_ARCHITECTURE.md`](../product/INFORMATION_ARCHITECTURE.md), [`../product/USER_FLOWS.md`](../product/USER_FLOWS.md), [`../gameplay/CANONICAL_RULES.md`](../gameplay/CANONICAL_RULES.md) |
| `TECHNICAL_ARCHITECTURE.md` | V1 "Milestone 1" architecture (Clean Architecture + MVVM on Compose) that the shipped WebView app never matched | [`../architecture/SYSTEM_OVERVIEW.md`](../architecture/SYSTEM_OVERVIEW.md), [`../architecture/DATA_MODEL.md`](../architecture/DATA_MODEL.md), [`../architecture/PWA.md`](../architecture/PWA.md) |
| `DEVELOPMENT_ROADMAP.md` | V1 roadmap: Compose, Ktor, Play Store milestone list | [`../migration/V2_IMPLEMENTATION_PLAN.md`](../migration/V2_IMPLEMENTATION_PLAN.md), [`../../CHANGELOG.md`](../../CHANGELOG.md) |
| `IMPLEMENTATION_STATUS.md` | "Repository snapshot" pinned to PR #100, with 21 parity rows and "V2 under construction" | the status section of [`../../README.md`](../../README.md), [`../qa/PARITY_MATRIX.md`](../qa/PARITY_MATRIX.md) |
| `TESTING.md` | A hand-copied list of V1 engine test names, stale the week it was written | [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md), [`../qa/TEST_PLAN.md`](../qa/TEST_PLAN.md) |
| `JOKER_AND_WILL_IMPLEMENTATION.md` | A second rules document describing the V1 `game-engine`/`core`/`app` layout | [`../gameplay/CANONICAL_RULES.md`](../gameplay/CANONICAL_RULES.md), [`../gameplay/RULE_CHANGELOG.md`](../gameplay/RULE_CHANGELOG.md) |
| `MASTERPROMPT.md` | The prompt that drove the 2026-12 migration effort; its instructions are now the project's rules | [`../../AGENTS.md`](../../AGENTS.md), [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md) |
| `TODOLISTFINAL.md` | Agent handoff list dated 2026-12-22 | [`../OWNER_ACTIONS.md`](../OWNER_ACTIONS.md), [`../KNOWN_ISSUES.md`](../KNOWN_ISSUES.md) |
| `PROJECT_REVIEW_2026-12-22.md` | Point-in-time review ("84 tests, 0 of 21 rows"), superseded by six weeks of work | [`../ENGINEERING_AUDIT.md`](../ENGINEERING_AUDIT.md), [`../qa/PARITY_MATRIX.md`](../qa/PARITY_MATRIX.md) |

Two documents that *look* historical stay in `../architecture/` because they are dated audits of
the code as it was, and the migration's decisions are read against them:
`PHASE_0_AUDIT.md` (the tree before M1) and `V1_AUDIT_2026-12-21.md`.

Recovering any of the removed files:

```bash
git log --all --oneline --diff-filter=D -- GAME_DESIGN.md
git show <commit>^:GAME_DESIGN.md > /tmp/GAME_DESIGN.md
```
