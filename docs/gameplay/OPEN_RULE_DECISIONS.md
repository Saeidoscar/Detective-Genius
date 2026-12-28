# Open Rule Decisions & Pending Approvals

**Version:** 2.0.0  
**Status:** Under Periodic Owner Review

---

### ORD-01: Correct Joker Identification Bonus Mistake Scaling
- **Context:** Master Brief §7.7 notes that previously established design intent included scaled bonus guesses of 1, 2, or 3 depending on match size.
- **Current Baseline:** $+1$ bonus mistake allowance granted via the Golden Envelope.
- **Proposed Scaled Rule:**
  - $N \in \{4, 6, 8\}$: $+1$ bonus mistake
  - $N \in \{10, 12, 14, 16\}$: $+2$ bonus mistakes
  - $N \in \{18, 20\}$: $+3$ bonus mistakes
- **Status:** **Closed 2026-12-17** — the flat $+1$ baseline is what ships, and the engine
  now implements only that (the tiered rule it used to carry was never approved and is
  removed). The scaled proposal is not active; re-opening it means changing
  `ValidationRules.JOKER_REWARD` and would need a rule-changelog entry.

### ORD-02: Simultaneous Match Termination Precedence
- **Context:** In rare distributed network timings, Detective A may submit their 4th mystery solve in the same server processing cycle that Detective B's elimination triggers the Joker's $T = \lceil 2N/3 \rceil$ target.
- **Decision:** Detective 4/4 solve takes absolute precedence as immediate victory (`GameWinnerType.REGULAR`).

### ORD-03: Free Allowance and the Balance Change
- **Context:** Gameplay Upgrade §1 asks for `initialAllowance = ceil(N * 0.25) + 1`, i.e.
  one tolerated mistake *more* than the canonical formula at every table size. At four
  seats a detective now dies on the third wrong guess instead of the second.
- **Decision:** implemented as specified; `ValidationRules.FREE_ALLOWANCE = 0` restores the
  previous strictness in one line.
- **Status:** Implemented, awaiting the owner's explicit confirmation of the balance change.

### ORD-04: Elimination Boundary
- **Context:** With an allowance of $A$ tolerated mistakes, is death at $A$ or at $A + 1$?
- **Decision:** `used > A` — a detective survives $A$ and is eliminated by the next one,
  which is what the §1 table says.
- **Status:** Implemented.

### ORD-05: Do Correct Guesses Consume Allowance?
- **Context:** An allowance counted in "guesses" could be read as every submission.
- **Decision:** No. Only incorrect guesses are charged, as before; a correct guess is free.
- **Status:** Unchanged behaviour, recorded so a future change is deliberate.

### ORD-06: What a Wrong Joker Identification Forfeits
- **Context:** Should a first wrong accusation cost the $+1$ reward only, or the whole
  remaining allowance?
- **Decision:** The reward only — `CANONICAL_RULES` §6 says the base allowance is intact.
  The forfeiture is now recorded (`forfeitedAllowance`) rather than silently zeroed.
- **Status:** Unchanged behaviour, made visible.

### ORD-07: Collective Wave Denominator
- **Context:** The wave is $\lceil N/2 \rceil$ counting the Joker, fires once per match, and
  removes every correct identifier at once.
- **Decision:** Keep as is; the guess-economy change does not touch it.
- **Status:** Unchanged, listed because the spec asks that preserved rules be confirmed
  rather than silently redesigned.

### ORD-08: Handwriting Fonts (blocking the §2 feature)
- Which licensed faces ship per language (Latin and Persian), whether a face's sample
  question is public or unlocked by holding the package, and how an existing profile is
  prompted for a first choice.
- **Status:** Open. The feature is not built; `docs/gameplay/GAMEPLAY_UPGRADE_IMPACT.md` §3
  carries the impact map.

### ORD-09: Evidence Escrow (blocking the §3 feature)
- Copy or transfer, whether the Joker may ever be a party, per-round trade limits, and
  whether an eliminated player's pending offers invalidate or merely lapse.
- **Status:** Open. The feature is not built; impact map in
  `docs/gameplay/GAMEPLAY_UPGRADE_IMPACT.md` §4.

### ORD-10: Frozen V1 Copy
- The V1 artifact's help text still states the old three-guess arithmetic
  (`ui_allowed_mistakes_g_ceil_0_25_n_a_detective` and friends). V1 is frozen — its APK must
  stay byte-reproducible — so the strings ship unchanged in that build while V2 carries the
  new copy.
- **Status:** Decision needed: leave frozen, or authorise a V1 re-cut.

### ORD-11: The Forfeiture Rule Cannot Fire
- **Context:** "A first wrong Joker identification forfeits the unused reward" is preserved
  by the Gameplay Upgrade. Writing a test for it exposed that it is unreachable: the reward
  is only granted on a *correct* identification, and a correct identification refuses every
  later accusation (`hasCorrectlyIdentifiedJoker`). So the branch can only ever forfeit zero.
- **Decision (temporary):** leave the behaviour as it is, record the forfeiture explicitly
  (`forfeitedAllowance`) and assert the reachability the engine actually has, rather than
  redesign a penalty the owner did not ask to change.
- **Possible resolutions:** (a) let a correct identifier keep accusing, making the penalty
  real and the half-wave the only deterrent; (b) delete the forfeiture copy and treat the
  rule as vestigial. Either is a rule change and needs a `RULE_CHANGELOG` entry.
- **Status:** Open.
