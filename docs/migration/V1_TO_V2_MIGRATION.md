# Migrating V1 into V2 — feature by feature

*Updated 2026-12-23. Generated from `docs/qa/parity-checklist.json`, which the
`Parity gate (M8)` job verifies; this file adds the narrative the JSON cannot carry.*

## What "migrated" means here

V1 is frozen (`app/src/main/assets/www/index.html`, hash-guarded). It is the source of truth for **what
the game is**, not for **how it is built**. V2 keeps its architecture:

- **rules** live once, in `packages/engine-core` (Kotlin), and are reached over HTTP;
- **state** belongs to the host (`DetectiveHostServer` + `HostHttpGateway`), never to the client;
- the **client** (`apps/client`, React + Capacitor) renders a per-player projection and sends intents;
- the client may not compute a rule — `apps/client/src/test/no-rules.test.ts` fails the build if it does.

A row can say `partial` while the *whole flow* exists in code: `partial` means **not played on a device**,
which is the project's own definition (a row reaches `parity` only with a recorded device run in
`docs/qa/parity-runs.jsonl`). No row here claims otherwise.

## The twenty-seven rows

| Row | Flow (from V1) | V2 surfaces | Status | What exists, what is missing |
|---|---|---|---|---|
| **ONB-1** | First-run onboarding before the home hub | `onboarding` | 🟨 partial | Seven rule cards before the hub, in V1’s order, dismissed once and remembered across launches. Unreadable storage counts as seen, so nobody is trapped on the tour. |
| **HOME-1** | Home hub: host a room, join by host IP, language switch | `home` | 🟨 partial | The three V2 affordances exist and are tested in jsdom. V1 also embeds campaign/store/profile entry points; those are prototype surfaces (see exemptions) but their buttons are still part of the V1 home screen. |
| **LANG-1** | Language switch, RTL layout, and 100% single-language rendering | — | 🟦 verified in CI | Purity is asserted in both directions on every screen V2 actually has (eight), and the two corpora have identical key sets (611/611). The new gameplay screens are covered by the Persian render test, including RTL direction and Persian digits. |
| **ROOM-1** | Host a room: create, optional password, scenario picker | `lobby` | 🟨 partial | A guest now joins a real V2 host by address + room pin, over `/api/v2/join`, and holds a per-player session token. Still missing: the device-side host service (#125), so a phone cannot open a room yet; and no device run. |
| **ROOM-2** | Join a room by typing the host device's address | — | 🟨 partial | Native shell only (ADR-0009) and asserted against a fake HTTP server in jsdom. It has never talked to a real V1 or V2 host on a real network — that is the M5 device gate. |
| **LOBBY-1** | Lobby roster, room code, start the match | `lobby` | 🟨 partial | Roster, room code, host-only start (disabled until every player is ready) and a ready toggle for guests, all host-decided. Not yet reachable on a device without the host service (#125). |
| **Q-1** | Question authoring before distribution | `questions` | 🟨 partial | Question authoring screen sends exactly three texts; the host validates count, length and duplicates. Implemented and tested against the documented wire, not played on a device. |
| **Q-2** | Answering the authored questions | `answering` | 🟨 partial | Anonymous answering: the host assigns the questions, the client sends a questionId -> answer map and never learns the author until the host reveals it. |
| **HANDOFF-1** | Pass-the-phone handoff gate between players | `answering` | 🟨 partial | Sealed handoff is host-side: packages carry no author or answerer id in any guest projection (host-http suite asserts it). Client shows only the questions it was dealt. |
| **DIST-1** | Distribution: sealed envelope, private package, one-time Joker reveal | `investigation` | 🟨 partial | Distribution is a host phase (`DISTRIBUTION`) and deals packages; the client shows what it received. A device run has not exercised the deal yet. |
| **BOARD-1** | Mystery board: four mysteries, guesses, mistakes, collective penalty | `investigation`, `table` | 🟨 partial | The case board renders round, host deadline, remaining mistakes, solved/open mysteries, the dealt package and public evidence. Nothing is computed client-side (guarded by src/test/no-rules.test.ts). `table` is the read-only fallback used when the host is V1’s relay. |
| **PKG-1** | Evidence package viewer | `investigation` | 🟨 partial | Personal package: Q/A pairs exactly as dealt, rendered as a list. Revealed packages appear under Evidence once the host publishes them. |
| **CHAT-1** | Private, per-player chat during the match | `investigation`, `finished` | 🟨 partial | Public and private chat through `/api/v2/intent`; the host decides delivery and the sender echoes locally because a broadcast never returns to its author. |
| **ACC-1** | Secret accusation of the hidden Joker | `investigation` | 🟨 partial | Accusation is a secret intent (`accuseJoker`) sent with the named player; the host alone decides whether it is right, and the reveal is host-driven. |
| **WILL-1** | Final will on elimination: accusation, revelation, last question | `investigation` | 🟨 partial | The will form appears only while the host reports one pending, with accusation/revelation/question types, a 45 s host deadline and a skip path. |
| **ELIM-1** | Elimination, mistake thresholds, Joker victory at the cumulative limit | `investigation` | 🟨 partial | An eliminated player keeps watching: the banner states the host’s verdict, the board stays readable, chat and the will remain available. |
| **WIN-1** | Victory screen and Joker reveal | `finished` | 🟨 partial | Victory screen: winner, winner type, Joker reveal with the host’s target/elimination counts, published wills and the whole evidence archive. |
| **SET-1** | Settings: sound and haptic switches, remembered across launches | `settings` | 🟨 partial | All four V1 switches exist and do something: language, dark/light theme (document attribute, applied before first paint), sound cues and haptics — the latter two are read on every cue and persisted. V1’s developer card (fast-forward clock, force Joker) is deliberately not ported: it wrote game state from the client. |
| **RESUME-1** | Resume an in-progress case after the app is killed | — | ⬜ missing | V2 has no persistence of any kind: a reload loses the session, the room and the match. |
| **INSTALL-1** | V2 installs beside V1 and never overwrites it | — | 🟦 verified in CI | Static proof only: the package id, namespace and Capacitor appId are com.detectivegenius.online and CI rejects com.detectivegenius. Nobody has yet installed both APKs on one handset. |
| **HOST-1** | Host authority: one state, projected per player, no Joker leak | `lobby`, `investigation`, `finished` | 🟨 partial | The authoritative host runs: `scripts/run-v2-host.sh` starts DetectiveHostServer + HostHttpGateway + EmbeddedHttpServer, and the shipped client transport played a round against it on one socket (join, ready, start, questions, answers, board, guess verdict, private chat). One state, projected per player; only the Joker receives the database. Still missing: hosting inside the APK (#125) and a device run. |
| **PWA-1** | Web build is installable and opens with no network | — | 🟦 verified in CI | V1 never had this. The shell opens offline, and since 2026-12-23 offline *play* does too: the pass-the-phone engine is a precached chunk. The web build still has no multiplayer (V-4). |
| **PROF-1** | Profile: call-sign, avatar, saved questions, own stats | `profile` | 🟨 partial | Identity is real and used by the game: the call-sign is what the host shows, the avatar id is the protocol avatar (same 22 as V1), and the three saved questions pre-fill authoring. Stats are counted from matches this device actually finished, not constants. V1’s badge/friends/clubs/trophy/backup tiles had no service behind them (toasts to nobody, a literal recovery key), so they are listed with that status instead of being faked. |
| **CAMPAIGN-1** | Story campaign card and its three scenario chapters | `home` | 🟨 partial | V1’s Start-case button calls `openScenarioSimulation`, which is defined nowhere in the frozen bundle — the campaign had no engine. V2 ships the mode card with its real status rather than a button that throws. Making it playable needs a scenario/AI engine that does not exist in either version. |
| **ONLINE-1** | Online multiplayer entry: private room by code | `home` | 🟨 partial | In V1, “online” is a modal whose quick-join fills the PIN field and goes to the same LAN join — there is no internet backend in the bundle. V2 keeps the card, points it at the room join, and the room is authoritative. A real internet mode is a new backend, not a port. |
| **LOCAL-1** | Local play: pass-the-phone on one device | `local`, `questions`, `answering`, `investigation`, `finished` | 🟦 verified in CI | A complete case on one phone with no host: `LocalPassAndPlayHost` runs `packages/engine-core` compiled to JavaScript and answers in the same projections as the LAN host (`WireEncoding`, one allowlist). `local-game.test.ts` plays six seats to a detective win. Not yet played on a phone (PAR-1). |
| **NAV-1** | Persistent hub navigation (home, profile, store) | `home`, `profile`, `settings` | 🟨 partial | The bar is back on the hub screens and hidden during a match, as in V1. V1’s third tab was the Clue Coin store, which is exempt (#33) and has no economy; V2 puts Settings there instead, so no tab is dead. |

**Gate output:** 0 of 26 rows played on a device · 23 partial · 1 missing · 0 exempt.

## What landed in this slice

| Area | Where | Tested by |
|---|---|---|
| `/api/v2` client transport (join, poll, intent, session header, backoff, event queue) | `apps/client/src/transport/hostApi.ts` | `src/test/host-api.test.ts` (13), `host-api-edges.test.ts` (9) |
| First-run onboarding (seven V1 rule cards, remembered) | `ui/screens/OnboardingScreen.tsx`, `state/onboarding.ts` | `src/test/onboarding.test.tsx` (4) |
| Lobby: roster, room code, ready toggle, host-only start | `ui/screens/LobbyScreen.tsx` | `src/test/lobby-home.test.tsx` (5) |
| Question authoring (three sealed questions) | `ui/screens/QuestionsScreen.tsx` | `src/test/game-screens.test.tsx` |
| Anonymous answering (questionId → answer) | `ui/screens/AnsweringScreen.tsx` | `src/test/game-screens.test.tsx` |
| Case board: round, host deadline, remaining mistakes, four mysteries, accusation, will, dealt package, evidence, chat | `ui/screens/InvestigationScreen.tsx` | `src/test/game-screens.test.tsx` |
| Public/private chat with the host deciding delivery | `ui/components/ChatPanel.tsx` | `src/test/game-screens.test.tsx` |
| Game over: winner, Joker reveal, wills, full evidence | `ui/screens/FinishedScreen.tsx` | `src/test/game-screens.test.tsx` |
| Join by address + room pin | `ui/screens/HomeScreen.tsx`, `state/lanJoin.ts` | `src/test/lobby-home.test.tsx` |
| A runnable host (laptop) + ready line | `networking/.../server/HostMain.kt`, `scripts/run-v2-host.sh` | `host-http` suite (12), `live-host-integration.test.ts` |

Every assertion in `game-screens.test.tsx` reads the **JSON body the client sent**, not the text it
rendered: a button that looks right and sends nothing would fail.

## What is still missing, and why it is not hidden

1. **HOST-1 — a phone can host.** The authoritative host now runs: `./scripts/run-v2-host.sh` starts
   `DetectiveHostServer` + `HostHttpGateway` + `EmbeddedHttpServer` on a computer, prints the address and
   pin, and the shipped client played a full round against it over one socket
   (`apps/client/src/test/live-host-integration.test.ts`). **A match is playable today** — with a laptop
   as the host. What is missing is a foreground service inside the APK that starts the same three
   objects on the phone itself (issue #125), so a match needs no computer.
2. **SET-1 — settings (sound, haptics).** No audio/haptics layer exists in V2, so there is nothing to
   switch. A screen of dead switches would be worse than none.
3. **RESUME-1 — resume a live match.** The address, nickname and host-assigned `playerId` are remembered
   (`state/resume.ts`), but a reload re-joins as a fresh session; the host does not yet re-seat a
   returning player.
4. **A device run (A4).** Nothing above is claimed as played on a phone.

## Owner-only blockers (unchanged)

A1 `targetSdk 36` · A2 V1 key rotation by 2027-01-31 · A3 `DG_UPLOAD_*` + production tag · A4 the ~90-minute
device session · i18next 23 → 27.
