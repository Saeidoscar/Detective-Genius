# Online Backend — status

**Updated:** 2026-12-29 · tree: `main@358b70c` (internet multiplayer milestone) with this
branch's WSL work on top.
**Companions:** [audit](ONLINE_BACKEND_AUDIT.md) (the brief answered line by line),
[Windows internet test path](online/PC_INTERNET.md), [WSL by hand](online/RUNBOOK_WSL2.md),
[local run](online/RUN_LOCAL.md), [API](online/ONLINE_API.md).

Every number below was measured on this branch; the command is named next to it.

---

## 1. Implemented

| Area | State | Where |
|---|---|---|
| Three client modes: Online (backend rooms from a saved profile), Local (pass-the-phone), Campaign (placeholder) | done | `apps/client` |
| Public desk: listing, Quick Match, opt-in public room, password (PBKDF2), invitation code in the fragment | done | `backend/…/room`, `GET /api/v1/desk` |
| Rooms: create, join, leave, close, bans, member removal, capacity, owner rules | done | `backend/…/room` |
| Matches: start, intents, per-recipient projections, snapshots, resume, upkeep | done | `backend/…/match` |
| Realtime: authenticated socket per seat, per-recipient `STATE`, chat, budgets | done | `backend/…/realtime` |
| Identity: guest accounts, rotating single-use refresh tokens, sessions, revocation, audit, profile (title, signature style — `V10`) | done | `backend/…/auth` |
| Persistence: Flyway `V1..V10`, snapshot history (newest 32), retention | done | `db/migration` |
| One-origin serving of the built client (`DG_WEB_DIR`) | done | `backend/…/Server.kt` |
| Windows launchers: native LAN mode, Docker + Cloudflare internet mode | done | `windows-server/` |
| Health: `/health/live`, `/health/ready`, `/api/v1/meta` with capability flags | done | `backend/…/Routes.kt` |
| WSL wrappers: up / down / health / test | **added on this branch** | `scripts/wsl-*.sh` |
| This status record and the audit | **added on this branch** | `docs/ONLINE_BACKEND_*.md` |

## 2. Tested — commands and results from this tree

| # | Stage | Command | Result |
|---|---|---|---|
| 1 | Engine, LAN networking, LAN HTTP server, LAN host API (Kotlin, no database) | `scripts/verify-suites.sh --kotlin` | PASS — 4 suites (engine, network, http-server, host-http) |
| 2 | Client + local multiplayer (jsdom) | `scripts/verify-suites.sh --js` | PASS — 10/10 suites |
| 2 | Client unit/UI and coverage | `cd apps/client && npm run test:coverage` | PASS — 27 files, 322 tests; branches 84.01% (floor 84%) |
| 3 | Engine artifact reproducibility | `node scripts/check-local-engine.mjs` | PASS — 12 engine sources, byte-identical |
| 3 | Parity gate | `node scripts/check-parity.mjs` | PASS — gate open (matrix regenerated for this tree) |
| 3 | Parity gate self-test | `bash scripts/test-parity-gate.sh` | PASS — 10/10 mutations rejected |
| 3 | Launch budget | `npm run build` then `node apps/client/scripts/check-budget.mjs` | PASS — 151.0 KB of 152 (engine chunk 45.2 of 60) |
| 3 | PWA invariants | `node apps/client/scripts/check-pwa.mjs` | PASS — 7 invariants |
| 3 | M8 retirement rehearsal | `node scripts/phase-m8-retire-v1.mjs --rehearse` | PASS — 11/11 assertions |
| 3 | Secret scan | `bash scripts/check-secrets.sh` | PASS — 5 known findings, all waived and unexpired |
| 4 | Backend (Ktor + PostgreSQL, 24 test classes) | `cd backend && gradle test` (CI service container) | PASS in CI — "Backend (Ktor + PostgreSQL)" |
| 5 | APK build + reproducibility | CI job | PASS in CI |
| — | WSL scripts | `bash -n scripts/wsl-*.sh`; `wsl-health.sh` against a stub server (healthy, down, alive-but-not-ready) | PASS — exit 0/1 as documented |

`wsl-test.sh` runs stages 1–3 as one command, and stage 4 with `--backend` on a scratch database
(`detective_genius_test`), because `TestDatabase` truncates every mutable table — pointing it at
the database your local game uses would delete the rooms you are testing with.

**Privacy/integrity tests that would fail if a boundary broke:** `MatchHttpTest` (own view only),
`MatchSocketTest` (per-recipient `STATE`), `EngineTestSuite.testDataPrivacySanitization`,
`NetworkTestSuite.testPrivateChatStrictIsolation`,
`HostHttpApiTestSuite.testOnlyTheJokerReceivesTheDatabase`, `MatchIntentHttpTest` (retried intent
applied once), `RoomJoinThrottleTest`.

## 3. Remaining

| Item | Why it is not done | Cost |
|---|---|---|
| TLS inside the process | Both supported paths terminate TLS outside it | deploy-time |
| More than one replica | Hub and round clock are in memory | needs pub/sub + shared clocks |
| Match history / replay | `meta.features.matchHistory` is `false` on purpose | new read model |
| Spectators | Not supported by the rules; the brief makes it conditional | none yet |
| Quick Match from the web client | `POST /api/v1/desk/quick` exists but `Desk.action` is `'join' | 'create'` and nothing dispatches `quick` | one screen action |
| Handwriting clues, evidence escrow | Blocked on ORD-08/ORD-09 (`docs/gameplay/GAMEPLAY_UPGRADE_IMPACT.md`) | see that document |

## 4. The one manual step

A phone against a server running on the laptop:

- **Internet test (supported):** `windows-server/start-local-server.bat`, share the verified HTTPS
  link — [`online/PC_INTERNET.md`](online/PC_INTERNET.md). Nothing to forward.
- **Same Wi-Fi, from WSL:** `scripts/wsl-dev-up.sh --lan` prints the LAN address and the two
  Windows commands (`netsh interface portproxy add …`, firewall rule) with the current address
  filled in; with WSL2 mirrored networking nothing needs forwarding. Then `scripts/wsl-health.sh`
  confirms live/ready/meta before you hand a phone the address.
- **Same Wi-Fi, native Windows LAN mode:** `windows-server/START_SERVER.bat`, checked with
  `CHECK_SERVER.bat`, stopped with `STOP_SERVER.bat`.
- **Offline LAN play is unaffected** by any of this: it uses UDP beacons, covered by
  `NetworkTestSuite`, and works on a plain hotspot.

## 5. What is safe — three separate claims

1. **Local** — yes. Loopback, no TLS needed, secrets in untracked `deploy/.env`.
2. **Closed LAN test** — yes, accepting that guest tokens cross the Wi-Fi in clear text and that
   the firewall must be opened on purpose.
3. **Internet** — only through the documented tunnel launcher (TLS at Cloudflare, database on
   loopback only, invitation carrying a code in the fragment). Opening a port on your own router
   is not that path; `docs/online/DEPLOY.md` is what a real deployment changes.
