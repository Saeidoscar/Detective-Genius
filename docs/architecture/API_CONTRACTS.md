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

Served by `EmbeddedHttpServer` on the host device, bound to `0.0.0.0`, every
response JSON, every response carrying `Access-Control-Allow-Origin: *`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/ping` | liveness + room summary |
| GET | `/api/host-info` | room id, name, host nickname, port |
| POST | `/api/join` | join a room; **the server assigns `playerId` and ignores the client's** |
| GET | `/api/poll` | long-poll for authoritative state |
| GET | `/api/room/state` | current state snapshot |
| POST | `/api/action` | submit a player intent |
| POST | `/api/sync` | host-side state sync |

Verified from inside Chromium 131 (join → poll → action → ping: all 200).
The 1 MB payload cap, session authentication, rate limiting and DTO privacy rules
are unchanged and covered by the networking test suite.

**Who may call it:** the native shell, or a page the host itself serves over plain
HTTP. **Not** an HTTPS-hosted web app — the browser blocks that as mixed content.
That is a browser rule, measured in M4, not a limitation of this API.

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
