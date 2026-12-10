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
- **Status:** Pending explicit owner confirmation; fallback baseline of $+1$ active.

### ORD-02: Simultaneous Match Termination Precedence
- **Context:** In rare distributed network timings, Detective A may submit their 4th mystery solve in the same server processing cycle that Detective B's elimination triggers the Joker's $T = \lceil 2N/3 \rceil$ target.
- **Decision:** Detective 4/4 solve takes absolute precedence as immediate victory (`GameWinnerType.REGULAR`).
