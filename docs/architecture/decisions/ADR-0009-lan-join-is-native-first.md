# ADR-0009: LAN multiplayer is native-shell-first; the web client is online-only

**Status:** Superseded (2026-12-29) — LAN multiplayer retired; see note below
**Evidence:** `docs/architecture/prototypes/BROWSER_LAN_JOIN.md` (real Chromium 131 against the real host)
**Affects:** M5 (Capacitor), M6 (PWA), the web product scope

---

> **Superseded (2026-12-29):** LAN multiplayer has been retired from the product.
> The game now exposes exactly three modes — Online (through the backend),
> Local (same-device pass-the-phone), and Campaign (Coming Soon placeholder).
> The shell's http WebView origin and cleartext grant remain, now justified by
> reaching the HTTP online backend in dev/test builds. The decision text below
> is kept as history.

## Context

The brief asked for LAN multiplayer to survive the rewrite, and the V2 plan assumed a
WebSocket transport with a browser client joining a host phone on the same Wi-Fi. M4
existed to test that assumption *before* promising it. It did not survive.

## Decision

1. **The web client does not offer LAN join.** It is an online client (relay/backend)
   or a host-served page, never an HTTPS app that reaches `http://<lan-ip>`.
2. **LAN multiplayer ships in the native shell first** (Capacitor, M5). Native HTTP
   is not subject to mixed-content or Private-Network-Access rules.
3. **The transport is HTTP polling, not WebSocket.** The host already implements
   `/api/ping`, `/api/host-info`, `/api/join`, `/api/poll`, `/api/room/state`,
   `/api/action`, `/api/sync`. No WS server will be written for V2.
4. **"Open the web app and play" is not offered** unless the host serves the client
   itself over plain HTTP (mode B), which is a product decision — it forfeits PWA,
   service worker and offline shell.

## Why (all measured, not assumed)

| Observation | Evidence |
|---|---|
| An HTTPS page is **blocked** from calling the plain-HTTP host | Chrome's own `Mixed Content … has been blocked` error |
| A `http://` LAN page **works** but is not a secure context | `window.isSecureContext === false`; fetch returns 200 |
| PNA would block public→private even without mixed content | host returns `Access-Control-Allow-Private-Network: null` |
| The protocol is browser-clean over HTTP | join/poll/action all 200 from inside Chromium |

There is no server-side escape from the first row: a phone acting as a hotpot cannot
present a certificate a browser will trust for `192.168.x.x`, and `wss://` needs TLS
the host cannot provision.

## Consequences

**Good**

- A product assumption died in a day, in a prototype, instead of after the client was
  built against it.
- The transport question is settled and *smaller* than planned: reuse the HTTP polling
  endpoints that already exist and are already tested by the network suite.
- `API_CONTRACTS.md`'s WebSocket design is corrected to describe reality.

**Costly**

- The PWA (M6) loses a headline feature. It becomes an online client.
- iOS/Android shells stop being packaging detail and become the LAN product — M5 is
  promoted in importance, and it still needs a **real device** to be verified.
- A "QR code on the TV / host page in a browser" flow is now a server-dependent or
  host-served page design, not a free consequence of having a web build.
- The prototype found that `/api/join` **assigns** a `playerId` and ignores the
  client's — any transport must adopt the server's id. Recorded so it is not
  rediscovered in production.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Serve the PWA over HTTP on the LAN | Loses secure context → no SW/PWA/offline; that is mode B, kept as an option, not the default |
| Self-signed TLS on the host | Browsers reject it without a user-installed CA; unusable for guests |
| A WebSocket server with TLS | Same certificate problem, plus a server we would have to write and test |
| Assume it works and build the transport anyway | This is exactly the failure mode the brief's "never claim cross-platform support without verification" rule forbids |
