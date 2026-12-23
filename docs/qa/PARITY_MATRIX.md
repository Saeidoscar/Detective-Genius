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
| 1. `ONB-1` | First-run onboarding before the home hub | `screen-onboarding`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `onboarding`<br>[`OnboardingScreen.tsx`](../../apps/client/src/ui/screens/OnboardingScreen.tsx)<br>[`onboarding.ts`](../../apps/client/src/state/onboarding.ts)<br>[`onboarding.test.tsx`](../../apps/client/src/test/onboarding.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 2. `HOME-1` | Home hub: host a room, join by host IP, language switch | `screen-home`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `home`<br>[`HomeScreen.tsx`](../../apps/client/src/ui/screens/HomeScreen.tsx)<br>[`screens.test.tsx`](../../apps/client/src/test/screens.test.tsx) <sub>CI: React client</sub><br>[`lanJoin.ts`](../../apps/client/src/state/lanJoin.ts) | 🟨 partial | CLI-3 |
| 3. `LANG-1` | Language switch, RTL layout, and 100% single-language rendering | `screen-settings`<br>[`index.html`](../../app/src/main/assets/www/index.html) | [`language.test.tsx`](../../apps/client/src/test/language.test.tsx) <sub>CI: React client</sub><br>[`index.ts`](../../apps/client/src/i18n/index.ts)<br>[`LanguageSwitch.tsx`](../../apps/client/src/ui/components/LanguageSwitch.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟦 verified in CI | I18N-2 |
| 4. `ROOM-1` | Host a room: create, optional password, scenario picker | `screen-lobby`<br>`#createRoomModal`<br>`#roomPasswordModal`<br>`#scenarioPickerModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `lobby`<br>[`HomeScreen.tsx`](../../apps/client/src/ui/screens/HomeScreen.tsx)<br>[`hostApi.ts`](../../apps/client/src/transport/hostApi.ts)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-4 |
| 5. `ROOM-2` | Join a room by typing the host device's address | `screen-join-room`<br>`#networkFaqModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | [`HomeScreen.tsx`](../../apps/client/src/ui/screens/HomeScreen.tsx)<br>[`lan-join.test.ts`](../../apps/client/src/test/lan-join.test.ts) <sub>CI: React client</sub><br>[`http-transport.test.ts`](../../apps/client/src/test/http-transport.test.ts) <sub>CI: React client</sub><br>[`HttpPollTransport.ts`](../../apps/client/src/transport/HttpPollTransport.ts) | 🟨 partial | V-2 |
| 6. `LOBBY-1` | Lobby roster, room code, start the match | `screen-lobby`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `lobby`<br>[`LobbyScreen.tsx`](../../apps/client/src/ui/screens/LobbyScreen.tsx)<br>[`hostApi.ts`](../../apps/client/src/transport/hostApi.ts)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 7. `Q-1` | Question authoring before distribution | `screen-question-creation`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `questions`<br>[`QuestionsScreen.tsx`](../../apps/client/src/ui/screens/QuestionsScreen.tsx)<br>[`hostApi.ts`](../../apps/client/src/transport/hostApi.ts)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 8. `Q-2` | Answering the authored questions | `screen-answering`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `answering`<br>[`AnsweringScreen.tsx`](../../apps/client/src/ui/screens/AnsweringScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 9. `HANDOFF-1` | Pass-the-phone handoff gate between players | `#localHandoffModal`<br>`openHandoffModal()`<br>`confirmHandoff()`<br>`requestPlayerSwitch()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `answering`<br>[`hostApi.ts`](../../apps/client/src/transport/hostApi.ts)<br>[`HostHttpGateway.kt`](../../networking/src/main/kotlin/com/detectivegenius/networking/server/HostHttpGateway.kt)<br>[`host-api.test.ts`](../../apps/client/src/test/host-api.test.ts) <sub>CI: React client</sub> | 🟨 partial | CLI-6 |
| 10. `DIST-1` | Distribution: sealed envelope, private package, one-time Joker reveal | `screen-distribution`<br>`#goldEnvelopeModal`<br>`#jokerRoleModal`<br>[`index.html`](../../app/src/main/assets/www/index.html)<br>[`envelope.js`](../../app/src/main/assets/www/dg/envelope.js) | `investigation`<br>[`DetectiveGameEngine.kt`](../../packages/engine-core/src/commonMain/kotlin/com/detectivegenius/gameengine/state/DetectiveGameEngine.kt)<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx) | 🟨 partial | CLI-3 |
| 11. `BOARD-1` | Mystery board: four mysteries, guesses, mistakes, collective penalty | `screen-mystery-board`<br>`#deductionModal`<br>`#collectivePenaltyModal`<br>`#roundTransitionModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>`table`<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub><br>[`TableScreen.tsx`](../../apps/client/src/ui/screens/TableScreen.tsx) | 🟨 partial | ENG-3 |
| 12. `PKG-1` | Evidence package viewer | `screen-package-viewer`<br>`#revealedEvidenceModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 13. `CHAT-1` | Private, per-player chat during the match | `screen-chat`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>`finished`<br>[`ChatPanel.tsx`](../../apps/client/src/ui/components/ChatPanel.tsx)<br>[`hostApi.ts`](../../apps/client/src/transport/hostApi.ts)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 14. `ACC-1` | Secret accusation of the hidden Joker | `#jokerAccusationModal`<br>`#jokerWarningModal`<br>`#jokerDatabaseModal`<br>`openJokerAccusationModal()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | HOST-01 |
| 15. `WILL-1` | Final will on elimination: accusation, revelation, last question | `#willCreationModal`<br>`#publishedWillsModal`<br>`submitPlayerWill()`<br>`skipPlayerWill()`<br>`switchWillTab()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 16. `ELIM-1` | Elimination, mistake thresholds, Joker victory at the cumulative limit | `screen-elimination`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | ENG-3 |
| 17. `WIN-1` | Victory screen and Joker reveal | `screen-victory`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `finished`<br>[`FinishedScreen.tsx`](../../apps/client/src/ui/screens/FinishedScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 18. `SET-1` | Settings: sound and haptic switches, remembered across launches | `screen-settings`<br>[`index.html`](../../app/src/main/assets/www/index.html)<br>[`SETTINGS_SWITCHES.md`](../SETTINGS_SWITCHES.md) | — | ⬜ missing | CLI-3 |
| 19. `RESUME-1` | Resume an in-progress case after the app is killed | `#loadSavedModal`<br>`resumeActiveCase()`<br>`saveActiveCaseState()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-2 |
| 20. `INSTALL-1` | V2 installs beside V1 and never overwrites it | [`build.gradle.kts`](../../app/build.gradle.kts)<br>[`build-apk.sh`](../../build-apk.sh) | [`check-shell.mjs`](../../apps/client/scripts/check-shell.mjs) <sub>CI: Android shell (Capacitor)</sub><br>[`build.gradle`](../../apps/client/android/app/build.gradle) | 🟦 verified in CI | V-2 |
| 21. `HOST-1` | Host authority: one state, projected per player, no Joker leak | `syncRoomStateToNetwork()`<br>`handleIncomingActionOnHost()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `lobby`<br>`investigation`<br>`finished`<br>[`HostMain.kt`](../../networking/src/main/kotlin/com/detectivegenius/networking/server/HostMain.kt)<br>[`run-v2-host.sh`](../../scripts/run-v2-host.sh)<br>[`HostHttpGateway.kt`](../../networking/src/main/kotlin/com/detectivegenius/networking/server/HostHttpGateway.kt)<br>[`live-host-integration.test.ts`](../../apps/client/src/test/live-host-integration.test.ts) <sub>CI: React client</sub> | 🟨 partial | HOST-01 |
| 22. `PWA-1` | Web build is installable and opens with no network | — | [`e2e.mjs`](../../tests/pwa/e2e.mjs) <sub>CI: PWA behaviour (real Chromium)</sub><br>[`check-pwa.mjs`](../../apps/client/scripts/check-pwa.mjs) <sub>CI: React client</sub><br>[`sw.js`](../../apps/client/public/sw.js) | 🟦 verified in CI | V-4 |

## Notes

- **ONB-1** — Seven rule cards before the hub, in V1’s order, dismissed once and remembered across launches. Unreadable storage counts as seen, so nobody is trapped on the tour.
- **HOME-1** — The three V2 affordances exist and are tested in jsdom. V1 also embeds campaign/store/profile entry points; those are prototype surfaces (see exemptions) but their buttons are still part of the V1 home screen.
- **LANG-1** — Purity is asserted in both directions on every screen V2 actually has (eight), and the two corpora have identical key sets (611/611). The new gameplay screens are covered by the Persian render test, including RTL direction and Persian digits.
- **ROOM-1** — A guest now joins a real V2 host by address + room pin, over `/api/v2/join`, and holds a per-player session token. Still missing: the device-side host service (#125), so a phone cannot open a room yet; and no device run.
- **ROOM-2** — Native shell only (ADR-0009) and asserted against a fake HTTP server in jsdom. It has never talked to a real V1 or V2 host on a real network — that is the M5 device gate.
- **LOBBY-1** — Roster, room code, host-only start (disabled until every player is ready) and a ready toggle for guests, all host-decided. Not yet reachable on a device without the host service (#125).
- **Q-1** — Question authoring screen sends exactly three texts; the host validates count, length and duplicates. Implemented and tested against the documented wire, not played on a device.
- **Q-2** — Anonymous answering: the host assigns the questions, the client sends a questionId -> answer map and never learns the author until the host reveals it.
- **HANDOFF-1** — Sealed handoff is host-side: packages carry no author or answerer id in any guest projection (host-http suite asserts it). Client shows only the questions it was dealt.
- **DIST-1** — Distribution is a host phase (`DISTRIBUTION`) and deals packages; the client shows what it received. A device run has not exercised the deal yet.
- **BOARD-1** — The case board renders round, host deadline, remaining mistakes, solved/open mysteries, the dealt package and public evidence. Nothing is computed client-side (guarded by src/test/no-rules.test.ts). `table` is the read-only fallback used when the host is V1’s relay.
- **PKG-1** — Personal package: Q/A pairs exactly as dealt, rendered as a list. Revealed packages appear under Evidence once the host publishes them.
- **CHAT-1** — Public and private chat through `/api/v2/intent`; the host decides delivery and the sender echoes locally because a broadcast never returns to its author.
- **ACC-1** — Accusation is a secret intent (`accuseJoker`) sent with the named player; the host alone decides whether it is right, and the reveal is host-driven.
- **WILL-1** — The will form appears only while the host reports one pending, with accusation/revelation/question types, a 45 s host deadline and a skip path.
- **ELIM-1** — An eliminated player keeps watching: the banner states the host’s verdict, the board stays readable, chat and the will remain available.
- **WIN-1** — Victory screen: winner, winner type, Joker reveal with the host’s target/elimination counts, published wills and the whole evidence archive.
- **SET-1** — V2 has no settings screen and no audio/haptics layer, so there is nothing to switch yet.
- **RESUME-1** — V2 has no persistence of any kind: a reload loses the session, the room and the match.
- **INSTALL-1** — Static proof only: the package id, namespace and Capacitor appId are com.detectivegenius.online and CI rejects com.detectivegenius. Nobody has yet installed both APKs on one handset.
- **HOST-1** — The authoritative host runs: `scripts/run-v2-host.sh` starts DetectiveHostServer + HostHttpGateway + EmbeddedHttpServer, and the shipped client transport played a round against it on one socket (join, ready, start, questions, answers, board, guess verdict, private chat). One state, projected per player; only the Joker receives the database. Still missing: hosting inside the APK (#125) and a device run.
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
- Both corpora identical: 611 keys in en, 611 in fa.
- Rules implementations: 2 (packages/engine-core (canonical); app/src/main/assets/www/index.html (V1, frozen)).
  The V1 copy is counted debt: it disappears with the legacy move, and this number must become 1.

