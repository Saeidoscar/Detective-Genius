# Detective Genius Online V2 — API & WebSocket Contracts

**Version:** 2.0.0  
**Transport:** HTTPS REST (Management) + WSS (Live Gameplay & Lobbies)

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
