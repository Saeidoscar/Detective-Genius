# Detective Genius - Final Agent Handoff

Updated 2026-12-22. Use this list for work not completed or not verifiable from
the current checkout. The repository is **not launch-ready**; do not treat a
passing build as evidence of Play or device readiness.

## Completed in this checkout

- Added Node 22-compatible Vitest launcher and kept tests/coverage on the normal npm scripts.
- Moved ordinary V1 APK output to ignored `build/apk-output/`; CI opts into `release/` for the reproducibility test.
- Made the optional `apkutils` report non-fatal after successful APK signing.
- Added random server-issued player session tokens. Reusing an occupied player ID now requires its token; guest polls/actions require a valid session.
- Moved session credentials out of poll URLs and action/join bodies into a constrained `Authorization: Bearer` header.
- Added loopback-only host action/poll routes and loopback-only private/public sync.
- Replaced wildcard CORS with an origin allowlist and rejects requests carrying unapproved `Origin`.
- Guest endpoints fail closed to `{}` until a host publishes a guest projection.
- Restricted discovery to the UDP packet sender address and native HTTP destinations to numeric private IPv4 literals.
- Rendered V1 chat timestamps via `textContent` and added an injection regression case.
- Updated the parity baseline for the intentional V1 security edit.
- Updated README, API contract, project review, and this handoff list.

## P0 - restore a safe, usable local multiplayer flow

### 1. Publish safe guest state from the host

`EmbeddedHttpServer` now returns an empty guest state until `/api/sync/public` is
published. The legacy V1 host currently publishes only private `/api/sync` state,
so V1 guests no longer receive a usable game state. Do **not** solve this by
restoring the private-state fallback.

- Design a strict per-player projection using the existing canonical engine
  `createClientView(playerId)` contract.
- Wire the V1 or replacement host to publish only that player's projection.
- Ensure projections exclude Joker identity, complete mystery database, other
  players' packages, private chats, and any private assignment data.
- Ensure join, poll, action, and room-state responses return only the authenticated
  player's projection; one shared global public projection is not sufficient for
  private packages.
- Add integration tests for at least two ordinary players and the Joker, including
  attempts to obtain another player's package and chat.
- Run two-phone LAN verification before claiming the legacy V1 guest flow works.

### 2. Protect the session protocol end-to-end

- **Launch blocker:** LAN traffic remains cleartext HTTP. Authorization headers
  prevent URL/query logging but do not protect tokens or game data from a LAN
  observer or active network attacker. Design authenticated TLS or trusted
  certificate pairing across the Android host, guest, and browser/native paths;
  verify the identity and recovery flow on real devices before shipping.
- Never include bearer tokens in URLs, analytics, crash reports, or logs.
- Add token expiry/rotation, explicit logout/revoke, bounded session cleanup, and
  safe reconnect semantics. The server currently keeps session entries for the
  room lifetime and caps new seats.
- Verify reconnect after process kill; the V2 resume record currently does not
  persist the server-issued token.
- Keep `/api/host/*` and `/api/sync*` unavailable to remote peers. Add device-level
  tests confirming loopback behavior on Android.
- Add request rate limiting for joins, actions, polls, and host sync; bound thread
  creation as well as payloads and queues.
- Validate JSON structure, message types, field lengths, and nesting before
  enqueueing. Do not rely on regex extraction for authoritative protocol data.

## P1 - complete V2 match functionality

V2 currently has Home, Lobby, and a read-only Table. Implement and test, in order:

1. Real room creation, host lifecycle, password/PIN validation, and start-match.
2. Lobby authority, session/rejoin handling, phase transitions, timer and
   elimination fields from the host.
3. Question authoring, answering, and a privacy-preserving pass-the-phone handoff.
4. Distribution and per-player sealed package reveal.
5. Mystery board, guesses, mistakes, countdown, elimination, and victory.
6. Evidence viewer, private chat, secret Joker accusation, wills, settings, and
   resume after process kill.
7. Host state projection and events that render each client view without game
   rules in React/TypeScript.

For each flow, add focused client tests and real HTTP integration tests. Keep the
21-row parity matrix truthful; never mark a row "parity" without the documented
device run and evidence.

## P1 - integrate the canonical engine

- Load the Kotlin/Wasm engine in the V2 client and use it for pass-the-phone play.
- Do not duplicate rules in JavaScript/TypeScript.
- Measure Wasm transfer and decompressed bundle size; enforce the existing budget.
- Test missing, unsupported, corrupt, and delayed Wasm startup with a clear user
  error rather than a blank screen.
- Keep V1 assets and `design-system/` until all parity gates are closed and the
  owner approves retirement.

## P1 - Android and release readiness

- Upgrade Capacitor/AGP/toolchain compatibly and target API 36 for V2.
- Add adaptive and monochrome launcher icons; update predictive-back and
  edge-to-edge handling.
- Build and inspect the V2 APK: package ID must remain
  `com.detectivegenius.online`; verify targetSdk 36, certificate, alignment, and
  checksum.
- Complete API 26/current Android device matrix, including Android 15/16,
  background/restore, orientation/resizing, 200% font size, and LAN permissions.
- Complete TalkBack, contrast, keyboard focus, RTL, and visual regression passes.
- Run a real two-phone hotspot match and record every applicable parity row.
- Keep release artifacts tag/CI-only; never overwrite version 1.0.1.

## P2 - dependency and repository hygiene

- Resolve the shipped i18next advisory with a reviewed major upgrade from 23 to
  26.3.4+ (or later patched compatible release); update lockfile and tests.
- Audit all dependency trees, including dev/test dependencies and GitHub Actions;
  triage high/critical advisories rather than force-updating blindly.
- Finish security review of all dynamic HTML interpolation and the WebView bridge.
- Make the entire standalone build side-effect-free by default. The `release/`
  output remains an explicit CI destination; verify repeat builds do not alter
  tracked artifacts locally.
- Keep the working tree clean of generated APKs, `dist`, coverage, caches, and
  test artifacts.

## Owner-only blockers - do not fake or automate without authorization

- Rotate the exposed V1 signing identity through Play App Signing and follow the
  correct upload-key reset/lineage process.
- Generate the V2 upload key offline and configure repository `DG_UPLOAD_*`
  secrets. Never add keys/passwords to Git or this handoff.
- Confirm target API requirements and Play Console listing/account status.
- Install both apps side by side and run the physical-device parity/hotspot
  session; record evidence with `scripts/record-parity-run.mjs`.
- Make the final V1 retirement decision only after 21/21 parity or explicitly
  approved exemptions.
- Publish any release only after owner approval and certificate/hash verification.

## Required checks per batch

```bash
bash scripts/verify-suites.sh
cd apps/client
npm ci
npm test
npm run test:coverage
npm run build
npm run check:shell
npm run check:pwa
node scripts/check-budget.mjs
cd ../..
node scripts/check-parity.mjs
bash scripts/test-parity-gate.sh
bash scripts/check-secrets.sh
```

For native changes, also run `./build-apk.sh` and inspect the package, target SDK,
APK alignment, and signatures. Physical-device requirements remain separate from
CI results.
