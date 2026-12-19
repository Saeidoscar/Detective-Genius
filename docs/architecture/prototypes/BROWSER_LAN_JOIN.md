# Prototype: browser → LAN host connectivity (M4)

**Date:** 2026-12-19
**Method:** the **real** `EmbeddedHttpServer` (the one compiled into the shipping APK), driven by a **real Chromium 131** — not a simulation, not a mock.
**Prototype code:** `prototypes/browser-lan-join/` (throwaway, excluded from the build).
**Verdict:** ❌ **NO-GO** for "install the web app over HTTPS and join a friend's phone on the LAN" — blocked by browser policy, not by our code.
✅ **GO** for the protocol itself: a browser can drive the host end-to-end when the page is not served over HTTPS.

---

## 1. What was actually run

```
HostMain.kt  → EmbeddedHttpServer on 0.0.0.0:8099   (real server, real engine types)
harness.mjs  → Chromium 131 from https://169.254.0.21:8443 and http://169.254.0.21:8100
flow.mjs     → Chromium 131 executing join → poll → action → ping against :8099
```

Environment caveat, stated plainly: the sandbox has no real LAN, so the only
non-loopback address available was the link-local `169.254.0.21`. It is *not*
`127.0.0.1`, so it exercises the same browser security paths a `192.168.x`
address would (it is not a "potentially trustworthy" origin), but it is not a
household LAN and no phone was involved.

---

## 2. Results

| # | Origin | Target | Secure context? | Outcome |
|---|---|---|---|---|
| A | `https://…:8443` | `http://…:8099/api/ping` | yes | ❌ **blocked** — mixed content |
| B | `http://…:8100` | `http://…:8099/api/ping` | **no** | ✅ 200, CORS `*` honoured |
| C | any | PNA preflight | — | ⚠️ no `Access-Control-Allow-Private-Network` |
| D | `http://…:8101` | full join/poll/action flow | no | ✅ 200 / 200 / 200 |

### A — the PWA model is blocked outright

```
Mixed Content: The page at 'https://169.254.0.21:8443/' was loaded over HTTPS,
but requested an insecure resource 'http://169.254.0.21:8099/api/ping'.
This request has been blocked; the content must be served over HTTPS.
```

This is the browser's own error, not an inference. A V2 web app served from
any HTTPS origin — which is every real deployment, including any PWA — **cannot
call a plain-HTTP host on the LAN.** There is no server-side fix: the host
cannot obtain a trusted certificate for an IP address, and `wss://` has the same
constraint and would need TLS the host cannot provision.

### B — plain HTTP works, but forfeits the platform

A page served over `http://` from a LAN address reaches the host fine (200, CORS
`Access-Control-Allow-Origin: *`). But `window.isSecureContext === false`, and a
non-secure context means **no service worker, no PWA install, no offline shell,
no `crypto.subtle`**. So the mode that works cannot be the installable app.

### C — Private Network Access would block it anyway

A preflight asking for private-network access:

```
OPTIONS /api/ping
Origin: https://public-app.example
Access-Control-Request-Private-Network: true
→ 204, Access-Control-Allow-Origin: *, Access-Control-Allow-Private-Network: null
```

Chrome's PNA has been progressively enforced for public→private requests; the
host does not send the opt-in header. Even if mixed content did not exist, this
would be the next wall. (Also worth noting: the server answers *any* preflight
with `*`, which is acceptable for a LAN tool but is a decision, not an accident.)

### D — the protocol itself is browser-clean

Driven from inside Chromium against the real host:

```
join status: 200        body keys: [status, roomId, roomName, hostIp, playerId, gameState]
poll status: 200        game state returned as JSON
action status: 200      accepted
```

Plain HTTP polling with JSON. **No WebSocket server is needed** — which is worth
knowing, because `docs/architecture/API_CONTRACTS.md` describes a WSS transport
that has never existed.

One integration detail the prototype exposed: `/api/join` **assigns** a
`playerId` (`p_1797700659650`) and ignores the one the caller sends. A client
must use the server's id for subsequent `poll`/`action` calls, or it will act as
a ghost — the action returns 200 but changes nothing.

---

## 3. What this means for the product

Browser-joining a LAN host splits into three deployment modes, and only two are
viable:

| Mode | LAN join | PWA / offline | Verdict |
|---|---|---|---|
| **Web app over HTTPS** (the planned PWA) | ❌ blocked (mixed content + PNA) | ✅ | **NO-GO for LAN.** Online relay only. |
| **Host serves the client over http://LAN-IP** | ✅ same origin, no CORS at all | ❌ insecure context | Viable, degraded. User types/opens a URL. |
| **Capacitor native shell** | ✅ native HTTP, no browser policy | ✅ (shell) | **Viable and the primary path for LAN.** Not yet verified — needs a device (M5). |

### Decision recorded

**ADR-0009.** Consequences:

1. The PWA is an **online** product (relay/backend), or a host-served page — it is not the LAN multiplayer client.
2. **LAN multiplayer in V2 ships in the native shell first.** This raises the importance of M5 and closes off any plan that assumed "just open the web app and play".
3. No `WebSocketTransport` is needed for M4; the real transport is **HTTP polling**, which the host already serves. The plan's WSS assumption was wrong and is corrected.
4. The "scan a QR on the host phone and play in a browser" flow is **not** deliverable over HTTPS. If it is wanted, the host must serve the client over plain HTTP — a product decision, not an engineering one.

### Not verified here

- Capacitor native HTTP actually bypassing these rules on a real Android device (no device in this environment).
- Behaviour on iOS Safari and on a genuine `192.168.x` LAN.
- Relay-based web multiplayer — a backend that does not exist yet.

These are listed as open verification items rather than assumed to pass.

---

## 4. Reproduction

See `prototypes/browser-lan-join/README.md`. Raw outputs from this run are
quoted verbatim above; the harness prints the same lines on every run.
