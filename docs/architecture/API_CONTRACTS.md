# Detective Genius Online V2 — API & WebSocket Contracts

> **Correction (M4, 2026-12-19).** This document described a WSS-based real-time
> transport and a backend that do not exist. What actually exists, ships, and was
> verified working from a real browser is the **host device's local HTTP API**,
> documented in §0 below. Sections 1+ remain a *target* design for a future online
> backend and are labelled accordingly — no part of it is implemented.
> See `docs/architecture/prototypes/BROWSER_LAN_JOIN.md` and `ADR-0009`.

**Version:** 2.0.0 (target) — see §0 for the implemented transport
**Transport (implemented):** local HTTP polling on the host device
**Transport (target only):** HTTPS REST + WSS

---

---

## 0. The transport that actually exists (implemented & verified)

Served by `EmbeddedHttpServer` on the host device, bound to `0.0.0.0`. Browser
origins are allowlisted (`localhost` development/native origins); requests with
other explicit origins are rejected. Guest sessions use a random server-issued
bearer token.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/ping` | liveness + room summary |
| GET | `/api/host-info` | room id, name, host nickname, port |
| POST | `/api/join` | join a room; returns a server-assigned `playerId` and random `sessionToken`; reusing an existing ID requires `Authorization: Bearer <sessionToken>` |
| GET | `/api/poll` | poll for the guest projection; requires `playerId` plus bearer authorization; answers `304` when `If-None-Match` matches |
| GET | `/api/room/state` | guest projection snapshot (same bearer and `ETag` requirements) |
| POST | `/api/action` | submit an intent; requires matching `playerId` and bearer authorization, otherwise `409` and no queueing |
| GET/POST | `/api/host/poll`, `/api/host/action` | host-only routes, accepted from loopback only |
| POST | `/api/sync` | private host state sync, accepted from loopback only |
| POST | `/api/sync/public` | host-loopback-only guest projection (see below) |

Verified by `HttpServerTestSuite`, which starts the real server and speaks real
HTTP: token issuance and rejoin, ID impersonation rejection, unauthenticated
poll/action rejection, host-only routes, the 1 MB cap, fail-closed projection,
and `ETag`/`304`. Session tokens are accepted only in the `Authorization`
header, not in query strings or action bodies.

### 0.1 The guest view (register item HOST-01)

There are two states: the host's, and the one guests are allowed to see.

- `POST /api/sync` stores the host's private state. Guests never receive it.
- `POST /api/sync/public` stores the projection. **From that moment the
  projection is the only thing served to guests**, for the rest of the session;
  there is no fallback, because a fallback would be the leak the endpoint exists
  to prevent. An empty body is refused (`400 EMPTY_STATE`).
- Before a projection is published, guest endpoints return an empty state.
  The V1 host currently does not publish this projection, so V1 cross-device
  play is not considered usable or verified until a safe projection is wired.
- Every guest-facing response uses it: `/api/join`, `/api/poll`,
  `/api/room/state`, `/api/action`. `GET /api/ping` still reports the room, and
  the host-side `getRoomState()`/`drainPending*` APIs still see the private state.

Why it exists: the host's state carries `jokerPlayerId`, and V1's guest bundle
reads it — which told every player who the Joker was. Once a host publishes a
projection that omits it, a guest cannot obtain it from any endpoint.
The projection is the host's responsibility; this server does not interpret
state, so it cannot invent one.

### 0.2 Conditional polling (register item V-6)

Every response to `/api/poll` and `/api/room/state` carries an `ETag` derived
from the state a guest would receive (`"s-" + 16 hex chars of SHA-256`).

A caller that echoes it back in `If-None-Match` receives `304 Not Modified` with
an empty body and the same `ETag` while nothing has changed. A caller that does
not send the header always receives `200` and the full body — which is why V1 is
unaffected by this. The V2 client sends it.

Measured effect (`docs/qa/NETWORK_COST.md`): an 8-player table mid-investigation
moves ~9 KB per poll per guest at 1 Hz; with `304` an unchanged state costs a
header-only response, taking the host from ~252 MB/hour to a few MB/hour between
changes.

**Who may call it:** the host process via loopback for state sync, and an
authenticated guest via the native shell for polling/actions. The public web
build does not get LAN access. The bearer header avoids exposing tokens in URLs
but does not provide transport encryption: current local HTTP traffic remains
visible to LAN observers, and TLS or authenticated pairing is a launch blocker.

### 0.3 The V2 host's wire (implemented 2026-12-22)

`/api/v2/*` is the authoritative host's front door — the first transport that
reaches `DetectiveHostServer` (rules, sessions, rate limits, projections) from
another device. It is additive: the V1 relay routes above are untouched, and a
server with no gateway attached answers `404 NO_HOST`.

| Endpoint | Method | Auth | Body / headers | Answer |
|---|---|---|---|---|
| `/api/v2/join` | POST | room pin in the body | `{playerId?, nickname, avatarId?, pin}` | `{session, playerId, hostPlayerId, view}` |
| `/api/v2/state` | GET | `X-DG-Session` header (`Authorization: Bearer` accepted) | — | `{view, events[]}` |
| `/api/v2/intent` | POST | `X-DG-Session` header | `{type, messageId?, …}` | `{status, applied, view, events[], result?}` |
| `/api/v2/health` | GET | none | — | `{protocol, roomPin, hostPlayerId, phase, players, hasJoker}` |

Intent types: `ready`, `start`, `questions`, `answers`, `guess`, `accuseJoker`,
`chat`, `typing`, `will`, `answerWill`, `skipWill`, `heartbeat`. Each becomes one
`ClientPacket`, so duplicate `messageId`s, rate limits and phase checks apply on
the wire exactly as they do in-process.

Rules the wire enforces (all tested in `HostHttpApiTestSuite`):

1. **The session decides identity.** The player acted on comes from the token; a
   body that claims another player is `403 PLAYER_MISMATCH`.
2. **Tokens never travel in a URL** — headers only, because URLs are logged.
3. **Views are allowlisted.** `HostHttpGateway.encodeView` names each field; the
   engine's DTO is never reflected. Joker-only material (`jokerCompleteDatabase`,
   `jokerTarget`, `eligibleEliminationCount`, `jokerReveal`) is *omitted* for
   detectives rather than zeroed, so a detective's payload cannot even show that
   the fields exist.
4. **Failures are refusals:** `401` without a session, `403` for another player's
   session, `404` unknown route, `409` a valid intent the rules refuse, `429`
   rate-limited, `400` malformed JSON / unknown intent / unknown suspect.
5. A sealed package names nobody: `receivedPackages` carries question and answer
   text without `authorId` or `answererId`.

**Still missing around this wire:** nothing in the Android shell starts the host
yet (register V2-1), so today the gateway is reachable only from a JVM test or a
desktop host — not from the APK.

---

## 1. REST Endpoints

### 1.1 Authentication & Identity
- `POST /api/v2/auth/guest`
  - *Response:* `{ token: string, accountId: string, profile: PlayerProfile }`
- `POST /api/v2/auth/link-account`
  - *Payload:* `{ provider: "email" | "google" | "apple", credential: string }`
- `GET /api/v2/profile/me`
  - *Response:* Full profile, stats summary, equipped cosmetics, 3 showcase badges.
- `PUT /api/v2/profile/identity`
  - *Payload:* `{ nickname: string, avatarId: string, frameId: string, showcaseBadges: string[] }`

### 1.2 Clue Coins Economy & Store
- `GET /api/v2/store/catalog`
  - *Response:* Array of cosmetic items, prices in Clue Coins, categories, preview metadata.
- `GET /api/v2/economy/balance`
  - *Response:* `{ balance: number, currency: "Clue Coins" }`
- `POST /api/v2/store/purchase`
  - *Payload:* `{ itemId: string, idempotencyKey: string }`
  - *Response:* `{ success: boolean, newBalance: number, transactionId: string }`

### 1.3 Campaign Progression
- `GET /api/v2/campaign/levels`
  - *Response:* List of scenarios, completion status, high scores, rewards.
- `POST /api/v2/campaign/start-scenario`
  - *Payload:* `{ scenarioId: string }`

---

## 2. WebSocket Realtime Protocol (`/ws/v2/match`)

### 2.1 Client Packets (Intents)
- `JoinLobby(roomCode: string, passKey?: string)`
- `SetReady(isReady: boolean)`
- `SubmitQuestions(questions: string[])`
- `SubmitAnswers(answers: Map<string, string>)`
- `SubmitMysteryGuess(challengeType: string, suspectPlayerId: string)`
- `SubmitSecretJokerAccusation(suspectPlayerId: string)`
- `SubmitWill(willType: "ACCUSATION" | "REVELATION" | "QUESTION", payload: string)`
- `SendChat(recipientId?: string, message: string)`

### 2.2 Server Packets (Authoritative Events)
- `GameStateSnapshot(seq: number, round: number, phase: string, clientView: ClientView)`
- `RoundTimerSync(seq: number, deadlineEpochMillis: number, round: number)`
- `PlayerEliminated(playerId: string, reason: string, publicPackage: Package)`
- `MatchFinished(winnerType: "REGULAR" | "JOKER", reason: string, fullReveal?: any)`
- `ErrorResponse(code: string, message: string)`
