# The Detective's Desk and handwriting — design specification

**Status:** **design only.** No UI, rule, schema or runtime change accompanies this document.
**Base:** `main` at `9d61e9d`.
**Covers:** proposals §2.1 (Detective's Desk) and §3 D-9 of [`GAME_EVOLUTION_SPEC.md`](GAME_EVOLUTION_SPEC.md); findings F-1 and F-3 of that document.
**Owner decisions referenced:** D-9 (are hands ever authorship clues), D-10 (Desk persistence and privacy lifecycle).

---

## Part A — Handwriting

### A1. What is true today (verified, not assumed)

| # | Fact | Evidence |
|---|---|---|
| 1 | Every player chooses a **hand** (a font) from the cosmetic catalogue; four are owned from the first launch | `apps/client/src/state/cosmetics.ts:196-199,256` |
| 2 | That choice is uploaded as a profile cosmetic when going online | `state/online.ts:293-306`; `transport/onlineApi.ts:304-311` |
| 3 | The backend stores it per account | `backend/auth/AuthModel.kt:30`; migration `V10__profile_title_and_signature_style.sql` |
| 4 | It is **published to every member of the room**, by nickname | `RoomModel.kt:112-115`; rendered at `OnlineScreen.tsx:218` (`<bdi data-signature={member.signatureStyleId}>`) |
| 5 | Evidence packages are drawn in the **reader's own** hand, not the author's | `InvestigationScreen.tsx:266,442` — `data-signature={evidenceHand}`, from local inventory |
| 6 | Chat signatures are drawn in the **sender's own** hand and only for the local player's own lines | `ChatPanel.tsx:37,142-143` |
| 7 | Packages carry no author identity before elimination | `hostApi.ts:55-59` (`HostPackageView`: id, questions, answers) |
| 8 | After elimination they carry author and answerer nicknames — deliberately | `hostApi.ts:61-68` (`HostRevealedPackageView`) |

**Conclusion (F-1, re-verified):** handwriting is a *decorative personal choice*, publicly attached to a
named player in the lobby, and never an authorship signal on evidence. The two facts that would make it a
clue — the author's hand being on the artefact, and the reader not knowing whose hand it is — are both
false, and the second cannot be made true while fact 4 stands.

### A2. Threat model if someone tries to add the clue naively

| Threat | Mechanism | Consequence |
|---|---|---|
| **Answer key** | Author's hand on the artefact + public lobby mapping → the author's identity is one lookup away | Every "mystery 3" and "mystery 4" collapses; the game's deduction is replaced by scrolling the lobby |
| **Repeated matches** | Hands are stable per account; a group that plays weekly learns who owns which hand | The clue degrades to a name tag after two sessions |
| **Uniqueness/rarity** | Four hands, up to eight players: by pigeonhole, hands cannot be unique | Two players share a hand; the clue is ambiguous *by construction*, which is worse than absent (it produces confident wrong answers) |
| **Screenshots** | A screenshot of the lobby becomes a lookup table off-device | No client-side protection is possible; the disclosure has to be a rule, not a guard |
| **Glyph coverage** | Persian text in a Latin-only hand falls back to another typeface (see `styles/fonts.css` stack) | The visible hand of a Persian artefact depends on glyph coverage, not on the cosmetic — an accidental tell |
| **Collusion** | Two players can simply tell each other their hands | The clue is worth nothing to a coalition and everything against a stranger: it redistributes advantage, not information |
| **Metadata** | Keyboard/clipboard/locale quirks in the payload can leak authorship even if the pixels do not | The requirement is "no author id anywhere in the payload", not "no author id in the font" |

### A3. Four options (D-9), with what each costs

| Option | How it works | What it costs | What it buys |
|---|---|---|---|
| **A. Keep hands decorative (today)** | No authorship signal anywhere; the lobby keeps showing each member's hand | The brief's "evidence font as clue" idea is dropped | Zero risk, zero work; the Desk still has plenty to do |
| **B. Server-assigned per-package hands** | The engine assigns each *package* a hand at deal time, independent of any player's cosmetic; the mapping is in the Joker's database and revealed only with released evidence | New engine field + wire field; the Deal must assign 4–N hands deterministically; the lobby cosmetic stays decorative, so the two systems must never be confused in copy | A real clue: comparing two artefacts' hands is meaningful; no lobby mapping exists to exploit |
| **C. Author-bound immutable styles** | Each player's hand is fixed at account creation, hidden until the end; evidence is drawn in the author's hand | Requires hiding fact 4 (the lobby display), a new hidden-per-account asset, and an acceptance rule that the same account always ships the same hand (privacy: a stable identifier across matches) | The strongest clue, and the strongest privacy cost |
| **D. Controlled disclosure** | Package hands are random per match; the host may reveal *one* mapping at a chosen round (a public event) | New host action + a public event type; scope creep into "host authority" | Bounded, dramatic, auditable guessing with no permanent identifiers |

**[RECOMMENDED]** Start with **A** (ship nothing) if the Desk is the priority, and consider **B** only if the
play-test says players want a typographic clue. **C** creates a stable cross-match identifier, which is a
privacy decision the owner should make explicitly, not a UX one.

### A4. Visibility matrix (for whichever option is chosen)

| Fact | Owner of the fact | Before elimination | After elimination | At `FINISHED` |
|---|---|---|---|---|
| A player's chosen hand (cosmetic) | the player | public in the lobby (today) or hidden (option C) | unchanged | public |
| The hand on a package | engine (option B/C) | nobody, or the reader only if the rule says so | public with the released package | public |
| The package's author | engine | **nobody** (verified: `hostApi.ts:55-59`) | public by nickname | public |
| The Joker's identity | engine | Joker only (`WireEncoding.kt:160-170`) | gated | public (`:980`) |

**Hard requirements, whichever option wins [RECOMMENDED]:** no author identifier in any client payload,
DOM attribute, CSS class, asset filename, alt text, log line or analytics event; no per-match secret in
`localStorage` that a peer could read; no author-dependent ordering of packages in a list.

### A5. Acceptance tests (for the future implementation)

1. Walk every seat of a live match and assert no projection field names another player's author/role/hand.
2. Screenshot-equivalence: two packages by different authors render byte-identical DOM in option A.
3. Persian text in every hand renders through the fallback stack without exposing a different hand.
4. Repeated-match test: play two matches with the same accounts; in option A no artefact changes its hand.
5. Lobby-disclosure test: in colourblind, high-contrast and reduced-motion modes, the lobby never renders a
   hand next to a nickname unless option A deliberately keeps it (today it does — documented).

---

## Part B — The Detective's Desk

### B1. Purpose and the epistemic vocabulary

The Desk exists so that the game rewards *reasoning* rather than memory of six scrolling panels. Its central
design rule is that **four kinds of statement must never look the same**:

| Kind | Meaning | Source of truth | Visual contract |
|---|---|---|---|
| **Observed** | "I hold this card" | a server projection (`HostPackageView`, `publiclyRevealedPackages`) | the card chip, named by the projection's own id |
| **Claim** | "Somebody said this" | chat or a will, attributed | quote styling, always with a name and a timestamp |
| **Suspicion** | "I think this" | the player's own note | handwriting-adjacent note card, dashed edge, never counted as evidence |
| **Confirmed** | "The engine said this" | a solved mystery (`solvedSuspects`), an elimination, a verdict | the only kind allowed to use the success/ink-seal accent |

A Desk that renders all four in one style is a notepad with extra steps; the distinction is the feature.

### B2. Data model (local, versioned, per match)

```ts
/** One archived artefact. `source` is provenance, and provenance is not optional. */
type DeskCard = {
  id: string                  // stable: `${matchId}:${serverId}`
  kind: 'package' | 'revealed-package' | 'will' | 'note' | 'portrait'
  serverId?: string           // absent only for `note`
  round: number               // the round at which it became known
  at: number                  // when the seat archived it
  authorNickname?: string     // only when the projection carried it
  questionText?: string       // immutable copy; never edited in place
  answerText?: string
  note?: { text: string; updatedAt: number }   // player annotation, separate field
  pinned?: boolean
}

type DeskBoard = {
  version: 1
  matchId: string
  seatId: string
  cards: DeskCard[]
  links: Array<{ from: string; to: string; label: 'suspects' | 'answered' | 'holds' | 'wrote' }>
  updatedAt: number
}
```

Rules: **original evidence is immutable** (a copy taken from a projection and never rewritten); annotations
live in a separate field; the board is versioned like `state/storage.ts` so a future schema can migrate
rather than discard; the key is per match (`dg:desk:<matchId>`), so one case can never read another's board.

### B3. Lifecycle and retention (D-10)

| Event | Desk behaviour | Rationale |
|---|---|---|
| Match start | Empty board, seat id and match id written | A stale board is worse than none |
| Round change | Cards stay; round separator inserted | Chronology is part of the reasoning |
| Elimination | Board becomes **read-only**; the player may still read and export | A spectator keeps their notes; nobody gains new evidence |
| Reconnect / reload | Board restored from `localStorage`; cards whose provenance is no longer in the projection are marked "unverified" rather than deleted | Never silently rewrite history |
| Match ends | Board archived under the dossier if the player chooses; otherwise kept for 7 days then dropped | Bounded retention, opt-in permanence |
| Export | JSON + a plain-text rendering; no hidden fields | Portability |
| Delete | Removes the match key only; the dossier record is untouched | Explicit, narrow deletion |

**Open (D-10, owner):** whether an archive becomes account-scoped (server-stored) so it survives a device
change. That is a new private-data store with retention duties; this document does not assume it.

### B4. Permissions and threat model

| Threat | Mitigation |
|---|---|
| Notes leaking to peers | Notes never enter an intent payload, a projection, the chat, or the audit log; asserted by a test that greps every outgoing body for the note field |
| Evidence becoming public because it is in the Desk | Archiving is client-side only; publication happens in the engine (`publiclyRevealedPackages`) and nowhere else |
| Another seat reading this device's board | Per-match key + `seatId` check on load; a mismatch renders an empty board, never a stranger's |
| XSS through evidence text | Render as text nodes; never `dangerouslySetInnerHTML`; the same rule chat already follows |
| Screenshot used to prove a claim | Out of scope by design; the Desk is a private instrument, not a proof system |

### B5. UX contract

- **Mobile portrait first.** One vertical column of cards; the board is a sibling tab of the case board, not
  a replacement, so the official projection stays one tap away.
- **Keyboard:** every card focusable; ↑/↓ move within a column; `Enter` opens; `Escape` closes a card back to
  the board; the pin action is a real button with a label, not a drag.
- **Screen reader:** each card announces kind, round, and provenance ("observed, round 2, from the sealed
  package"), and the four epistemic kinds are distinct in the accessibility tree (headings + list
  semantics), not only in colour.
- **RTL:** logical properties only (`margin-inline`, `inset-inline`), no `left`/`right`; Persian numerals
  where numbers are user-visible; no mirrored glyphs for the pin.
- **Text scaling:** card text wraps at 200% zoom; no fixed heights on text containers.
- **Reduced motion:** pin/unpin animates in ≤120 ms or not at all (`prefers-reduced-motion`).
- **Low memory:** a board caps at 200 cards and 500 links, oldest unpinned first dropped with a visible note.

### B6. Wireframe (text, portrait)

```
┌──────────────────────────────┐
│  Desk        Round 2   [×]   │
├──────────────────────────────┤
│ OBSERVED   package 3         │
│  Q: who answered my Q1?      │   ← chip: projection id, round
│  A: …                        │
│  [pin] [note]                │
├──────────────────────────────┤
│ CLAIM   “Zara said …”        │   ← always attributed
├──────────────────────────────┤
│ SUSPICION   my note          │   ← dashed, never counted
│  “handwriting again?”        │
├──────────────────────────────┤
│ CONFIRMED   mystery 2 solved │   ← engine fact, only this accent
└──────────────────────────────┘
```

### B7. Acceptance tests

1. A note never appears in any outgoing request body (fetch spy over a full match).
2. A card's provenance survives a reload; a card whose projection is gone is marked unverified, not deleted.
3. Eliminated seats can read and export, and cannot add cards.
4. Two matches on one device never share a board.
5. The four kinds are distinguishable without colour (axe + a grayscale snapshot).
6. RTL and LTR renders of the same board have identical semantics (order of cards in the a11y tree matches
   visual order in both).
7. The Desk adds **no** bytes to the launch chunk: it is a lazy screen (budget: 149.1 / 152 KB today).

### B8. What this document does not decide

Whether the Desk is one screen or a tab; whether notes are shareable later (D-12 analogue); whether the
archive becomes account-scoped (D-10); whether hands become clues (D-9). Those are owner decisions, listed
in `GAME_EVOLUTION_SPEC.md` §3.
