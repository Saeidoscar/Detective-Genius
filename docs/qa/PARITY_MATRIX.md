# M8 — V1/V2 parity matrix

> **Generated file.** Written by `node scripts/check-parity.mjs --write` from
> [`parity-checklist.json`](parity-checklist.json) and [`parity-runs.jsonl`](parity-runs.jsonl).
> Editing this markdown by hand is a no-op: CI regenerates it and fails if it differs.

## The gate

| | Count |
|---|---|
| Parity rows (V1 flows V2 must reproduce) | **21** |
| Of those, recorded as parity on a real device | **0** |
| V2-only rows (no V1 equivalent) | 1 |
| Of those, verified | 1 |
| Integrity errors | 0 |

**Gate: OPEN.** 21 of 21 parity rows have no recorded device run. The V1 tree is **not** retired while this is open — see `scripts/phase-m8-retire-v1.sh`.

How a row turns green: follow [`PARITY_RUNBOOK.md`](PARITY_RUNBOOK.md), record the run with
`scripts/record-parity-run.mjs`, then regenerate this file.

Status key: ✅ parity (device run recorded) · 🟦 verified in CI (an executed check, not a device) ·
🟨 partial (something real exists, not the whole flow) · ⬜ missing · ➖ exempt (declared out of scope).

## Rows

| # | Flow | V1 evidence | V2 evidence | Status | Register |
|---|---|---|---|---|---|
| 1. `ONB-1` | First-run onboarding before the home hub | `screen-onboarding`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-3 |
| 2. `HOME-1` | Home hub: host a room, join by host IP, language switch | `screen-home`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `home`<br>[`HomeScreen.tsx`](../../apps/client/src/ui/screens/HomeScreen.tsx)<br>[`screens.test.tsx`](../../apps/client/src/test/screens.test.tsx) <sub>CI: React client</sub><br>[`lanJoin.ts`](../../apps/client/src/state/lanJoin.ts) | 🟨 partial | CLI-3 |
| 3. `LANG-1` | Language switch, RTL layout, and 100% single-language rendering | `screen-settings`<br>[`index.html`](../../app/src/main/assets/www/index.html) | [`language.test.tsx`](../../apps/client/src/test/language.test.tsx) <sub>CI: React client</sub><br>[`index.ts`](../../apps/client/src/i18n/index.ts)<br>[`LanguageSwitch.tsx`](../../apps/client/src/ui/components/LanguageSwitch.tsx) | 🟦 verified in CI | I18N-2 |
| 4. `ROOM-1` | Host a room: create, optional password, scenario picker | `screen-lobby`<br>`#createRoomModal`<br>`#roomPasswordModal`<br>`#scenarioPickerModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `lobby`<br>[`LobbyScreen.tsx`](../../apps/client/src/ui/screens/LobbyScreen.tsx)<br>[`screens.test.tsx`](../../apps/client/src/test/screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-4 |
| 5. `ROOM-2` | Join a room by typing the host device's address | `screen-join-room`<br>`#networkFaqModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | [`HomeScreen.tsx`](../../apps/client/src/ui/screens/HomeScreen.tsx)<br>[`lan-join.test.ts`](../../apps/client/src/test/lan-join.test.ts) <sub>CI: React client</sub><br>[`http-transport.test.ts`](../../apps/client/src/test/http-transport.test.ts) <sub>CI: React client</sub><br>[`HttpPollTransport.ts`](../../apps/client/src/transport/HttpPollTransport.ts) | 🟨 partial | V-2 |
| 6. `LOBBY-1` | Lobby roster, room code, start the match | `screen-lobby`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `lobby`<br>[`LobbyScreen.tsx`](../../apps/client/src/ui/screens/LobbyScreen.tsx)<br>[`screens.test.tsx`](../../apps/client/src/test/screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 7. `Q-1` | Question authoring before distribution | `screen-question-creation`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-3 |
| 8. `Q-2` | Answering the authored questions | `screen-answering`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-3 |
| 9. `HANDOFF-1` | Pass-the-phone handoff gate between players | `#localHandoffModal`<br>`openHandoffModal()`<br>`confirmHandoff()`<br>`requestPlayerSwitch()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-6 |
| 10. `DIST-1` | Distribution: sealed envelope, private package, one-time Joker reveal | `screen-distribution`<br>`#goldEnvelopeModal`<br>`#jokerRoleModal`<br>[`index.html`](../../app/src/main/assets/www/index.html)<br>[`envelope.js`](../../app/src/main/assets/www/dg/envelope.js) | — | ⬜ missing | CLI-3 |
| 11. `BOARD-1` | Mystery board: four mysteries, guesses, mistakes, collective penalty | `screen-mystery-board`<br>`#deductionModal`<br>`#collectivePenaltyModal`<br>`#roundTransitionModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `table`<br>[`TableScreen.tsx`](../../apps/client/src/ui/screens/TableScreen.tsx)<br>[`screens.test.tsx`](../../apps/client/src/test/screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | ENG-3 |
| 12. `PKG-1` | Evidence package viewer | `screen-package-viewer`<br>`#revealedEvidenceModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-3 |
| 13. `CHAT-1` | Private, per-player chat during the match | `screen-chat`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-3 |
| 14. `ACC-1` | Secret accusation of the hidden Joker | `#jokerAccusationModal`<br>`#jokerWarningModal`<br>`#jokerDatabaseModal`<br>`openJokerAccusationModal()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | HOST-01 |
| 15. `WILL-1` | Final will on elimination: accusation, revelation, last question | `#willCreationModal`<br>`#publishedWillsModal`<br>`submitPlayerWill()`<br>`skipPlayerWill()`<br>`switchWillTab()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-3 |
| 16. `ELIM-1` | Elimination, mistake thresholds, Joker victory at the cumulative limit | `screen-elimination`<br>[`index.html`](../../app/src/main/assets/www/index.html) | [`commonMain`](../../packages/engine-core/src/commonMain) | 🟨 partial | ENG-3 |
| 17. `WIN-1` | Victory screen and Joker reveal | `screen-victory`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-3 |
| 18. `SET-1` | Settings: sound and haptic switches, remembered across launches | `screen-settings`<br>[`index.html`](../../app/src/main/assets/www/index.html)<br>[`SETTINGS_SWITCHES.md`](../SETTINGS_SWITCHES.md) | — | ⬜ missing | CLI-3 |
| 19. `RESUME-1` | Resume an in-progress case after the app is killed | `#loadSavedModal`<br>`resumeActiveCase()`<br>`saveActiveCaseState()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-2 |
| 20. `INSTALL-1` | V2 installs beside V1 and never overwrites it | [`build.gradle.kts`](../../app/build.gradle.kts)<br>[`build-apk.sh`](../../build-apk.sh) | [`check-shell.mjs`](../../apps/client/scripts/check-shell.mjs) <sub>CI: Android shell (Capacitor)</sub><br>[`build.gradle`](../../apps/client/android/app/build.gradle) | 🟦 verified in CI | V-2 |
| 21. `HOST-1` | Host authority: one state, projected per player, no Joker leak | `syncRoomStateToNetwork()`<br>`handleIncomingActionOnHost()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | HOST-01 |
| 22. `PWA-1` | Web build is installable and opens with no network | — | [`e2e.mjs`](../../tests/pwa/e2e.mjs) <sub>CI: PWA behaviour (real Chromium)</sub><br>[`check-pwa.mjs`](../../apps/client/scripts/check-pwa.mjs) <sub>CI: React client</sub><br>[`sw.js`](../../apps/client/public/sw.js) | 🟦 verified in CI | V-4 |

## Notes

- **ONB-1** — V2 launches straight into Home. No onboarding copy, no first-run explanation of the Joker.
- **HOME-1** — The three V2 affordances exist and are tested in jsdom. V1 also embeds campaign/store/profile entry points; those are prototype surfaces (see exemptions) but their buttons are still part of the V1 home screen.
- **LANG-1** — Purity is asserted in both directions on every screen V2 actually has, and the two corpora have identical key sets (543/543). It cannot be full parity while most of V1's screens do not exist in V2 — purity of absent text is not a claim worth making.
- **ROOM-1** — 'Create room' navigates to a lobby that no server backs: no room is created, no port is opened, no password prompt. V2 currently has no host server at all.
- **ROOM-2** — Native shell only (ADR-0009) and asserted against a fake HTTP server in jsdom. It has never talked to a real V1 or V2 host on a real network — that is the M5 device gate.
- **LOBBY-1** — Roster and room code render from a host snapshot. There is no start control, no host-only affordance and nothing to start.
- **Q-1** — Player-authored questions are a shipped mechanic of V1 and a hard requirement of the brief. Not started in V2.
- **HANDOFF-1** — D-4 (answered) keeps pass-the-phone as a shipped mode. V2 has no handoff gate, so the mode cannot exist — and the gate is what stops the next player seeing the previous player's package.
- **DIST-1** — Also blocked by HOST-01: V2's host state has no per-player projection, so building this screen on today's state would show every player the Joker.
- **BOARD-1** — The table is a read-only phase/roster view. It deliberately contains no board logic; the host snapshot does not yet carry elimination or per-player mistake state (ENG-3).
- **ACC-1** — The scoreboard for this mechanic depends on per-player projection of the Joker's identity, which HOST-01 says does not exist server-side.
- **ELIM-1** — The canonical rules live in engine-core and are covered by the engine suite (V1's frozen copy still exists until the legacy move). No V2 surface renders them, and the host snapshot carries no elimination field.
- **SET-1** — V2 has no settings screen and no audio/haptics layer, so there is nothing to switch yet.
- **RESUME-1** — V2 has no persistence of any kind: a reload loses the session, the room and the match.
- **INSTALL-1** — Static proof only: the package id, namespace and Capacitor appId are com.detectivegenius.online and CI rejects com.detectivegenius. Nobody has yet installed both APKs on one handset.
- **HOST-1** — V2 has no host server. The M4 browser-host prototype was a NO-GO (ADR-0009). V1's own host leaks the Joker to every caller, so V1 is not a parity target here — it is a defect to not reproduce.
- **PWA-1** — V1 never had this. The shell opens offline; offline *play* does not exist (CLI-6), and the web build has no multiplayer at all (V-4).

## Exempt surfaces

A mechanic is exempt only when its scope decision is already written down. This is how "no silent
mechanic drops" is kept honest: the exemption is visible, dated by its issue, and costs an argument.

| V1 surface | Why it is exempt | Tracked by |
|---|---|---|
| `screen-store` | The Clue Coin store is a prototype surface with no implemented economy, payments or ledger. It is declared out of scope in the V2 plan §4 and tracked as #33. | #33 |
| `screen-profile` | The profile page renders cosmetic counters from local state only; no profile service exists. Campaign/profile scope is declared out of scope in the V2 plan §4 and tracked as #31. | #31 |

## V1 screen inventory

Derived from `app/src/main/assets/www/index.html` (sha256 `2c047ad1639d…`). Every screen is either claimed above or exempt.

| V1 screen | Covered by |
|---|---|
| `screen-answering` | Q-2 |
| `screen-chat` | CHAT-1 |
| `screen-distribution` | DIST-1 |
| `screen-elimination` | ELIM-1 |
| `screen-home` | HOME-1 |
| `screen-join-room` | ROOM-2 |
| `screen-lobby` | ROOM-1, LOBBY-1 |
| `screen-mystery-board` | BOARD-1 |
| `screen-onboarding` | ONB-1 |
| `screen-package-viewer` | PKG-1 |
| `screen-profile` | exempt (#31) |
| `screen-question-creation` | Q-1 |
| `screen-settings` | LANG-1, SET-1 |
| `screen-store` | exempt (#33) |
| `screen-victory` | WIN-1 |

## Device runs

No device run has been recorded. This is the honest state of M8: the checklist is written and
graded, but nothing in it has been played on a phone.

To record one run:

```bash
node scripts/record-parity-run.mjs \
  --row HOME-1 --result pass \
  --device "Pixel 8 / Android 14" --build "v2.0.0+<sha>" \
  --evidence docs/qa/parity-evidence/HOME-1.png
node scripts/check-parity.mjs --write
```

## What this file does not prove

- It does not play the game. A green row means someone recorded a run; the recording is only as good
  as the runbook they followed (`PARITY_RUNBOOK.md`).
- "verified-ci" means an executed automated check covers part of the flow, not all of it. jsdom is
  not a phone and a fake HTTP server is not a hotspot.
- It says nothing about iOS: no iOS target has been built (#56).
- It says nothing about V1 still building. That is `./build-apk.sh`, run in CI.

## Invariants checked here

- V1 frozen: `app/src/main/assets/www/index.html` matches its recorded sha256.
- No silently dropped mechanic: every V1 screen is claimed or exempt.
- No phantom screen: every V2 screen in `App.tsx` has a component and a row.
- No phantom evidence: every cited path and CI job exists.
- No unsupported claim: "parity" requires a recorded device run; "verified-ci" requires a CI job.
- Both corpora identical: 554 keys in en, 554 in fa.
- Rules implementations: 2 (packages/engine-core (canonical); app/src/main/assets/www/index.html (V1, frozen)).
  The V1 copy is counted debt: it disappears with the legacy move, and this number must become 1.

