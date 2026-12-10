# Detective Genius | کارآگاه نابغه

<div align="center">

<img src="app/src/main/assets/www/images/logo.png" alt="Detective Genius Logo" width="220" />

### *Every answer is a clue. Every player is a suspect.*

**A next-generation social deduction and mystery party platform featuring server-authoritative online multiplayer, 100% offline local party play, solo AI campaign, player-created evidence, and asymmetric Joker deception.**

[![Platform: Android](https://img.shields.io/badge/Platform-Android%208.0%2B%20(API%2026--34)-3DDC84?logo=android&logoColor=white)](#download)
[![Players: 4–20](https://img.shields.io/badge/Players-4--20%20(Even%20Groups)-orange)](#at-a-glance)
[![Modes: Online | Local | Campaign](https://img.shields.io/badge/Modes-Online%20%7C%20Local%20%7C%20Campaign-blue)](#three-pillars)
[![Economy: No Pay--to--Win](https://img.shields.io/badge/Economy-Ethical%20Cosmetics%20Only-success)](#store-and-economy)
[![Languages: English & Persian](https://img.shields.io/badge/Languages-English%20%7C%20Persian%20(%D9%81%D8%A7%D8%B1%D8%B3%DB%8C)-purple)](#at-a-glance)
[![Engine: Pure Kotlin](https://img.shields.io/badge/Engine-Pure%20Kotlin%20(0%20Platform%20Deps)-7F52FF?logo=kotlin&logoColor=white)](#architecture)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

[**Download Release APK**](#download) • [**How to Play**](#how-to-play) • [**Game Rules (V2)**](#rules) • [**Documentation Suite**](#documentation-suite) • [**Technical Architecture**](#architecture) • [**راهنمای فارسی (README in Persian)**](README.fa.md)

</div>

---

<a id="at-a-glance"></a>
## 📋 At a Glance

| Attribute | Verified Product Specification (V2) |
|---|---|
| **Genre** | Social deduction / mystery party game |
| **Player Count** | **4 to 20 players** (even-numbered groups: 4, 6, 8, ..., 20) |
| **Primary Platform** | **Android 8.0+** (API 26–34); Web preview server available for development |
| **Cross-Platform Target** | Android, iOS, Windows, Linux, Progressive Web App (PWA) |
| **Game Modes** | **Global Online Multiplayer**, **100% Offline Local Play**, **AI Story Campaign** |
| **Economy** | **Clue Coins** (earned & purchasable for cosmetics only; **Zero Pay-to-Win**) |
| **Play Styles** | Server-authoritative online rooms, local Wi-Fi / Hotspot radar, or **Pass-the-Phone** mode |
| **Languages** | **Persian (فارسی)** with native RTL support & **English** with instant in-app toggle |
| **Core Roles** | Ordinary Detectives vs. **One Hidden Joker** |
| **Game Structure** | **3 cumulative rounds** ($T_{\text{round}} = 5 \times N_{\text{initial}}$ minutes per round) |
| **Wrong-Guess Formula** | **Proportional Allowance:** $G = \lceil N \times 0.25 \rceil$, eliminated on $(G + 1)$ |
| **Evidence Model** | **Exactly 1 sealed evidence package** ($Q_k, A_l$) per ordinary detective |
| **License** | Open Source — [MIT License](LICENSE) |

---

<a id="three-pillars"></a>
## 🏛️ The Three Product Pillars

Detective Genius V2 is architected around three distinct game modes accessible from the redesigned home screen:

```
┌────────────────────────────────────────────────────────────────────────┐
│                     DETECTIVE GENIUS ONLINE V2                         │
├───────────────────┬────────────────────────────┬───────────────────────┤
│    🗺️ CAMPAIGN    │       🌐 MULTIPLAYER       │     📱 LOCAL PLAY     │
│  Story progression│   Server-authoritative     │  100% offline party   │
│  against scripted │   global online lobbies,   │  play over Wi-Fi,     │
│  AI detective &   │   private room codes, and  │  hotspot radar, or    │
│  Joker opponents. │   resilient reconnect.     │  pass-the-phone.      │
└───────────────────┴────────────────────────────┴───────────────────────┘
```

1. **Campaign (حالت داستانی و پرونده‌های هوش مصنوعی):**  
   Data-driven solo scenarios against simulated AI opponents adhering to strict information boundaries. Progress from Baker Street rookie to Master Deduction Genius.
2. **Multiplayer (بازی آنلاین سراسری):**  
   Global server-authoritative matchmaking and custom lobbies. Players can create private rooms with room PINs or browse public cases with automatic reconnect resilience.
3. **Local Play (بازی دورهمی محلی ۱۰۰٪ آفلاین):**  
   Zero cloud, zero internet, and zero account dependencies. Discover local matches over Wi-Fi or mobile hotspot via automated UDP search radar (port 8889), or pass a single shared device around the room.

---

<a id="store-and-economy"></a>
## 🛒 Ethical Economy & Cosmetic Store

Detective Genius V2 introduces a single, ethical game economy powered by **Clue Coins (سکه سرنخ)**:

* **Cosmetic Items Only:** Avatar borders, profile themes, showcase badges, and sound packs.
* **Strict No Pay-to-Win Guarantee:**
  * ❌ No paid hints or clues.
  * ❌ No extra guess purchases.
  * ❌ No paid role rerolls or immunity boosters.
  * ❌ No loot boxes or gambling mechanics.
* **Earnable Through Play:** Clue Coins are awarded for solving cases, identifying the Joker, and completing achievements.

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
Choose Online Multiplayer, Local Wi-Fi / Hotspot Radar (port 8889), or Pass-the-Phone mode. Supports 4 to 20 players in even counts.

### 2. Craft Inquiries
Each player secretly authors **3 custom questions** (e.g. personal quirks, hypothetical dilemmas, or tactical traps) or selects from curated prompt chips.

### 3. Answer Anonymously
Questions are distributed anonymously across the room. Each player receives 3 questions authored by another detective and secretly submits their answers.

### 4. Receive Sealed Evidence
The assignment engine partitions inquiries and answers into confidential dossiers. Each ordinary detective receives **exactly 1 sealed evidence package** containing questions from Detective A and answers from Detective B ($A \neq B \neq \text{Receiver}$).

### 5. Investigate & Cross-Examine
Review your personal Mystery Board, cross-examine suspects in person or over encrypted local/online chat, and submit deductions.

### 6. Survive Cumulative Rounds
Detectives must hit cumulative qualification thresholds to survive round transitions:
* **Round 1:** Minimum 2 of 4 mysteries solved.
* **Round 2:** Minimum 3 of 4 mysteries solved.
* **Round 3:** All 4 mysteries solved for immediate victory.

---

<a id="rules"></a>
## 🧩 Canonical V2 Rules: Proportional Mistake Matrix (§7.5)

In Detective Genius V2, the base allowed incorrect mystery guesses ($G$) scale proportionally with player count:

$$G = \left\lceil N \times 0.25 \right\rceil = \left\lfloor \frac{N + 3}{4} \right\rfloor$$

A detective is eliminated on their **$(G + 1)$-th** counted incorrect mystery guess:

| Original Players ($N$) | Base Allowed Mistakes ($G$) | Elimination Threshold ($G + 1$) | Round Duration ($T = 5N$ min) | Joker Victory Target ($\lceil 2N/3 \rceil$) | Collective Penalty ($\lceil N/2 \rceil$) |
|:---:|:---:|:---:|:---:|:---:|:---:|
| **4** | **1** | **2nd mistake** | 20 minutes | 3 eliminations | 2 accusers |
| **6** | **2** | **3rd mistake** | 30 minutes | 4 eliminations | 3 accusers |
| **8** | **2** | **3rd mistake** | 40 minutes | 6 eliminations | 4 accusers |
| **10** | **3** | **4th mistake** | 50 minutes | 7 eliminations | 5 accusers |
| **12** | **3** | **4th mistake** | 60 minutes | 8 eliminations | 6 accusers |
| **14** | **4** | **5th mistake** | 70 minutes | 10 eliminations | 7 accusers |
| **16** | **4** | **5th mistake** | 80 minutes | 11 eliminations | 8 accusers |
| **18** | **5** | **6th mistake** | 90 minutes | 12 eliminations | 9 accusers |
| **20** | **5** | **6th mistake** | 100 minutes | 14 eliminations | 10 accusers |

---

## 🃏 The Secret Joker Role

The **Joker** is an asymmetric saboteur secretly assigned at match start.

| Joker Trait | Game Mechanism |
|---|---|
| **Secret Identity** | Disclosed privately to the Joker only once at the start of the game. |
| **Complete Truth Dossier** | The Joker privately receives the **entire database** of all questions, answers, and assignments. |
| **Permanent Immunity** | The Joker **cannot be eliminated** by incorrect guesses or round timeouts. |
| **Exempt from Mysteries** | The Joker does not solve the 4 mysteries and does not undergo round qualification. |
| **Primary Victory Condition** | Achieved when detective eliminations reach $T = \left\lceil \frac{2 \times N}{3} \right\rceil$. |
| **Timeout Victory Condition** | If Round 3 expires without any detective solving all 4 mysteries, **the Joker wins immediately**. |

### Secret Joker Accusation & Collective Penalty
* **Correct Accusation:** Detective receives a **Golden Envelope** bonus mistake allowance: $\min(3, \max(1, \lfloor (N+7)/8 \rfloor))$.
* **First Wrong Accusation:** Forfeits unused Golden Envelope bonus mistakes.
* **Second Wrong Accusation:** Immediate elimination!
* **Collective Penalty:** If $\lceil N / 2 \rceil$ or more detectives correctly identify the Joker, **all accusers are eliminated simultaneously** by Joker retaliation.

---

<a id="documentation-suite"></a>
## 📚 Engineering Documentation Suite

Comprehensive architectural, gameplay, operations, QA, and privacy specifications are maintained in [`docs/`](docs/):

| Directory | Document | Scope & Contents |
|---|---|---|
| **`docs/architecture/`** | [`SYSTEM_OVERVIEW.md`](docs/architecture/SYSTEM_OVERVIEW.md) | Component architecture, client/server boundaries, and data flows |
| | [`LEGACY_BASELINE.md`](docs/architecture/LEGACY_BASELINE.md) | Baseline commit SHA (`d027ab8`), APK checksums, and preservation invariants |
| | [`API_CONTRACTS.md`](docs/architecture/API_CONTRACTS.md) | Complete REST API endpoints and real-time WebSocket protocol packets |
| | [`DATA_MODEL.md`](docs/architecture/DATA_MODEL.md) | Relational schema, append-only double-entry ledger, and entity diagrams |
| | [`SECURITY_THREAT_MODEL.md`](docs/architecture/SECURITY_THREAT_MODEL.md) | STRIDE threat model, mitigation strategies, and credential security |
| | [`CONFLICTS_AND_OPEN_QUESTIONS.md`](docs/architecture/CONFLICTS_AND_OPEN_QUESTIONS.md) | Reconciled conflict register and recommended design resolutions |
| **`docs/architecture/decisions/`** | [`ADR-0001`](docs/architecture/decisions/ADR-0001-client-platform-strategy.md) | Hybrid Multi-Platform Client Strategy (Kotlin Core + Standards PWA / Native Shells) |
| | [`ADR-0002`](docs/architecture/decisions/ADR-0002-backend-stack.md) | Modular Monolith Backend (Node.js/TypeScript or Kotlin/Ktor + PostgreSQL + Redis) |
| | [`ADR-0003`](docs/architecture/decisions/ADR-0003-realtime-transport.md) | Realtime Transport via WebSockets with Monotonic Event Sequences |
| | [`ADR-0004`](docs/architecture/decisions/ADR-0004-authentication.md) | Dual-Tier Authentication (Ephemeral Guest $\rightarrow$ Optional Cloud Account) |
| | [`ADR-0005`](docs/architecture/decisions/ADR-0005-local-play-networking.md) | Local Play Networking (Embedded Host Server + UDP 8889 + Pass-the-Phone) |
| | [`ADR-0006`](docs/architecture/decisions/ADR-0006-economy-and-billing.md) | Append-Only Double-Entry Ledger, Idempotent Purchases, No Pay-to-Win |
| **`docs/gameplay/`** | [`CANONICAL_RULES.md`](docs/gameplay/CANONICAL_RULES.md) | Complete canonical game rules for Detective Genius V2 |
| | [`RULE_CHANGELOG.md`](docs/gameplay/RULE_CHANGELOG.md) | Versioned transition history from V1 to V2 rules |
| | [`TEST_SCENARIOS.md`](docs/gameplay/TEST_SCENARIOS.md) | Automated boundary test matrices and stress scenarios |
| **`docs/product/`** | [`PRODUCT_OVERVIEW.md`](docs/product/PRODUCT_OVERVIEW.md) | Product vision, three pillars, target platforms, and feature matrix |
| | [`INFORMATION_ARCHITECTURE.md`](docs/product/INFORMATION_ARCHITECTURE.md) | Navigation model, screen hierarchy, and shell wireframes |
| | [`USER_FLOWS.md`](docs/product/USER_FLOWS.md) | Mermaid sequence diagrams for core onboarding, match, and store flows |
| | [`RELEASE_SCOPE.md`](docs/product/RELEASE_SCOPE.md) | Version 2.0.0 release scope, verification checklists, and boundary criteria |
| **`docs/operations/`** | [`DEPLOYMENT.md`](docs/operations/DEPLOYMENT.md) | Blue/green zero-downtime deployment guide and rollback procedures |
| | [`INCIDENT_RESPONSE.md`](docs/operations/INCIDENT_RESPONSE.md) | Severity levels (SEV-1 to SEV-3), triage workflows, and post-mortem template |
| | [`BACKUP_RESTORE.md`](docs/operations/BACKUP_RESTORE.md) | WAL archiving, RTO/RPO targets, and automated restore drill procedures |
| | [`MONITORING.md`](docs/operations/MONITORING.md) | Golden signals, privacy-safe telemetry, and alert thresholds |
| **`docs/qa/`** | [`TEST_PLAN.md`](docs/qa/TEST_PLAN.md) | Multi-tier test strategy covering unit, property, and simulation levels |
| | [`DEVICE_MATRIX.md`](docs/qa/DEVICE_MATRIX.md) | Supported hardware, Android/iOS device tiers, and desktop matrix |
| | [`RELEASE_CHECKLIST.md`](docs/qa/RELEASE_CHECKLIST.md) | Pre-release gates, automated verification, and sign-off criteria |
| **`docs/privacy/`** | [`DATA_INVENTORY.md`](docs/privacy/DATA_INVENTORY.md) | GDPR/COPPA data classification, storage tiers, and lawful basis |
| | [`RETENTION_POLICY.md`](docs/privacy/RETENTION_POLICY.md) | Retention windows and ephemeral match data cleanup schedule |
| | [`USER_DATA_REQUESTS.md`](docs/privacy/USER_DATA_REQUESTS.md) | Right of Access and Right to Erasure fulfillment runbooks |

---

<a id="download"></a>
## 📦 Download & Installation

The Android release package is self-contained, offline-first, and verified with Google APK signing standards.

### Release Artifacts

| Package | Format | Version | Architecture | SHA-256 Checksum | Status |
|---|---|---|---|---|---|
| **[DetectiveGenius-release.apk](release/DetectiveGenius-release.apk)** | Signed Release APK | **1.0.1** (code: 2) | Universal (arm64, armv7, x86_64) | `e756dbc7d4b878fdd10d50535d2316f236fa8cc56e21697e42df5919aabb78c7` | Preserved Baseline |
| **[DetectiveGenius-debug.apk](release/DetectiveGenius-debug.apk)** | Debug APK | **1.0.1** (code: 2) | Universal | `9c1e5a8940c15649b4e5790f01cf264b7bd5740ffb4f528604e38f85b5517a05` | Debug Testing |

### Device Requirements
* **Minimum OS:** Android 8.0 Oreo (API level 26)
* **Target OS:** Android 14 (API level 34)
* **Screen Orientation:** Enforced Portrait
* **Permissions:** Local Network Access (`ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE`, `INTERNET` for sockets)

---

<a id="architecture"></a>
## 🛠️ Technical Architecture

Detective Genius maintains clean separation of concerns, ensuring core game mechanics remain independent of platform runtimes:

```mermaid
flowchart TD
    subgraph Engine["Pure Kotlin Game Engine (game-engine)"]
        FSM[Deterministic State Machine]
        Solver[Assignment Solver & Invariants]
        Validator[Mystery Challenge Evaluator]
        Rounds[3-Round Cumulative Timer]
        RulesV2[Proportional Mistake Calculator]
    end

    subgraph Server["Local / Online Networking Server (networking)"]
        HostServer[DetectiveHostServer]
        SessionAuth[Session Token Authentication]
        RateLimiter[Sliding-Window Rate Limiter]
        Discovery[UDP Search Radar Port 8889]
    end

    subgraph Client["Cross-Platform UI Shell (app / web-preview)"]
        Shell[3-Pillar UI: Home / Store / Profile]
        Activity[MainActivity & WebAppInterface]
        NativeBridge[LAN-Restricted HTTP Bridge]
        WebView[Portrait UI: HTML5 / CSS3 / ES6]
    end

    HostServer --> FSM
    HostServer --> SessionAuth
    HostServer --> RateLimiter
    Client <-->|Local Wi-Fi / Hotspot / WebSocket| HostServer
```

---

## 💻 Developer Setup & Build Instructions

### Prerequisites
* **JDK:** OpenJDK 17 or higher (JDK 21 or 25 recommended)
* **Android SDK:** API Level 34 build-tools
* **Node.js:** v18+ (for `web-preview` development server)

### Running the Test Suites
The project features comprehensive unit, property, and deterministic simulation test suites:

```bash
# Run Pure Kotlin Engine Test Suite (22 test suites including V2 proportional mistake verification)
KOTLIN_STDLIB=$(find / -name "kotlin-stdlib.jar" 2>/dev/null | head -n 1)
kotlinc $(find core/src/main/kotlin game-engine/src/main/kotlin -name "*.kt") -d /tmp/build-classes && \
java -cp "/tmp/build-classes:$KOTLIN_STDLIB" com.detectivegenius.gameengine.tests.EngineTestSuiteKt

# Run Network Test Suite (10 integration suites)
kotlinc $(find core/src/main/kotlin game-engine/src/main/kotlin networking/src/main/kotlin -name "*.kt") -d /tmp/build-classes && \
java -cp "/tmp/build-classes:$KOTLIN_STDLIB" com.detectivegenius.networking.tests.NetworkTestSuiteKt
```

### Standalone Production APK Build
```bash
chmod +x ./build-apk.sh
./build-apk.sh
```

---

## 👥 Project & Attribution

* **Creator & Lead Developer:** [Saeid Rajabzadeh (Saeidoscar)](https://github.com/Saeidoscar)
* **Repository:** [https://github.com/Saeidoscar/Detective-Genius](https://github.com/Saeidoscar/Detective-Genius)
* **License:** [MIT License](LICENSE) — Open source for players, educators, and independent developers.

<div align="center">
<sub>Built with precision for unforgettable game nights. کارآگاه نابغه — تجربه استنتاج بدون مرز.</sub>
</div>
