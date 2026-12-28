# Detective Genius — Canonical Gameplay Rules Specification (V2)

**Version:** 2.0.0-canonical  
**Scope:** Universal Game Engine, Backend Authority & Multi-Platform Clients  
**Approved Baseline:** Detective Genius Online V2 Master Brief §7

---

## 1. Match Sizing & Setup

1. **Player Counts:** Supported player counts are strictly **even numbers from 4 through 20**:
   $$N \in \{4, 6, 8, 10, 12, 14, 16, 18, 20\}$$
   Odd player counts are invalid for standard matches.
2. **Role Distribution:** Exactly **one player** is secretly assigned as **The Joker**. All remaining $N - 1$ players are **Ordinary Detectives**.
3. **Question & Answer Inquiries:**
   - Each player secretly authors **3 custom questions**.
   - Each player secretly answers **3 questions** assigned to them.
4. **Single Sealed Evidence Package:**
   - Each ordinary detective receives **exactly 1 sealed evidence package** ($Q_k, A_l$) containing questions from Detective $k$ and answers from Detective $l$.
   - **Structural Derangement Invariants:**
     - $k \neq i$ (detective did not write the questions).
     - $l \neq i$ (detective did not write the answers).
     - $k \neq l$ (the question was not answered by its author).
5. **Joker Information Privileges:**
   - The Joker privately receives access to the **complete ground-truth database** (`allQuestions`, `allAnswers`, and package distribution mappings).
   - This privileged database is strictly sanitized and never transmitted to ordinary detectives.

---

## 2. The Four Detective Mysteries

Every ordinary detective investigates to solve four interconnected mysteries:
- **Mystery 1 ($Q_1$):** Who answered the questions I created?
- **Mystery 2 ($Q_2$):** Whose questions did I answer?
- **Mystery 3 ($Q_3$):** Who authored the questions in my sealed evidence package?
- **Mystery 4 ($Q_4$):** Who answered the questions in my sealed evidence package?

Guess submissions are binary: the engine evaluates the submitted suspect against ground truth and returns a boolean `CORRECT` or `INCORRECT`. No partial hints are revealed.

---

## 3. Guess Economy (V2 Owner Rule)

The allowance is stated in three numbers, and the engine stores the one in the middle:

| Quantity | Rule |
|---|---|
| Calculated share | $C = \lceil N \times 0.25 \rceil = \left\lfloor \frac{N + 3}{4} \right\rfloor$ |
| Free allowance | $F = 1$ |
| **Initial allowance** | $A = C + F$ — the wrong guesses a detective may **survive** |
| Joker reward | $J = 1$, once per detective per match |
| Maximum | $A + J$ |

A detective is eliminated when their counted wrong guesses become **strictly greater than
their total allowance** — so a player survives $A$ wrong guesses and is eliminated on the
$(A + 1)$-th. The free allowance is new (Gameplay Upgrade §1); it is one mistake more than
the pre-2026-12 baseline at every table size.

### Parameterized Lookup Table

| Original Players ($N$) | Calculated $C$ | Initial allowance $A$ | Eliminated on wrong guess | With reward | Eliminated on wrong guess |
|:---:|:---:|:---:|:---:|:---:|:---:|
| **4** | 1 | **2** | **3rd** | 3 | 4th |
| **6** | 2 | **3** | **4th** | 4 | 5th |
| **8** | 2 | **3** | **4th** | 4 | 5th |
| **10** | 3 | **4** | **5th** | 5 | 6th |
| **12** | 3 | **4** | **5th** | 5 | 6th |
| **14** | 4 | **5** | **6th** | 6 | 7th |
| **16** | 4 | **5** | **6th** | 6 | 7th |
| **18** | 5 | **6** | **7th** | 7 | 8th |
| **20** | 5 | **6** | **7th** | 7 | 8th |

### Implementation Rules:
- Integer arithmetic only: `(N + 3) / 4`.
- Based immutably on $N_{\text{initial}}$; never recalculated when players are eliminated
  and never reset at a round boundary.
- Only counts incorrect mystery challenge guesses. A correct guess is free; duplicate
  network retries, malformed packets, an already-solved mystery and a submission from an
  eliminated seat never increment the counter.
- The Joker is exempt: he has no allowance, and it is not a route to elimination.
- A first wrong Joker identification forfeits the reward only; the ordinary allowance is
  untouched. The forfeiture is recorded ($\texttt{forfeitedAllowance}$), not merely zeroed.

---

## 4. Three-Round Cumulative Qualification Engine

Matches progress through exactly three rounds:

| Round | Cumulative Requirement | Duration Formula ($T_{\text{round}}$) | 8-Player Example |
|:---:|---|:---:|:---:|
| **Round 1** | Solve at least **2 of 4** mysteries | $N_{\text{initial}} \times 5 \text{ min}$ | **40 min** |
| **Round 2** | Solve at least **3 of 4** mysteries in total | $N_{\text{initial}} \times 5 \text{ min}$ | **40 min** |
| **Round 3** | Solve **all 4 of 4** mysteries to win | $N_{\text{initial}} \times 5 \text{ min}$ | **40 min** |

- **Timer Authority:** Server-authoritative timer using $N_{\text{initial}} \times 5\text{ minutes}$.
- **Immediate Detective Victory:** Solving all 4 mysteries at any point triggers immediate victory for all non-eliminated detectives.
- **Round Timeout Elimination:** Any detective who fails to reach the cumulative threshold when a round ends is eliminated.
- **Round 3 Timeout Joker Victory:** If Round 3 expires without any detective solving all 4 mysteries, **The Joker is declared winner**. No overtime, sudden death, or tie-breakers.

---

## 5. The Asymmetric Joker Role

1. **Permanent Immunity:** The Joker **cannot be eliminated** by incorrect guesses, round timeouts, or ordinary detective mechanics.
2. **Exemption:** The Joker does not solve mysteries or undergo round qualification.
3. **Victory Conditions:**
   - **Elimination Target:** Reaching $T = \lceil \frac{2N}{3} \rceil$ ordinary detective eliminations.
   - **All Detectives Eliminated:** Reached if all ordinary detectives are eliminated.
   - **Round 3 Timeout:** Round 3 expires without a detective victory.
   - **Collective Penalty:** Living detectives trigger the collective penalty threshold.

---

## 6. Secret Joker Identification & Collective Penalty

Active ordinary detectives may secretly accuse a suspect of being the Joker:
- **Correct Accusation:** Private feedback; awards a **Golden Envelope** (+1 bonus mistake allowance). Joker identity remains hidden from others.
- **First Incorrect Accusation:** Forfeits unused bonus mistake allowance; base $G$ allowances remain intact.
- **Second Incorrect Accusation:** Detective is **eliminated immediately** (`SECOND_WRONG_JOKER_IDENTIFICATION`).
- **Collective Penalty Threshold:** When distinct correct identifiers reach $T_{\text{collective}} = \lceil \frac{N}{2} \rceil$, **all correct accusers are eliminated atomically!** ($N$ is total player count including Joker).

---

## 7. Elimination & The Will Protocol

1. **Public Evidence Disclosure:** Upon elimination of an ordinary detective for any reason, their held evidence package is permanently made public to all players.
2. **45-Second Will Window:** The eliminated detective has a server-timed 45-second window to submit one testament:
   - `ACCUSATION`: Publicly accuse a suspect with rationale.
   - `REVELATION`: Share a deduction or clue.
   - `QUESTION`: Pose a public question to an active player.
3. **Post-Match Closure:** Wills are rejected once the match has concluded (`phase == FINISHED`).
