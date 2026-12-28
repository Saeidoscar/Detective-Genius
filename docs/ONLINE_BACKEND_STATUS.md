# Online Backend — status

**Updated:** 2026-12-28 · branch `arena/4840d75c-detective-genius` · base `main@1a26b3e`
**Companion documents:** [`ONLINE_BACKEND_AUDIT.md`](ONLINE_BACKEND_AUDIT.md) (the audit
this status answers to), [`online/RUN_LOCAL.md`](online/RUN_LOCAL.md),
[`online/DEPLOY.md`](online/DEPLOY.md), [`online/ONLINE_API.md`](online/ONLINE_API.md),
[`online/ONLINE_ARCHITECTURE.md`](online/ONLINE_ARCHITECTURE.md).

This is the record the WSL handoff asks for: what is implemented, what is tested, with
which command, and what remains. Results below are from runs on this branch, not from
the README.

---

## 1. Implemented

| Area | State | Where |
|---|---|---|
| Authoritative engine, shared by pass-and-play, LAN and online | done | `packages/engine-core` |
| Guest accounts, rotating refresh tokens, session list, revocation, audit trail | done | `backend/…/auth` |
| Rooms: create, join, leave, close, ban; capacity; owner rules; durable code throttle | done | `backend/…/room` |
| Matches: start, intents, per-recipient projections, snapshots, resume, upkeep | done | `backend/…/match` |
| Realtime: authenticated socket, subscribe, per-recipient `STATE`, chat, budgets | done | `backend/…/realtime` |
| Persistence: Flyway `V1..V9`, snapshot history (newest 32), retention | done | `backend/server/src/main/resources/db/migration` |
| Health: `/health/live`, `/health/ready`, `/api/v1/meta` with capability flags | done | `backend/…/Routes.kt` |
| Housekeeping: restore running matches, expire rooms, audit retention | done | `backend/…/Housekeeping.kt` |
| WSL ergonomics: up / down / health / test scripts | **added on this branch** | `scripts/wsl-*.sh` |
| Module README | **added on this branch** | `backend/README.md` |

## 2. Tested — commands and results

Run on this branch, in this order (the brief's ladder, cheapest first).

| # | Stage | Command | Result |
|---|---|---|---|
| 1 | Engine, LAN networking, LAN HTTP server and host API (Kotlin, no database) | `scripts/verify-suites.sh --kotlin` | **PASS, 4 suites**: engine, network, http-server, host-http |
| 2 | Client + local multiplayer (jsdom) | `scripts/verify-suites.sh --js` / `npx vitest run` in `apps/client` | **PASS — 10/10 jsdom suites; 341 client tests passed, 1 skipped** |
| 3 | Engine artifact reproducibility | `node scripts/check-local-engine.mjs` | **PASS** — 12 sources, byte-identical to the committed artifact |
| 3 | Parity matrix gate | `node scripts/check-parity.mjs` | **PASS** — gate open, no integrity errors |
| 3 | Launch budget | `node apps/client/scripts/check-budget.mjs` | **PASS** — 150.3 KB of 152 KB (engine chunk 45.2 of 60) |
| 3 | PWA invariants | `node apps/client/scripts/check-pwa.mjs` | **PASS** — 7 invariants |
| 4 | Backend (Ktor + PostgreSQL, 23 test classes) | `cd backend && gradle test` (CI: service container) | **PASS in CI** — see the PR's "Backend (Ktor + PostgreSQL)" check |
| — | APK build + reproducibility | CI job "APK build + reproducibility" (needs the Android SDK and the release key; `wsl-test.sh` deliberately does not name the V1 entry point — the M8 retirement moves it) | **PASS in CI** |
| — | WSL scripts | `bash -n scripts/wsl-*.sh`; `wsl-health.sh` against a stub server (live/ready/meta, down, and alive-but-not-ready paths) | **PASS** — three paths exercised, exit codes 0/1 as documented |

A local `gradle` is not available in every environment; when it is not, stage 4 is CI's
job and this document says so rather than claiming a local pass. Nothing in §1 depends on
a result that has not been run somewhere.

**Projection and privacy tests that would fail if the boundary broke**:
`MatchHttpTest` "each player reads their own view, and no detective sees the joker's
material", `MatchSocketTest` (per-recipient `STATE`), `EngineTestSuite.testDataPrivacySanitization`,
`NetworkTestSuite.testPrivateChatStrictIsolation`, `HostHttpApiTestSuite.testOnlyTheJokerReceivesTheDatabase`.

## 3. Remaining

| Item | Why it is not done | Cost |
|---|---|---|
| TLS / reverse proxy for a public deployment | Deliberate: local and LAN only for now; `docs/online/DEPLOY.md` has the shape | deploy-time, no code |
| More than one replica | The hub and round clock are in memory; a second process would push to nobody and double the rate limits | needs Redis pub/sub + shared clocks (`ONL-15`, `ONL-5`) |
| Match history and replay | `features.matchHistory` is `false` on purpose — a flag is true only where a route exists | new read model |
| Spectator projections | Not supported by rule; the brief makes it conditional ("only if deliberately supported") | none yet |
| Handwriting clues (§2) and evidence escrow (§3) of the gameplay upgrade | Blocked on owner decisions ORD-08/ORD-09 | see `docs/gameplay/GAMEPLAY_UPGRADE_IMPACT.md` |

## 4. The one manual step

An Android phone on the same Wi-Fi, against the WSL host:

```bash
scripts/wsl-dev-up.sh --lan        # prints the LAN address and the portproxy reminder
scripts/wsl-health.sh              # confirms live/ready/meta from WSL
# on the phone: open the client, set the door's address to http://<windows-lan-ip>:8080
```

- **Mirrored networking** (Windows 11 22H2+): the WSL address *is* the Windows address;
  nothing to forward.
- **NAT mode**: `netsh interface portproxy add v4tov4 …` plus a firewall rule; the script
  prints both commands with the current address filled in. Then use the **Windows** LAN
  IPv4 from the phone — `localhost` on a phone is the phone.
- **Offline LAN play is unaffected**: it uses UDP beacons, which do not cross a port
  proxy. That path keeps working on a plain hotspot and is covered by
  `NetworkTestSuite` (discovery, QR, multi-client).

## 5. What is safe, kept as three separate claims

1. **Local** — yes. Loopback only, no TLS needed, secrets in untracked `deploy/.env`.
2. **Closed LAN test** — yes, accepting that guest tokens cross the Wi-Fi in clear text,
   that the firewall must be opened on purpose, and that a LAN-reachable dev client is
   served with `npm run dev -- --host 0.0.0.0`.
3. **Public internet** — **no**, not as configured. No TLS, single process, development
   secrets. `docs/online/DEPLOY.md` is the list of what changes.
