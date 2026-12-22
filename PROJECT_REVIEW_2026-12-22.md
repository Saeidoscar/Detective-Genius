# Project Review - 2026-12-22

## Executive result

The repository is structurally strong for a local, offline social-deduction game, but it is not launch-ready as a replacement for V1 or as a Play Store product. The canonical engine and network suites pass, the V1 APK builds and signs, the PWA shell passes real-Chromium checks, and the React client is green at 84 tests with coverage thresholds.

The remaining product blockers are owner/device actions and the incomplete V2 game implementation:

- 0 of 21 V2/V1 parity rows have a recorded real-device run.
- V2 implements only Home, Lobby, and a read-only Table view.
- V1 is still the shipped product; V2 is not a replacement.
- API 36 targeting is not complete.
- The committed V1 signing identity must be rotated through Play App Signing.
- A release upload key and Play Console release pipeline are owner-owned.
- V1 and V2 need a real phone/hotspot verification pass.

## Direct fixes completed

1. Added a Node 22-compatible Vitest launcher for `npm test` and coverage.
2. Made `apkutils` optional in `build-apk.sh`; the APK build now exits successfully when that diagnostic utility is unavailable.
3. Guest HTTP state now fails closed until a host publishes `/api/sync/public`.
4. Unknown or unauthenticated `/api/action` requests are rejected and never queued.
5. Room discovery now replaces any advertised `hostIp` with the beacon sender's IP.
6. Native HTTP and HTTP bridge destinations are validated as numeric IPv4 literals in private ranges.
7. Chat timestamps are inserted with `textContent`; they are no longer interpolated through `innerHTML`.
8. HTTP/public-projection tests now cover private-state suppression and conditional polling.

## Security findings and residual risks

| Severity | Area | Status |
|---|---|---|
| High | Committed V1 release signing material | Remains exposed in repository history; owner must rotate through Play App Signing. Do not reuse the credentials. |
| High | Private match data / Joker projection | Guest endpoints fail closed and do not return private state. V1 does not publish per-player projections, so LAN guest play is currently unusable; per-player packages and private chat still require implementation. |
| High | Cleartext LAN session transport | Tokens now use an Authorization header rather than URLs or action bodies, but LAN requests remain plain HTTP. A LAN observer can still capture/replay credentials; authenticated TLS or pairing remains a launch blocker. |
| High | Development dependency advisories | Full client-tree audit reports 5 critical, 5 high and 8 moderate findings; the shipped dependency tree has one moderate `i18next <26.3.4` advisory. Triage and update under tests; do not force-upgrade blindly. |
| Medium | LAN request/resource exhaustion | Payloads and seats are capped, but broader request rate, connection/thread, queue and session-expiry bounds remain incomplete. |
| Fixed in code; device verification open | Unauthenticated player actions and ID impersonation | Random server-issued tokens bind IDs; missing/mismatched tokens reject polls/actions and rejected actions are not queued. |
| Fixed in code; device verification open | Discovery destination spoofing / DNS SSRF | Discovery uses the UDP sender address; native destinations require numeric private IPv4 literals. |
| Fixed in code; device verification open | Wildcard CORS and chat timestamp HTML injection | CORS is origin-allowlisted and timestamps are inserted with `textContent`; test coverage is present, but Android device validation is outstanding. |

## Verification

Last recorded passing results (re-run after the final edits before treating as current):

- Engine suite: 23 groups plus 500 deterministic matches.
- Network suite: 10 groups.
- HTTP server suite: real HTTP tests for session issuance/rejoin, rejected identities, fail-closed guest state, payload limits, CORS and conditional polling.
- Local-multiplayer jsdom suites: 47 checks.
- React client: 84 tests.
- React coverage: statements 92.82%, branches 86.28%, functions 82.71%, lines 92.82%.
- React production build.
- Capacitor shell invariants: 9/9.
- PWA invariants: 7/7.
- Real-Chromium PWA behaviours: 7/7.
- V1 standalone APK build, alignment, v2/v3 signing: success.
- Secret scan: passed with 5 known, unexpired waived findings for committed signing material/passwords; owner rotation remains required.
- `npm audit`: full dependency tree has 5 critical, 5 high and 8 moderate advisories; production dependencies have one moderate i18next advisory.

Not passing in this environment:

- Real Android device installation and side-by-side package verification.
- Hotspot/LAN gameplay with two or more physical phones.
- API 36/Android 15-16 behaviour verification.
- Play signing and Play Console publication.
- 21-row parity playback.
- Battery/polling measurements on physical devices.

## Launch blockers

### Owner-only

1. Enrol V1 in Play App Signing and reset/rotate the leaked upload identity.
2. Generate a new V2 upload key and set the five repository secrets.
3. Target API 36 and verify Android 15/16 behaviour on a real device.
4. Execute the 21-row parity runbook and record evidence.
5. Decide whether to retain V1 as a separate app or retire it only after parity is green.

The current V1 LAN guest flow is not usable until a safe per-player projection is
published. Fail-closed behavior intentionally prevents restoring the previous
private-state disclosure as a workaround.

### Engineering

1. Implement a real V2 host, protected per-player projection, timers, elimination, and phase contract.
2. Complete the remaining V2 game loop: onboarding, question authoring, answering, handoff, distribution, board, evidence, chat, accusation, will, elimination, victory, settings, and resume.
3. Integrate the Kotlin/Wasm engine into pass-the-phone mode.
4. Upgrade i18next from 23 to 26.3.4+ and address the major API changes under tests.
5. Complete visual, RTL, TalkBack/VoiceOver, contrast, and 200% text-scale passes on devices.
