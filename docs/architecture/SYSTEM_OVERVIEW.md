# Detective Genius Online V2 — System Architecture Overview

```mermaid
flowchart TB
    subgraph Clients["Cross-Platform Client Tier (Android / iOS / Desktop / PWA)"]
        UI[Home / Store / Profile Product Shell]
        LocalEngine[Local Play Controller & Discovery]
        StateStore[Local Cache & Session Token]
    end

    subgraph Gateway["Edge & Gateway Tier"]
        ReverseProxy[HTTPS / WSS Reverse Proxy]
        RateLimiter[Sliding-Window DoS Shield]
        AuthGuard[Session & Token Validator]
    end

    subgraph Services["Modular Monolith Backend Services"]
        AuthService[Auth & Identity Service]
        LobbyService[Lobby & Presence Service]
        MatchOrchestrator[Authoritative Match Coordinator]
        DomainEngine[Pure Kotlin V2 Game Engine]
        LedgerService[Clue Coins Transaction Ledger]
        AIService[Campaign AI Opponent Engine]
        SocialService[Friends & Clubs Service]
    end

    subgraph Data["Persistence Tier"]
        Postgres[(PostgreSQL: Accounts, Matches, Ledger)]
        Redis[(Redis: Ephemeral Lobbies, Pub/Sub, Clocks)]
    end

    UI <-->|HTTPS REST| ReverseProxy
    UI <-->|WSS WebSockets| ReverseProxy
    ReverseProxy --> RateLimiter --> AuthGuard
    AuthGuard --> AuthService
    AuthGuard --> LobbyService
    AuthGuard --> MatchOrchestrator
    AuthGuard --> LedgerService
    AuthGuard --> SocialService
    
    MatchOrchestrator --> DomainEngine
    MatchOrchestrator --> AIService
    MatchOrchestrator <--> Redis
    LedgerService <--> Postgres
    AuthService <--> Postgres
```

### Core Architecture Attributes
1. **Server-Authoritative Online Gameplay:** Clients submit intents (`SubmitGuess`, `SendChat`, `AccuseJoker`). The server engine validates credentials, phases, and state before broadcasting sanitized views.
2. **Deterministic Domain Core:** Game state transitions are 100% reproducible given an RNG seed, enabling automated property testing and replay validation.
3. **Strict Information Hiding:** The server scrub engine filters all hidden roles, answers, and evidence packages so that ordinary detectives receive zero ground truth leaks over the network.
