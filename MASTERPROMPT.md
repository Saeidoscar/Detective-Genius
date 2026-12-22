# MASTERPROMPT - Make Detective Genius Product-Ready

## Mission

Work from the repository root and make Detective Genius ready for a real Android 16/Play Store launch without overstating implementation or using owner-only credentials. Preserve V1 until the V2 parity gate is genuinely green. Complete engineering and security work, leave owner-only actions explicit, and finish with a verified handoff.

## Non-negotiable product state

- V1 (`com.detectivegenius`) is the shipped app. V2 (`com.detectivegenius.online`) is not a replacement until all 21 parity rows are recorded on a real device.
- Do not delete V1 `app/`, `app/src/main/assets/www/index.html`, or `design-system/`.
- Do not place game rules in the React client. The React client renders host/game-state data only.
- The host is authoritative. Guests receive projected state, never private Joker or package data.
- Keep Persian-first behavior and English/Persian UI integrity.
- Never commit keystores, passwords, tokens, signing secrets, or private keys.

## Start by reading

Read these in order:

1. `AGENTS.md`
2. `PROJECT_REVIEW_2026-12-22.md`
3. `docs/KNOWN_ISSUES.md`
4. `docs/OWNER_ACTIONS.md`
5. `docs/qa/PARITY_MATRIX.md`
6. `docs/qa/PARITY_RUNBOOK.md`
7. `docs/migration/V2_IMPLEMENTATION_PLAN.md`
8. `docs/architecture/API_CONTRACTS.md`
9. `docs/gameplay/CANONICAL_RULES.md`

Before editing, confirm the current Git status and the repository instructions. Do not revert unrelated changes.

## Phase 1 - close security and protocol defects

Implement only repository-fixable security work:

1. Add authenticated player sessions or a signed LAN token that is bound to join/reconnect. Reject mismatched, missing, and replayed identities.
2. Keep guest state fail-closed until a server-side public projection exists.
3. Remove the Joker and all private package fields from every guest projection.
4. Reject unauthenticated `/api/action`, `/api/sync`, chat, guess, and state-update requests.
5. Preserve private chat isolation at the host.
6. Escaping must be used for every server-fed string inserted into HTML. Prefer `textContent` for dynamic text.
7. Accept only numeric private IPv4 literals in the native bridge/discovery path. Derive host IP from the UDP sender address, never trust an advertised hostname/IP.
8. Bound payloads, queues, caches, threads, JSON depth, and upload sizes.
9. Replace global `Access-Control-Allow-Origin: *` with the narrow origin policy justified by the LAN design.
10. Do not expose privileged native bridge methods to untrusted WebView content.

Tests required:

- Unknown and missing IDs reject with 409 and are not queued.
- Private state cannot appear in join, poll, action, or room-state responses.
- A private sync cannot restore leaked state after projection publication.
- Chat text, sender, time, nickname, and room name containing quotes, `<script>`, Unicode, or HTML cannot execute.
- Discovery ignores spoofed `hostIp` values and uses the sender address.
- Numeric validation rejects hostnames and malformed IPv4 values.
- Payload and action flooding remain bounded.

## Phase 2 - complete B1 host/renderability

Add the smallest real V2 host authority needed to render a match:

- Start/stop room.
- Password and room PIN validation.
- Player join/rejoin and session identity.
- Authoritative phases: lobby, question, answer, distribution, investigation, answering, elimination, finished.
- Authoritative timer and elimination fields.
- Per-player mistake, solved-mystery, package, and handoff state.
- Per-player state projections.
- Conditional polling with ETag/304 and bounded retry.
- Host reassignment on reconnect and stale-session handling.

The table must consume host fields for countdown and elimination. It must contain no duplicated rule formulas.

Add tests for every host packet and state transition. Run real HTTP against an ephemeral server, not only mocks.

## Phase 3 - complete the game loop

Implement the missing parity surfaces and flows in this order:

1. Onboarding and home.
2. Room creation and joining.
3. Lobby roster, room code, start-match authority.
4. Question authoring.
5. Answering.
6. Pass-the-phone handoff with privacy gates.
7. Distribution and sealed package reveal.
8. Mystery board, guesses, countdown, mistakes, elimination.
9. Evidence package viewer.
10. Private chat.
11. Secret Joker accusation and penalty rules.
12. Elimination/will flow.
13. Victory/reveal.
14. Settings and persisted preferences.
15. Process-kill/reconnect/resume.

Each flow needs unit tests, HTTP integration tests, and a parity-runbook row. Do not mark a row green without the recorded real-device evidence.

## Phase 4 - engine integration

- Integrate the Kotlin/Wasm engine with V2 instead of copying rules into TypeScript or JavaScript.
- Measure and enforce the production bundle budget. The Wasm module and any extra assets must be included in the budget.
- Implement pass-the-phone using the engine from a browser-native module.
- Rehearse null/unsupported-Wasm/loading/decoding failures.
- Keep one canonical rules implementation after legacy retirement.

## Phase 5 - platform and accessibility

- Target Android 36 for V2.
- Upgrade the Capacitor/AGP/compile/target template compatibility.
- Test API 26 through current Android, edge-to-edge behavior, predictive back, resizability, and 200% text scaling.
- Add adaptive and monochrome launcher icons.
- Replace deprecated back handling.
- Verify the WebView bridge, cleartext policy, and LAN sockets on Android 15/16.
- Run TalkBack/VoiceOver, focus order, contrast, RTL, and screen-reader checks on devices.

Do not claim API 36 or Play readiness until `badging` and `dumpsys package` confirm targetSdk 36 on a built APK.

## Phase 6 - dependencies and release

- Upgrade i18next to 26.3.4+ and update tests for the breaking API.
- Run shipped and dev dependency audits. Triage critical/high findings; do not `npm audit fix --force` blindly.
- Move build outputs out of tracked `release/` for ordinary builds.
- Release artifacts should be produced only in CI from a tag.
- Keep signing material outside Git.
- Verify package ID, version, cert SHA-256, APK SHA-256, alignment, and signatures.
- Produce a new version; do not overwrite or relabel 1.0.1.

## Required validation after every implementation batch

Run:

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
node scripts/check-parity.mjs
bash scripts/test-parity-gate.sh
```

For native Android work:

```bash
./build-apk.sh
```

Inspect alignment and signatures. For a release build:

```bash
aapt dump badging <apk> | grep -E "package:|targetSdkVersion"
apksigner verify --verbose --print-certs <apk>
```

Do not commit generated APK binaries unless an approved release process intentionally updates them.

## Owner-only items

Do not attempt to complete these without the owner:

- Play Console App Signing enrolment.
- Resetting or rotating the leaked V1 app-signing lineage.
- Generating the V2 upload key.
- Setting `DG_UPLOAD_*` Actions secrets.
- Publishing a store listing or production release.
- Phone, hotspot, USB/ADB, and Play device verification.
- Final M8/V1 retirement decision.
- iOS scope and other paid third-party decisions.

For owner tasks, update exact commands and evidence in `docs/OWNER_ACTIONS.md`; do not invent credentials or status.

## Completion criteria

Stop and report complete only when:

1. The working tree is intentional and documented.
2. All checkout-fixable security findings are fixed and tested.
3. The full regression suite is green.
4. React tests, coverage, build, shell checks, PWA checks, and parity gate pass.
5. V1 APK builds and signs successfully.
6. TargetSdk 36 is verified on the V2 APK.
7. Two phones can install V1 and V2 side by side and complete a real hotspot match.
8. All 21 parity rows have device evidence or an owner-approved exemption.
9. Signing/release paths are owner-configured or explicitly blocked.
10. `PROJECT_REVIEW_2026-12-22.md` and `docs/KNOWN_ISSUES.md` reflect the measured state.
