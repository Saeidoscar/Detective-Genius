# Online Backend Audit — the WSL handoff brief answered against the tree

**Source brief:** `DETECTIVE_GENIUS_WSL_ONLINE_BACKEND_AGENT_HANDOFF.md` (owner upload).
**Tree audited:** `main@358b70c` — the internet multiplayer milestone (three client modes,
public desk, Quick Match, Windows launchers, migration `V10`).
**Companions:** [checkpoint status](ONLINE_BACKEND_STATUS.md) ·
[Windows internet test path](online/PC_INTERNET.md) · [WSL by hand](online/RUNBOOK_WSL2.md) ·
[local run](online/RUN_LOCAL.md) · [deployment](online/DEPLOY.md).

The brief assumes an Android-first repository with no server module and asks, in
Checkpoint A, for an audit before any edit: *confirmed facts, inferred facts, blockers, and a
file-by-file implementation map*, with the warning that README claims are not facts until source
or tests support them. That is what this file is. **The repository already has the backend the
brief plans for** — Ktor + PostgreSQL behind a shared Kotlin engine, built up over Phases 1–8 —
so the verdict is "extend", not "create", and no second `server/` module was added.

Every claim below was checked against source or a test on the tree named above, not against prose.

---

## 1. Confirmed, inferred, blocked

| | Item |
|---|---|
| **Confirmed (read from source)** | `backend/server` is a Gradle module of `backend/`, 24 test classes, Flyway `V1..V10`; routes under `auth/`, `room/`, `match/`, `realtime/`; one WebSocket gateway at `/api/v1/ws`; projections built per recipient by `MatchService.projection` from `createClientView`; `RoomModel` visibility is `CODE` only (`PUBLIC` removed in `V8`); the desk is `GET /api/v1/desk` + `POST /api/v1/desk/{create,quick,join}`; `DG_WEB_DIR` makes Ktor serve the built client same-origin. |
| **Confirmed (read from tests)** | `MatchHttpTest` (own view only), `MatchSocketTest` (per-recipient `STATE`), `MatchIntentHttpTest` (retried intent applied once), `RoomJoinThrottleTest`, `EngineTestSuite.testDataPrivacySanitization`, `NetworkTestSuite.testPrivateChatStrictIsolation`, `HostHttpApiTestSuite.testOnlyTheJokerReceivesTheDatabase`. |
| **Inferred (consistent with both, not separately proven here)** | That the desk's 100-table cap and PBKDF2 verifier are what a load test would show on a slow laptop; that a WSL2 NAT port proxy will not forward the offline LAN's UDP beacons (documented behaviour, not measured on this machine). |
| **Blocked in the agent sandbox** | No Docker, no PostgreSQL, no Maven Central: `gradle test`, migrations, multi-client runs and `wsl-test.sh --backend` are yours to run in WSL. CI runs the backend suite against a PostgreSQL service container, which is the evidence this document cites for it. |
| **Out of scope by the brief** | Deploying. `docs/online/DEPLOY.md` documents it; nothing here publishes anything. |

---

## 2. Verdict

| Question | Answer |
|---|---|
| Is there a backend to extend? | **Yes** — Ktor 2.3.11 + PostgreSQL, `V1..V10`, 24 test classes. |
| Does the brief's architecture need building? | **No.** Transport, auth/session, commands, engine adapter, projections, persistence all exist. |
| Should a second `server/` module exist? | **No** — the brief's own constraints 7 and 8 prefer extending the shared engine and the existing module. |
| What did this branch add? | The WSL run scripts, a module README, this audit and a status record. |
| Safe to run locally? | **Yes.** |
| Safe for a closed LAN test? | **Yes**, with the caveats in §7. |
| Safe to expose to the internet? | **Only through the documented tunnel launcher** (TLS terminated at Cloudflare) — not by opening a port. §7. |

## 3. What the brief asked for, and where it is

### 3.1 Layering

| Brief layer | Shipped | Evidence |
|---|---|---|
| Transport, REST | Ktor routes | `Routes.kt`, `auth/AuthRoutes.kt`, `room/RoomRoutes.kt`, `match/MatchRoutes.kt` |
| Transport, WebSocket | one authenticated gateway, per-seat projections | `realtime/MatchSocket.kt`, `realtime/MatchHub.kt` |
| Auth / session | guest accounts, rotating single-use refresh tokens, sessions, revocation, audit | `auth/AuthService.kt`, `AuthHttpTest`, `AuditHttpTest` |
| Application commands | intents validated per phase | `match/MatchService.kt`, `MatchIntentHttpTest` |
| Engine adapter | one engine per match, snapshot restore | `match/EngineMatch.kt`, `SnapshotCodec.kt` |
| Projections | engine-owned allowlist per recipient | `createClientView` + `MatchService.projection` |
| Persistence | repositories + Flyway | `room/`, `match/` repositories, `db/migration/V1..V10` |

### 3.2 REST surface today

| Brief proposes | Exists as | Note |
|---|---|---|
| `POST /rooms`, `join`, `leave` | `POST /api/v1/rooms`, `…/{code}/join`, `…/leave` | plus `close`, bans, member removal |
| public listing / lobby | `GET /api/v1/desk`, `POST /api/v1/desk/create|join|quick` | opt-in listing, six-character code carried in the URL fragment, 8–96-character password stored as a salted PBKDF2 verifier, Quick Match serialised per account in PostgreSQL, 100-table cap |
| `POST /rooms/{code}/session/refresh` | `POST /api/v1/auth/refresh` | refresh is an account concern; room-scoping it would let a stolen room code refresh credentials |
| `GET /rooms/{code}/snapshot` | `GET /api/v1/rooms/{code}/match` and `…/match/snapshot` | no endpoint serves another seat's data |
| `GET /health/live`, `/health/ready` | identical paths | live never touches the database; ready reports `"database":"ok"` or 503 |
| — | `GET /api/v1/meta` | version + capability flags; a flag is true only where the route exists |
| — | `GET /api/v1/me`, `PATCH /api/v1/me/profile`, `GET /api/v1/me/audit` | own data only; `V10` added title and signature style |

### 3.3 WebSocket surface

One authenticated envelope carrying a typed intent, shared by the socket and
`POST /api/v1/rooms/{code}/match/intents`:

```json
{ "type": "INTENT", "requestId": "…", "intent": { "type": "guess", "challengeType": "Q1_WHO_ANSWERED_MY_QUESTIONS", "suspectId": "…" } }
```

| Brief command | Shipped |
|---|---|
| `AUTH` / `RECONNECT` | `AUTH {accessToken}` → `AUTHENTICATED`; a reconnect is the same account authenticating and re-subscribing |
| `SUBSCRIBE` | `SUBSCRIBE {roomCode}` → `SUBSCRIBED`, then `STATE` per recipient |
| `SUBMIT_QUESTIONS` / `_ANSWERS` / `_MYSTERY_GUESS` / `_JOKER_IDENTIFICATION` | `INTENT` with `type: "questions" | "answers" | "guess" | "jokerIdentification"` |
| `SEND_PUBLIC_CHAT` / `_PRIVATE_CHAT` | `CHAT {text, to?}`; private audiences stay in the table transport and are never persisted |
| `REQUEST_PRIVATE_SNAPSHOT` | `STATE` is pushed per recipient; `GET …/match` on demand |
| `PING` | `PING` → `PONG` |

The brief's event names (`ROOM_SNAPSHOT`, `PHASE_CHANGED`, `PLAYER_ELIMINATED`, …) travel inside
each recipient's `STATE` view. Nothing private is broadcast: the hub sends each subscriber its
own projection.

Why one envelope instead of eleven command types: the same intent object drives the REST route
and the socket, so there is one validator, one idempotency key and one error taxonomy.

### 3.4 Privacy

| Requirement | Evidence |
|---|---|
| Allowlist projection, not controller filtering | `createClientView` builds every field explicitly |
| No other detective's package, questions, answers or mappings | `MatchHttpTest`, `EngineTestSuite.testDataPrivacySanitization` (asserts absence) |
| Joker's complete database only through the Joker projection | `jokerCompleteDatabase` non-null only for the Joker's own view |
| Joker identity hidden until the end | `jokerReveal` only in `FINISHED` |
| Eliminated evidence public exactly at elimination | `eliminateDetectiveAtomically` appends the revealed package |
| Logs redacted | intent type, room code, outcome — never question/answer text, tokens or packages |

### 3.5 Persistence

Flyway `V1..V10`: accounts/profiles (incl. title + signature style), sessions/audit,
rooms/members, matches, snapshots, bans, visibility narrowing, durable join throttle, desk
listing + password verifier. The brief lists per-entity tables; instead the engine is the single
authority and its state is persisted as one versioned snapshot per accepted intent (newest 32
kept), so a restore cannot reproduce a half-applied rule. Chat is table talk and is written
nowhere.

### 3.6 Game integrity — where each rule is proven

`EngineTestSuite`: even 4–20, exactly one Joker, three rounds with cumulative 2/3/4, server-clock
round timeouts, immediate win on 4/4, Joker immunity and victory, the guess economy
(`ceil(N/4)+1` tolerated, flat +1), idempotency (`MatchIntentHttpTest`, `HostHttpApiTestSuite`),
no guesses after elimination or game end, no mutation from an unauthorised seat
(`RoomModerationTest`, `MatchHttpTest`), public reveal only at elimination, disconnect/reconnect
(`MatchSocketTest`, `online-resume.test.ts`), secure assignment randomness (9,000-case invariant
simulation).

### 3.7 Security gates

Auth on every room action; membership resolved per command; durable escalating room-code throttle
(`room/JoinThrottle.kt`); bounded names/questions/answers/chat and a 64 KB socket frame cap; per-account
rate budgets; deliberate CORS; no committed credentials (`deploy/.env.example` names only,
`scripts/check-secrets.sh`, gitleaks in CI); parameterised SQL through Exposed; production refuses to
start without its secrets; typed error codes; `/health/*` reveals no host, DSN or player.

## 4. What this branch added

| Artefact | Why |
|---|---|
| `scripts/wsl-dev-up.sh` | database → server → health → addresses, with the Windows `netsh` portproxy and firewall commands filled in |
| `scripts/wsl-dev-down.sh` | stops gradle and the JVM it forks; keeps the data volume |
| `scripts/wsl-health.sh` | live / ready / meta in one answer, and which of the three is broken |
| `scripts/wsl-test.sh` | the brief's ladder (rules → client → gates → backend), stopping at the first failure, backend on a scratch database |
| `backend/README.md` | the brief's `server/README.md`, next to the module that exists |
| `docs/ONLINE_BACKEND_STATUS.md` | implemented / tested-with-command / remaining |
| this file | Checkpoint A |

Mapped rather than duplicated: `docker-compose.dev.yml` → `deploy/compose.yaml` (PostgreSQL on
`127.0.0.1:5432`, pinned image, no password in the file); `server/.env.example` →
`deploy/.env.example`. `server/README.md` → `backend/README.md`, because the module is `backend/`,
not `server/`. The Windows path already exists as `windows-server/` and is documented in
[`online/PC_INTERNET.md`](online/PC_INTERNET.md).

## 5. Deliberate differences from the brief

§3.2 and §3.3 are the difference list: account-level refresh instead of room-scoped, one intent
envelope instead of per-command frames, one snapshot instead of per-entity tables, `deploy/`
instead of a second compose file. Each has a reason above; none is silent, and none weakens a
requirement the brief states.

## 6. Remaining

TLS inside the process (both supported paths terminate it outside), more than one replica (the hub
and round clock are in memory), match history (`meta.features.matchHistory` is `false` on
purpose), spectators, and the gameplay upgrade's §2/§3 (handwriting clues, evidence escrow), which
wait on owner decisions ORD-08/ORD-09. One client-side gap found while verifying this tree:
`POST /api/v1/desk/quick` has no caller — `Desk.action` is `'join' | 'create'` and nothing
dispatches `quick`, so the Quick Match button would have to be wired before that route is
reachable from the web client.

## 7. File map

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

## 8. Safety, kept as three claims

1. **Local** — yes. Loopback, no TLS needed, secrets in untracked `deploy/.env`.
2. **Closed LAN test** — yes, accepting: guest tokens cross the Wi-Fi in clear text, the firewall
   must be opened deliberately, and a browser client on another port needs its origin in
   `CORS_ALLOWED_ORIGINS` (or serve the built client from the server's own origin). UDP discovery
   beacons do not cross a WSL port proxy; that affects only the *offline* LAN game, which keeps
   working on a plain hotspot.
3. **Internet** — only through the documented test path: `windows-server/start-local-server.bat`
   with Docker + cloudflared, TLS terminated at Cloudflare, the database on loopback only, and the
   invitation carrying a code in the fragment rather than a secret. Opening a port on your own
   machine is **not** that path; `docs/online/DEPLOY.md` lists what a real deployment changes.
