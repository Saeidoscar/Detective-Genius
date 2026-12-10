# Detective Genius Online V2 — Data Model Specification

```
┌──────────────────┐       1:1       ┌──────────────────┐
│     Account      ├────────────────►│  PlayerProfile   │
│ - id: UUID       │                 │ - nickname       │
│ - created_at     │                 │ - avatar_id      │
│ - auth_provider  │                 │ - frame_id       │
│ - is_guest       │                 │ - badges[3]      │
└────────┬─────────┘                 └────────┬─────────┘
         │ 1:N                                │ 1:N
         ▼                                    ▼
┌──────────────────┐                 ┌──────────────────┐
│ CurrencyLedger   │                 │ InventoryItem    │
│ - tx_id: UUID    │                 │ - item_id        │
│ - amount: Int    │                 │ - category       │
│ - reason_code    │                 │ - acquired_at    │
│ - idempotency_key│                 │ - is_equipped    │
└──────────────────┘                 └──────────────────┘
```

### Relational Entities:
1. **`accounts`**: Primary authentication record, guest status, creation timestamp.
2. **`player_profiles`**: Public display nickname, avatar selection, equipped cosmetics, 3 showcase badge slots.
3. **`currency_ledger`**: Append-only immutable ledger recording every Clue Coin credit/debit with unique idempotency keys.
4. **`inventory_items`**: Unlocked cosmetic IDs and equipped state.
5. **`match_records`**: Historic match metadata, participants, duration, winner type, and ground-truth archive.
6. **`achievements_progress`**: Milestone counters and claimed reward status.
7. **`friendships`**: Bidirectional accepted friend connections, pending requests, and blocks.
8. **`clubs`**: Club metadata, membership roles (Owner, Admin, Member), and announcements.
