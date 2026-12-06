# Detective Genius v1.0.1 — Canonical Gameplay Engine & 3-Round System Release

Welcome to the updated production release of **Detective Genius (کارآگاه نابغه - v1.0.1)**!

This release completely aligns the gameplay rules, network engine, UI, and documentation with the official canonical specification:

---

## 🎯 Canonical Gameplay Engine & System Overhaul

### 1. Three-Round Cumulative Qualification Engine (موتور ۳ دور حذفی تجمیعی)
- The obsolete 8-hour marathon clock and overtime periods have been replaced by a dynamic 3-round qualification system.
- **Per-Round Timer:** $T_{\text{round}} = N_{\text{initial}} \times 5$ minutes per round.
- **Cumulative Thresholds:**
  - **Round 1:** Minimum **2 / 4** solved mysteries to qualify.
  - **Round 2:** Minimum **3 / 4** solved mysteries to qualify.
  - **Round 3:** All **4 / 4** mysteries must be solved for complete victory!
- **Round Timeout Elimination:** Any detective who fails to reach the cumulative threshold when a round ends is eliminated. If all qualifying detectives advance early, the round advances immediately.

### 2. Permanent Joker Immunity & Complete Truth Dossier (مصونیت کامل و پایگاه داده جوکر)
- The Joker has **permanent immunity**: the Joker can NEVER be eliminated by 3 wrong guesses or round timeouts.
- The Joker holds a complete, read-only dossier of all ground truth answers (Q1 to Q4 for every player) to effectively deceive, bluff, and steer detectives into errors.
- **Victory Condition:** Joker wins if eligible detective eliminations reach the ceiling:
  $$T = \left\lceil \frac{2 \times N}{3} \right\rceil$$
  or if living detectives trigger the Collective Penalty threshold.
- The Joker loses if any regular detective solves all 4 mysteries or if unmasked.

### 3. Secret Joker Accusation & Golden Envelope (شناسایی مخفی جوکر و پاکت زرین)
- **Definition of $N$:** In all rules and formulas, $N$ is explicitly defined as the **total number of players, INCLUDING the Joker** ($N = N_{\text{total}}$).
- **Secret Accusation Mechanics:**
  - **Correct:** The accuser earns the **Golden Envelope**, unlocking bonus mistake allowance (`minOf(3, maxOf(1, (N + 7) / 8))`) without revealing the Joker's identity to other players.
  - **First Incorrect:** Forfeits unused bonus mistake allowances; base 3 mistake allowances remain untouched.
  - **Second Incorrect:** Detective is eliminated immediately (`SECOND_WRONG_JOKER_IDENTIFICATION`), revealing their package publicly.
- **Collective Elimination Threshold $\lceil N / 2 \rceil$ (آستانه مجازات دسته‌جمعی):**
  - The collective elimination threshold is $\lceil N / 2 \rceil$ (`ceil(N / 2)`).
  - When the count of distinct ordinary detectives who submitted correct Joker accusations reaches this threshold, **all players who submitted correct accusations are eliminated collectively and atomically** (`COLLECTIVE_JOKER_IDENTIFICATION_PENALTY`), and their evidence packages are publicly revealed.
  - **Example:** In a 6-player game ($N = 6$; 5 detectives + 1 Joker), the threshold is $\lceil 6 / 2 \rceil = 3$. Exactly 3 correct Joker accusations trigger the atomic elimination of all 3 players who submitted correct accusations! Each newly eliminated detective counts toward the Joker's elimination target $\lceil \frac{2N}{3} \rceil$.

### 4. Automatic Public Evidence Package Reveals (افشای عمومی مدارک کارآگاه حذف‌شده)
- Whenever a detective is eliminated (by reaching their mistake cap or by round timeout), their **Held Evidence Package** is **immediately and automatically revealed publicly** to all living players, preventing information deadlocks.
- The eliminated detective is also given 45 seconds to submit a parting **Sealed Testament (Will)** (Accusation, Clue Revelation, or Interrogation Question).

---

## 📦 Direct Downloads & Verified Release Packages

| Artifact File | Size | Format / Build Type | Version | SHA-256 Checksum | Direct Download Link |
|---|---|---|---|---|---|
| **`DetectiveGenius-release.apk`** | 3.0 MB | Android Production Release (Signed v1+v2+v3) | **1.0.1** (code: 2) | `c1e5063546807f9157479b98a28df5a5635034d38f421e01dc068a6abf83a162` | [Download Release APK](https://github.com/Saeidoscar/Detective-Genius/raw/main/release/DetectiveGenius-release.apk) |
| **`DetectiveGenius-Testing-1.0.1.apk`** | 3.0 MB | Android Release Test Artifact | **1.0.1** (code: 2) | `c1e5063546807f9157479b98a28df5a5635034d38f421e01dc068a6abf83a162` | [Download Test APK](https://github.com/Saeidoscar/Detective-Genius/raw/main/release/DetectiveGenius-Testing-1.0.1.apk) |
| **`DetectiveGenius-debug.apk`** | 3.0 MB | Android Debug Build (Standard Debug Key) | **1.0.1** (code: 2) | `297c7e947afc039023fc51d3c53a000e4fabf3cbdee737a57ff4ed49cf7f560c` | [Download Debug APK](https://github.com/Saeidoscar/Detective-Genius/raw/main/release/DetectiveGenius-debug.apk) |

---

## 🛡️ Package Compliance & Technical Verification

- **Package ID:** `com.detectivegenius`
- **Version Code:** `2` | **Version Name:** `1.0.1`
- **Minimum SDK:** API 26 (Android 8.0 Oreo) | **Target SDK:** API 34 (Android 14)
- **App Launcher Icons:** Official Detective Genius artwork packaged across all densities (`res/mipmap-*/ic_launcher.png`, `ic_launcher_round.png`)
- **Screen Orientation:** Enforced portrait (`portrait`)
- **4-Byte ZipAlignment:** `resources.arsc` at 4-byte aligned offset (PASS)
- **Signature Schemes:** v1 (JAR Scheme: `true`), v2 (Full APK Scheme: `true`), v3 (Key Rotation Scheme: `true`)
- **Runtime Dependencies:** 100% offline, zero internet or cloud access required to install or play.

---

## 📲 Installation on Xiaomi Poco M5s & Android Devices

1. Tap **[Download Release APK](https://github.com/Saeidoscar/Detective-Genius/raw/main/release/DetectiveGenius-release.apk)**.
2. Tap the APK file in your Downloads or File Manager and confirm **Install**.
3. Open **کارآگاه نابغه (Detective Genius)** — enjoy seamless multiplayer with contained avatars, host IP display, 3-round cumulative qualification engine, and instant session restore!
