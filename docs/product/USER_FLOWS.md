# Detective Genius Online V2 — Core User Flows

```mermaid
sequenceDiagram
    autonumber
    actor Player
    participant App as V2 Client App
    participant Auth as Identity Service
    participant Lobby as Lobby Service
    participant Engine as Authoritative Game Server
    participant Ledger as Clue Coin Ledger

    Note over Player,App: Flow 1: Low-Friction Onboarding & Home
    Player->>App: Launch App (First Run)
    App->>Auth: Request Guest Session
    Auth-->>App: Guest Token + Anonymous Profile
    App->>Player: Display Home Screen (Campaign / Multiplayer / Local Play)

    Note over Player,App: Flow 2: Online Multiplayer Matchmaking
    Player->>App: Select "Multiplayer" -> "Create Private Lobby"
    App->>Lobby: CreateLobby(maxPlayers=8, passKey=opt)
    Lobby-->>App: LobbyCreated(roomCode="DG-8821")
    Player->>App: Share Invite Link / Code with Friends
    App->>Engine: Start Match (Host Action)
    Engine->>Engine: Partition Inquiries & Assign Joker
    Engine-->>App: Push Sanitized State (Zero Joker DB Leaks)

    Note over Player,App: Flow 3: Cosmetic Store Purchase
    Player->>App: Select "Store" -> Tap "Victorian Gold Frame" (250 Coins)
    App->>Ledger: ExecutePurchase(itemId="frame_victorian", idempotencyKey)
    Ledger->>Ledger: Verify Balance & Append Transaction
    Ledger-->>App: PurchaseSuccess(newBalance, equippedState)
    App->>Player: Visual Confetti + Frame Equipped on Profile
```
