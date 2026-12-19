# AGENTS.md — Detective Genius Engineering & Agent Guidelines

This document defines the core architecture, operational protocols, code conventions, and safety standards for AI agents and human engineers contributing to the **Detective Genius (کارآگاه نابغه)** codebase. It synthesizes lessons learned from previous audits and incorporates practices from the **ECC (Engineering & Coding Conventions)** standard.

---

## 1. Architectural Invariants (Non-Negotiable)

1. **Host-Authoritative Local Multiplayer**
   - The game host device acts as the single source of truth for all game state, assignments, clocks, evaluations, and victory conditions.
   - The host is also an active player (not a dedicated headless server). The host's local client connects via an in-memory loopback channel (`ClientConnectionChannel`) that mirrors the wire protocol without network serialization overhead.
   - Clients send intents (`ClientPacket`); the host validates credentials, rate limits, game phase, and state transitions, and emits authoritative events or sanitized state snapshots (`ServerPacket.GameStateUpdate`).

2. **Pure Kotlin Domain Engine (`packages/engine-core/`)**
   - The game engine must have **zero dependencies** on Android platform APIs (`android.*`), networking libraries (`io.ktor.*`, `java.net.*`), or UI frameworks.
   - All state transitions must be deterministic given identical inputs and RNG seeds.
   - Timers and deadlines are evaluated using injected or monotonic clocks (`System.currentTimeMillis()`), with stale callback protection.
   - The engine must be 100% testable on pure JVM without Android runtime mocks.

3. **Privacy by Design & Secret Isolation**
   - **Never trust client input:** Every packet must be authenticated against an active `sessionId` mapped to the claimed `playerId`.
   - **DTO Sanitization:** `createClientView(playerId)` strips all sensitive data. Ordinary detectives receive *only* their own assigned questions, their 1 received package, their own deduction progress, and publicly revealed evidence.
   - **Joker Secrecy:** The Joker's identity is strictly hidden until the game concludes. Ordinary detectives never receive `jokerTarget`, `eligibleEliminationCount`, or `jokerCompleteDatabase`.
   - **Private Chat Strictness:** Direct messages between detectives must be filtered authoritatively at the host. Third parties must never receive private messages on the wire.

4. **Single Sealed Package Invariant**
   - Each player authors questions, answers another player's questions, and holds **exactly 1 sealed evidence package** ($Q_k, A_l$) where $k \neq i$ and $l \neq i$.
   - The `AssignmentSolver` must guarantee derangements across questions, answers, and packages with zero self-dependencies.

---

## 2. Core Game Rules (Canonical Specification)

1. **Rounds & Cumulative Qualification**
   - The match comprises exactly **3 rounds**.
   - Round duration: $T_{\text{round}} = N_{\text{original}} \times 5$ minutes (based on original player count $N$, never active count).
   - Cumulative qualification thresholds:
     - **Round 1:** $\ge 2 / 4$ mysteries solved.
     - **Round 2:** $\ge 3 / 4$ total mysteries solved.
     - **Round 3:** All $4 / 4$ mysteries solved.
   - Early advancement: If all non-eliminated detectives reach the round threshold early, the round advances immediately.
   - Timeout elimination: Detectives below the threshold when the round timer expires are eliminated.

2. **Victory Conditions**
   - **Detective Victory:** Any detective who correctly solves all 4 mysteries triggers immediate victory for all non-eliminated detectives.
   - **Joker Victory:** The Joker wins immediately if:
     1. Eligible detective eliminations reach $T = \lceil \frac{2 \times N}{3} \rceil$.
     2. All ordinary detectives are eliminated.
     3. **Round 3 Timeout:** If Round 3 expires without any detective solving all 4 mysteries, the Joker is declared winner (no draws, no overtime).
     4. Collective penalty threshold is reached.

3. **Joker Role & Mechanics**
   - Permanently immune to elimination (cannot be eliminated by wrong guesses or round timeouts).
   - Receives the complete read-only mystery database upon game start.
   - Does not solve mysteries or qualify for rounds.

4. **Secret Joker Accusation**
   - Each detective may secretly accuse another player of being the Joker.
   - **Correct:** Private confirmation; Golden Envelope awarded (+1 mistake allowance).
   - **1st Incorrect:** Golden Envelope bonus revoked.
   - **2nd Incorrect:** Immediate elimination.
   - **Collective Penalty:** If the number of detectives who correctly identify the Joker reaches $T_{\text{collective}} = \lceil \frac{N}{2} \rceil$, all correct accusers are atomically eliminated.

5. **Will Protocol (Testament)**
   - When eliminated, the detective's held package is immediately published to `publiclyRevealedPackages`.
   - The detective has 45 seconds to submit a will (`ACCUSATION`, `REVELATION`, or `QUESTION`).
   - Wills are rejected once the match has finished.

---

## 3. Kotlin Coding Standards (ECC Guidelines)

1. **Type Safety & Immutability**
   - Prefer immutable `val` properties and standard Kotlin immutable collections (`List`, `Map`, `Set`).
   - State classes should be data classes or sealed class hierarchies.
   - Mutability in the engine must be strictly private and exposed via read-only snapshots or views.

2. **Exhaustive Pattern Matching**
   - Use `when` expressions exhaustively on sealed classes and enums. Avoid wildcard `else` branches where new variants could silently fall through.

3. **Explicit Error Handling**
   - Domain operations must return `Result<T>` or explicit sealed status models instead of throwing unchecked runtime exceptions in network flows.
   - State invariants may throw `IllegalStateException` or `IllegalArgumentException` only to prevent corrupt state progression.

4. **Null Safety**
   - Do not use `!!` force unwrap unless proven non-null by an immediate preceding check or invariant. Prefer safe calls `?.`, elvis `?:`, or `requireNotNull(value) { "Reason" }`.

---

## 4. Network & Security Architecture

1. **Session & Packet Validation**
   - Clients must establish a session via `JoinRoom` or `Reconnect` and obtain a cryptographically secure UUID `sessionId`.
   - The server must verify `sessions[packet.sessionId] == packet.playerId` on every packet before dispatching to the engine.

2. **Rate Limiting & DoS Protection**
   - Sliding-window rate limiters: max 5 guesses/sec and 10 chats/sec per player.
   - Maximum HTTP payload size: 1 MB (`MAX_PAYLOAD_BYTES`). Excess payloads return HTTP 413.
   - Message deduplication: Bounded cache of seen message IDs pruned periodically.

3. **Native WebView Bridge Security**
   - Android WebView navigation must be locked strictly to local assets (`file:///android_asset/`).
   - Native HTTP bridge requests must be restricted to HTTP/HTTPS schemes and private LAN IP ranges (`192.168.0.0/16`, `10.0.0.0/8`, `172.16.0.0/12`, `127.0.0.1`).

4. **Secrets & Keystore Protection**
   - Keystores, signing passwords, and release certificates must never be hardcoded into version-controlled files.
   - CI/CD build scripts must read secrets from environment variables or external credential stores.

---

## 5. Testing & Verification Requirements

1. **Test Pyramid**
   - **Unit Tests:** `EngineTestSuite.kt` covering rules, timers, scoring, wills, and DTO sanitization.
   - **Simulation Tests:** Deterministic simulations running hundreds of matches across all supported player counts (4 to 20 players), checking all mathematical invariants.
   - **Network Tests:** `NetworkTestSuite.kt` verifying packet serialization, session security, rate limits, loopback routing, and privacy boundaries.

2. **Running Tests Locally**
   ```bash
   # Engine Test Suite
   kotlinc ... -d /tmp/test-classes && java -cp ... com.detectivegenius.gameengine.tests.EngineTestSuiteKt

   # Network Test Suite
   kotlinc ... -d /tmp/net-test-classes && java -cp ... com.detectivegenius.networking.tests.NetworkTestSuiteKt
   ```

3. **Building the Production Android APK**
   ```bash
   # Standalone standalone build with AAPT2, D8, and Google ApkSigner
   ./build-apk.sh
   ```
   Always verify 4-byte ZipAlignment and v2/v3 APK signatures before release.
