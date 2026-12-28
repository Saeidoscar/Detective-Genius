# Online Backend Audit — WSL handoff

**Source brief:** `DETECTIVE_GENIUS_WSL_ONLINE_BACKEND_AGENT_HANDOFF.md` (owner upload, 2026-12-28).
**Checkpoint:** A (inspect and report) — extended with the small set of artefacts the brief asks
for that the repository did not already have.
**Branch:** `arena/4840d75c-detective-genius`, cut from `main@1a26b3e`.

The brief assumes an Android-first repository without a server. **That is not this repository.**
A Ktor + PostgreSQL backend, a LAN host/client, a shared Kotlin engine, migrations, socket
gateway, projections, rate limits and an audit trail already exist and run in CI. This document
maps every requirement in the brief to the code and tests that satisfy it, names the places
where the brief's proposed vocabulary differs from the shipped one (and why the shipped one
stays), and lists what genuinely had to be built — which was the WSL ergonomics, not the backend.

Nothing here is taken from the README. Each claim cites a file and, where it matters, the test
that would fail if the claim stopped being true.

---

## 1. Verdict

| Question | Answer |
|---|---|
| Is there a backend to extend? | **Yes** — `backend/` (Ktor, 8 kLOC, 23 test classes) with its own Gradle build. |
| Does it need a rewrite to meet the brief? | **No.** It already implements transport, auth/session, application commands, an engine adapter, per-recipient projections and persistence behind interfaces. |
| Should a second `server/` module be created? | **No** — the brief's own constraints 7 and 8 (keep the engine framework-free, do not migrate for style) argue for extending what exists. |
| What was actually missing? | WSL run scripts, a module README, this audit, a status document. Built in this branch. |
| Is the project safe to run locally? | **Yes** (§7). |
| Safe for a closed LAN test? | **Yes with the risks named in §7** — no TLS, firewall must be opened deliberately, UDP beacons do not cross a WSL port proxy. |
| Safe for public internet exposure? | **No, not as configured.** It has no TLS, no proxy trust until you configure it, and one process by design. |

---

## 2. Confirmed — repository facts, with evidence

### 2.1 Layout and build

| Claim | Evidence | Verdict |
|---|---|---|
| Shared Kotlin engine, Android-independent | `packages/engine-core/src/commonMain` (rules, state, protocol); `apps/client/src/test/no-rules.test.ts` fails if the client owns a rule | confirmed |
| LAN host/client | `networking/` — `EmbeddedHttpServer`, `DetectiveHostServer`, `LocalDiscoveryManager`, `NetworkTestSuite` (multi-client, private-chat isolation, discovery) | confirmed |
| Online backend | `backend/server` as its own Gradle build (`backend/settings.gradle.kts`), Ktor + Exposed + Flyway, no committed wrapper jar | confirmed |
| Android client unaffected by backend work | `apps/client` (Capacitor shell) and `app/` (V1, frozen) built by `build-apk.sh` / CI job "APK build + reproducibility" | confirmed |
| Client has no server rules | online client is `apps/client/src/transport/onlineApi.ts` + `hostApi.ts`; both print host numbers | confirmed |

### 2.2 Layers the brief requires, and where they live

| Brief layer | Shipped | Evidence |
|---|---|---|
| Transport (REST) | Ktor routes | `Routes.kt` (health, meta), `auth/AuthRoutes.kt`, `room/RoomRoutes.kt`, `match/MatchRoutes.kt` |
| Transport (WebSocket) | one gateway, authenticated frames | `realtime/MatchSocket.kt:371` `webSocket("/api/v1/ws")`; `MatchHub` fan-out |
| Auth / session | guest accounts, rotating refresh tokens, session list, revocation | `auth/AuthService.kt`, `auth/Tokens.kt`, `AuthHttpTest` |
| Application commands | intents, validated per phase | `match/MatchService.kt`, `MatchIntentHttpTest` |
| Engine adapter | one engine instance per match, snapshot restore | `match/EngineMatch.kt`, `resume` path in `MatchService` |
| Projections | per-recipient build, engine-owned allowlist | `DetectiveGameEngine.createClientView` (engine) + `MatchService.projection` |
| Persistence behind interfaces | repositories + Flyway migrations | `room/RoomRepository.kt`, `match/MatchRepository.kt`, `db/migration/V1…V9` |

### 2.3 REST surface (shipped) versus the brief's proposals

| Brief | Shipped | Note |
|---|---|---|
| `POST /rooms` | `POST /api/v1/rooms` (`RoomRoutes.kt:96`) | plus `GET /api/v1/rooms` (own rooms only) |
| `POST /rooms/{code}/join` | `POST /api/v1/rooms/{code}/join` | idempotent per `Idempotency-Key` |
| `POST /rooms/{code}/session/refresh` | `POST /api/v1/auth/refresh` | refresh is an *account* concern, not a room one: one token serves every room the account is in, and a room cannot outlive its owner. Room-scoping it would let a stolen room code refresh credentials. |
| `GET /rooms/{code}/snapshot` | `GET /api/v1/rooms/{code}/match` (projection) and `GET …/match/snapshot` (resume metadata) | the projection is the caller's own view; no endpoint serves another seat's data |
| `POST /rooms/{code}/leave` | `POST /api/v1/rooms/{code}/leave` | 204, idempotent |
| `GET /health/live`, `GET /health/ready` | identical paths (`Routes.kt:28,32`) | live never touches the database; ready reports `"database": "ok"` or 503 |
| — | `GET /api/v1/meta` | version + capability flags; a flag is true only where the route exists |
| — | `GET /api/v1/me`, `PATCH /api/v1/me/profile`, `GET /api/v1/me/audit` | own data only |

No unrestricted `GET /game-state` exists. Every match route resolves the caller's seat and
projects for it (`MatchRoutes.kt`, `MatchHttpTest` "each player reads their own view").

### 2.4 WebSocket surface

The brief proposes one command type per action (`SUBMIT_QUESTIONS`, `SUBMIT_MYSTERY_GUESS`, …).
The shipped protocol uses **one authenticated envelope** carrying a typed intent:

```json
{ "type": "INTENT", "requestId": "…", "intent": { "type": "guess", "challengeType": "Q1_WHO_ANSWERED_MY_QUESTIONS", "suspectId": "…" } }
```

| Brief command | Shipped equivalent |
|---|---|
| `AUTH` / `RECONNECT` | `AUTH {accessToken}` → `AUTHENTICATED`; a reconnect is the same account authenticating again and re-subscribing (`ONL-17` tab-scoped session record) |
| `SUBSCRIBE` | `SUBSCRIBE {roomCode}` → `SUBSCRIBED`, then `STATE` per recipient |
| `SUBMIT_QUESTIONS` | `INTENT` with `type: "questions"` |
| `SUBMIT_ANSWERS` | `INTENT` with `type: "answers"` |
| `SUBMIT_MYSTERY_GUESS` | `INTENT` with `type: "guess"` |
| `SUBMIT_JOKER_IDENTIFICATION` | `INTENT` with `type: "jokerIdentification"` |
| `SEND_PUBLIC_CHAT` / `SEND_PRIVATE_CHAT` | `CHAT {text, to?}` — private audiences are table-only, never persisted |
| `REQUEST_PRIVATE_SNAPSHOT` | `STATE` is pushed per recipient; `GET …/match` fetches it on demand |
| `PING` | `PING` → `PONG` |

Why the shipped shape stays: the intent is the *same* object the HTTP route accepts
(`POST /api/v1/rooms/{code}/match/intents`), so the socket and REST share one validator, one
idempotency key and one error taxonomy. One command type per action would double that surface
and add a second place for phase/authorisation rules to drift. The envelope is documented in
`docs/online/ONLINE_API.md`.

Events: the brief's `ROOM_SNAPSHOT`, `PHASE_CHANGED`, `PLAYER_ELIMINATED`, … are carried inside
the per-recipient `STATE` view and the response frames (`AUTHENTICATED`, `SUBSCRIBED`, `STATE`,
`PONG`, `ERROR`, `CLOSED`). There is no shared broadcast of private data: `MatchHub` sends each
subscriber its own projection, which is what the brief actually requires.

### 2.5 Privacy and projections

| Requirement | Evidence |
|---|---|
| Allowlist, not field-stripping in controllers | the projection is built in the engine (`createClientView`), one builder, all fields chosen explicitly |
| A detective never sees another active player's package, questions, answers or hidden mappings | `MatchHttpTest` "each player reads their own view, and no detective sees the joker's material"; `EngineTestSuite.testDataPrivacySanitization` asserts absence |
| The Joker gets the complete database through a deliberate projection | `jokerCompleteDatabase` is non-null only for the joker's own view; `testJokerDatabaseCarriesAnswers` |
| Joker identity never leaks before the end | `jokerReveal` is populated only in `FINISHED`; asserted in the engine suite |
| Eliminated evidence becomes public at the authoritative event | `publiclyRevealedPackages` is appended inside `eliminateDetectiveAtomically` |
| Redaction in logs | the server logs intent type, room code and outcome — never question/answer text, tokens, or package contents (`MatchService.answered` logs `solved=…`, not the suspect) |

### 2.6 Persistence

Flyway migrations `V1..V9`: accounts/profiles, sessions/audit, rooms/members, matches,
match_snapshots, room_bans, audit index, visibility narrowing, durable join throttle.

The brief lists `questions`, `answers`, `evidence_packages`, `guesses`, `eliminations`,
`chat_messages` as tables. **They are deliberately not tables.** The engine owns the rules and
the whole authoritative state, and it is persisted as one versioned snapshot per accepted intent
(`match_snapshots`, newest 32 kept) so a restore cannot reproduce a half-applied rule. Splitting
it into per-entity tables would create a second authority for questions, guesses and eliminations
— exactly the duplication constraint 3 forbids — and would have to be re-validated against the
engine on every read. Chat is table talk by design and is written nowhere (`ONL-14`).

UUIDs are used internally; room codes are short, human, rate-limited (durable, keyed by address,
never by code) and are **not** an authorisation credential — every command requires a session and
membership.

### 2.7 Game integrity — where each rule is proven

| Rule | Proof |
|---|---|
| Even count, 4–20 | `ValidationRules.canStartGame`, `EngineTestSuite` + `testV2Proportional…` table walk |
| Exactly one Joker | `assignJoker` / `startGame`, asserted across the simulation suite |
| Three rounds, cumulative 2/3/4 | `RoundState`, `testCompleteGameFlowAndRules` |
| Round clock from the server's clock | `realtime/RoundClock.kt`, `ResumeClock`, `testStaleRoundTimeoutRejectionAndMonotonicClock` |
| Immediate win on 4/4 | `checkEarlyRoundAdvancement`, `testWinnerDeterminationAndImmediateVictory` |
| Joker immunity | `testJokerVictoryByEliminationTarget`, runtime rejection of joker guesses |
| Wrong-guess allowance (current rule) | `docs/gameplay/CANONICAL_RULES.md` §3; `testV2ProportionalWrongGuessAllowanceAcrossAllPlayerCounts`, `testGuessEconomy*` |
| Joker-ID reward/penalties | `testGuessEconomyFlatJokerRewardAcrossAllPlayerCounts`, ORD-01/ORD-11 |
| No duplicate application of a retried command | `Idempotency-Key` on intents (`MatchIntentHttpTest`, LAN: `HostHttpApiTestSuite.testRetriedIntentIsAppliedOnce`) |
| No guesses after elimination or game end | engine rejects (`PlayerEliminated`, phase check); `testGuessEconomyRejectionsCostNothing` |
| No mutation from an unauthorised player | every intent resolves the caller's seat; `RoomModerationTest`, `MatchHttpTest` "only the host may start" |
| Public reveal only at elimination | `eliminateDetectiveAtomically` |
| Disconnect/reconnect | `MatchSocketTest` (socket lifecycle), `online-resume.test.ts`, `testSnapshotAndRestore*` |
| Secure randomness where required | `AssignmentSolver` + engine `random`; assignment invariant simulation (9,000 cases) |

### 2.8 Security gates

| Gate | Status | Evidence |
|---|---|---|
| Auth required for room actions | yes | `requireSession` on every route; `AuthHttpTest` |
| Membership checked per command | yes | `MatchService`/`RoomService` resolve the seat first |
| Room-code brute force | durable, escalating, keyed by address | `room/JoinThrottle.kt`, `RoomJoinThrottleTest` |
| Bounded inputs | per-field limits in `ProfileRules` / `ValidationRules`; request body cap | `AppConfigTest`, `MatchIntentHttpTest` |
| WebSocket frame cap + rate limit | 64 KB max frame (`RealtimeModel.kt:130`), per-account budgets | `MatchSocketTest`, `RateLimiterTest` |
| CORS deliberate | `CORS_ALLOWED_ORIGINS`, https required in production | `Server.kt:183`, `ProxyTrustTest` |
| No committed credentials | `deploy/.env.example` names only; `scripts/check-secrets.sh` + gitleaks in CI | CI jobs "Secret scan", "Gitleaks" |
| Parameterised SQL | Exposed DSL | repositories |
| Secrets from the environment | `AppConfig` refuses to start in production without them | `AppConfigTest` |
| Errors reveal nothing | typed failure codes, no internal text | `Errors.kt`, `ApiHttp.kt` |
| Reconnect tokens cannot cross rooms | a token authenticates an account, and membership is re-resolved per room | `MatchService` |
| Health reveals nothing | `/health/*` returns status + `"database"` only | `ServerHttpTest` |
| Redacted logs | see §2.5 | `MatchService` |

---

## 3. Inferred (source supports it, no direct test)

- The RoundClock's behaviour across a **WSL2 suspend/resume** of the whole VM (the repo tests a
  server restart, not a laptop sleeping). Practical effect: a sleeping host pauses the wall clock
  the engine uses, so a round that "should" have expired during the nap expires on wake with the
  documented two-minute grace. Not separately tested.
- `TRUSTED_PROXIES` handling for a Windows `netsh portproxy` hop — the proxy trust logic is tested
  (`ProxyTrustTest`), the specific WSL→Windows hop is not, and it does not need to be: from the
  server's point of view it is another loopback peer.

## 4. Blockers

None for local or closed-LAN use. For public exposure the blockers are by design and are already
written down in `docs/online/DEPLOY.md`: no TLS, single process (in-memory hub and clocks), in-process
rate limits that a second replica would double.

## 5. What this branch adds

| Artefact | Why the brief asks for it |
|---|---|
| `scripts/wsl-dev-up.sh` | start database + server on WSL, print the health URL **and** the LAN address for a phone |
| `scripts/wsl-dev-down.sh` | stop both, keep the data volume |
| `scripts/wsl-health.sh` | live/ready/meta in one answer, with the LAN address and the Windows portproxy reminder |
| `scripts/wsl-test.sh` | the brief's cheapest-first ladder as one command, stopping at the first failure |
| `backend/README.md` | the brief's `server/README.md`, next to the module that exists |
| `docs/ONLINE_BACKEND_STATUS.md` | the brief's required status record: implemented, tested, remaining |
| this file | Checkpoint A |

Mapped rather than created: `docker-compose.dev.yml` → `deploy/compose.yaml` (PostgreSQL on
127.0.0.1, pinned image, no password in the file); `server/.env.example` → `deploy/.env.example`.

## 6. File-by-file implementation map

```
backend/server/src/main/kotlin/com/detectivegenius/backend/
  Main.kt            process entry; frame cap (64 KB); config → engine-independent wiring
  Server.kt          Ktor install order; CORS; socket; graceful shutdown
  Routes.kt          /health/live, /health/ready, /api/v1/meta (capabilities)
  AppConfig.kt       every knob, validated; production refuses to start without secrets
  Database.kt        Hikari + Flyway; migrations on start (toggle)
  Housekeeping.kt    restores running matches, expires rooms, retention
  auth/              guest accounts, refresh rotation, audit, profile rules, rate limits
  room/              create/join/leave/close/ban, durable code throttle, membership
  match/             intents, projections, snapshots (codec), resume clock, upkeep
  realtime/          socket frames, hub fan-out, round clock, budgets
scripts/
  run-local-server.sh   development defaults → gradle :server:run
  wsl-dev-up.sh / down / health / test   ← new in this branch
deploy/
  compose.yaml       PostgreSQL 17.2 on 127.0.0.1, named volume, healthcheck
  .env.example       names only
docs/online/
  ONLINE_API.md, ONLINE_ARCHITECTURE.md, RUN_LOCAL.md, DEPLOY.md, SECURITY.md
```

## 7. The three claims, kept separate

1. **Safe to run locally** — yes. Loopback only, no TLS needed, secrets in an untracked env file.
2. **Safe for a closed LAN test** — yes, accepting: guest tokens cross the Wi-Fi in clear text,
   the firewall must be opened for the server port (and the dev client's port), and UDP beacons do
   not cross a WSL port proxy (the online path is HTTPS/WSS, so this only affects the *offline*
   discovery path, which keeps working on a plain LAN/hotspot).
3. **Safe for public internet exposure** — no. Needs TLS termination, `TRUSTED_PROXIES`
   configured, a single replica or a shared hub, and rotated secrets. `docs/online/DEPLOY.md`.
