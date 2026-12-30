# Reciprocal exchange, trusted committees, and the Public Newsstand — design specification

**Status:** **design only.** No gameplay, protocol, schema or UI change accompanies this document.
**Base:** `main` at `9d61e9d`.
**Covers:** proposals §2.2, §2.3 and §2.5 of [`GAME_EVOLUTION_SPEC.md`](GAME_EVOLUTION_SPEC.md); findings F-2, F-5, F-6.
**Owner decisions referenced:** D-11 (failure semantics), D-12 (retention after betrayal), D-13 (committee visibility and overlap), D-14 (will timing).

Three proposals, one property in common: **nothing may be disclosed to a seat that did not consent, and the
disclosure must be the server's decision, not the client's.** Everything below follows from that sentence.

---

## 1. Reciprocal evidence exchange

### 1.1 What the rules permit today

Each detective is dealt exactly one sealed package (`CANONICAL_RULES.md` §1.4). Elimination publishes the
*eliminated* player's package (`§7.1`), which is why `HostRevealedPackageView` names its author and
answerer while the live `HostPackageView` names nobody (`hostApi.ts:55-68`). There is **no** mechanism,
anywhere, for two live players to see each other's package. Exchange is new rule surface, not new UI.

### 1.2 Lifecycle

```
        offer(consent: none)          accept(consent A+B)        commit
  ┌────────────┐  ──────────►  ┌──────────────┐  ──────────►  ┌────────────┐
  │  PROPOSED  │               │   ACCEPTED    │               │ COMMITTED  │
  └────────────┘  ◄──────────  └──────────────┘  ◄──────────  └────────────┘
     │  decline      withdraw      │  expiry / disconnect / elimination
     ▼                             ▼
  DECLINED                     EXPIRED / CANCELLED
```

- **PROPOSED → ACCEPTED requires both consents.** The initiator's consent is given by proposing; the
  target's by accepting. A seat cannot accept on another's behalf, and an exchange cannot be initiated
  *and* accepted by the same seat.
- **Committed is atomic**: one transaction flips a single state row from `ACCEPTED` to `COMMITTED` and grants
  each side a *view* of the other's package. No partial disclosure exists in any state — including
  `ACCEPTED`, where neither side sees anything.
- **Negotiation precedes consent and is not modelled**: talking somebody into it is chat, and chat exists.

### 1.3 Concurrency, duplicates and failure (D-11)

| Situation | Required behaviour | Why |
|---|---|---|
| Both seats propose at once | One exchange per unordered pair per round; the second proposal joins the first as its accept | Prevents the "duplicate handshake" double-grant |
| Duplicate `accept` (retry) | Rejected by `exchangeId`; the state is already committed, the answer is the same result | Needs F-2 (an idempotency key), which does not exist yet |
| Cancel racing accept | A single conditional UPDATE decides; the loser receives the committed state, not an error page | One terminal state per exchange |
| Disconnect mid-handshake | `EXPIRED` after the offer TTL; nothing disclosed | A disconnected seat cannot consent |
| Elimination mid-handshake | `CANCELLED` (`EXCHANGE_PARTICIPANT_ELIMINATED`) | The eliminated player's package is about to be public anyway |
| Round transition mid-handshake | `EXPIRED` at the boundary | A new round is a new information state |
| Malicious target accepting repeatedly | Rate-limited per seat and per match | Abuse limit, mirroring `JoinThrottle` |

**Open (D-11):** whether an exchange *outlives* the round it began in. **[RECOMMENDED]** no: expire at the
round boundary, because the interesting decisions are round-scoped and the state machine stays finite.

### 1.4 Entitlement model

An exchange grants a **read entitlement**, not a copy:

```sql
-- shape only; no migration accompanies this document
exchange(id, match_id, a_seat, b_seat, state, created_at, expires_at, committed_at, idempotency_key)
entitlement(match_id, viewer_seat, package_id, source, granted_at)
   -- source ∈ ('deal', 'exchange:<exchange_id>', 'elimination', 'committee:<id>', 'host-release')
```

The projection adds a package to a seat's view **iff** an entitlement row exists — so "who could have seen
this, and when" is a query, not a guess. This is the same shape as the existing
`publiclyRevealedPackages` decision, made explicit.

### 1.5 Threat model

| Threat | Mitigation |
|---|---|
| One side reading before the other consents | No state before `COMMITTED` includes the other package; asserted by a projection test at `PROPOSED` and `ACCEPTED` |
| A client forging a granted entitlement | The grant is server-side; the client never sends package contents or entitlement flags |
| Replay after reconnect | Entitlements are durable rows; a reconnect re-reads the projection and gets the same answer |
| Enumeration: spamming offers to learn who is online/active | Rate limits + offers are only visible to the two seats |
| Lying about having consented (social engineering) | Out of scope by design — the server decides consent, not chat |
| Logs leaking the exchange | Audit rows carry ids and states, never package text (matches `AuditLog` practice) |

### 1.6 Acceptance tests

1. At `PROPOSED` and `ACCEPTED`, both projections contain no new package.
2. At `COMMITTED`, both do, in one state version.
3. A duplicated `accept` yields one entitlement set and the same response.
4. Disconnect/elimination/round boundary resolve to a terminal state with a named reason.
5. An exchange never grants a package the seat already held.

---

## 2. Trusted committees

### 2.1 What a committee is, precisely

A committee is a **consent graph with a name**, not a chat room: the existing private chat already covers
talking, and adding a second channel would be a moderation surface for no rule gain.

```
   A ────── B          each edge = recorded, timestamps, revocable
   │  ╲     │          membership = the vertex set at a given version
   C ────── D          disclosure follows edges, never the set
```

### 2.2 Membership lifecycle

| Step | Rule | Open |
|---|---|---|
| Create | ≥ 3 named seats; creator is a member | — |
| Invite | one seat, one open invitation; visible only to the invitee | D-13 (visibility) |
| Accept | the invitee's consent adds the vertex and **re-derives** the edge set | D-13 (does consent reset?) |
| Leave | vertex removed; edges to it are closed, not erased | D-12 |
| Join existing | requires a fresh accept from every current member, or from the inviter only | D-13 |
| Overlap | a seat may be in more than one committee; **[RECOMMENDED]** cap 2 simultaneous committees | D-13 |
| Membership change | every consent stamp older than the change becomes *stale*; stale edges disclose nothing new | D-13 |
| Committee max | 5 seats **[RECOMMENDED]** (half a ten-seat table is already a coalition) | D-13 |

### 2.3 Disclosure semantics

- Joining discloses **nothing by itself**: the committee is consent *infrastructure*; a member must accept
  an edge-level disclosure before a package is shared.
- **[RECOMMENDED]** Every disclosure is an edge event with a timestamp and a reason, timestamped, so D-12 can
  be implemented as "edges created before time T stay honoured; after T they stop".
- A Joker may be inside; nothing in the design tries to prevent that (the brief wants infiltration to be
  possible), and membership must not be published to non-members.
- Withdrawal stops **future** disclosure. It does not un-render a card the member already holds — that is
  unenforceable on a client and pretending otherwise would be security theatre (D-12, F-3 in the audit).

### 2.4 Threat model

| Threat | Mitigation |
|---|---|
| A committee quietly becoming a public list | Member-only visibility; the projection carries no committee data to non-members |
| Consent laundering (invite-then-leave-then-rejoin to keep old access) | Stale consent stamps; re-join requires fresh consent |
| A Joker reading a committee's content | Allowed by design; the counter is the game, not the transport |
| Silently changing the member set to gain access | Membership snapshot version in every disclosure record |
| Logs/analytics naming members | No committee names in audit metadata, no i18n keys with seats, no client asset names |

### 2.5 Acceptance tests

1. A non-member's projection has no committee field, ever.
2. A membership change invalidates prior consent for *new* disclosure only.
3. Leaving then rejoining reproduces no old entitlement.
4. A committee of five cannot exceed the cap, and the sixth invite fails with a named reason.

---

## 3. Public Newsstand

### 3.1 What it is, and what it must not become

A chronological public feed: round announcements, eliminated players' wills, officially released evidence,
major events. **It is a view over data the projection already has**, not a second source of truth. Two
consequences:

- No new table of "what happened" — the engine's projection is the record; a feed table would become a
  second opinion and eventually a contradiction.
- Official notices (engine facts) and player statements (wills, chat) must be visually and semantically
  distinct — the same four-kind discipline as the Desk (observed / claim).

Data available today **[CONFIRMED]**: phase and round (`roundState`), eliminations with reasons, wills
(`HostWillView`), released packages (`HostRevealedPackageView`), chat (`HostChatEvent`).

### 3.2 Ordering and replay (F-5, F-6)

The feed needs a total order that two clients cannot disagree about. Today there is **no per-match sequence
number** anywhere in the projection (F-6), so ordering is currently incidental (array order + timestamps that
come from the server).

**[RECOMMENDED]** design, not implemented:

```
feedEntry = { seq, matchId, at, kind, payload }
```

- `seq` is a per-match monotonic integer assigned **inside the same transaction** that mutates match state,
  so a will can never be ordered after the elimination that caused it by accident.
- `stateVersion` stays the coarse version; `seq` orders entries within it.
- Reconnect replays from `lastSeenSeq` and the client refuses to reorder; a gap is a signal to refetch the
  whole projection, not to guess.
- A duplicate `seq` is suppressed client-side (idempotent render), and the server never emits two entries
  with the same number.

### 3.3 Will timing (D-14)

The engine gives an eliminated detective a 45-second window (`CANONICAL_RULES.md` §7.2) and rejects wills
after `FINISHED`. Three candidate feed policies:

| Policy | Effect | Cost |
|---|---|---|
| Publish at submission | Fastest drama; a fast accuser dominates | Gives an advantage to whoever is watching most closely |
| **Publish at window close (45 s)** **[RECOMMENDED]** | One batched notice per elimination | Slight delay; matches the existing timer |
| Publish at round end | Cleanest chronology | Loses the moment; a will about round 2 arriving after round 3 starts is confusing |

### 3.4 Threat model

| Threat | Mitigation |
|---|---|
| Private exchanges or notes appearing in the feed | The feed renders only projection fields; notes are local (Desk §B4); exchange entitlements are not feed events |
| Hidden identities revealed by ordering | No author fields on un-released evidence; the Joker reveal stays gated (`WireEncoding.kt:160-170`) |
| A player-authored statement looking official | Distinct components and distinct a11y roles; official entries carry the engine's vocabulary |
| Feed used to enumerate players | Only facts the projection already contains; no presence data beyond the roster |
| Reconnect replay duplicating entries | `seq` dedupe, plus a snapshot resync when a gap is detected |

### 3.5 Acceptance tests

1. Two clients rendering the same match show the same order for every entry (property test over shuffled
   arrival).
2. A will never appears before the elimination that produced it.
3. A reconnect from `lastSeenSeq` misses nothing and duplicates nothing.
4. No entry contains a field that is absent from the caller's projection.
5. RTL/LTR: chronology reads top-to-bottom in both directions, with no mirrored time glyphs.

---

## 4. What is decided, and what is not

| Decision | Status | Blocking |
|---|---|---|
| D-11 exchange failure semantics | **open** — recommended default in §1.3 | exchange implementation |
| D-12 retention after betrayal | **open** — recommended default in §2.3 | committees |
| D-13 committee visibility, cap, consent reset | **open** — recommended defaults in §2.2 | committees |
| D-14 will timing | **open** — recommended default in §3.3 | Newsstand |
| Idempotency key on intents (F-2) | **required before any of this ships** | exchange + committees |
| Per-match `seq` (F-6) | **required before the Newsstand** | Newsstand |

Nothing in this document is approved. The three features share one prerequisite that is pure engineering and
needs no owner decision: **a client-generated intent id, validated server-side** — see
[`ENGINEERING_HARDENING.md`](ENGINEERING_HARDENING.md) §1.
