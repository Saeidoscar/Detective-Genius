# Online Backend Audit — the WSL handoff brief, re-verified

**Source brief:** `DETECTIVE_GENIUS_WSL_ONLINE_BACKEND_AGENT_HANDOFF.md` (owner upload).
**First written:** 2026-12-28 against `main@1a26b3e`.
**Re-verified:** 2026-12-29 against `main@358b70c` — the "internet multiplayer testing
milestone" (PR #184 and its predecessors) moved the ground under the first version of this
file, so it was rewritten rather than patched. What changed on main: three client modes
instead of a screen catalogue, a public desk (`GET /api/v1/desk`, Quick Match, opt-in
listing, room passwords), Ktor serving the built web client (`DG_WEB_DIR`), Windows
launchers (`windows-server/`), a Cloudflare-tunnel test path, and migration `V10`.

The brief assumes an Android-first repository with no server. **This repository has had a
Ktor + PostgreSQL backend since Phase 1**, and it now also has the Windows/wrapper path the
milestone added. This document maps the brief's requirements to the code that satisfies
them today, names the deliberate differences, and lists what this branch added. Every claim
points at a file, a test, or a command whose output is recorded in
[`ONLINE_BACKEND_STATUS.md`](ONLINE_BACKEND_STATUS.md).

---

## 1. Verdict

| Question | Answer |
|---|---|
| Is there a backend to extend? | **Yes** — `backend/server` (Ktor, ~9 kLOC, 23 test classes, Flyway `V1..V10`). |
| Does the brief's architecture need building? | **No.** Transport, auth/session, application commands, engine adapter, projections and persistence all exist. |
| Should a second `server/` module be created? | **No** — the brief's own constraints 7 and 8 argue for extending the shared engine and the existing module. |
| What did this branch add? | WSL run scripts, a module README, this audit, a status record — the brief's "run it locally" half. |
| Safe to run locally? | **Yes.** |
| Safe for a closed LAN test? | **Yes**, with the firewall and no-TLS caveats named in §7. |
| Safe to expose to the internet? | **Only through the documented tunnel launcher** (`windows-server/start-local-server.bat` + cloudflared, TLS terminated at Cloudflare) — not by opening a port. See §7. |

---

## 2. What the brief asked for, and where it is now

### 2.1 Layering

| Brief layer | Shipped | Evidence |
|---|---|---|
| Transport, REST | Ktor routes | `Routes.kt`, `auth/AuthRoutes.kt`, `room/RoomRoutes.kt`, `match/MatchRoutes.kt` |
| Transport, WebSocket | one authenticated gateway, per-seat projections | `realtime/MatchSocket.kt` (`/api/v1/ws`), `realtime/MatchHub.kt` |
| Auth / session | guest accounts, rotating single-use refresh tokens, session list, revocation, audit | `auth/AuthService.kt`, `AuthHttpTest`, `AuditHttpTest` |
| Application commands | intents validated per phase | `match/MatchService.kt`, `MatchIntentHttpTest` |
| Engine adapter | one engine per match, snapshot restore | `match/EngineMatch.kt`, `SnapshotCodec.kt` |
| Projections | engine-owned allowlist per recipient | `DetectiveGameEngine.createClientView` + `MatchService.projection` |
| Persistence | repositories + Flyway | `room/`, `match/` repositories, `db/migration/V1..V10` |

### 2.2 REST surface today

| Brief proposes | Exists as | Note |
|---|---|---|
| `POST /rooms`, `join`, `leave` | `POST /api/v1/rooms`, `POST /api/v1/rooms/{code}/join`, `…/leave` | plus `close`, bans, member removal |
| public listing / lobby | `GET /api/v1/desk`, `POST /api/v1/desk/create|join|quick` | added by the milestone: opt-in listing, six-character code in the URL fragment, 8–96-character password stored as a salted PBKDF2 verifier, Quick Match serialised per account in PostgreSQL |
| `POST /rooms/{code}/session/refresh` | `POST /api/v1/auth/refresh` | refresh is an account concern; room-scoping it would let a stolen room code refresh credentials |
| `GET /rooms/{code}/snapshot` | `GET /api/v1/rooms/{code}/match` (own projection) and `…/match/snapshot` (resume metadata) | no endpoint serves another seat's data |
| `GET /health/live`, `/health/ready` | identical paths | live never touches the database; ready reports `"database": "ok"` or 503 |
| — | `GET /api/v1/meta` | version + capability flags; a flag is true only where the route exists |
| — | `GET /api/v1/me`, `PATCH /api/v1/me/profile`, `GET /api/v1/me/audit` | own data only; `V10` added title + signature style |

The web client is served from the same origin when `DG_WEB_DIR` is set (`Server.kt`), which
is how the Windows launchers give a phone one origin instead of a CORS allowance.

### 2.3 WebSocket surface

One authenticated envelope carrying a typed intent, shared by the socket and
`POST /api/v1/rooms/{code}/match/intents`:

```json
{ "type": "INTENT", "requestId": "…", "intent": { "type": "guess", "challengeType": "Q1_WHO_ANSWERED_MY_QUESTIONS", "suspectId": "…" } }
```

| Brief command | Shipped |
|---|---|
| `AUTH` / `RECONNECT` | `AUTH {accessToken}` → `AUTHENTICATED`; a reconnect is the same account authenticating again and re-subscribing |
| `SUBSCRIBE` | `SUBSCRIBE {roomCode}` → `SUBSCRIBED`, then `STATE` per recipient |
| `SUBMIT_QUESTIONS` / `_ANSWERS` / `_MYSTERY_GUESS` / `_JOKER_IDENTIFICATION` | `INTENT` with `type: "questions" | "answers" | "guess" | "jokerIdentification"` |
| `SEND_PUBLIC_CHAT` / `_PRIVATE_CHAT` | `CHAT {text, to?}`; private audiences stay in the table transport and are never persisted |
| `REQUEST_PRIVATE_SNAPSHOT` | `STATE` is pushed per recipient; `GET …/match` on demand |
| `PING` | `PING` → `PONG` |

The brief's event names (`ROOM_SNAPSHOT`, `PHASE_CHANGED`, `PLAYER_ELIMINATED`, …) are
carried inside each recipient's `STATE` view plus the frame types `AUTHENTICATED`,
`SUBSCRIBED`, `STATE`, `PONG`, `ERROR`, `CLOSED`. Nothing private is ever broadcast: the hub
sends each subscriber its own projection.

Why one envelope instead of eleven command types: the same intent object drives the REST
route and the socket, so there is one validator, one idempotency key and one error taxonomy
instead of two that can disagree about phase or authorisation.

### 2.4 Privacy

| Requirement | Evidence |
|---|---|
| Allowlist projection, not controller filtering | `createClientView` builds every field explicitly |
| No other active detective's package, questions, answers or mappings | `MatchHttpTest` "each player reads their own view…", `EngineTestSuite.testDataPrivacySanitization` (asserts absence) |
| Joker's complete database only through the Joker projection | `jokerCompleteDatabase` non-null only for the Joker's own view |
| Joker identity hidden until the end | `jokerReveal` populated only in `FINISHED` |
| Eliminated evidence public exactly at the elimination event | `eliminateDetectiveAtomically` appends the revealed package |
| Logs redacted | intent type, room code, outcome — never question/answer text, tokens or packages |

### 2.5 Persistence

Flyway `V1..V10`: accounts/profiles (incl. title + signature style), sessions/audit,
rooms/members, matches, snapshots, bans, visibility narrowing, durable join throttle, desk
listing + password verifier. The brief lists per-entity tables (`questions`, `guesses`,
`eliminations`, `chat_messages`); the engine is the single authority and its state is
persisted as one versioned snapshot per accepted intent (newest 32 kept), so a restore can
never reproduce a half-applied rule. Chat is table talk and is written nowhere.

### 2.6 Game integrity — where each rule is proven

`EngineTestSuite` (all counts in `ONLINE_BACKEND_STATUS.md`): even 4–20, exactly one Joker,
three rounds with cumulative 2/3/4, server-clock round timeouts, immediate win on 4/4, Joker
immunity and victory conditions, the current guess economy (`ceil(N/4)+1` tolerated, flat +1
envelope), duplicate-command idempotency (`MatchIntentHttpTest`, `HostHttpApiTestSuite`), no
guesses after elimination or game end, no mutation from an unauthorised seat
(`RoomModerationTest`, `MatchHttpTest`), public reveal only at elimination, disconnect and
reconnect (`MatchSocketTest`, `online-resume.test.ts`, snapshot restore tests), secure
assignment randomness (9,000-case invariant simulation).

### 2.7 Security gates

Auth on every room action; membership resolved per command; durable escalating room-code
throttle keyed by address (`room/JoinThrottle.kt`); bounded names/questions/answers/chat and a
64 KB socket frame cap (`RealtimeModel.kt`); per-account rate budgets; deliberate CORS
(`CORS_ALLOWED_ORIGINS`, https in production); no committed credentials
(`deploy/.env.example` names only, `scripts/check-secrets.sh`, gitleaks in CI); parameterised
SQL through Exposed; production refuses to start without its secrets (`AppConfig`); typed
error codes that reveal no state; `/health/*` reveals no host, DSN or player.

---

## 3. What this branch added

| Artefact | Why |
|---|---|
| `scripts/wsl-dev-up.sh` | database → server → health → addresses, with the Windows `netsh` portproxy and firewall commands filled in |
| `scripts/wsl-dev-down.sh` | stops gradle and the JVM it forks; keeps the data volume |
| `scripts/wsl-health.sh` | live / ready / meta in one answer, and which of the three is broken |
| `scripts/wsl-test.sh` | the brief's ladder (rules → JavaScript → gates → backend), stopping at the first failure, backend on a scratch database |
| `backend/README.md` | the brief's `server/README.md`, next to the module that exists |
| `docs/ONLINE_BACKEND_STATUS.md` | implemented / tested-with-command / remaining |
| this file | Checkpoint A |

Mapped rather than duplicated: `docker-compose.dev.yml` → `deploy/compose.yaml` (PostgreSQL
on `127.0.0.1:5432`, pinned image, no password in the file); `server/.env.example` →
`deploy/.env.example`. The Windows path already exists as `windows-server/` and is documented
in [`online/PC_INTERNET.md`](online/PC_INTERNET.md); the WSL path is the same server with the
scripts above.

## 4. Deliberate differences from the brief

The 2.2/2.3 tables are the difference list: account-level refresh instead of room-scoped,
one intent envelope instead of per-command frames, one snapshot instead of per-entity tables,
and `deploy/` instead of a second compose file. Each has a reason above; none is silent, and
none of them weakens a requirement the brief states.

## 5. Remaining

TLS terminated inside the process (the supported paths terminate it at Cloudflare or a proxy),
more than one replica (the hub and round clock are in memory), match history
(`meta.features.matchHistory` is `false` on purpose), spectators, and the gameplay upgrade's
§2/§3 (handwriting clues, evidence escrow) which wait on owner decisions ORD-08/ORD-09.

## 6. File map

```
backend/server/src/main/kotlin/com/detectivegenius/backend/
  Main.kt / Server.kt / Routes.kt / AppConfig.kt / Database.kt / Housekeeping.kt
  auth/     guest accounts, refresh rotation, sessions, audit, profile, rate limits
  room/     desk (listing, quick match, passwords), create/join/leave/close/ban, throttle
  match/    intents, projections, snapshots, resume clock, upkeep
  realtime/ socket frames, hub fan-out, round clock, budgets
backend/server/src/main/resources/db/migration/    V1..V10
windows-server/   Windows launchers (native LAN mode + Docker/Cloudflare internet mode)
scripts/          run-local-server.sh, wsl-dev-up.sh, wsl-dev-down.sh, wsl-health.sh, wsl-test.sh
deploy/           compose.yaml (PostgreSQL, loopback), .env.example
docs/online/      ONLINE_API.md, ONLINE_ARCHITECTURE.md, RUN_LOCAL.md, RUNBOOK_WSL2.md,
                  DEPLOY.md, PC_INTERNET.md, SECURITY.md, DATABASE.md
```

## 7. Safety, kept as three claims

1. **Local** — yes. Loopback, no TLS needed, secrets in untracked `deploy/.env`.
2. **Closed LAN test** — yes, accepting: guest tokens cross the Wi-Fi in clear text, the
   firewall must be opened deliberately, and a browser client on another port needs its
   origin in `CORS_ALLOWED_ORIGINS` (or serve the built client from the server's own origin).
   UDP discovery beacons do not cross a WSL port proxy; that only affects the *offline* LAN
   game, which keeps working on a plain hotspot.
3. **Internet** — only through the documented test path: `windows-server/start-local-server.bat`
   with Docker + cloudflared, TLS terminated at Cloudflare, the database published on
   `127.0.0.1` only, and the invitation carrying a code in the fragment rather than a secret.
   Opening a port on your own machine is **not** that path, and `docs/online/DEPLOY.md` is the
   list of what a real deployment changes.
