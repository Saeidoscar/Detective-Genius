# Detective Genius | کارآگاه نابغه

<div align="center">

<img src="app/src/main/assets/www/images/logo.png" alt="Detective Genius Logo" width="220" />

### *Every answer is a clue. Every player is a suspect.*

**An offline social deduction party game where player-created questions become sealed evidence, conversations become interrogations, and one hidden Joker plays an asymmetric game of deception.**

[![Platform: Android](https://img.shields.io/badge/Platform-Android%208.0%2B%20(API%2026--34)-3DDC84?logo=android&logoColor=white)](#download)
[![Players: 4–20](https://img.shields.io/badge/Players-4--20%20(Even%20Groups)-orange)](#at-a-glance)
[![Network: 100% Offline](https://img.shields.io/badge/Network-100%25%20Offline%20LAN%20%2F%20Hotspot-blue)](#offline)
[![Languages: English & Persian](https://img.shields.io/badge/Languages-English%20%7C%20Persian%20(%D9%81%D8%A7%D8%B1%D8%B3%DB%8C)-purple)](#at-a-glance)
[![Engine: Pure Kotlin](https://img.shields.io/badge/Engine-Pure%20Kotlin%20(0%20Platform%20Deps)-7F52FF?logo=kotlin&logoColor=white)](#architecture)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

[**Download Release APK**](#download) • [**How to Play**](#how-to-play) • [**Game Rules**](#rules) • [**Technical Architecture**](#architecture) • [**راهنمای فارسی (README in Persian)**](README.fa.md)

</div>

---

<a id="at-a-glance"></a>
## 📋 At a Glance

| Attribute | Verified Product Specification |
|---|---|
| **Genre** | Social deduction / mystery party game |
| **Player Count** | **4 to 20 players** (even-numbered groups: 4, 6, 8, ..., 20) |
| **Primary Platform** | **Android 8.0+** (API 26–34); Web preview server available for development |
| **Connectivity** | **100% Offline** — Local Wi-Fi or Mobile Hotspot (zero internet or cloud required) |
| **Play Styles** | **Multi-device wireless local network** or single-device **Pass-the-Phone** mode |
| **Languages** | **Persian (فارسی)** with native RTL support & **English** with instant in-app toggle |
| **Core Roles** | Ordinary Detectives vs. **One Hidden Joker** |
| **Game Structure** | **3 cumulative rounds** ($T_{\text{round}} = 5 \times N_{\text{initial}}$ minutes per round) |
| **Evidence Model** | **Exactly 1 sealed evidence package** ($Q_k, A_l$) per ordinary detective |
| **License** | Open Source — [MIT License](LICENSE) |

---

## 🔍 The Experience

In **Detective Genius**, your living room becomes an active crime investigation room. Unlike traditional social deduction games where players vote based on arbitrary suspicions, Detective Genius turns your friends' own thoughts, humor, and handwriting into the central mystery.

At the start of every match, each player secretly authors three creative inquiries and answers three anonymous questions from someone else. The game's assignment engine partitions these questions and answers into **sealed evidence packages**, distributing exactly one package to each ordinary detective.

As conversations unfold across the room or over private local radio channels, you must deduce four interconnected relationships while keeping your own identity protected. But beware: hidden among the detectives is **The Joker** — a saboteur who holds the entire truth database, cannot be eliminated by mistakes or timeouts, and wins if the detectives run out of time or eliminate each other.

---

## ⚡ What Makes Detective Genius Different?

Why play Detective Genius instead of Mafia, Werewolf, or generic voting games?

1. **Your Friends Create the Evidence**  
   There are no static cards or pre-written murder scenarios. Every question and answer is created by the players in the room, making every match socially unique, hilarious, and unpredictable.
2. **Individually Sealed Evidence Packages**  
   Each ordinary detective receives exactly one confidential dossier containing questions authored by one detective and answered by another. Information is distributed asymmetrically from the very first minute.
3. **The Joker Plays a Fundamentally Different Game**  
   The Joker is not just another hidden role with a vote. The Joker receives the *complete* ground-truth database and works toward an elimination target while remaining in the shadows.
4. **Real Mathematical Deduction Beyond Social Voting**  
   Victory requires solving four concrete deduction challenges ($Q_1$ to $Q_4$). Players must cross-examine suspects and correlate handwriting, tone, and clues to connect the evidence.
5. **Three-Round Escalating Pressure**  
   A dynamic three-round cumulative qualification engine replaces static countdown clocks. Detectives must solve $\ge 2$ mysteries in Round 1, $\ge 3$ in Round 2, and all $4$ in Round 3 to survive.
6. **Zero Cloud Dependencies & Zero Data Footprint**  
   Matches run entirely over your phone's local hotspot or home Wi-Fi. No account registration, no remote servers, no data harvesting, and no latency.

---

<a id="how-to-play"></a>
## 🎮 How to Play

```mermaid
flowchart TD
    A[1. Lobby & Room Setup] --> B[2. Craft 3 Inquiries]
    B --> C[3. Answer Anonymously]
    C --> D[4. Sealed Package Distribution]
    D --> E[5. Investigation & Interrogation]
    E --> F{6. Three Cumulative Rounds}
    F -->|Detective Solves 4/4| G[🏆 Detective Victory]
    F -->|Eliminations Reach Target OR Round 3 Timeout| H[🃏 Joker Victory]
```

### 1. Gather Detectives
The host creates a room via the automated **Network Search Radar** (port 8889) or launches **Pass-the-Phone** mode. Players join instantly via Wi-Fi or local mobile hotspot without typing external URLs.

### 2. Craft Inquiries
Each player secretly authors **3 custom questions** (e.g. personal quirks, hypothetical dilemmas, or tactical traps) or selects from tailored question prompts.

### 3. Answer Anonymously
Questions are distributed anonymously across the group. Each player receives 3 questions authored by another detective and secretly submits their answers.

### 4. Receive Sealed Evidence
The assignment engine partitions the inquiries and answers into confidential evidence dossiers. Each ordinary detective receives **exactly 1 sealed evidence package** containing questions from Detective A and answers from Detective B ($A \neq B \neq \text{Receiver}$).

### 5. Investigate & Cross-Examine
Players review their personal Mystery Board, cross-examine suspects in person or over encrypted local chat, and submit deductions. Each player has a base allowance of **3 incorrect guesses** before elimination.

### 6. Survive Cumulative Rounds
Detectives must hit cumulative qualification thresholds to survive round transitions. Solving all 4 mysteries triggers an **immediate detective victory**.

### 7. Find the Joker — or Fall into the Trap
Detectives can secretly accuse a suspect of being the Joker. Guess correctly to earn a Golden Envelope bonus; guess wrong twice and you are eliminated immediately!

---

<a id="rules"></a>
## 🧩 The Four Mysteries

Every ordinary detective is challenged to solve **four distinct deduction objectives**:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        THE FOUR MYSTERIES                              │
├────────────────────────────────────────────────────────────────────────┤
│  Q1: Who answered the questions I created?                            │
│  Q2: Whose questions did I answer?                                     │
│  Q3: Who authored the questions in my sealed evidence package?         │
│  Q4: Who answered the questions in my sealed evidence package?         │
└────────────────────────────────────────────────────────────────────────┘
```

```mermaid
flowchart LR
    Author[Detective A: Author] -->|Writes Questions| Package[Sealed Evidence Package]
    Answerer[Detective B: Answerer] -->|Writes Answers| Package
    Package -->|Assigned Privately| Holder[Detective C: Evidence Holder]
    
    style Author fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#fff
    style Answerer fill:#1e293b,stroke:#10b981,stroke-width:2px,color:#fff
    style Holder fill:#1e293b,stroke:#f59e0b,stroke-width:2px,color:#fff
    style Package fill:#0f172a,stroke:#ef4444,stroke-width:2px,color:#fff
```

### Derangement Invariants
The core engine guarantees that no player receives their own questions, their own answers, or their own evidence package ($A \neq B$, $C \neq A$, and $C \neq B$). Every ordinary detective starts with partial information, creating a closed network of mutual dependency where players must cross-reference evidence to deduce the full chain.

---

## 🃏 The Secret Joker Role

The **Joker** is an asymmetric saboteur secretly assigned at the start of the match.

<div align="center">

| Joker Trait | Game Mechanism |
|---|---|
| **Secret Identity** | Disclosed privately to the Joker only once at the start of the game. |
| **Complete Truth Dossier** | The Joker privately receives the **entire database** of all questions, answers, and assignments. |
| **Permanent Immunity** | The Joker **cannot be eliminated** by incorrect guesses or round timeouts. |
| **Exempt from Mysteries** | The Joker does not solve the 4 mysteries and does not undergo round qualification. |
| **Primary Victory Condition** | Achieved when detective eliminations reach $T = \left\lceil \frac{2 \times N}{3} \right\rceil$ (where $N$ is total player count). |
| **Timeout Victory Condition** | If Round 3 expires without any detective solving all 4 mysteries, **the Joker wins immediately**. |

</div>

### Secret Joker Accusation & Collective Penalty
Ordinary detectives can secretly accuse a suspect of being the Joker:
* **Correct Accusation:** The detective receives private confirmation and a **Golden Envelope** bonus mistake allowance. The Joker's identity is *not* revealed to others.
* **First Incorrect Accusation:** Forfeits any unused bonus allowance; base 3 mistake allowances remain intact.
* **Second Incorrect Accusation:** The detective is **eliminated immediately** and their evidence package is made public.
* **Collective Penalty Threshold:** When the count of detectives who correctly identify the Joker reaches $T_{\text{collective}} = \left\lceil \frac{N}{2} \right\rceil$ (where $N$ includes the Joker), **all correct accusers are eliminated atomically!** This critical balance mechanic prevents group coalitions from easily cornering the Joker.

---

## ⏱️ Three-Round Progression

Matches progress through three distinct cumulative rounds:

| Round | Cumulative Qualification Target | Max Duration Formula | 8-Player Example |
|:---:|---|:---:|:---:|
| **Round 1** | Solve at least **2 of 4** mysteries | $N_{\text{initial}} \times 5\text{ min}$ | **40 minutes** |
| **Round 2** | Solve at least **3 of 4** mysteries in total | $N_{\text{initial}} \times 5\text{ min}$ | **40 minutes** |
| **Round 3** | Solve **all 4 of 4** mysteries to win | $N_{\text{initial}} \times 5\text{ min}$ | **40 minutes** |

* **Fixed Duration:** Each round duration is calculated using the initial starting player count $N_{\text{initial}}$ and does not shrink when players are eliminated.
* **Early Advancement:** If all non-eliminated detectives qualify early, the round advances immediately.
* **Timeout Elimination:** Detectives who fail to meet the cumulative threshold when a round ends are eliminated.
* **Definitive Round 3 Endgame:** If Round 3 expires without a detective victory, the Joker wins. There is no overtime, draw, or tie-breaker.

---

<a id="offline"></a>
## 📶 Play Together, 100% Offline

Detective Genius supports two distinct local play modes:

### 1. Multi-Device Wireless Local Network
* **Host Setup:** One player creates the room. The phone's local IP and port are broadcasted automatically.
* **Search Radar:** Player devices scan UDP port `8889` and discover active rooms instantly.
* **1-Tap Direct Connect:** Connect directly to the host's mobile hotspot gateway (`192.168.43.1`) or local Wi-Fi router IP.
* **Encrypted Radio:** Send private direct messages or public transmissions over local TCP sockets without touching external networks.

### 2. Pass-the-Phone Mode (Single Device)
* If only one device is available, multiple friends can play on the host phone.
* Players take turns crafting questions, submitting answers, and inspecting their personal Mystery Board tabs.
* Confidential transition screens protect private player views and the Joker's identity during handoffs.

---

## 📜 Elimination & The Will Protocol

Elimination is not the end of a detective's contribution to the case:

1. **Public Evidence Reveal:**  
   The moment an ordinary detective is eliminated (via 3 mistakes, round timeout, or second wrong accusation), their sealed evidence package is **permanently revealed to all players**, unlocking crucial ground truth for surviving detectives.
2. **The 45-Second Final Will:**  
   The eliminated detective has a strictly timed 45-second window to submit one final testament to the wire:
   * **Accusation:** Publicly accuse a suspect with supporting rationale.
   * **Revelation:** Disclose a key clue or deduction.
   * **Question:** Formally interrogate an active player.
3. **Spectator Mode:**  
   Eliminated detectives remain in the game room as spectators to watch the dramatic conclusion.

---

## 📸 Media & Visual Assets

### Official Product Identity
The high-resolution Detective Genius identity and UI design tokens are packaged directly in the application:

<div align="center">

| App Icon & Identity | System Architecture (Fig. 1) | Single-Package Partition Model (Fig. 3) |
|:---:|:---:|:---:|
| <img src="app/src/main/assets/www/images/logo.png" width="160" alt="Detective Genius Logo" /> | <img src="patent_drawings/fig1_system_architecture.png" width="220" alt="System Architecture Diagram" /> | <img src="patent_drawings/fig3_information_partition.png" width="220" alt="Partition Model" /> |

</div>

### In-App Screenshot Capture Checklist
For reviewers and physical device testers, the application features 10 distinct portrait views:
- [x] **Home / Case File:** Main menu with quick radar connect, host room, and language selector.
- [x] **Network Radar:** Live discovery view displaying active rooms, player counts, and ping.
- [x] **Case Lobby:** Ready room with custom avatar picker and host launch controls.
- [x] **Question Crafting:** Interactive inquiry composer with custom input and prompt chips.
- [x] **Anonymous Answering:** Confidential interrogation card with anonymous question display.
- [x] **Dossier Distribution:** Envelope unsealing animation and package delivery.
- [x] **Mystery Board:** Deduction dashboard featuring Q1–Q4 challenges, strikeout counter, and guess pickers.
- [x] **Package Viewer:** Private inspection card showing held questions and answers.
- [x] **Encrypted Radio:** Local walkie-talkie chat with direct detective-to-detective channels.
- [x] **Case Closed:** End-game victory screen presenting full case summary and Joker reveal.

---

<a id="download"></a>
## 📦 Download & Installation

The production Android package is self-contained, offline-first, and verified with Google APK signing standards.

### Release Artifacts

| Package | Format | Version | Architecture | SHA-256 Checksum |
|---|---|---|---|---|
| **[DetectiveGenius-release.apk](release/DetectiveGenius-release.apk)** | Signed Release APK | **1.0.1** (code: 2) | Universal (arm64, armv7, x86_64) | `e756dbc7d4b878fdd10d50535d2316f236fa8cc56e21697e42df5919aabb78c7` |
| **[DetectiveGenius-debug.apk](release/DetectiveGenius-debug.apk)** | Debug APK | **1.0.1** (code: 2) | Universal | `9c1e5a8940c15649b4e5790f01cf264b7bd5740ffb4f528604e38f85b5517a05` |

### Device Requirements
* **Minimum OS:** Android 8.0 Oreo (API level 26)
* **Target OS:** Android 14 (API level 34)
* **Screen Orientation:** Enforced Portrait
* **Permissions:** Local Network Access (`ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE`, `INTERNET` for localhost sockets)

### Installation Steps
1. Download **`DetectiveGenius-release.apk`** from the table above or the [Releases page](https://github.com/Saeidoscar/Detective-Genius/releases).
2. On your Android device, open the downloaded APK file.
3. If prompted, allow installation from your browser or file manager ("Install unknown apps").
4. Launch **کارآگاه نابغه (Detective Genius)** and create or join a case room!

---

<a id="architecture"></a>
## 🛠️ Technical Architecture

Detective Genius is engineered with clean separation of concerns, ensuring core game mechanics remain independent of platform runtimes:

```mermaid
flowchart TD
    subgraph Engine["Pure Kotlin Game Engine (game-engine)"]
        FSM[Deterministic State Machine]
        Solver[Assignment Solver & Invariants]
        Validator[Mystery Challenge Evaluator]
        Rounds[3-Round Cumulative Timer]
    end

    subgraph Server["Local Networking Server (networking)"]
        HostServer[DetectiveHostServer]
        SessionAuth[Session Token Authentication]
        RateLimiter[Sliding-Window Rate Limiter]
        Discovery[UDP Search Radar Port 8889]
    end

    subgraph Client["Android Native & Web UI (app)"]
        Activity[MainActivity & WebAppInterface]
        NativeBridge[LAN-Restricted HTTP Bridge]
        WebView[Portrait UI: HTML5 / CSS3 / JS]
    end

    HostServer --> FSM
    HostServer --> SessionAuth
    HostServer --> RateLimiter
    Client <-->|Local Wi-Fi / Hotspot| HostServer
```

### Key Engineering Standards
* **Pure Kotlin Engine:** Zero dependencies on `android.*` or third-party web frameworks inside `game-engine/`. 100% testable on pure JVM.
* **Host Authority:** The host device validates all intents, administers timers, checks rate limits, and broadcasts sanitized state snapshots.
* **Privacy by Design:** `createClientView(playerId)` filters all sensitive information. Non-Joker detectives never receive Joker targets, database dumps, or other detectives' unrevealed packages.
* **Network Hardening:**
  * Strict session token validation (`sessionId == playerId`) on all WebSocket packets.
  * Sliding-window burst rate limiters (max 5 guesses/sec, 10 chats/sec).
  * Payload size limits (1 MB max) and bounded pending queues (200 items).
  * Android WebView navigation locked strictly to local assets (`file:///android_asset/`).
  * Native HTTP bridge restricted to HTTP/HTTPS schemes and private LAN IP ranges (`192.168.*`, `10.*`, `172.16-31.*`, `127.0.0.1`).

---

## 💻 Developer Setup & Build Instructions

### Prerequisites
* **JDK:** OpenJDK 17 or higher (JDK 21 or 25 recommended)
* **Android SDK:** API Level 34 build-tools
* **Node.js:** v18+ (only for `web-preview` local web server)

### Clone & Build Production APK
The repository provides an autonomous, standalone build pipeline (`./build-apk.sh`) that compiles resources with AAPT2, transpiles Kotlin with `kotlinc`, desugars with Google D8, applies 4-byte zip alignment, and cryptographically signs with Google ApkSigner:

```bash
git clone https://github.com/Saeidoscar/Detective-Genius.git
cd Detective-Genius

# Compile, assemble, align, and sign release APK
chmod +x ./build-apk.sh
./build-apk.sh
```

### Running the Test Suites
The project features comprehensive unit, property, and deterministic simulation test suites:

```bash
# Run Engine Test Suite (21 test suites, 9,000 derangement tests, 500 match simulations)
kotlinc -classpath "tools/android-34/android.jar" \
  core/src/main/kotlin/kotlinx/serialization/*.kt \
  core/src/main/kotlin/kotlinx/coroutines/flow/*.kt \
  core/src/main/kotlin/com/detectivegenius/core/model/*.kt \
  core/src/main/kotlin/com/detectivegenius/core/protocol/*.kt \
  game-engine/src/main/kotlin/com/detectivegenius/gameengine/assignment/*.kt \
  game-engine/src/main/kotlin/com/detectivegenius/gameengine/rules/*.kt \
  game-engine/src/main/kotlin/com/detectivegenius/gameengine/state/*.kt \
  game-engine/src/main/kotlin/com/detectivegenius/gameengine/tests/*.kt \
  -d /tmp/test-classes && java -cp "/tmp/test-classes:tools/android-34/android.jar" com.detectivegenius.gameengine.tests.EngineTestSuiteKt

# Run Network Test Suite (10 integration suites)
kotlinc -classpath "tools/android-34/android.jar" \
  core/src/main/kotlin/kotlinx/serialization/*.kt \
  core/src/main/kotlin/kotlinx/coroutines/flow/*.kt \
  core/src/main/kotlin/com/detectivegenius/core/model/*.kt \
  core/src/main/kotlin/com/detectivegenius/core/protocol/*.kt \
  game-engine/src/main/kotlin/com/detectivegenius/gameengine/assignment/*.kt \
  game-engine/src/main/kotlin/com/detectivegenius/gameengine/rules/*.kt \
  game-engine/src/main/kotlin/com/detectivegenius/gameengine/state/*.kt \
  networking/src/main/kotlin/com/detectivegenius/networking/discovery/*.kt \
  networking/src/main/kotlin/com/detectivegenius/networking/server/*.kt \
  networking/src/main/kotlin/com/detectivegenius/networking/client/*.kt \
  networking/src/main/kotlin/com/detectivegenius/networking/tests/*.kt \
  -d /tmp/net-test-classes && java -cp "/tmp/net-test-classes:tools/android-34/android.jar" com.detectivegenius.networking.tests.NetworkTestSuiteKt
```

---

## 🗺️ Project Maturity & Roadmap

### Implemented & Verified in v1.0.1
- [x] Pure Kotlin game engine supporting 4–20 players with even-count validation.
- [x] Derangement assignment solver fulfilling all 13 structural evidence invariants.
- [x] Three-round cumulative qualification engine with dynamic $5N$-minute timers.
- [x] Asymmetric Joker mechanics, complete read-only database, and permanent immunity.
- [x] Round 3 timeout Joker victory and immediate detective 4/4 victory resolution.
- [x] Secret Joker identification, Golden Envelope bonuses, and collective penalty at $\lceil N/2 \rceil$.
- [x] Eliminated detective package public disclosure and 45-second Will submission protocol.
- [x] Automated UDP search radar discovery (port 8889) and direct IP hotspot connection.
- [x] Pass-the-Phone single-device shared offline multiplayer mode.
- [x] 100% bilingual Persian (Farsi RTL) and English UI localization.
- [x] Standalone Android APK build pipeline with 4-byte ZipAlign and Google v2/v3 signatures.
- [x] 9,000 derangement solver simulations and 500 deterministic end-to-end match simulations.

### In Progress
- [ ] Bluetooth Low Energy (BLE) fallback discovery for devices blocking UDP broadcast.
- [ ] Automated end-to-end UI tests on physical device matrices.

### Planned Future Iterations
- [ ] iOS target via Kotlin Multiplatform (KMP).
- [ ] Sound design, voice cues, and haptic feedback profiles.
- [ ] Expanded thematic question banks (historical mysteries, sci-fi noir).

---

## 📚 Technical Documentation

| Document | Description |
|---|---|
| **[`AGENTS.md`](AGENTS.md)** | Engineering and coding standards adopting the ECC framework |
| **[`docs/ENGINEERING_AUDIT.md`](docs/ENGINEERING_AUDIT.md)** | Comprehensive engineering audit, findings matrix, and test evidence |
| **[`RELEASE_NOTES.md`](RELEASE_NOTES.md)** | Production release notes and package verification checksums |
| **[`TESTING.md`](TESTING.md)** | Test execution protocols and simulation methodology |
| **[`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md)** | Detailed feature-by-feature implementation and compliance report |
| **[`JOKER_AND_WILL_IMPLEMENTATION.md`](JOKER_AND_WILL_IMPLEMENTATION.md)** | Mathematical specification of Joker mechanics and will protocols |
| **[`DEVELOPMENT_ROADMAP.md`](DEVELOPMENT_ROADMAP.md)** | Architecture roadmap and technical milestones |
| **[`LICENSE`](LICENSE)** | Full text of the MIT Open Source License |

---

## 👥 Project & Attribution

* **Creator & Lead Developer:** [Saeid Rajabzadeh (Saeidoscar)](https://github.com/Saeidoscar)
* **Repository:** [https://github.com/Saeidoscar/Detective-Genius](https://github.com/Saeidoscar/Detective-Genius)
* **License:** [MIT License](LICENSE) — Open source for players, educators, and independent developers.

<div align="center">
<sub>Built with precision for unforgettable game nights. کارآگاه نابغه — تجربه استنتاج بدون مرز.</sub>
</div>
