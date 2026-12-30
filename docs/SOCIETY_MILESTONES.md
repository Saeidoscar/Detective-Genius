# Detective Genius · Society milestones

Base revision `3616c02a0219da21b32ab64f3e517a8f8af2d763`. The client and Kotlin server are a matched pair. Use the same revision on every device.

## S1 · Detective’s Desk — implemented

- [x] First-person office, expanded view, multilingual evidence archive and private case notes.
- [x] Separate public chat, direct letters and consent-based voice during investigation.
- [x] Explore office without a host. Existing game rules and official guesses stay in the terminal.

## S2 · Portraits and four mysteries — implemented

- [x] Profile → Change portrait → choose one of sixteen Society portraits → Wear this. Legacy avatar IDs remain supported.
- [x] Separate pins for the author of the answers to my questions, the author of the questions I answered, the author of the questions in my package and the author of the answers in my package.
- [x] Red ! marks a suspect, green × rules someone out, yellow ? means uncertain and blue ◆ marks a lead. Tap the same color to clear the pin. Changing color replaces the mark. Confirmed deductions come only from the host.
- [x] Keep earlier writer and answerer pins per dossier, scoped to this case and seat in session storage.

## S3 · Seated lobby — implemented for a single server

- [x] Layer the 16 seated actors over the room with numbered places, shifting perspective, room light and selectable nameplates. The Study, Library and Grand Assembly expand through 20 seats online. One-phone play keeps its existing four to eight seats.
- [x] The server assigns vacant places and rejects collisions. A player can move to a free chair before the match. The Common Room reuses the last seating plan held by the client.
- [x] Tap a person for a direct message or a voice invitation. Signaling and messages are restricted to current members in a waiting room. Leaving the lobby ends its calls. The Common Room offers separate in-game channels.
- [x] Test with the production web build, PostgreSQL, four simultaneous browser clients and synthetic microphones. Exercise 10 and 20 seated members on a narrow portrait screen.

## S4 · Release qualification — open

- [x] Recover both original Society commits and checkpoint tags; reconcile with GitHub main (`111857c`) without conflicts or lost upstream changes.
- [x] Regenerate the parity matrix from the current locale corpora; preserve all device-evidence requirements and coverage thresholds.
- [x] Recover client branch coverage without lowering its floor: 352/352 tests, 84.67% branches (84% required); strict typecheck, production build, launch/deferred/engine size budgets, shell and PWA invariants passed.

- [x] Local Java 21 / Gradle 8.14 backend suite and install distribution: 231/231 tests against isolated PostgreSQL 17; production startup with missing database configuration rejected. Legacy and Kotlin regression suites, M8 rehearsal, four-client transport, Chromium layout and live lobby checks, and existing security gates passed.
- [ ] Publish the branch, review CI, merge on GitHub and mirror these checkpoints into repository milestones.
- [ ] Run the packaged Windows launchers and Docker Compose on a private Wi-Fi network. Verify install and upgrade on Android 8+ devices, call acceptance, microphone denial, interruptions and headset routing.
- [ ] Exercise reconnects and simultaneous claims on physical devices. Current seats and messages are ephemeral. The waiting room keeps up to 100 letters for up to ten minutes, with a shorter lifetime for call signals. A server restart clears them.
- [ ] Before internet deployment, provide HTTPS and secure sockets, TURN, reliable messaging and shared seat state for multiple servers. Review rate limits for shared networks.
- [ ] Confirm the standard Gradle build and backend suite in GitHub CI before release. Verify the signed release artifact separately from test builds.

## S5 · Personal portraits — deferred by design

- [ ] Decide upload limits and file validation. Offer cropping, remove metadata and support deletion.
- [ ] Evaluate optional photo-to-character conversion with explicit consent and a retention policy.

## Release and security boundary

The original test artifacts remain private-network debug builds, not a release of the reconciled
source. Publish the exact recovered branch through a PR, verify required CI including PostgreSQL and
browser integration, and merge using a merge commit (not squash/rebase) to preserve history. Keep S4
open until every qualification item is met. S5 is deferred, not approved for implementation. Do not
publish production signing material, an APK not built from the intended revision, or a stale checksum.
SEC-01 is a separate open signing-identity remediation; the V1 files remain frozen.

## Reproduction

Run the client build and tests in `apps/client` with `npm run build`, `npm test`, `node scripts/check-budget.mjs`, `npm run check:pwa` and `npm run check:shell`. Run the backend and browser integration commands in the PC workflow against an isolated test database. The cross-client check in `scripts/test-pc-client.mjs` requires Node 24. The browser check accepts the Chrome executable path in `DG_CHROME`.
