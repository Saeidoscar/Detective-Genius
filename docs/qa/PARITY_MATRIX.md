# M8 — V1/V2 parity matrix

> **Generated file.** Written by `node scripts/check-parity.mjs --write` from
> [`parity-checklist.json`](parity-checklist.json). No device run is recorded yet, so there is no ledger file to link.
> Editing this markdown by hand is a no-op: CI regenerates it and fails if it differs.

## The gate

| | Count |
|---|---|
| Parity rows (V1 flows V2 must reproduce) | **26** |
| Of those, recorded as parity on a real device | **0** |
| V2-only rows (no V1 equivalent) | 4 |
| Of those, verified | 4 |
| Integrity errors | 0 |

**Gate: OPEN.** 26 of 26 parity rows have no recorded device run. The V1 tree is **not** retired while this is open — see `scripts/phase-m8-retire-v1.sh`.

How a row turns green: follow [`PARITY_RUNBOOK.md`](PARITY_RUNBOOK.md), record the run with
`scripts/record-parity-run.mjs`, then regenerate this file.

Status key: ✅ parity (device run recorded) · 🟦 verified in CI (an executed check, not a device) ·
🟨 partial (something real exists, not the whole flow) · ⬜ missing · ➖ exempt (declared out of scope).

## Rows

| # | Flow | V1 evidence | V2 evidence | Status | Register |
|---|---|---|---|---|---|
| 1. `ONB-1` | First-run onboarding before the home hub | `screen-onboarding`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `onboarding`<br>[`OnboardingScreen.tsx`](../../apps/client/src/ui/screens/OnboardingScreen.tsx)<br>[`onboarding.ts`](../../apps/client/src/state/onboarding.ts)<br>[`onboarding.test.tsx`](../../apps/client/src/test/onboarding.test.tsx) <sub>CI: React client</sub><br>[`Rulebook.kt`](../../packages/engine-core/src/jsMain/kotlin/com/detectivegenius/bridge/Rulebook.kt) | 🟨 partial | CLI-3 |
| 2. `HOME-1` | Home hub: host a room, join by host IP, language switch | `screen-home`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `home`<br>[`HomeScreen.tsx`](../../apps/client/src/ui/screens/HomeScreen.tsx)<br>[`screens.test.tsx`](../../apps/client/src/test/screens.test.tsx) <sub>CI: React client</sub><br>[`lanJoin.ts`](../../apps/client/src/state/lanJoin.ts) | 🟨 partial | CLI-3 |
| 3. `LANG-1` | Language switch, RTL layout, and 100% single-language rendering | `screen-settings`<br>[`index.html`](../../app/src/main/assets/www/index.html) | [`language.test.tsx`](../../apps/client/src/test/language.test.tsx) <sub>CI: React client</sub><br>[`index.ts`](../../apps/client/src/i18n/index.ts)<br>[`LanguageSwitch.tsx`](../../apps/client/src/ui/components/LanguageSwitch.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub><br>[`persian.test.ts`](../../apps/client/src/test/persian.test.ts) <sub>CI: React client</sub><br>[`fonts.css`](../../apps/client/src/styles/fonts.css) | 🟦 verified in CI | I18N-2 |
| 4. `ROOM-1` | Host a room: create, optional password, scenario picker | `screen-lobby`<br>`#createRoomModal`<br>`#roomPasswordModal`<br>`#scenarioPickerModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `lobby`<br>[`HomeScreen.tsx`](../../apps/client/src/ui/screens/HomeScreen.tsx)<br>[`hostApi.ts`](../../apps/client/src/transport/hostApi.ts)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-4 |
| 5. `ROOM-2` | Join a room by typing the host device's address | `screen-join-room`<br>`#networkFaqModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | [`HomeScreen.tsx`](../../apps/client/src/ui/screens/HomeScreen.tsx)<br>[`lan-join.test.ts`](../../apps/client/src/test/lan-join.test.ts) <sub>CI: React client</sub><br>[`http-transport.test.ts`](../../apps/client/src/test/http-transport.test.ts) <sub>CI: React client</sub><br>[`HttpPollTransport.ts`](../../apps/client/src/transport/HttpPollTransport.ts) | 🟨 partial | V-2 |
| 6. `LOBBY-1` | Lobby roster, room code, start the match | `screen-lobby`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `lobby`<br>[`LobbyScreen.tsx`](../../apps/client/src/ui/screens/LobbyScreen.tsx)<br>[`hostApi.ts`](../../apps/client/src/transport/hostApi.ts)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 7. `Q-1` | Question authoring before distribution | `screen-question-creation`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `questions`<br>[`QuestionsScreen.tsx`](../../apps/client/src/ui/screens/QuestionsScreen.tsx)<br>[`hostApi.ts`](../../apps/client/src/transport/hostApi.ts)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 8. `Q-2` | Answering the authored questions | `screen-answering`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `answering`<br>[`AnsweringScreen.tsx`](../../apps/client/src/ui/screens/AnsweringScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 9. `HANDOFF-1` | Pass-the-phone handoff gate between players | `#localHandoffModal`<br>`openHandoffModal()`<br>`confirmHandoff()`<br>`requestPlayerSwitch()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `local`<br>`questions`<br>`answering`<br>`investigation`<br>[`LocalTurn.tsx`](../../apps/client/src/ui/components/LocalTurn.tsx)<br>[`LocalHostTransport.ts`](../../apps/client/src/transport/LocalHostTransport.ts)<br>[`local-game.test.ts`](../../apps/client/src/test/local-game.test.ts)<br>[`ci.yml`](../../.github/workflows/ci.yml) <sub>CI: React client</sub> | 🟦 verified in CI | CLI-6 |
| 10. `DIST-1` | Distribution: sealed envelope, private package, one-time Joker reveal | `screen-distribution`<br>`#goldEnvelopeModal`<br>`#jokerRoleModal`<br>[`index.html`](../../app/src/main/assets/www/index.html)<br>[`envelope.js`](../../app/src/main/assets/www/dg/envelope.js) | `investigation`<br>[`DetectiveGameEngine.kt`](../../packages/engine-core/src/commonMain/kotlin/com/detectivegenius/gameengine/state/DetectiveGameEngine.kt)<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx) | 🟨 partial | CLI-3 |
| 11. `BOARD-1` | Mystery board: four mysteries, guesses, mistakes, collective penalty | `screen-mystery-board`<br>`#deductionModal`<br>`#collectivePenaltyModal`<br>`#roundTransitionModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>`table`<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub><br>[`TableScreen.tsx`](../../apps/client/src/ui/screens/TableScreen.tsx) | 🟨 partial | ENG-3 |
| 12. `PKG-1` | Evidence package viewer | `screen-package-viewer`<br>`#revealedEvidenceModal`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 13. `CHAT-1` | Private, per-player chat during the match | `screen-chat`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>`finished`<br>[`ChatPanel.tsx`](../../apps/client/src/ui/components/ChatPanel.tsx)<br>[`hostApi.ts`](../../apps/client/src/transport/hostApi.ts)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub><br>[`ChatLog.kt`](../../packages/engine-core/src/commonMain/kotlin/com/detectivegenius/core/protocol/ChatLog.kt)<br>[`local-game.test.ts`](../../apps/client/src/test/local-game.test.ts) | 🟨 partial | CLI-3 |
| 14. `ACC-1` | Secret accusation of the hidden Joker | `#jokerAccusationModal`<br>`#jokerWarningModal`<br>`#jokerDatabaseModal`<br>`openJokerAccusationModal()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub><br>[`JokerLetter.tsx`](../../apps/client/src/ui/components/JokerLetter.tsx) | 🟨 partial | HOST-01 |
| 15. `WILL-1` | Final will on elimination: accusation, revelation, last question | `#willCreationModal`<br>`#publishedWillsModal`<br>`submitPlayerWill()`<br>`skipPlayerWill()`<br>`switchWillTab()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 16. `ELIM-1` | Elimination, mistake thresholds, Joker victory at the cumulative limit | `screen-elimination`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `investigation`<br>[`InvestigationScreen.tsx`](../../apps/client/src/ui/screens/InvestigationScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | ENG-3 |
| 17. `WIN-1` | Victory screen and Joker reveal | `screen-victory`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `finished`<br>[`FinishedScreen.tsx`](../../apps/client/src/ui/screens/FinishedScreen.tsx)<br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 18. `SET-1` | Settings: sound and haptic switches, remembered across launches | `screen-settings`<br>[`index.html`](../../app/src/main/assets/www/index.html)<br>[`SETTINGS_SWITCHES.md`](../SETTINGS_SWITCHES.md) | `settings`<br>[`SettingsScreen.tsx`](../../apps/client/src/ui/screens/SettingsScreen.tsx)<br>[`settings.ts`](../../apps/client/src/state/settings.ts)<br>[`feedback.ts`](../../apps/client/src/ui/feedback.ts)<br>[`profile-settings.test.tsx`](../../apps/client/src/test/profile-settings.test.tsx) <sub>CI: React client</sub><br>[`game-screens.test.tsx`](../../apps/client/src/test/game-screens.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 19. `RESUME-1` | Resume an in-progress case after the app is killed | `#loadSavedModal`<br>`resumeActiveCase()`<br>`saveActiveCaseState()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | — | ⬜ missing | CLI-2 |
| 20. `INSTALL-1` | V2 installs beside V1 and never overwrites it | [`build.gradle.kts`](../../app/build.gradle.kts)<br>[`build-apk.sh`](../../build-apk.sh) | [`check-shell.mjs`](../../apps/client/scripts/check-shell.mjs) <sub>CI: Android shell (Capacitor)</sub><br>[`build.gradle`](../../apps/client/android/app/build.gradle) | 🟦 verified in CI | V-2 |
| 21. `HOST-1` | Host authority: one state, projected per player, no Joker leak | `syncRoomStateToNetwork()`<br>`handleIncomingActionOnHost()`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `lobby`<br>`investigation`<br>`finished`<br>[`HostMain.kt`](../../networking/src/main/kotlin/com/detectivegenius/networking/server/HostMain.kt)<br>[`run-v2-host.sh`](../../scripts/run-v2-host.sh)<br>[`HostHttpGateway.kt`](../../networking/src/main/kotlin/com/detectivegenius/networking/server/HostHttpGateway.kt)<br>[`live-host-integration.test.ts`](../../apps/client/src/test/live-host-integration.test.ts) <sub>CI: React client</sub> | 🟨 partial | HOST-01 |
| 22. `PWA-1` | Web build is installable and opens with no network | — | [`e2e.mjs`](../../tests/pwa/e2e.mjs) <sub>CI: PWA behaviour (real Chromium)</sub><br>[`check-pwa.mjs`](../../apps/client/scripts/check-pwa.mjs) <sub>CI: React client</sub><br>[`sw.js`](../../apps/client/public/sw.js) | 🟦 verified in CI | V-4 |
| 23. `PROF-1` | Profile: call-sign, avatar, saved questions, own stats | `screen-profile`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `profile`<br>[`ProfileScreen.tsx`](../../apps/client/src/ui/screens/ProfileScreen.tsx)<br>[`profile.ts`](../../apps/client/src/state/profile.ts)<br>[`history.ts`](../../apps/client/src/state/history.ts)<br>[`profile-settings.test.tsx`](../../apps/client/src/test/profile-settings.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 24. `CAMPAIGN-1` | Story campaign card and its three scenario chapters | `screen-home`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `home`<br>[`HomeScreen.tsx`](../../apps/client/src/ui/screens/HomeScreen.tsx)<br>[`lobby-home.test.tsx`](../../apps/client/src/test/lobby-home.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 25. `ONLINE-1` | Online multiplayer entry: private room by code | `screen-home`<br>`screen-join-room`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `home`<br>[`HomeScreen.tsx`](../../apps/client/src/ui/screens/HomeScreen.tsx)<br>[`lanJoin.ts`](../../apps/client/src/state/lanJoin.ts)<br>[`lobby-home.test.tsx`](../../apps/client/src/test/lobby-home.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 26. `LOCAL-1` | Local play: pass-the-phone on one device | `screen-home`<br>`screen-distribution`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `local`<br>`questions`<br>`answering`<br>`investigation`<br>`finished`<br>[`LocalHostTransport.ts`](../../apps/client/src/transport/LocalHostTransport.ts)<br>[`LocalTable.kt`](../../packages/engine-core/src/jsMain/kotlin/com/detectivegenius/bridge/LocalTable.kt)<br>[`engine.js`](../../apps/client/src/engine/generated/engine.js)<br>[`build-local-engine.sh`](../../scripts/build-local-engine.sh)<br>[`LocalScreen.tsx`](../../apps/client/src/ui/screens/LocalScreen.tsx)<br>[`local-game.test.ts`](../../apps/client/src/test/local-game.test.ts)<br>[`ci.yml`](../../.github/workflows/ci.yml) <sub>CI: React client</sub><br>[`ci.yml`](../../.github/workflows/ci.yml) <sub>CI: Engine executes on JS + Wasm</sub><br>[`JokerLetter.tsx`](../../apps/client/src/ui/components/JokerLetter.tsx) | 🟦 verified in CI | CLI-6 |
| 27. `NAV-1` | Persistent hub navigation (home, profile, store) | `screen-home`<br>`screen-profile`<br>`screen-store`<br>[`index.html`](../../app/src/main/assets/www/index.html) | `home`<br>`profile`<br>`settings`<br>[`BottomNav.tsx`](../../apps/client/src/ui/components/BottomNav.tsx)<br>[`profile-settings.test.tsx`](../../apps/client/src/test/profile-settings.test.tsx) <sub>CI: React client</sub> | 🟨 partial | CLI-3 |
| 28. `PROF-2` | Cosmetics studio: portrait, frame, backdrop, letters, table talk, signature | — | `studio`<br>[`StudioScreen.tsx`](../../apps/client/src/ui/screens/StudioScreen.tsx)<br>[`AvatarStudio.tsx`](../../apps/client/src/ui/components/AvatarStudio.tsx)<br>[`CosmeticPicker.tsx`](../../apps/client/src/ui/components/CosmeticPicker.tsx)<br>[`cosmetics.ts`](../../apps/client/src/state/cosmetics.ts)<br>[`identity-overhaul.test.tsx`](../../apps/client/src/test/identity-overhaul.test.tsx) <sub>CI: React client</sub><br>[`a11y.test.tsx`](../../apps/client/src/test/a11y.test.tsx) <sub>CI: React client</sub> | 🟦 verified in CI | PAR-1 |
| 29. `Q-3` | Question archive: named sets of exactly three, with JSON portability | — | `archive`<br>[`ArchiveScreen.tsx`](../../apps/client/src/ui/screens/ArchiveScreen.tsx)<br>[`QuestionSetEditor.tsx`](../../apps/client/src/ui/components/QuestionSetEditor.tsx)<br>[`questionSets.ts`](../../apps/client/src/state/questionSets.ts)<br>[`identity-overhaul.test.tsx`](../../apps/client/src/test/identity-overhaul.test.tsx) <sub>CI: React client</sub><br>[`profile-settings.test.tsx`](../../apps/client/src/test/profile-settings.test.tsx) <sub>CI: React client</sub> | 🟦 verified in CI | PAR-1 |
| 30. `HIST-1` | Match record: versioned history, real statistics, JSON export and validated merge | — | `history`<br>[`HistoryScreen.tsx`](../../apps/client/src/ui/screens/HistoryScreen.tsx)<br>[`HistoryArchive.tsx`](../../apps/client/src/ui/components/HistoryArchive.tsx)<br>[`history.ts`](../../apps/client/src/state/history.ts)<br>[`dataExport.ts`](../../apps/client/src/state/dataExport.ts)<br>[`identity-overhaul.test.tsx`](../../apps/client/src/test/identity-overhaul.test.tsx) <sub>CI: React client</sub><br>[`profile-settings.test.tsx`](../../apps/client/src/test/profile-settings.test.tsx) <sub>CI: React client</sub> | 🟦 verified in CI | PAR-1 |

## Notes

- **ONB-1** — Seven rule cards before the hub, in V1’s order, dismissed once and remembered across launches. Unreadable storage counts as seen, so nobody is trapped on the tour. The copy was corrected after a play-test: card 6 now gives the Joker’s real number for every even table the engine seats (4→3, 6→4, 8→6, 10→7, 12→8, 14→10, 16→11, 18→12, 20→14) and replaces the wrong “2/3 of detectives”; card 7 folds in the accusation, the once-per-case half-wave and the will, which used to live on cards 8–10 that this screen never rendered. The numbers are asked of the compiled engine (`Rulebook`, exported from `ValidationRules`) rather than typed into the client, so they cannot drift from the rule enforced.
- **HOME-1** — The three V2 affordances exist and are tested in jsdom. V1 also embeds campaign/store/profile entry points; those are prototype surfaces (see exemptions) but their buttons are still part of the V1 home screen.
- **LANG-1** — Persian is a first language, not a translation. The player-facing corpus was rewritten twice: once for warmth and clarity after the play-test ruling, then proof-read against the language's own data — `shahind/Persian-Words-Database` (~700k words) and `b00f/lilak`'s morphology lexicon for spelling, and `rasoolims/Shekasteh` for the register (colloquial in tone, standard on the page, one voice: تو). The corpus rules are mechanical: no Latin beyond the declared allowlist, no rule formula in copy, identical placeholders in both languages, plus the house-style gate in `src/test/persian.test.ts` (half-spaces, Persian punctuation and digits, no stray whitespace, no return of the retired wire metaphor).
- **ROOM-1** — A guest now joins a real V2 host by address + room pin, over `/api/v2/join`, and holds a per-player session token. Still missing: the device-side host service (#125), so a phone cannot open a room yet; and no device run.
- **ROOM-2** — Native shell only (ADR-0009) and asserted against a fake HTTP server in jsdom. It has never talked to a real V1 or V2 host on a real network — that is the M5 device gate.
- **LOBBY-1** — Roster, room code, host-only start (disabled until every player is ready) and a ready toggle for guests, all host-decided. Not yet reachable on a device without the host service (#125).
- **Q-1** — Question authoring screen sends exactly three texts; the host validates count, length and duplicates. Implemented and tested against the documented wire, not played on a device.
- **Q-2** — Anonymous answering: the host assigns the questions, the client sends a questionId -> answer map and never learns the author until the host reveals it.
- **HANDOFF-1** — The cover replaces the screen rather than dimming it — a hand-over is inches from three other pairs of eyes — and the next board is not mounted until its owner says they are holding the phone. The holder also names the next recipient: "pass the phone on" takes the next detective who can still play, "choose who takes it" lists every other seat (marking the ones out of the case), and the cover offers "I am not ⟨name⟩" in case the phone was handed to somebody else. `local-game.test.ts` proves a seat is skipped entirely.
- **DIST-1** — Distribution is a host phase (`DISTRIBUTION`) and deals packages; the client shows what it received. The Joker's dossier now prints every question with the answers it received and every package with both texts and both names — a version that listed questions only was reported from play. Covered by `EngineTestSuite.testJokerDatabaseCarriesAnswers` and `game-screens.test.tsx`. A device run has not exercised the deal yet.
- **BOARD-1** — The case board renders round, host deadline, remaining mistakes, solved/open mysteries, the dealt package, public evidence and the Joker's public stake (eliminations so far / needed, wave armed or spent). A solved mystery also prints **the name that seat named** — "a tick answers how many, never whom". Nothing is computed client-side (guarded by src/test/no-rules.test.ts); the stake and the names arrive in the projection like every other fact. A new **notebook** hands a player back their own three questions and the three replies they wrote, and never the answer to their own question, which travels in another detective's sealed package.
- **PKG-1** — Personal package: Q/A pairs exactly as dealt, rendered as a list. Revealed packages appear under Evidence once the host publishes them.
- **CHAT-1** — Two rooms with different objects. The public room is table talk; the private channel is a **personal letter** — folded paper with a wax seal, unfolding when it arrives — after the owner ruled that the "secret whisper" should read as an Iranian missive rather than a chat bubble. Delivery is unchanged and still the host's decision: `ChatLog` gives a public line to the room and a private line to exactly its sender and recipient, and the panel can only render what it was given.
- **ACC-1** — Accusation is a secret intent (`accuseJoker`) sent with the named player; the host alone decides whether it is right, and the reveal is host-driven. The Joker’s commission is a document: the engine issues a `JokerLetter` the moment the role is dealt, the client renders it as a sealed letter on the question, answering and investigation screens, and nobody else receives it. The half-wave fires **once per case** (owner decision 2026-12-17): half the table, rounded up, naming him at the same time is thrown out together, and afterwards a correct accusation is safe. The stake — how many eliminations he needs, how many have happened, whether the wave is spent — is public to every seat. The accusation panel shows the Golden Envelope state, and an eliminated accuser meets the reason for their removal in the verdict letter rather than having to infer it.
- **WILL-1** — The will form appears only while the host reports one pending, with accusation/revelation/question types, a 45 s host deadline and a skip path.
- **ELIM-1** — Being thrown out is a **letter, not a red sentence**: the verdict names the rule that caught the player — spent mistakes, a missed round qualification, a second wrong accusation, or the one-shot half-wave — says it in plain words, prints the rule underneath so the next case goes differently, and reminds them the board stays open as a witness. It is dismissed per room and per player, so a phone that changes hands does not re-read someone else's verdict.
- **WIN-1** — Victory screen: winner, winner type, Joker reveal with the host’s target/elimination counts, published wills and the whole evidence archive.
- **SET-1** — Language, night/day, sound and haptics, each applied on the spot and remembered. Night and day are now real palettes rather than a few swapped values: lapis lazuli, gold leaf, turquoise and pomegranate for the night, ivory, terracotta and saffron for the day, with the same layout and type scale underneath. The switch also sits in the header of the hub and the board, because a table plays at noon as often as at midnight.
- **RESUME-1** — V2 has no persistence of any kind: a reload loses the session, the room and the match.
- **INSTALL-1** — Static proof only: the package id, namespace and Capacitor appId are com.detectivegenius.online and CI rejects com.detectivegenius. Nobody has yet installed both APKs on one handset.
- **HOST-1** — The authoritative host runs: `scripts/run-v2-host.sh` starts DetectiveHostServer + HostHttpGateway + EmbeddedHttpServer, and the shipped client transport played a round against it on one socket (join, ready, start, questions, answers, board, guess verdict, private chat). One state, projected per player; only the Joker receives the database. Still missing: hosting inside the APK (#125) and a device run.
- **PWA-1** — V1 never had this. The shell opens offline; offline *play* does not exist (CLI-6), and the web build has no multiplayer at all (V-4).
- **PROF-1** — Identity is real and used by the game: the call-sign is what the host shows, the avatar id is the protocol avatar (same 22 as V1), and the three saved questions pre-fill authoring. Stats are counted from matches this device actually finished, not constants. V1’s badge/friends/clubs/trophy/backup tiles had no service behind them (toasts to nobody, a literal recovery key), so they are listed with that status instead of being faked.
- **CAMPAIGN-1** — V1’s Start-case button calls `openScenarioSimulation`, which is defined nowhere in the frozen bundle — the campaign had no engine. V2 ships the mode card with its real status rather than a button that throws. Making it playable needs a scenario/AI engine that does not exist in either version.
- **ONLINE-1** — In V1, “online” is a modal whose quick-join fills the PIN field and goes to the same LAN join — there is no internet backend in the bundle. V2 keeps the card, points it at the room join, and the room is authoritative. A real internet mode is a new backend, not a port.
- **LOCAL-1** — A whole case plays on one device with no network. The host is `LocalPassAndPlayHost`, which drives `packages/engine-core` compiled to JavaScript (the canonical rules, not a second engine) and answers in the same per-player projection `WireEncoding` gives the LAN host. `local-game.test.ts` plays a six-seat case to a detective victory, including the Joker's database, the Joker's commission letter, chat (public room and sealed line) and the accusation rules. Not yet played on a physical phone — PAR-1.
- **NAV-1** — The bar is back on the hub screens and hidden during a match, as in V1. V1’s third tab was the Clue Coin store, which is exempt (#33) and has no economy; V2 puts Settings there instead, so no tab is dead.
- **PROF-2** — V1 had a flat avatar tray and no catalog. V2 keeps all 22 V1 avatar ids and their protocol meaning, and adds one cosmetic catalog in `state/cosmetics.ts` (frames, backdrops, titles, reaction sets, wallpapers, envelopes, letter papers, headwear, accessories, signature hands and emblems) with one metadata shape, an unlock reason per item, and an inventory that keeps a grant when a catalog loses the item and falls back to the category default when an equipped id disappears. `frame-phantom` is the one `future-store` item: visible, described, and impossible to equip, because no store exists. Everything here is local display only — no cosmetic is sent to another seat, and no cosmetic is read by the engine. The studio is a draft editor: a portrait is stored when it is worn, not when it is tapped. The screens are lazily imported, so none of this is in the launch payload.
- **Q-3** — V1 kept one anonymous bank of three questions. V2 keeps the three-question contract (the host still rejects any other count) and makes the bank a set of named sets: create, edit, duplicate, archive, choose the default. Empty slots are preserved rather than compacted, a set with a gap or a repeat cannot be saved, and the last set cannot be deleted. Export writes `{format, schemaVersion, exportedAt, sets}`; import accepts only that shape, rejects a set that is not three string questions, counts what is already present, and always creates new sets — it never overwrites one. Authoring still submits through the existing host intent; the archive only decides what the form starts with (migration proven in `profile-settings.test.tsx`).
- **HIST-1** — V1 kept no per-match history; V2 kept a flat `{roomPin, at, won}` array capped at 50. Schema 2 is a versioned record carrying only what a finished `HostView` could verify: pin, moment, this seat's outcome, and — when published — player count, mode, winning side, duration and the name worn. v1 lines migrate in place (the winning side stays `unknown` because v1 never recorded it) and retention is a stated 200, exportable before it bites. Statistics (games, wins, losses, win rate, streaks, per-mode counts, average duration) are derived from the records and nothing else; an unknown outcome breaks a streak instead of extending it. Export is an explicit field-by-field allowlist and is tested as one; import validates the format and schema, refuses a record with no outcome, counts duplicates by match id, and flags everything it accepts as `imported` so it is never presented as a verified result. The Android share sheet path itself has not been exercised on a device (PAR-1).

## Exempt surfaces

A mechanic is exempt only when its scope decision is already written down. This is how "no silent
mechanic drops" is kept honest: the exemption is visible, dated by its issue, and costs an argument.

| V1 surface | Why it is exempt | Tracked by |
|---|---|---|
| `screen-store` | The Clue Coin store is a prototype surface with no implemented economy, payments or ledger. It is declared out of scope in the V2 plan §4 and tracked as #33. | #33 |

## V1 screen inventory

Derived from `app/src/main/assets/www/index.html` (sha256 `2c047ad1639d…`). Every screen is either claimed above or exempt.

| V1 screen | Covered by |
|---|---|
| `screen-answering` | Q-2 |
| `screen-chat` | CHAT-1 |
| `screen-distribution` | DIST-1, LOCAL-1 |
| `screen-elimination` | ELIM-1 |
| `screen-home` | HOME-1, CAMPAIGN-1, ONLINE-1, LOCAL-1, NAV-1 |
| `screen-join-room` | ROOM-2, ONLINE-1 |
| `screen-lobby` | ROOM-1, LOBBY-1 |
| `screen-mystery-board` | BOARD-1 |
| `screen-onboarding` | ONB-1 |
| `screen-package-viewer` | PKG-1 |
| `screen-profile` | PROF-1, NAV-1 |
| `screen-question-creation` | Q-1 |
| `screen-settings` | LANG-1, SET-1 |
| `screen-store` | NAV-1 |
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
- Both corpora identical: 1106 keys in en, 1106 in fa.
- Rules implementations: 2 (packages/engine-core (canonical); app/src/main/assets/www/index.html (V1, frozen)).
  The V1 copy is counted debt: it disappears with the legacy move, and this number must become 1.

