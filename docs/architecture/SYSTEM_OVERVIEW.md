# System overview — what actually exists

**Rewritten 2026-12-17.** This document used to describe a backend (gateway,
auth service, Postgres, Redis, ledger, AI service) that does not exist in this
repository and is not planned for the current milestone. Register item REPO-3.
Everything below is either verifiable in the tree or explicitly marked as absent.

If a claim here disagrees with the code, the code wins and this file is wrong.
Decision records live in [`decisions/`](decisions/); the wire contract lives in
[`API_CONTRACTS.md`](API_CONTRACTS.md); the issue register is
[`../KNOWN_ISSUES.md`](../KNOWN_ISSUES.md).

---

## The two products in this repository

| | V1 — shipped | V2 — in progress |
| --- | --- | --- |
| Where | `app/` + `app/src/main/assets/www/index.html` | `apps/client/` + `packages/engine-core/` + `networking/` |
| Client | Android WebView around a 10,678-line single-page app | React 18 + TypeScript + Vite, Capacitor shell, PWA |
| Rules | Compiled engine **and** a second copy in `index.html` | `packages/engine-core` only; the client cannot derive a rule |
| Status | Published 1.0.1 (code 2), targetSdk 34, frozen | 3 of 15 screens, no host, no pass-the-phone yet |
| Guard | `./build-apk.sh` must keep producing the same APK | `apps/client` tests, coverage thresholds, budget |

The V1 duplication is the reason for the strictest rule in the project: **the
rules exist once**. V1's copy in `index.html` is tracked as ENG-5 and dies with
V1 at the M8 gate.

---

## What runs today

```mermaid
flowchart TB
    subgraph Phone["One Android phone (V1, shipped)"]
        WebView["WebView: index.html<br/>10,678 lines — V1 UI, and a second copy of the rules"]
        Bridge["DetectiveNativeBridge<br/>blocking HTTP, 1.5 s connect / 1.5 s read"]
        Server["EmbeddedHttpServer<br/>0.0.0.0:8099 (8081/8888/9090/0 fallback)"]
        Beacon["UDP beacon :8889<br/>room id, name, host ip, port"]
        WebView --> Bridge --> Server
        Server --> Beacon
    end

    subgraph Guest["Guest device (browser or V1 app)"]
        GuestUI["Guest UI<br/>polls /api/poll at 1 Hz"]
    end

    GuestUI -- "POST /api/join, GET /api/poll,<br/>POST /api/action (plain HTTP, CORS *)" --> Server

    subgraph V2["V2 client (apps/client)"]
        Screens["Home / Lobby / Table<br/>3 of 15 screens"]
        Session["zustand session<br/>screen, match view, link health"]
        Transport["HttpPollTransport<br/>1 Hz poll, backoff, 409 → rejoin"]
        Screens --> Session --> Transport
    end

    Transport -. "ADR-0009: same plain-HTTP host,<br/>native shell only (no web build)" .-> Server

    subgraph Rules["Canonical rules"]
        Engine["packages/engine-core<br/>Kotlin Multiplatform, compiles to Wasm for V2"]
        Tests["EngineTestSuite / NetworkTestSuite / HttpServerTestSuite<br/>fun main(), run by scripts/verify-suites.sh"]
        Engine --> Tests
    end

    Server -. "uses the engine for authoritative state<br/>(DetectiveHostServer)" .-> Engine
```

### Components, with the evidence that they exist

| Component | Path | Runs where | Proven by |
| --- | --- | --- | --- |
| Canonical rules + protocol | `packages/engine-core` | JVM today, Wasm for V2 | `scripts/verify-suites.sh --kotlin` → `PASS engine` |
| Host HTTP server | `networking/.../EmbeddedHttpServer.kt` | The host phone | `PASS http-server` — real server, real HTTP, 4 cases |
| Engine-backed host | `networking/.../DetectiveHostServer.kt` | JVM/host | `PASS network` — multi-client, tokens, timeouts, Joker privacy |
| UDP discovery | `EmbeddedHttpServer` beacon + `LocalDiscoveryManager` | Host phone | `PASS network` (QR/discovery cases); beacons are UDP and are **not** forwardable through a WSL port proxy |
| V2 client | `apps/client` | Android shell, iOS shell (unbuilt), web | `npm test` (82 tests), `npm run build`, budget check |
| PWA shell | `apps/client` + `public/` | Web | `npm run check:pwa` + `tests/pwa` (real Chromium) |
| V1 APK | `app/`, `build-apk.sh` | Android 8+ | Reproducible build: two runs, identical SHA-256 |
| LAN protocol harness | `prototypes/browser-lan-join` | Chromium + real host | Run by hand; outside CI by design (REPO-4) |

### The wire, in one line each

- `POST /api/join` → `{ playerId, roomId, roomName, gameState }`. Honours a
  client-supplied `playerId` when it is well formed (ENG-2), which is what makes
  rejoin-after-kill possible.
- `GET /api/poll?playerId=…` → `{ status, roomId, gameState, timestamp }`. Also
  registers the caller as seen.
- `POST /api/action` → queues the action; `200` when the caller is known, `409
  UNKNOWN_PLAYER` (with `applied: true`) when it is not.
- `POST /api/sync` → replaces the host's state wholesale. **Unauthenticated**;
  this is HOST-01/SEC-01 territory and the reason the LAN host is a
  trusted-network feature, not an internet one.
- `GET /api/ping` → room summary; `GET /api/room/state` → state only.

Full contract: [`API_CONTRACTS.md`](API_CONTRACTS.md).

---

## What does not exist

Stated plainly, because the previous version of this document implied otherwise.
Each row names where the work is tracked.

| Claimed before | Reality | Tracker |
| --- | --- | --- |
| HTTPS/WSS gateway, rate limiter, auth guard | Nothing. There is no server deployment of any kind. | #30 |
| PostgreSQL / Redis persistence | Nothing is persisted server-side. Host state is one `AtomicReference<String>`. | #30 |
| Accounts, session tokens for LAN play | No accounts; `/api/sync` accepts anything. | #50, #98 |
| Matchmaking, friends, global rooms | Nothing. Joining is typing the host's IP on the same Wi-Fi. | #30, #57 |
| Clue Coins ledger, purchases | Nothing. | #33 |
| Campaign AI opponents | Nothing. | #31 |
| Content moderation pipeline | Nothing. | #34 |
| iOS app | No Xcode project, no build. Decision D-3 is open. | #53, #56 |
| Desktop target | Not scoped, and not a product. The web build happens to run in a desktop browser. | #91 |
| Web multiplayer | Deliberately absent: an HTTPS page cannot reach a plain-HTTP LAN host (ADR-0009). | #57 |
| Pass-the-phone in V2 | Not built. The engine runs on Wasm, but the client does not load it. | #70 |

---

## Trust model, as it is

- The **host phone is the authority**. Guests send intents and render what they
  are given; the V2 client refuses to compute a rule even when it could.
- **Anyone on the same network can call `/api/sync` and replace the state**, and
  can claim any player id. That is acceptable only on a trusted home network,
  which is what the product assumes today. It is why there is no relay and no
  internet play: see `SECURITY_THREAT_MODEL.md` and HOST-01.
- **Nothing is encrypted in transit** (cleartext HTTP, SEC-03 is deliberate for
  LAN play). No secrets, no accounts, no payments cross the wire.
- Game state is **never cached on a guest**. A poll that stops is shown as a
  broken link, not as a frozen board that might be wrong.

## Environments

| Where | What works |
| --- | --- |
| Windows + WSL2 | Build and test everything. Phone → WSL needs a Windows port proxy (`netsh interface portproxy`) or mirrored networking; UDP beacons do not cross a port proxy. See `V1_AUDIT_2026-12-21.md` §runbook. |
| Linux | Same, without the port proxy. |
| Android device | The only place the APK, the WebView bridge and cleartext policy are validated. No emulator in CI (TEST-2). |
| CI (GitHub Actions) | Suites, client tests + coverage, build, budget, shell/PWA invariants, signing dry-run, PWA e2e in real Chromium, gitleaks. Never a device. |
