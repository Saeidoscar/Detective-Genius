# Detective Genius Online V2 — Security & Threat Model

**Standard:** STRIDE Framework  
**Scope:** Client Apps, WebSockets, Backend Gateway & Ledger

---

## 1. Threat Analysis & Mitigations

| Threat ID | Threat Category | Attack Vector | Mitigation in V2 Architecture |
|---|---|---|---|
| **THR-01** | Information Disclosure | Client decompilation or memory inspection to reveal Joker or ground-truth packages | **Strict Server Scrubbing:** DTOs are sanitized before transmission; ordinary detectives never receive ground-truth databases or unrevealed packages. |
| **THR-02** | Tampering | Modifying client-side guess counters or claiming immediate victory | **Authoritative State Machine:** Clients only send intents; the server evaluates guesses, increments counters, and decides victory. |
| **THR-03** | Denial of Service | Flooding guess or chat packets to crash the server | **Sliding-Window Rate Limiting:** Guess requests capped at 5/sec; chats capped at 10/sec; HTTP payloads capped at 1 MB. |
| **THR-04** | Elevation of Privilege | Ordinary player attempting to trigger host controls (start game, advance round) | **Role-Based Authorization:** Server verifies player ID matches lobby host ID before executing administrative actions. |
| **THR-05** | Financial / Replay Fraud | Replaying cosmetic purchase requests to duplicate Clue Coins | **Idempotent Ledger:** Every transaction requires a unique idempotency key; duplicate requests return cached results without mutation. |
| **THR-06** | Social / Abuse | Harassment, offensive names, or ban evasion | **Safety Controls:** Server-side block/mute enforcement, offensive word filters, and reporting workflows. |
