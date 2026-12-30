# Device checklist — executable, honest, one row at a time

**Purpose.** `PAR-1` is the project's largest open claim: **0 of 26 parity rows have been played on hardware**.
The matrix is generated and graded, so it cannot drift — but a *checklist* is what turns a session on a phone
into recorded evidence. This file is that checklist.

**Rules.**

1. A step that was not performed is recorded **NOT RUN**. Never "passed", never blank.
2. Every PASS needs evidence: a screenshot filename, a log line, or a measured number.
3. Build from the tag or commit you are testing, and write down which one. A checklist against "main" is
   unrepeatable.
4. One session should not test everything: pick a column, finish it, record it.
5. This checklist does not mark anything in `docs/qa/PARITY_MATRIX.md`. Only `scripts/record-parity-run.mjs`
   with a real session does that, and only with the run's own fields.

---

## 0. Session record (fill first)

| Field | Value |
|---|---|
| Date / timezone | |
| Tester | |
| Commit or tag under test (`git rev-parse HEAD`) | |
| APK file name + SHA-256 | |
| Device model / Android version | |
| Host machine + OS | |
| Network (same Wi-Fi / hotspot / internet) | |
| Client language(s) tested | English / فارسی (tick) |
| Theme(s) tested | Light / Dark (tick) |

---

## 1. Install and launch

| # | Step | Expected | Evidence | Result |
|---|---|---|---|---|
| 1.1 | Install the V2 APK on a clean device | Install completes; package `com.detectivegenius.online` | | NOT RUN |
| 1.2 | Launch with the network **off** | First screen renders; no spinner forever; offline banner if applicable | | NOT RUN |
| 1.3 | First run: choose language first | Language chosen, then the hand step appears, then the hub | | NOT RUN |
| 1.4 | First run: press "later" at any step | Setup is skipped and the hub is reachable | | NOT RUN |
| 1.5 | Settings → "Run setup again" | Setup reopens with the current language preserved | | NOT RUN |
| 1.6 | Kill the app, relaunch | Setup does **not** ask again; the language survives | | NOT RUN |
| 1.7 | Rotate the device / change font size to 200% | No clipped text; no horizontal scrolling on the hub | | NOT RUN |
| 1.8 | Toggle dark mode from Settings | Whole app repaints; no unreadable surface | | NOT RUN |
| 1.9 | Switch to فارسی | Everything flips to RTL, including the drawer and the case board | | NOT RUN |
| 1.10 | Check the header of every public screen | **No** language switch, **no** theme toggle (they live in Settings) | | NOT RUN |

---

## 2. One complete case, offline, on one phone

| # | Step | Expected | Evidence | Result |
|---|---|---|---|---|
| 2.1 | Seat 4 detectives in pass-the-phone mode | Four seats seated; names editable | | NOT RUN |
| 2.2 | Deal the case | Each seat receives exactly one sealed package | | NOT RUN |
| 2.3 | Write three questions per seat | Suggestions drawer opens; picking one fills a slot; nothing sends early | | NOT RUN |
| 2.4 | Answer three questions per seat | Anonymous; no author visible | | NOT RUN |
| 2.5 | Investigation: submit a deliberately wrong guess | Counter increments; feedback is private | | NOT RUN |
| 2.6 | Exceed the allowance | Elimination shows the reason; will window starts | | NOT RUN |
| 2.7 | Submit a will within 45 s | Will appears publicly, attributed | | NOT RUN |
| 2.8 | Let the will window expire | No will; the case continues | | NOT RUN |
| 2.9 | Reach round 2 and 3 | Round banner, timer, and the drawer still work | | NOT RUN |
| 2.10 | Finish the case | Verdict names the winner and the Joker; the reason matches the rules | | NOT RUN |
| 2.11 | Play a second case with the same device | No state from the first case leaks | | NOT RUN |

---

## 3. One case across devices, with a laptop host

| # | Step | Expected | Evidence | Result |
|---|---|---|---|---|
| 3.1 | Start the host on the laptop (`scripts/run-v2-host.sh`) | Host boots and prints its address | | NOT RUN |
| 3.2 | Join from the phone over Wi-Fi (**LAN IP, not localhost**) | Lobby shows the phone's seat | | NOT RUN |
| 3.3 | Join from a second phone | Both seats visible, both ready flags work | | NOT RUN |
| 3.4 | Play to investigation | Each phone shows only its own packages | | NOT RUN |
| 3.5 | Private chat between the two phones | Only the two see it | | NOT RUN |
| 3.6 | Lock one phone for two minutes, unlock | Seat reconnects; no duplicate turn; state version advances | | NOT RUN |
| 3.7 | Turn off Wi-Fi on one phone mid-round | That seat shows as disconnected; the match continues | | NOT RUN |
| 3.8 | Restart the host mid-match | Document what actually happens; do **not** assume resume (`RESUME-1`) | | NOT RUN |

---

## 4. Interruption, background and power

| # | Step | Expected | Evidence | Result |
|---|---|---|---|---|
| 4.1 | Background the app for 10 minutes mid-round | Returning shows the current phase or a resync, never a frozen old one | | NOT RUN |
| 4.2 | Kill the process mid-round (swipe away) | Relaunch either resumes (online) or loses the case (on-device host) — record which | | NOT RUN |
| 4.3 | Turn the screen off during the will window | Timer still governed by the server; the will is rejected if late | | NOT RUN |
| 4.4 | Airplane mode on, then off | No crash; a clear message; state recovers | | NOT RUN |

---

## 5. Feel, accessibility and the new interactions

| # | Step | Expected | Evidence | Result |
|---|---|---|---|---|
| 5.1 | Open a choice (will type, chat recipient, capacity) | The **game's** drawer rises; no OS picker anywhere | | NOT RUN |
| 5.2 | Drive the drawer with a hardware keyboard / TalkBack | ↓ ↑ Home End Enter Space Escape work; focus returns to the trigger | | NOT RUN |
| 5.3 | TalkBack over the case board | Every mystery, counter and card is announced with a role and a label | | NOT RUN |
| 5.4 | Watch a sector transition | One short move, not a cut; no flash; no jank on a low-end device | | NOT RUN |
| 5.5 | Enable "remove animations" in Android settings | Transitions become a fade; nothing depends on motion to be understood | | NOT RUN |
| 5.6 | Persian + dark + 200% text | All three together remain readable; no overlap | | NOT RUN |
| 5.7 | Measure: cold start to interactive | Record the number; there is no gate for it yet (`PERF-02`) | | NOT RUN |
| 5.8 | Measure: launch payload actually transferred | Compare with the built `149.1 KB gz` (budget 152) — note any compressed-transfer difference | | NOT RUN |

---

## 6. What to do with the results

- **Pass with evidence** → the row can be recorded with `scripts/record-parity-run.mjs` (it writes the matrix
  and refuses entries without the fields it needs).
- **Fail** → open an issue with the step number, the commit, the device, and the evidence. Do not fix it in
  the same session; the session's value is the record.
- **NOT RUN** → leave it. A checklist with holes is honest; a checklist with assumed ticks is a lie with a
  table around it.

**Status of this checklist at the time it was written:** every row is **NOT RUN**. No session has been
performed, and `PAR-1` stays open until one is.
