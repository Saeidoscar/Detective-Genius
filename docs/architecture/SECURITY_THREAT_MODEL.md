# Detective Genius Online V2 — Security & Threat Model

**Standard:** STRIDE
**Last reviewed:** 2026-12-21 (M7) — rewritten to state what is **implemented**, not what is intended.
**Scope:** V1 shipped app (`com.detectivegenius`), V2 shell (`com.detectivegenius.online`), the host's local HTTP API, and the (unbuilt) online backend.

> **How to read this.** The previous version of this document described a
> WebSocket backend with a ledger, rate limiting and moderation. None of it
> exists. Every row below now carries the actual state in V2 today, with the file
> that proves it. A mitigation that has not been implemented is not listed as a
> mitigation.

---

## 1. Threat table — intended vs. actual

| ID | Threat | Intended mitigation | **Actual state in V2 today** | Status |
|---|---|---|---|---|
| **THR-01** | Reading the Joker's identity or ground-truth packages from the client | Server-side DTO scrubbing per player | ❌ **Not implemented, and broken.** The host returns one `roomStateRef` JSON to every caller — `/api/join`, `/api/poll`, `/api/room/state`, `/api/action` — with no per-player filtering (`EmbeddedHttpServer.kt:406–433`). V1's state object contains `jokerPlayerId` (`index.html:5188`), so the Joker's identity is broadcast to every player. | ❌ **Violated — see HOST-01** |
| **THR-02** | Client tampering with counters or claiming victory | Authoritative server state machine | ⚠️ **Partial.** The host applies state sent by `/api/sync` verbatim (`EmbeddedHttpServer.kt:439`) and accepts any `playerId` on `/api/action`. There is no authentication that a request comes from the player it names, so a client can act as another player. The engine is authoritative *when* it is the one deciding, but the host does not verify who is asking. | ⚠️ Partial |
| **THR-03** | Flooding to crash the host | Rate limiting (5/s guesses, 10/s chat) | ⚠️ **Payload cap only.** 1 MB request cap (`MAX_PAYLOAD_BYTES`, `EmbeddedHttpServer.kt:28,297`) and bounded queues. **No rate limiting exists** — grepping the server returns no limiter. | ⚠️ Partial |
| **THR-04** | A guest triggering host-only actions | Server checks player == host | ❌ **Not implemented.** Actions carry a `playerId` but no role verification was found in the action path. | ❌ Open |
| **THR-05** | Replaying purchase requests for currency | Idempotent ledger | ➖ **Not applicable yet.** There is no economy, ledger or receipt code in V2. V1's is client-side. | ➖ N/A |
| **THR-06** | Harassment, offensive names | Server-side filters, reporting | ➖ **Not applicable yet.** No chat or moderation code exists in V2. | ➖ N/A |
| **SEC-01** | Anyone reading the repo can sign the shipped app | Key kept out of the repository | ❌ **Open, waived until 2027-01-31.** Keystore and password are committed. Rotation is an owner decision (D-2); see [`../security/KEY_ROTATION.md`](../security/KEY_ROTATION.md). V2's package is new and has no key yet — CI reads `DG_UPLOAD_*` secrets. | ❌ Open |
| **SEC-02** | A release artifact that cannot be trusted | Signed only by CI with a non-repo key | ✅ **Implemented (M7).** `.github/workflows/release.yml` refuses to build without all five secrets, verifies the certificate against `DG_UPLOAD_CERT_SHA256`, checks the package id, and publishes with a SHA-256. A dry-run job signs with a throwaway key on every PR touching the shell, so the path is exercised. | ✅ Implemented |
| **SEC-03** | Cleartext LAN traffic being read or altered | TLS | ⚠️ **Accepted risk.** The shell permits cleartext (documented in `network_security_config.xml`). A phone acting as a hotspot cannot present a trusted certificate for `192.168.x.x` — ADR-0009. Anyone on the same network can read and modify room traffic. | ⚠️ Accepted |

## 2. Findings raised by writing this document

**HOST-01 — the Joker's identity is broadcast to every player.** `high`

`EmbeddedHttpServer` serves a single `roomStateRef` string to all endpoints
without per-player filtering, and V1's game-state object includes `jokerPlayerId`.
Any client that polls can read who the Joker is, which voids the central secret of
the game. It is not exploitable *today* only because the V2 client does not yet
render that field — the transport already leaks it.

The fix is per-player projection of state, not a client-side filter: a filter in
the client is a rule, and rules live in exactly one place. Tracked in
[`../KNOWN_ISSUES.md`](../KNOWN_ISSUES.md).

## 3. What this document deliberately does not claim

- **No backend exists.** Anything described as "server-side" refers to the host
  device's local HTTP API. There is no cloud service to secure yet.
- **The iOS platform has no build**, so nothing here has been assessed for it.
- **No penetration test** has been performed. This is a design review plus
  evidence from the code, not an audit.

## 4. Review trigger

Re-review this document when any of the following happens: a backend or relay is
introduced (M6), per-player state projection lands (HOST-01), authentication is
added to the host API, or D-2 (key rotation) completes.
