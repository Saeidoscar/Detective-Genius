# Engineering hardening — F-2 to F-9

**Status:** design, with measurements. **No production code changed in this pass.**
**Base:** `main` at `9d61e9d`.
**Source of the findings:** [`GAME_AUDIT.md`](GAME_AUDIT.md) §5.2 (F-1…F-9) and
[`GAME_EVOLUTION_SPEC.md`](GAME_EVOLUTION_SPEC.md) §5.
**Covers:** F-2 (idempotency), F-3 (provenance), F-5 (process-held clock), F-6 (broadcast ordering),
F-7 (launch budget), F-8 (what CI proves), F-9 (device checklist → `docs/qa/DEVICE_CHECKLIST.md`).

Each section says the same three things: **what is true**, **what it would take**, and **why it is not in
this PR**. The last one matters: this mission authorises research and behaviour-preserving patches, and a
protocol migration does not qualify without the owner's approval.

---

## 1. F-2 — intent idempotency

### 1.1 What is true

`callId` in the code is **Ktor's request-correlation id** (`MatchRoutes.kt:12`, `AuditLog.kt:28`), used for
log correlation and stored on audit rows — not a dedupe key. Intents are protected from duplicates only by
*state* guards inside the engine: a second `questions` submission after the phase advanced is refused because
the phase is wrong, not because the request is known.

That is adequate today, because a duplicate is refused by the rules. It stops being adequate for the
social layer: "accept this exchange" or "consent to this disclosure" has no phase that changes under a retry
inside the same second, and a double-apply is a double disclosure.

### 1.2 Design

```
IntentKey = { accountId, matchId, action, clientSeq }
record: id, key, payloadHash (sha-256 of the canonical intent body), state, resultRef, createdAt
```

1. **Client generates** a `clientSeq` (monotonic per seat per match), sent with every intent. It is scoped by
   the authenticated account — never trusted from the body alone.
2. **Server derives** the full key from the *authenticated* identity, the match from the URL, the action from
   the route, and the client's sequence. A seat cannot spend another seat's key.
3. **Hash the canonical payload.** Same key + same hash → return the stored result (idempotent retry). Same
   key + different hash → `409 IDEMPOTENCY_REUSE` (an attack or a bug; never silently apply).
4. **Atomic**: insert the key and apply the effect in one transaction, with a unique constraint on the key.
   The insert is the lock; a concurrent duplicate blocks or fails and then reads the first result.
5. **Retention**: keys older than the match's lifetime + 24 h are removed by housekeeping (the repository
   already has `Housekeeping.kt`), bounded per seat.
6. **Replay**: after a reconnect the client resends unacknowledged intents with the same `clientSeq`; it gets
   the same answers and cannot double-apply.
7. **Version compatibility**: the field is optional at the protocol level (absent → today's behaviour), so a
   V-1 client is not broken. That is the only reason this could ship without a coordinated migration.
8. **Abuse limits**: `RateLimiter.kt` already bounds intent rate; the key store must also bound keys per
   seat (e.g. 256 per match) so a hostile client cannot grow the table.

### 1.3 Why it is not implemented here

- It changes the wire protocol on both sides (optional field, but real), and this mission forbids "unapproved
  client/server protocol migration".
- The backend suite (230 tests) cannot run in this environment (no JVM/Docker/PostgreSQL — see §6), so a
  server change would be pushed **unverified**, which is worse than a design.
- The social layer that needs it is itself undecided (D-11…D-13).

### 1.4 Test matrix for when it is approved

| Case | Expected |
|---|---|
| Duplicate identical request | Same response body, one state change |
| Same key, different payload | `409`, no state change |
| Two seats racing the same *action* (different keys) | Engine decides; one wins, one gets a rule refusal |
| Key from seat A used by seat B | Rejected; keys are account-scoped |
| Retry after expiry of the key record | Treated as a new request; documented window |
| Reconnect with unacknowledged intents | Each applied once |

---

## 2. F-3 — provenance boundary

**What is true.** Pre-elimination packages carry questions and answers only — no author, no answerer
(`hostApi.ts:55-59`). Post-elimination, `HostRevealedPackageView` carries `authorNickname` and
`answererNickname` deliberately (`hostApi.ts:61-68`), because the rules publish the eliminated player's
package (`CANONICAL_RULES.md` §7.1). The server computes both from the engine's view; the client does not
decide.

**What it would take.** Any Desk/exchange feature must reuse the *same* two shapes rather than inventing a
third: an un-released package is anonymous, a released one is attributed. The projection already enforces
this through two allowlists (`EngineMatch.kt:98-105`), so the work is a test obligation, not a design.

**Test obligation [RECOMMENDED].** Add (when the feature exists) a test that walks every seat at every phase
and asserts: (a) no unreleased package in any projection carries an author field; (b) a released package
carries exactly the fields `HostRevealedPackageView` names, in both locales; (c) the Joker's database never
appears outside the Joker's own projection. The single-Joker version of (c) already exists; (a) and (b) do
not.

---

## 3. F-5 — the round clock is process-held

**What is true.** `RoundClock.kt` ticks only the matches *this process* has restored, and restores a match
the first time it is read. That is correct for the deployed shape — one replica, stated as a deliberate limit
(ONL-5, ONL-15) — and it means a restart delays ticking until somebody looks.

**What durable deadlines would take, if the owner ever wants a second replica:**

| Concern | Design |
|---|---|
| Storage | A `deadline` column on the match row, written when the round starts (same transaction as the phase change) |
| Ownership | A lease: `(match_id, owner_id, expires_at)`; only the leaseholder ticks that match |
| Recovery | On restart, read deadlines where `deadline < now()` and resolve them before serving reads |
| Duplicate resolution | Timeout resolution is idempotent by round number — the engine already takes `targetRound` for exactly this reason (`ENGINE-03` in `ENGINEERING_AUDIT.md`) |
| Safety | Never resolve a deadline twice: a resolved round records `resolvedAt` |

**Why not now.** Multi-replica deployment is explicitly out of scope, and adding a lease to a single-replica
system adds a failure mode (an expired lease with no successor) for no present gain.

---

## 4. F-6 — broadcast ordering

**What is true.** The projection is pulled per seat and the socket only nudges (`MatchService.kt:54`,
`MatchHub.kt`). There is no per-match sequence number in any event type, so two clients can order "released
evidence" and "a will" differently if both arrive in the same flicker of the same version.

**Design** (fuller version in `SOCIAL_LAYER_SPEC.md` §3.2): a per-match `seq` assigned in the same
transaction as the state mutation; `stateVersion` stays coarse; reconnect replays from `lastSeenSeq` and a gap
triggers a full resync rather than a guess. **Do not** rewrite the socket protocol for this — the sequence is
a field on entries the client already renders.

**Why not now.** It is only needed by the Newsstand, which is undecided, and it touches the match write path,
which cannot be tested in this environment (§6).

---

## 5. F-7 — the launch budget, measured

Current graph (`npm run build`, `node scripts/check-budget.mjs`, this session):

```
137.4 KB gz  index-*.js          ← launch
 11.6 KB gz  index-*.css         ← launch
149.1 KB gz  launch payload      (budget 152)
 36.1 KB gz  deferred chunks     (budget 40)
 45.2 KB gz  engine chunk        (budget 60)
```

The lazy boundaries that exist today, and what each is worth:

| Chunk | Size | What it is |
|---|---|---|
| `OnlineScreen` | 10.5 KB | room discovery, quick match, invitations |
| `InvestigationScreen` | 4.2 KB | the case board |
| `SignatureEditor` | 3.0 KB | studio leaf |
| `SettingsScreen` | 2.9 KB | the only home of language/theme now |
| `ArchiveScreen`, `HistoryScreen`, `ProfileScreen`, `StudioScreen` | 2.2 / 2.1 / 1.9 / 1.2 KB | hub shelves |
| `dataExport` | 1.4 KB | export helper |
| `SetupScreen`, `LocalScreen`, `FinishedScreen`, `LobbyScreen`, `QuestionsScreen` | 1.1 / 1.1 / 1.0 / 0.9 / 0.8 KB | first-run, seating, verdict, lobby, authoring |
| `ChoiceDrawer` | 1.1 KB | shared by investigation/chat/seating (loaded with them) |

**Rules for anything new (Desk, Newsstand, Grand Archives UI):**

1. A new screen is a **lazy** screen. The launch chunk is 2.9 KB from its budget; an eager screen of any
   realistic size fails the gate.
2. Shared components move into deferred chunks only if *every* consumer is deferred; `ChoiceDrawer` is the
   counter-example (chat is on the launch path).
3. Locale strings are the largest single launch cost and are **not** split today: both languages ship in the
   launch chunk. Splitting one locale behind a dynamic import is the single biggest available win (~2 KB of
   the launch payload), but it changes how `setLanguage` resolves and would touch every test that switches
   language — a separate, reviewable change, not a rider on this one.
4. Budgets are not moved to fit a feature (`check-budget.mjs` stays at 152/40/60).

---

## 6. F-8 — what CI proves, and what this environment cannot

| Suite | Where it runs | Ran here |
|---|---|---|
| Client (Vitest, 340 tests) | CI *and* locally | ✅ 48 s |
| `scripts/verify-suites.sh --js` | CI *and* locally | ✅ 11 s |
| Coverage (branch floor 84%) | CI *and* locally | ✅ 84.37% |
| Kotlin engine + networking + HTTP host suites | CI (`verify-suites.sh`, needs a JDK + kotlinc) | ❌ no JVM here |
| Backend (Ktor + PostgreSQL, 230 `@Test`) | CI job *Backend*, `postgres:17.2-alpine`, Java 21, Gradle 8.14 | ❌ no Docker/PostgreSQL/JDK |
| Deployment drill (image, proxy, restore) | CI job *Deployment* | ❌ same |
| PWA behaviour (real Chromium) | CI job | ❌ locally it needs the harness's browser; not attempted |
| APK reproducibility | CI job | ❌ needs the Android SDK |

**Consequence for this mission:** every statement in these documents about the backend or the engine is a
**reading of the code**, not an execution. Where a claim needed execution, it was either skipped or labelled
CI-only. Nothing in this PR was pushed as "verified locally" that was not run locally.

---

## 7. F-9 — the device checklist

Moved to its own file, because it is meant to be executed and filled in rather than read:
[`docs/qa/DEVICE_CHECKLIST.md`](qa/DEVICE_CHECKLIST.md). It carries an evidence field per step and a rule that
an unperformed step is recorded as **not run**, never as passed.

---

---

## 8. SEC-01 — the signing identity (substantiated here, without printing a secret)

The mission asked for the signing-key compromise report to be investigated **without exposing a credential**.
This section records what is true, what has changed since `docs/ENGINEERING_AUDIT.md` was written, and what it
means for releases. **No secret value appears in this document.**

### 8.1 What is true today (verified by inspection)

| Claim | Verified | How |
|---|---|---|
| The V1 release keystore is committed | **yes** — `keystore/detectivegenius-release.jks` is in the tree | file presence (`ls keystore/`), not opened |
| A literal password fallback remains in the Android build | **yes** — `app/build.gradle.kts:28-30` uses `storePassword`/`keyAlias`/`keyPassword` with an environment variable **and a hard-coded fallback literal** | a pattern match for `?: "<literal>"`, value redacted |
| `build-apk.sh` still hard-codes the password | **no longer** — the script reads its signing values from `DG_*` environment variables; no `${VAR:-literal}` default carries a password | a scan of `${…:-…}` defaults and literal fallbacks, values redacted |
| The key is in public history | **yes** — a committed keystore is public by definition; a literal in a committed file is public even after removal | git history |
| The V2 test APK uses this key | **no** — V2 signing reads `DG_UPLOAD_*` from the environment and refuses to build without it | `README.md` "Warning" block; release config |

**So SEC-01 is partially remediated, not closed.** The script half is fixed; the committed keystore and the
Gradle fallback are not. The signing identity for `com.detectivegenius` (V1) must still be treated as
compromised; `com.detectivegenius.online` (V2 test) is signed with debug material and is not a production
lineage.

### 8.2 Release implications

1. **No production update may be signed with the V1 upload key.** Anyone with the repository can sign an APK
   that Android and Play would accept as an update to V1.
2. **The frozen V1 1.0.1 artefacts stay frozen.** They exist to prove reproducibility
   (`scripts/phase-m8-retire-v1.mjs`); re-signing or rebuilding them with a new key would destroy the only
   evidence that the published bytes are the built bytes.
3. **Rotation is a console operation, not a commit:** Play App Signing enrolment, a new upload key generated
   on hardware the owner controls, and a new signing lineage accepted in the Play Console. The procedure is
   in [`security/KEY_ROTATION.md`](security/KEY_ROTATION.md) and is **not executed** — it is an owner action
   with a waiver expiry of 2027-01-31 (`scripts/known-secret-findings.allowlist`, entry `SEC-01-KEYSTORE`).
4. **Until rotation:** the waiver is honest rather than green. `scripts/check-secrets.sh` reports 5 known
   findings, all waived and unexpired; that is a bounded acknowledgement, not a clean bill.
5. **The remaining code fix is small and safe** (remove the Gradle literal fallback so the build fails without
   `DG_*`), but it changes how the V1 build behaves when the variables are absent — which is exactly the
   reproducibility guarantee CI defends. It belongs in a dedicated PR with the release checklist, not in a
   research pass.

## 9. Summary

| Finding | Nature | This PR |
|---|---|---|
| F-2 idempotency key | protocol addition | design + test matrix; **not implemented** (§1.3) |
| F-3 provenance boundary | test obligation | design; depends on the feature |
| F-5 durable deadlines | architecture | design; out of scope while single-replica |
| F-6 per-match sequence | match write path | design (Newsstand §3.2) |
| F-7 launch budget | measurement + rules | measured, rules written; no code change |
| F-8 CI vs local | evidence hygiene | documented above |
| F-9 device parity | process | executable checklist added |
| SEC-01 signing identity | owner action | substantiated (§8), partially remediated, **still open**; no credential printed |
