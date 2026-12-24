# Local Multiplayer Player Context

How the shared-device ("pass the phone") engine keeps each detective's game
state separate, and why the old behaviour leaked one player's case into
another's.

Scope: `app/src/main/assets/www/index.html` (the actual game) plus the
regression suite in `tests/local-multiplayer/`.

---

## 1. What was wrong

The engine kept a single set of "my player" variables and a single evidence
package slot. On a shared device the UI then re-pointed *part* of that state at
whoever was selected. Everything that was not re-pointed kept describing the
previous detective.

| # | Root cause | Effect |
|---|---|---|
| 1 | `mistakes`, `solvedMysteries`, `mySinglePackage`, `correctSuspects`, `myQuestions`, `myAnswers`, `currentMaxMistakes`, `bonusMistakeAllowance`, `jokerIdentificationFailures`, `hasCorrectlyIdentifiedJoker` were all singletons | Player B saw Player A's mistakes, solved badges and attempt allowance |
| 2 | `confirmDeduction()` wrote to `getLocalPlayer()` — the **device owner** — while `playerId` in the network broadcast was hard-coded to `myPlayerId` | A local friend's correct answer was recorded as the host's win |
| 3 | `switchActiveLocalMysteryPlayer()` swapped only the package and solutions | Solved badges, scoreboard, mistake dots and the Joker banner kept showing the previous player |
| 4 | Role banners were decided by `myPlayerId === jokerPlayerId` | The Joker's secret archive button appeared for whoever held the device, and the Joker themselves saw a Detective banner |
| 5 | `revealPackageForEliminatedPlayer()` copied `mySinglePackage` | Eliminating B published whichever package happened to be open — the wrong detective's evidence |
| 6 | `getLocalPlayer()` returned `realPlayers[0]` when the id was missing | Silent first-player fallback across the whole board |
| 7 | `openWillCreationModal()` excluded `realPlayers[0].id`; the Will was authored as `realPlayers[0]` with `myNickname` | The wrong detective's Will could be published |
| 8 | `openJokerDatabaseModal()` rendered **invented** questions (`"<name> راز من چیست؟"`) | The Joker never saw the real archive, and no package was tied to its owner |
| 9 | Player ids were generated as `p{length+1}` | Removing a friend then adding another produced a duplicate id |
| 10 | `saveActiveCaseState()` referenced undeclared `roomDurationSec` / `overtimeCount` inside a silent `try/catch` | **Saving always threw**, so "resume case" never persisted anything |
| 11 | `beginQuestionPhase()` cleared no live buffers | A new match inherited the previous match's progress |
| 12 | `renderPublicPackages()` and `myBadgeId` were used but never defined/existent | Scenario replay threw; profile badge render threw |

## 2. The model

```
localPlayerStates[playerId] = {
    mistakes, maxMistakes, bonusMistakeAllowance,
    solvedMysteries: Set<1..4>,
    correctSuspects: {1..4},
    package, questions, answers, receivedQuestions,
    guessLog: [{ challengeNum, isCorrect, suspectId, at }],
    jokerIdentificationFailures, hasCorrectlyIdentifiedJoker,
    hasSecretAccusedJoker, identifiedJokerSuccessfully,
    willSubmitted
}
```

The old top-level variables are now only a **view** of the active record:

- `captureActivePlayerState()` writes the live buffers back into the record.
- `applyPlayerStateToGlobals(id)` loads one record into the buffers; nothing is
  merged.
- `getActiveLocalContext()` is the single answer to *"whose game is on
  screen?"* and returns `{ ok, player, evidencePackage, correctSuspects,
  solvedCount, mistakes, maxMistakes, guesses, isJoker, isEliminated, ... }`.

`activeLocalViewingPlayerId` has exactly one writer: `setActiveLocalViewing()`,
which captures, validates, loads and re-renders in that order.

### Invariants

1. Identity is the player **id** — never an array index, never a nickname.
2. There is **no** fallback to `realPlayers[0]`. An unresolvable id returns
   `{ ok: false }` and the UI shows a controlled error state.
3. Resolving a context never silently maps a stale id onto another player.
4. Cross-player rules (`evaluateRoundTimeout`, `checkEarlyRoundAdvancement`,
   round-3 victory) read `getSolvedCountForPlayer(id)` / `getMistakesForPlayer(id)`
   instead of the live buffers, because the buffers belong to one player.
5. A new match calls `resetLocalPlayerStates()`, which clears both the records
   **and** the live buffers.

## 3. Switching and handoff

`requestPlayerSwitch(id)` opens the handoff gate instead of switching
immediately:

1. `document.body` gets `.dg-privacy-sealed`, which hides every private pane
   (`visibility: hidden`) before the overlay paints.
2. The overlay names the next detective, their badge, and states that the
   previous detective's evidence is now hidden.
3. **Confirm** → `setActiveLocalViewing(id)` renders the new context while the
   panels are still sealed, then unseals.
4. **Cancel** → nothing changes; the current detective's context remains.

The same gate covers the question and answer turns (`openHandoffModal(id,
'reveal', cb)`), so a friend's assignment card and the Joker role modal are
only revealed after they take the device.

## 4. Joker evidence access

`buildJokerArchive()` is role-gated: it returns `null` unless the **active**
player is the Joker. `openJokerDatabaseModal()` refuses non-Jokers and renders
one entry per player containing:

- player id, nickname, avatar, badge;
- package id (`PKG-<playerId>`), author and answerer identities;
- the three real question/answer pairs from `serverGameState.playerPackages`;
- the four mystery solutions resolved to nicknames.

Nothing is fabricated. A package that has not been distributed yet renders an
explicit "not distributed" line instead of placeholder text.

## 5. Persistence

`saveActiveCaseState()` now stores `activeLocalViewingPlayerId` and a serialized
`localPlayerStates` map alongside the legacy fields. `resumeActiveCase()`
restores the map, restores the active id when it still exists, otherwise
resumes as this device's own detective — and migrates saves written before the
map existed.

The save no longer fails silently: a failure is logged with `console.warn`.

## 6. Tests

```
cd tests/local-multiplayer
npm install
npm test
```

`engine.test.js` (15 cases) boots the shipped `index.html` in jsdom and drives
the real functions — `beginQuestionPhase`, `submitQuestions`,
`submitLocalFriendQuestions`, `submitAnswers`, `confirmDeduction`,
`handlePlayerElimination`, `saveActiveCaseState` / `resumeActiveCase`.

| Spec test | Case |
|---|---|
| Initialization audit | Test 0 (full flow through the real UI, ring formula verified) |
| 1 — basic switching | Test 1 |
| 2 — random switching | Test 2 |
| 3 — independent guessing | Test 3 (also asserts the broadcast names the guesser) |
| 4 — independent mystery progress | Test 4 |
| 5 — evidence isolation | Test 5 |
| 6 — Joker evidence access | Test 6, 6b |
| 7 — round persistence | Test 7 |
| 8 — elimination | Test 8 |
| 9 — game restart | Test 9 |
| 10 — UI consistency | Test 10 |
| Handoff / privacy (§9) | Handoff case |
| No first-player fallback (§2.2) | No-fallback case |
| Persistence | Resume case |

`smoke.test.js` (10 cases) covers boot, navigation across all 15 screens,
localisation, chat, scenario replay, the badge renderer, id uniqueness on
roster changes, and both handoff gates.

## 7. Not changed

Game rules are untouched: 3 rounds, 5 minutes per original player per round,
`ceil(N/4)+1` mistake threshold, Joker immunity, `ceil(2N/3)` elimination
target, golden envelope bonus, `ceil(N/2)` collective accusation penalty,
45-second Will, single held package.

Networking is untouched apart from the `playerId` now naming the detective who
actually acted.

## 8. Known limits

- Verified in jsdom (engine, state, DOM text). No Android device or emulator was
  available in the environment where this was written, so the WebView's
  `file:///android_asset` behaviour and animation performance are unverified
  here.
- No APK could be rebuilt in that environment (no JDK/Android SDK); only the
  asset tree changed, so the existing packaging script is unaffected.
- **Networked privacy gap (unchanged, and not a local-multiplayer issue).**
  `syncRoomStateToNetwork()` broadcasts one `serverGameState` — including every
  entry of `playerPackages` — to all connected clients, and each client stores
  it wholesale. The UI only ever renders the active player's package, and the
  Joker archive is gated in `buildJokerArchive()`, but a client that reads its
  own copy of the room state can see all packages. Closing this properly means
  filtering state per requester on the host, in V1's preview server (removed 2026-12-17) and in
  the Kotlin `EmbeddedHttpServer` alongside `syncRoomStateToNetwork()` /
  `/api/poll`. That touches the networking layer the brief asked not to break,
  and the Kotlin side cannot be compiled or tested in this environment, so it
  is left as a documented follow-up rather than a half-tested change.

The local single-device path is *not* affected: on a shared device the engine
holds every record in memory by necessity (one process serves all players), and
access is gated by role resolution, not by hiding DOM nodes.
