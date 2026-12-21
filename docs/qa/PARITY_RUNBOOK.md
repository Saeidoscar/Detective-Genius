# M8 — device parity runbook

This is the procedure for the one session that closes **V-2** (the shell has never run
on a device), **M5**'s device gate, and **M8**'s parity gate at the same time.

It exists because "we played it and it felt fine" is not evidence. Every row in
[`parity-checklist.json`](parity-checklist.json) has a pass condition, and a row only
turns green when `scripts/record-parity-run.mjs` has a recorded run pointing at a file
in this repository.

**Current state: 0 of 21 parity rows have ever been played on a device.** Nothing in
this repository is allowed to claim otherwise until that number moves.

---

## 1. What you need

| | |
|---|---|
| Devices | two Android phones, API 26+; a third is better (host + guest + spare) |
| Network | the same Wi-Fi, or one phone's hotspot with the others joined to it |
| V1 | `release/DetectiveGenius-release.apk` (v1.0.1, package `com.detectivegenius`) |
| V2 | the `shell-apk-<sha>` artifact from the `Android shell (Capacitor)` CI job (package `com.detectivegenius.online`) |
| Time | ~90 minutes for a first pass over 21 rows, including a full match |
| Storage | `docs/qa/parity-evidence/` in a checkout, for screenshots |

Both apps install **side by side**. If the V2 install replaces V1, stop: that is a
blocker, and it is exactly what the package-identity check in `check:shell` exists to
prevent.

---

## 2. Before you touch a row

1. Install both APKs. Confirm two icons with distinct names, launch each once.
2. Force-stop both apps, then launch V1 and confirm it opens on its home screen.
3. Note the V2 build under test — the git SHA that produced the artifact (or `local`
   for a hand-built APK).
4. Create the evidence folder:

   ```bash
   mkdir -p docs/qa/parity-evidence
   ```

5. Run the first row (`INSTALL-1`) immediately, because everything after it depends on
   it:

   ```bash
   node scripts/record-parity-run.mjs \
     --row INSTALL-1 --result pass \
     --device "Pixel 8 / Android 14" --build "v2@$(git rev-parse --short HEAD)" \
     --evidence docs/qa/parity-evidence/INSTALL-1-two-icons.png
   ```

---

## 3. The play order

Do them in this order. It follows what a player actually does, so a broken early row
stops the session instead of wasting it.

| # | Row | Do this | Pass condition |
|---|---|---|---|
| 1 | `INSTALL-1` | Install both, open both | Two icons; V2 is `com.detectivegenius.online`; V1 still opens with its saved state intact |
| 2 | `ONB-1` | First launch of V2 after clearing app data | An onboarding explanation appears before the home hub |
| 3 | `HOME-1` | Look at V2's home screen | Host a room, join by address, and the language switch are all present and usable |
| 4 | `LANG-1` | Switch fa→en→fa on every screen | No mixed sentence in either direction; layout mirrors; choice survives a restart |
| 5 | `SET-1` | V1 only, settings | Sound and haptic switches toggle, and the choice survives a restart |
| 6 | `RESUME-1` | Start a case in V1, kill the app, reopen | The resume card returns to the same case, same player, same board |
| 7 | `ROOM-1` | V2, host a room | A room exists: guests can find it, the optional password is enforced |
| 8 | `ROOM-2` | Second phone joins by typing the host's address | The guest lands in the room; a wrong address fails loudly, not silently |
| 9 | `LOBBY-1` | Host + guest in the lobby | Roster and room code are identical on both; host can start the match |
| 10 | `Q-1` | Author questions before distribution | Each player's questions reach the host and come back attached to the case |
| 11 | `Q-2` | Answer phase | A player can answer their own questions; nobody can answer for someone else |
| 12 | `HANDOFF-1` | Pass-the-phone mode | Between players, a full-screen gate requires an explicit tap; nothing private is visible behind it |
| 13 | `DIST-1` | Start the match | Each player sees only their own package; the Joker sees the one-time reveal exactly once |
| 14 | `BOARD-1` | Play a round of the mystery board | Four mysteries, guesses recorded, wrong guess increments the board's own counter |
| 15 | `PKG-1` | Open the package viewer | The evidence already dealt is readable and unchanged by reopening |
| 16 | `CHAT-1` | Guest sends a private message | Only the addressed player sees it |
| 17 | `ACC-1` | Accuse the hidden Joker | A correct accusation grants the bonus and nowhere leaks who the Joker is |
| 18 | `ELIM-1` | Accumulate mistakes to the threshold | The elimination fires at the documented threshold, and the Joker wins at the documented limit |
| 19 | `WILL-1` | Get eliminated | The will offers accusation / revelation / last question, and publishes to the will feed |
| 20 | `WIN-1` | Finish the case | Victory screen names the winner and reveals the Joker only after the end |
| 21 | `HOST-1` | Watch the host's own screen while a guest plays | The host never displays another player's private package, Joker identity included |

`HOST-1` and `ACC-1` are the two that matter most. V1's own host broadcasts one shared
state to every caller (`jokerPlayerId` in `index.html:5188`), which means **V1 leaks the
Joker**. V2 must not reproduce that, so these two rows are where "parity" would be the
wrong answer: the pass condition is the correct behaviour, not V1's behaviour.

---

## 4. Recording a result

```bash
# a pass — needs evidence that exists in the repo
node scripts/record-parity-run.mjs \
  --row BOARD-1 --result pass \
  --device "Pixel 8 / Android 14" --build "v2@1a2b3c4" \
  --evidence docs/qa/parity-evidence/BOARD-1-round1.png \
  --note "two phones on a Pixel hotspot; third mystery solved first"

# a failure — record it, then open/attach an issue
node scripts/record-parity-run.mjs \
  --row CHAT-1 --result fail \
  --device "Poco M5s / Android 12" --build "v2@1a2b3c4" \
  --evidence docs/qa/parity-evidence/CHAT-1-message-visible-to-all.png \
  --note "message appeared on the third device; evidence uploaded"
```

Then regenerate the matrix and commit both files together:

```bash
node scripts/check-parity.mjs --write
git add docs/qa/parity-runs.jsonl docs/qa/PARITY_MATRIX.md docs/qa/parity-evidence
```

Rules that make the record worth something:

- **No pass without a file.** The recorder refuses an evidence path that does not exist.
- **A partial does not become a pass.** If you skipped a step, record `blocked` with the
  reason. The gate stays open, which is the truth.
- **A failure is a finding, not a formality.** Record it even if you immediately know
  the cause.
- **Never edit the ledger by hand** to move a number. The checker reads the newest record
  per row, so a later `fail` overrides an earlier `pass`.

---

## 5. When the run is done

```bash
node scripts/check-parity.mjs --json   # gate: green | open
node scripts/phase-m8-retire-v1.mjs --plan
```

If the gate reports **green**, retirement becomes allowed: the rehearsal has already
proven the move resolves, and `--plan` prints the exact sequence, including the two
deletions that must *not* be performed (D-6).

If it is still open, that is the answer to "is V2 ready to replace V1?" — and the matrix
says precisely which flows are missing.

---

## 6. What this run does not prove

- **iOS.** There is no iOS target (#56). Nothing in this runbook touches it.
- **20 players.** The engine accepts 4–20; the runbook uses the smallest table that
  exercises every flow. Scale is unmeasured.
- **Accessibility.** RTL composition and screen-reader behaviour are unaudited (CLI-9).
- **Android API spread.** Two devices cover two versions, not the supported range.
- **Anything about the web build.** It has no multiplayer (V-4) and cannot join a LAN
  host (ADR-0009).
