# Information Architecture & Navigation Model

```
                    ┌─────────────────────────┐
                    │  PRODUCT SHELL ROOT     │
                    │  (Persistent Bottom/Nav)│
                    └────────────┬────────────┘
         ┌───────────────────────┼───────────────────────┐
         ▼                       ▼                       ▼
   ┌───────────┐           ┌───────────┐           ┌───────────┐
   │   HOME    │           │   STORE   │           │  PROFILE  │
   └─────┬─────┘           └─────┬─────┘           └─────┬─────┘
         │                       │                       │
 ┌───────┴───────┐       ┌───────┴───────┐       ┌───────┴───────┐
 │ • Campaign    │       │ • Avatar      │       │ • Hero Card   │
 │ • Online      │       │   Frames      │       │ • Identity    │
 │ • Local       │       │ • Profile     │       │   Editor      │
 │ • Quick       │       │   Themes      │       │ • 8 Menu Hubs │
 │   Settings    │       │ • Name Badges │       │ • Settings    │
 │ • Coin Balance│       │ • Sound FX    │       │   (RTL/LTR)   │
 └───────────────┘       └───────────────┘       └───────────────┘
```

## 1. Primary Destinations

### 1.1 Home
- **Header:** Player greeting, Clue Coin balance display, quick settings shortcut.
- **Primary Mode Cards (Rectangular, High-Contrast):**
  1. **Online:** Internet multiplayer through the online backend — Create Room, browse Public Rooms, or Join with Room ID. Identity comes from the saved profile automatically.
  2. **Local (100% Offline):** Single-device Pass-the-Phone play on one shared phone. No network of any kind.
  3. **Campaign:** Reserved for a future release; shown as Coming Soon, with no gameplay yet.

  These are the only three game modes. There is no LAN, Wi-Fi, hotspot, nearby-device, or manual-IP multiplayer.

### 1.2 Store (Cosmetics Only)
- **Top:** Clue Coins balance with "+" purchase button.
- **Categories:**
  - Avatar Frames (e.g. Victorian Gold, Neon Noir, Cyber Sleuth).
  - Profile Backgrounds (e.g. Midnight Baker Street, Dark Interrogation Room).
  - Detective Badges & Titles.
  - Radio Sounds & Voice Effects.
  - In-Game Stickers & Reaction Emotes.
- **Item Cards:** Live preview, coin price, owned badge, equip button.

### 1.3 Profile & Identity
- **Hero Card:**
  - Avatar with equipped frame.
  - Display name and player ID badge.
  - Matches played, win rate summary.
  - 3 showcase badge slots (tappable to customize).
  - Edit pencil triggering the **Identity Editor**.
- **8 Core Hubs:**
  1. *Backup your account:* Cloud sync, recovery keys, email/Google/Apple link.
  2. *Learn:* Interactive rules, role guide, mystery tutorials, strategy glossary.
  3. *Stats:* Win/loss breakdown, role distribution, deduction accuracy.
  4. *Game History:* Match logs, participants, revealed ground truth replays.
  5. *Trophy Cabinet:* High-tier seasonal and tournament trophies.
  6. *Achievements:* Server-validated milestone challenges with Clue Coin rewards.
  7. *Friends:* Active friends list, presence status, requests, block/mute list.
  8. *Clubs:* Club membership, roles (Owner, Admin, Member), private club lobbies.
- **Settings:**
  - Language: Persian (فارسی RTL) / English (LTR).
  - Sound: Master, Music, Sound Effects, Radio Voice.
  - Chat & Privacy: Presence visibility, incoming invite filters.
  - Legal & Support: Report a Problem, Rate App, What's New, Terms of Service, Privacy Policy.
