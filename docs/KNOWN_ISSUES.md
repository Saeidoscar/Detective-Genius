# Known issues and deferred work

Everything below was checked against the repository rather than remembered, and
is either (a) a real defect, (b) a claim we are not yet entitled to make, or (c)
work consciously postponed. Items that a merged change resolved stay listed, marked
✅ **CLOSED** with the date and the command that proves it — a register that loses
its history cannot show whether a claim was ever earned.

**Severity** — `blocker`: stops a release claim · `high`: breaks a shipped flow or
a stated guarantee · `medium`: degrades quality or hides a risk · `low`: cosmetic
or future-proofing.

**Review delta (2026-12-22):** the embedded HTTP server now issues random
player-session tokens, rejects unauthenticated guest polls/actions, restricts
host sync routes to loopback, and returns no guest state until a public projection
is published. The V1 host does not yet publish a per-player projection; therefore
V1 cross-device play is not considered usable or verified in this source
snapshot. See [`OWNER_ACTIONS.md`](OWNER_ACTIONS.md) for the actions only the owner can take.

| Area | Open | Of which blockers |
|---|---|---|
| Security & release | 3 | 2 |
| Decisions owed by the owner | 2 | 1 |
| Verification gaps (claims not yet earned) | 6 | 2 |
| Engine & protocol | 6 | 0 |
| Client | 7 | 0 |
| Language & content | 1 | 0 |
| Repository hygiene & docs | 3 | 0 |
| Testing & CI | 5 | 0 |
| Platform coverage | 1 | 0 |
| **Total** | **34** | **5** |

Fourteen register items are marked closed: SEC-04, CLI-4, CLI-7, CLI-10, I18N-1,
I18N-3, I18N-4, REPO-3, REPO-5, TEST-5, PLAT-2, ENG-11, and owner decisions
D-3/D-5. GitHub currently carries **38** open issues, while
this local register now counts 34 open entries after the 2026-12-22 security
review reopened ENG-2 and CLI-2; reconcile hosted issue status and this register
before the next release review. Owner-only work — signing, Play Console, a device
pass, iOS, money — is collected with exact commands in
[`docs/OWNER_ACTIONS.md`](OWNER_ACTIONS.md).

**Every entry below has a GitHub issue**, so the register stays the narrative and the
issues are the work items. Index: [#92](https://github.com/Saeidoscar/Detective-Genius/issues/92) — a snapshot taken when 44 were filed; this register is authoritative and items added later (TEST-7 → [#95](https://github.com/Saeidoscar/Detective-Genius/issues/95), PAR-1 → [#101](https://github.com/Saeidoscar/Detective-Genius/issues/101), D-6 → [#102](https://github.com/Saeidoscar/Detective-Genius/issues/102)) appear here first.
Labels and milestones are applied by [`.github/scripts/apply-triage.sh`](../.github/scripts/apply-triage.sh),
run by the `Triage` workflow: the token that filed the issues could create them but not
modify them (HTTP 403 on PATCH), while the repository's own Actions token can. Severity is
always stated in the issue body too, so the text stands on its own.

---

## 1. Security & release

**SEC-01 — The V1 keystore is committed and its password is in the build script.** `blocker` · *waived to 2027-01-31*
`build-apk.sh` and `app/build.gradle.kts:28,30` contain `<V1 release password>`, and the keystore is in the index. Anyone with repository read access can sign as the shipped app. Waived with a date rather than fixed, because rotation is an owner decision (Play App Signing), not a code change. → **M7**, owner decision **D-2**.

**SEC-02 — V2 has no upload key, so no signed release can be produced.** `high`
M7 built and exercised the release path (`release.yml` + a dry-run job that signs with a throwaway key and verifies the certificate on every PR touching the shell), so the *mechanism* is proven. What is missing is the key itself: no `DG_UPLOAD_*` secret exists, so the workflow correctly refuses. Owner action — [docs/RELEASE.md](RELEASE.md) §1–§3.

**SEC-03 — Cleartext LAN HTTP exposes bearer sessions and game data.** `blocker` · *TLS/pairing not implemented*
The Android network security config permits cleartext for the LAN server. Session credentials now use `Authorization` rather than URLs or request bodies, but HTTP does not encrypt traffic; a peer able to observe the LAN can capture/replay a bearer token and read game data. Implement authenticated TLS or trusted certificate pairing and verify it on physical devices before launch. The app-wide cleartext grant also remains broader than the LAN use case.

**SEC-04 — No dependency or supply-chain scanning.** `medium` · ✅ **CLOSED (2026-12-17)**
**.github/dependabot.yml** now watches `apps/client`, `tests/pwa`, `tests/local-multiplayer` and the Actions themselves, and the client CI job runs `npm audit --omit=dev --audit-level=high` against the *shipped* tree (dev-only advisories do not gate: they never reach a phone, and gating on them teaches everyone to ignore the gate).
*Evidence:* `cd apps/client && npm audit --omit=dev --audit-level=high` → exit 0 with one **moderate** advisory (`i18next < 26.3.4`; the major upgrade is tracked in OWNER_ACTIONS). The full audit still reports dev/test dependency advisories; see `TODOLISTFINAL.md` for current counts and triage.

---

## 2. Decisions owed by the owner

**D-2 — Key rotation path.** `blocker` for release. Play App Signing enrolment + a new upload key, with lineage documented. Nothing in M7 can complete without it.

**D-3 — iOS scope and timing.** `high` · ✅ **CLOSED (2026-12-17) — answered: iOS leaves the 2.0 promise**
Recorded as [ADR-0011](architecture/decisions/ADR-0011-ios-and-desktop-scope.md). V2 ships for Android and web; the client stays platform-neutral so adding iOS later is packaging, not a rewrite. V-3 (#56) and PLAT-1 (#90) are **parked**, not fixed: they stay open as "not planned for 2.0". Nothing in the code changed, and the docs must still never imply iOS support exists.

**D-6 — M8's deletion step would delete the shipped app.** `high` → **M8**, [#102](https://github.com/Saeidoscar/Detective-Genius/issues/102)
Plan §M8 step 4 lists `index.html` and `design-system/` for deletion. `index.html` *is* V1 — bundled into `assets/www` and booted by the jsdom suite — and `design-system/` is passed to `kotlinc` by `build-apk.sh`. Either deletion breaks the APK build and contradicts "V1 stays buildable". Recommended: keep both under `legacy/`, delete only the unreachable Compose layer and `web-preview/server.js`, and read the one-rules gate as *one live implementation with V1 archived*. Rehearsed by `scripts/phase-m8-retire-v1.mjs --rehearse`; nothing is moved until the owner answers.

**D-5 — Confirm Persian-first default.** `low` · ✅ **CLOSED (2026-12-17) — confirmed by the owner**
The behaviour stays as implemented: default `fa`, a stored choice wins, an `en*` browser gets English, `fallbackLng: false`, and `resolveInitialLanguage` is the only place that decides (tested). Also recorded in [ADR-0011](architecture/decisions/ADR-0011-ios-and-desktop-scope.md) §4, so the next person does not reopen it as a bug.

---

## 3. Verification gaps — claims we are not entitled to make yet

**V-1 — ✅ CLOSED (2026-12-20).** The engine now executes on Kotlin/JS and Kotlin/Wasm under
Node, running the JVM suite's own 23 test groups on both. See
[ADR-0010](architecture/decisions/ADR-0010-engine-executes-off-jvm.md). It found a real
defect on the way (`kotlin.assert` is JVM-only; eight call sites relied on it).
Integration is now done for the offline mode: the React client loads the engine built for
JavaScript and runs a whole pass-the-phone case on it (**CLI-6**). Kotlin/Wasm remains the
unused half of the decision — nothing in the client calls it — so the Wasm path is proven
to execute but carries no product surface yet.

**V-2 — The shell has never run on a device.** `blocker` for M5's gate
Verified in CI: package identity, compilation, APK production. **Not** verified: both APKs installing side by side, V1 data surviving an install/uninstall of V2, and native HTTP actually reaching a host phone on a real Wi-Fi. Tracked as **M5-1**.

**V-3 — iOS.** `high` · *parked by D-3 (2026-12-17)*. No build, no device, nothing to verify, and no longer promised for 2.0. Do not describe V2 as cross-platform. Reactivating it is a new ADR, not a bug fix.

**V-4 — The web build has no multiplayer at all.** `high`
M4 established that a PWA cannot reach a LAN host, and the relay backend does not exist. So today the web build can host nothing and join nothing — the join UI is deliberately absent, and "create room" leads to a lobby with no host (CLI-4).

**V-5 — Host address discovery is manual.** `medium`
`hostIp` in the protocol defaults to a hardcoded `192.168.43.1` (the Android hotspot default) and is not trustworthy. There is no mDNS, no QR code, no "one-tap connect"; guests type an IP. V1 shipped a discovery/beacon flow whose mechanism was never located in the codebase (`localDiscoveryManager` grep found nothing).

**PAR-1 — 0 of 21 parity rows have been played on a device.** `blocker` for M8, [#101](https://github.com/Saeidoscar/Detective-Genius/issues/101)
The checklist is now data (`docs/qa/parity-checklist.json`), the matrix is generated from it, and a CI gate fails if a claim stops being supported — but **no row has been executed on a phone**: 1 missing, 23 partial, 2 verified in CI only. V2 now has eight screens and a full game loop, but the loop has never been played on hardware, and a phone still cannot host (#125). The procedure is written (`docs/qa/PARITY_RUNBOOK.md`) and one session closes V-2, M5's device gate and this. Until then nothing may describe V2 as a replacement for V1.

**V-6 — Poll cost is unmeasured.** `medium` · *measured + server half done 2026-12-17*
`scripts/measure-poll-cost.mjs` builds the state the host actually sends (fields copied from `initialGameState` in `index.html`) and reports bytes on the wire: at 1 Hz, an 8-player table mid-investigation pulls **252 MB/hour** through the host, 32 MB/hour per guest. See [`docs/qa/NETWORK_COST.md`](qa/NETWORK_COST.md) for the table and the ranked fix (`ETag`/`304` first). The server half is now implemented: `/api/poll` answers `304 Not Modified` when the caller echoes the state `ETag` in `If-None-Match`, so an unchanged board costs a header-only response instead of ~9 KB. It is opt-in — V1 never sends the header, so V1 still receives full responses — and the V2 client sends it. *Evidence:* `PASS http-server` (`testPollIsConditionalOnTheStateFingerprint`), `http-transport.test.ts` "conditional polling" (304 counts as healthy, recovers a broken link). Still unmeasured: battery, radio wake-ups and TCP setup per poll, which need a phone (`dumpsys batterystats`).Every poll is a new TCP connection (`Connection: close` on the host's responses) at 1 Hz per player. For 8 players over a phone hotspot this is unquantified in battery and radio wake-ups. Measure before choosing an interval.

**V-7 — The deployment has never served a real domain.** `medium` · *Phase 9*
Phase 9 built the shape and proved it in a container: `backend/Dockerfile` builds and runs, Caddy's
configuration is in `deploy/prod/Caddyfile`, and the production compose file validates. What no run
proves is certificate issuance, the HTTP→HTTPS redirect and the WebSocket upgrade **through a real
proxy on a real hostname** — that needs a domain and a host, which is the owner's (`OWNER_ACTIONS.md`).
Nothing may be described as "deployed" until a browser loads it over HTTPS.

**V-8 — The backup has never left the host.** `medium` · *Phase 9*
`scripts/ci/restore-drill.sh` proves a dump restores into an empty database with the same schema and
the same row counts, on the same machine, on every push. It does not prove a schedule exists, that a
copy exists somewhere else, or that a restore fits in an acceptable outage. [`DEPLOY.md`](online/DEPLOY.md)
§5 says what the operator must add; until then the recovery point objective is "whatever was dumped
by hand".

**V-9 — The image is not published, signed or scanned.** `medium` · *Phase 9*
CI builds the image and runs it (start, migrate, serve, shut down), but nothing pushes it to a
registry, signs it, or scans its layers for known vulnerabilities. `SERVER_IMAGE` in the production
compose file is therefore a value the operator has to build and host themselves.

**ONL-18 — A single-label peer name is resolved on the request path.** `low` · *Phase 9*
When the engine reports the peer as a name rather than an address (Netty does this for loopback on
some connections), `clientKey()` resolves it — single-label names only, once per name, cached. That is
what makes a trusted-proxy deployment work at all, and it leaves one narrow door: whoever can publish
a *single-label* name that resolves to the proxy's address would be treated as the proxy. No DNS-based
reverse record can reach it (dotted names are refused), so exploiting it needs control of the host's
own name resolution, which is a compromised machine already. The trade is deliberate: refusing to
resolve made a correctly configured deployment silently share one rate-limit bucket.

---

## 4. Engine & protocol

**HOST-01 — Joker identity and private match data require per-player projections.** `high` · *fail-closed server boundary added 2026-12-22; integration remains open*
Guest endpoints no longer fall back to private host state. Before a projection is published they return `{}`; afterward they serve only the published projection. The regression test proves a private state containing `jokerPlayerId` cannot be read from guest endpoints.

Not complete: V1 does not publish a projection, and a single global projection cannot safely deliver each player's sealed package/private chat. Consequently V1 LAN guests currently have no usable state, and the feature is not verified. Implement per-player projections from the canonical engine and wire them into the host. Do not restore the unsafe full-state fallback. See [API_CONTRACTS.md](architecture/API_CONTRACTS.md) §0 and [TODOLISTFINAL.md](OWNER_ACTIONS.md).

**ENG-1 — Temporary JVM shims sit inside `networking`.** `medium`
`networking/src/main/kotlin/kotlinx/coroutines/flow/StateFlow.kt` and `platform/JvmLock.kt` exist only so `DetectiveClient` compiles off-Android. They shadow real library APIs and must not reach the V2 engine.

**ENG-2 — `/api/join` identity and rejoin contract.** `low` · **token-bound behavior implemented; device verification open**
The server returns a random `sessionToken`; an existing `playerId` is reusable only when the token matches. `/api/poll` and `/api/action` reject missing or invalid tokens, and rejected actions do not enter the host queue. Clients now send tokens in the `Authorization` header. The V1 client keeps the token in memory for its LAN session. Process-kill resume and physical-device reconnect are not yet verified.
*Evidence:* `bash scripts/verify-suites.sh --kotlin` → `PASS http-server`, including server-token issuance, occupied-ID impersonation rejection, missing/invalid-token rejection, rejected action queue check, and authenticated poll/action. Physical-device reconnection remains unverified.

**ENG-3 — The host state has no authoritative elimination or timer fields.** `high`
`isEliminated` and `secondsLeft` are not sent. V1 derives elimination from `wrongGuesses` vs `maxMistakes` — a rule — so the client may not compute it. Until the host sends explicit flags, the client cannot render elimination or countdown honestly.

**ENG-4 — The phase contract is only half verified.** `medium` · *client half done 2026-12-17*
The client now renders all four phases in tests (`language.test.tsx` covers `lobby`, `investigation` and `finished`; `parseMatchView` rejects an unknown phase rather than defaulting). What is still unverified is the *host* half: only `lobby` has ever been observed coming out of a real host. Needs a device session.Observed in real payloads: `lobby`. The client accepts `lobby | investigation | answering | finished`; the last three are assumed from the V1 UI, not observed from the host.

**ENG-11 — The HTTP server read request bodies as characters, so Persian requests were dropped.** `high` · ✅ **CLOSED (2026-12-17)**
`handleClient` wrapped the socket in a `BufferedReader` and then read `Content-Length` **characters**. `Content-Length` is a **byte** count. Persian letters are two bytes each, so the loop waited for characters the client was never going to send, sat on the 8 s `soTimeout`, and the request died with no response at all. Measured one request at a time against the real server, before the fix: `{"nickname":"سارا"}` (39 bytes) → no response, dropped after ~16 s; `{"nickname":"Sara"}` (35 bytes) → `200` in 7 ms. Persian is the app's default language, so this was the ordinary path — a Persian nickname, chat line or deduction never reached the host — and it was invisible to every test because they were all ASCII. The same function had a second, intermittent defect on the same socket: the 1 MB refusal answered `413` and closed *while the client was still uploading*, so the client got a reset mid-write (`IOException: Error writing to server`). That is why `Regression suites` went red on `main` and on #120 while passing on a fast laptop — a race in `testPayloadLimitStillHolds`, not a slow test.
*Fix:* request line and headers are read as bytes (`ISO-8859-1`, which is what HTTP says headers are), the body is read as exactly `Content-Length` **bytes** and decoded as UTF-8, and a refused body is drained (capped at 4 MB, 2 s) before the socket closes.
*Evidence:* `scripts/verify-suites.sh --kotlin` → `PASS http-server`, now including `testPersianBodiesAreReadByTheirByteLength` (Persian join and chat answered in under 2 s, text intact) and `testRefusingAHugeBodyDoesNotWaitForIt` (a 10 MB claim with no body still answers `413` promptly), with the over-limit upload repeated three times. Three consecutive full runs of the suite passed here; the same suite failed roughly one run in five before.

**ENG-5 — V1's rules still live in `index.html`.** `high` (duplication risk) → **M8**
10,678 lines still contain the JS formulas. The M8 gate is `grep -r "ceil(N" apps/ → 0 hits`.

---

## 5. Client

**CLI-1 — No routing.** `low`. Three screens switched by a `switch` in `App.tsx`. Acceptable at this size; revisit before deep links.

**CLI-2 — Resume after process kill does not yet resume the authenticated seat.** `high` · *partially implemented*
`src/state/resume.ts` persists host address, nickname, the player ID and room code, but not the new server-issued session token. The transport therefore cannot prove ownership of the old seat after process death. Do not persist bearer credentials casually; design a safe token storage/rotation flow and verify it on device. No match state is cached.

**CLI-3 — One flow is unbuilt, and everything else is unplayed.** `high` · *narrowed (2026-12-23, again 2026-12-23)*. Present: onboarding, home hub (V1's three mode cards), the dossier (call-sign, motto, signature, visibility preview, all 22 V1 avatars kept and the studio's catalog over them, a record derived from finished cases, the question archive), the question archive (named sets of exactly three, export/import), the match record (versioned, statistics, export and validated merge), the customization studio (frames, backdrops, titles, reaction sets, chat wallpaper, envelopes, letter papers, signature), settings in seven sections, lobby, question authoring, answering, the case board, chat, victory, a runnable host, **and a complete pass-the-phone case on one device**. Absent: resume of a live match (RESUME-1); the campaign has no engine in either version. Nothing on this list has been played on a phone (PAR-1).

**CLI-4 — "Create room" is a dead end.** `medium` · ✅ **CLOSED (2026-12-17)**
The control is disabled and described: hosting *from this device* does not exist yet. A button that opens an empty lobby was worse than one that explains itself. Since 2026-12-17 a room can be hosted from a computer (`scripts/run-v2-host.sh`), and the note can point there while the in-app host (#125) is built.
*Evidence:* `screens.test.tsx` → "does not offer to host a room this build cannot host" (disabled, `toHaveAccessibleDescription`, click leaves the screen on home).

**CLI-5 — `InMemoryTransport` is only reachable from tests.** `low`. Correct today; note it so it is not mistaken for a production path.

**CLI-6 — Pass-the-phone mode.** `high` · ✅ **CLOSED (2026-12-23)**
A whole case plays on one phone with no host and no network. `packages/engine-core` is built for
JavaScript into `apps/client/src/engine/generated/engine.js` (committed, reproducible, and checked
for staleness in CI by `scripts/build-local-engine.sh --check`); `LocalTable` is the host side of
that build and `LocalPassAndPlayHost` drives it from the client. The screens did not change: the
local host speaks the same intents and returns the same projections as `HostHttpGateway`, both
encoded by the one `WireEncoding` allowlist in `commonMain` — so V2 still has exactly one
implementation of its rules, and the offline game cannot drift from the online one.
`local-game.test.ts` plays six seats through questions, anonymous answers, the dealt packages, four
deductions, the Joker's database and a detective victory. Budget: the engine is a lazy chunk of
42.2 KB gz with its own allowance, so the initial payload stays at 117.6 KB of 150 KB.
*Not claimed:* played on a physical phone (PAR-1).

**CLI-7 — A dropped poll is silent.** `medium` · ✅ **CLOSED (2026-12-17)**
The transport now reports link health (`connected` / `unstable` / `offline`) on `subscribeStatus`; two consecutive failures show "unstable", five "offline", and a successful poll clears it. Retries back off 1×2×4×8 s (capped at 8 s) so a host that walked out of range is not hammered. A `409` on an action triggers one re-join, which is what a guest expects. `ConnectionBanner` renders it as a polite live region inside a room only.
*Evidence:* `http-transport.test.ts` (status transitions, backoff counts 3 polls in 60 ms instead of 6, one re-join on 409, previous id offered at join), `screens.test.tsx` + `a11y.test.tsx` for the banner.

**CLI-8 — Bundle budget headroom is finite.** `low` · *re-measured (2026-12-23)*. 117.6 KB gz of the
150 KB initial budget, plus the pass-the-phone engine as a separate lazy chunk of 42.2 KB gz against
its own 60 KB allowance (`npm run build && node scripts/check-budget.mjs`). Splitting the two numbers
was deliberate: the engine is the one thing that is allowed to be large, and it may not borrow the
launch budget to hide in. What is still not in either number: the campaign scenarios (no engine
exists in either version) and the remaining V1 screens.

**CLI-9 — Accessibility and RTL composition unaudited.** `medium` · *partially addressed 2026-12-17*
Now automated: every control has an accessible name, every input a `<label>`, ids are unique and every `aria-*` reference resolves, headings are one h1 then an h2 per screen, `aria-label`s are translated (an English label on a Persian screen was invisible to the purity test and audible to a screen reader), the room-code label no longer hard-codes English, and the link-health banner is a polite live region. A visible `:focus-visible` ring was added for keyboard users on the web build. **Not** done, and not claimable from jsdom: a TalkBack/VoiceOver pass, a real focus-order review, and a contrast measurement — those need a device and an owner session.

**CLI-10 — No error boundary.** `low` · ✅ **CLOSED (2026-12-17)**
`ErrorBoundary` wraps the screens inside `App`, below the offline and link-health banners so a crash cannot take the one message that explains the connection with it. The fallback says the screen failed and that the match is *not* lost (the host holds it), logs the error with its component stack to the console, offers a retry, and clears itself when the screen changes. There is no crash reporter behind it, so the console is the only channel — stated rather than implied.
*Evidence:* `src/test/error-boundary.test.tsx` (5 cases: message + log, translated, retry re-renders, reset on screen change, banner survives).

---

## 6. Language & content

**I18N-1 — 29 Persian strings still contain Latin tokens.** `medium` · ✅ **CLOSED (2026-12-17)**
The six offenders were rule formulas written as code inside copy (`G = ceil(0.25 * N)`, `ceil(N/2)`, `ceil(2N/3)`) in both languages, plus a `<br>` inside `victory_summary` that would have rendered literally. All rewritten in prose ("half the players, rounded up"), `<br>` replaced by a separator. The remaining Latin tokens in Persian are twelve declared proper nouns/acronyms (IP, JSON, DG, DET, UDP, VPN, Poco, Detective Genius,……), and the allowlist is now a test, not a habit.
*Evidence:* `src/test/locales.test.ts` — same key set, no formula markers, no markup, placeholders identical, Persian free of unallowlisted Latin, English free of Persian script except the `فارسی` endonym.Categorised in ADR-0008: legitimate technical terms (`IP`, `JSON`, `VPN`), product data (`DG-4829`, `Poco M5s`), endonyms, and — the real problem — **five strings containing rule formulas** (`ceil(N/2)`, `G = ceil(0.25 × N)`) in user-facing copy. Those must become prose, not formulas. Not rendered by current screens, so not yet visible — triage before those screens ship.

**I18N-2 — 554 keys, ~35 rendered.** `medium`
A 30× gap. Unused keys are unverified for tone, accuracy and parity; some may describe V1 flows V2 will implement differently. Prune or prove as screens land.

**I18N-3 — No pluralisation or numeral-formatting policy.** `medium` · ✅ **CLOSED (2026-12-17)**
`src/i18n/format.ts` is the policy and the implementation: `formatNumber` (Persian digits U+06F0–U+06F9, U+066C as the thousands separator, non-finite → em dash) and `formatDuration` (`m:ss`, hours only when there are hours). `useLanguage()` reads the language from i18next rather than from session state, so digits cannot disagree with the strings around them. Plurality: `Intl.PluralRules` chooses the form and i18next supplies `_one`/`_other` variants — documented in the module, and the placeholder-parity test makes a half-translated plural impossible to merge.
*Evidence:* `src/test/format.test.ts` (8 cases), applied on the table screen (round + time left).Persian digits, plural rules and date/time formatting are unaddressed; i18next pluralisation is unused. "3 players" will eventually be wrong in one language.

**I18N-4 — Language tests cover a few screens.** `low` · ✅ **CLOSED (2026-12-17)**
The rendered purity check now walks nine states in both languages — home, home with a failed join, home with a resume offer, lobby, lobby unstable, lobby with the host gone, table investigating, table finished, table without state — and asserts `aria-label`s too, not only visible text. A missing key in any of them fails the build.
*Evidence:* `src/test/language.test.tsx` (7 tests, 18 render passes) + `a11y.test.tsx` (6 tests).

---

## 7. Repository hygiene & docs

**REPO-1 — V1's Compose implementation is still in the tree.** `low` → **M8**. 17 Compose screens (`app/src/main/kotlin/com/detectivegenius/ui/`), the view model and the navigation graph — ~3,050 Kotlin lines in total, of which `build-apk.sh` compiles exactly two files (`MainActivity.kt`, `DetectiveGeniusApp.kt`). **Not** `design-system/`, which the build does compile (D-6).

**REPO-2 — The `legacy/` move has not happened.** `medium` → **M8**. The plan requires V1 buildable from `legacy/` after `git mv`; until then both live at the root and `build-apk.sh` still points there. The move is now **planned and rehearsed**: `scripts/phase-m8-retire-v1.mjs --plan` prints the six moves, the three executable files whose paths must change (`build-apk.sh` needs a two-root split, `verify-suites.sh`, `ci.yml`, plus the gitleaks allowlist) and the 18 markdown files that need prose edits; `--rehearse` performs it in a throwaway copy and asserts 11 invariants in CI. It is deliberately not performed while PAR-1 is open.

**REPO-3 — `docs/architecture/SYSTEM_OVERVIEW.md` remains aspirational.** `low` · ✅ **CLOSED (2026-12-17)**
Rewritten from scratch: a diagram of what runs today (WebView, bridge, host server, UDP beacon, the V2 client, the canonical engine), a table of every component with the command that proves it exists, and a "what does not exist" table listing the gateway/Postgres/Redis/ledger/AI/moderation claims with the issue that tracks each. The trust model and the environments are stated as they are, including that `/api/sync` is unauthenticated.

**REPO-4 — `prototypes/` is outside CI by design.** `low`. The M4 harness needs a browser and a running host; it is evidence, not a gate. Its README documents reproduction.

**REPO-5 — No CONTRIBUTING/architecture onboarding doc.** `low` · ✅ **CLOSED (2026-12-17)**
[`CONTRIBUTING.md`](../CONTRIBUTING.md) now holds the five rules (one rules implementation, evidence before claims, V1 frozen, pass-the-phone preserved, one language at a time), the layout table with what may and may not be touched, every build/test command for the client, the Kotlin suites, the APK and the shell build, how to add a string, how to change a rule, how to write an evidence-bearing commit, and the PR checklist.

---

## 8. Testing & CI

**TEST-1 — Only one end-to-end test exists.** `medium`. jsdom covers components; `tests/pwa/` now drives a real Chromium through the PWA behaviours (install, offline shell, no API caching) and the M4 harness proved a protocol. Still unproven end to end: any actual game flow, because no flow is built (CLI-3).

**TEST-2 — No instrumented or emulator tests.** `medium`. Anything Android-specific (cleartext policy, WebView origin, back button) is unverified by CI.

**TEST-3 — Kotlin suites are `main()`-based, not JUnit.** `low`. Deliberate (no Maven here); the cost is no standard test reporting or per-test selection.

**TEST-4 — ✅ CLOSED (2026-12-21).** The release signing path now runs on every PR touching the Android shell: `dry-run` generates a throwaway key, signs a real `assembleRelease`, and asserts with `apksigner` that the artifact verifies and that its certificate digest matches the configured key. Nothing is published. See [docs/RELEASE.md](RELEASE.md).

**TEST-5 — No coverage measurement.** `low` · ✅ **CLOSED (2026-12-17)**
`npm run test:coverage` (`@vitest/coverage-v8`), thresholds in `vite.config.ts` and a CI step. Shipped code only: the locale corpora and `main.tsx` are excluded, because counting 1,100 dictionary entries as uncovered statements hides the number that matters.
*Evidence:* statements 92.9%, branches 86.7%, functions 81.7%, lines 92.9%; floors 90/84/78/90.

**TEST-7 — The Android shell CI job is flaky.** `medium`
Run [50817807518](https://github.com/Saeidoscar/Detective-Genius/actions/runs/50817807518) failed at *Assemble debug APK* on `main` with no Android change in the merged PR; the next run ([50818708228](https://github.com/Saeidoscar/Detective-Genius/actions/runs/50818708228)) passed on identical inputs. A gate that fails at random trains people to ignore it — which is how a real failure gets missed. Now retried once and annotated on failure ([#95](https://github.com/Saeidoscar/Detective-Genius/issues/95)).

**TEST-6 — No visual or RTL regression testing.** `medium`. Layout breakage in Persian (longer strings, mirrored icons) would be found by a human or not at all.

---

## 9. Platform coverage

**PLAT-1 — iOS: nothing exists.** `high` · *parked by D-3 (2026-12-17)*. See V-3 and ADR-0011.

**PLAT-2 — Desktop: not scoped.** `low` · ✅ **CLOSED (2026-12-17)**
Scope stated instead of left ambiguous: the PWA happens to run in a desktop browser, and nothing targets desktop as a product — no installer, no window chrome, no desktop-only feature, no support commitment. Recorded in `docs/product/RELEASE_SCOPE.md` and `docs/architecture/SYSTEM_OVERVIEW.md`; revisiting it is an ADR, not a bug report.

---

## Suggested order of attack

0. **`docs/OWNER_ACTIONS.md`** — every remaining item that cannot be done from a checkout, ordered by severity, with the exact command or console step. Start there if you have a phone in your hand.
1. **PAR-1 / V-2 / M5-1** — one device session, run from `docs/qa/PARITY_RUNBOOK.md`, closes three claims at once (parity, side-by-side install, native LAN) and is the only thing standing between the project and M8.
2. **D-2 / SEC-01** — the only blocker with a legal deadline attached (2027-01-31).
3. **ENG-3** — without authoritative elimination/timers, no real match can be rendered.
4. ~~CLI-6 / Wasm integration~~ — **closed 2026-12-23**: the client runs the engine in the
   pass-the-phone mode. Kotlin/Wasm is proven to execute and still has no consumer.
5. **V-4 / relay** — the web client has no multiplayer story until a backend exists.
6. **D-6** — settle the deletion list before anyone runs the retirement, so it cannot destroy the shipped app.

---

## V2 test-release findings (2026-12-22)

A separate audit was written for the Android test-release brief:
[docs/qa/ANDROID_TEST_RELEASE_AUDIT.md](qa/ANDROID_TEST_RELEASE_AUDIT.md). It holds
thirteen findings with evidence; the ones that matter for a playable V2 are also
issues: **V2-1** [#125] the shell has no host service, **V2-2** [#126] the client
has no game loop, **V2-4** [#127] a round clock only advances on heartbeats,
**V2-5** [#128] a host has no durable state. Two were fixed on the spot and are
listed here as closed:

**V2-12 — The authoritative host had no wire.** `medium`, P1 · ✅ **CLOSED (2026-12-22)**
The rules, sessions, rate limits and per-player projections lived in
`DetectiveHostServer`, reachable only from the same JVM; V1's HTTP server relays a
state string and has no authority at all. `HostHttpGateway` is now the wire
(`/api/v2/join|state|intent|health`), additive to V1's routes, with the contract in
`docs/architecture/API_CONTRACTS.md` §0.3.
*Evidence:* `scripts/verify-suites.sh --kotlin` → `PASS host-http` — eleven tests
over real sockets: join, ready, start, three questions each, the answers the host
assigned, a live investigation with one sealed package per player, a guess the host
evaluates, a retried message applied once, private chat delivered only to its
recipient, and only the Joker receiving the complete database.

**V2-13 — A guess naming a player not in the room cost a mistake.** `low` · ✅ **CLOSED (2026-12-22)**
The engine charges a mistake for any mismatch, so a client typo (`suspectId` for
somebody who never joined) silently cost a life. The gateway now refuses it:
`400 UNKNOWN_SUSPECT`, before the engine sees it.
*Evidence:* `testGuessesAreEvaluatedByTheHost`, which also proves the Joker cannot
solve mysteries and that a wrong guess decrements the remaining allowance by
exactly one.

---

## V2 play-test defects fixed (2026-12-17)

Five defects came back from playing the V2 test build rather than from a suite.
All five are fixed in the offline (pass-the-phone) build first and are shared with
the LAN host where the fix is a rule.

**V2-14 — The Joker's dossier listed questions and not answers.** `high` · ✅ **CLOSED (2026-12-17)**
Played report: "the joker database does not include answers. Which is wrong … Joker
should know everything." The engine had been building `allAnswers` and
`WireEncoding` had been sending it; the investigation screen rendered
`allQuestions` only, so the Joker held a list of mysteries instead of a dossier.
The screen now pairs every question with the answers it received, names their
authors and answerers, and prints every package with both texts.
*Evidence:* `bash scripts/verify-suites.sh --kotlin` → `testJokerDatabaseCarriesAnswers` (six seats, twelve questions, twelve answers, four packages, no blank text); `npm test --prefix apps/client` → `game-screens.test.tsx` ("prints every answer under the question it belongs to").

**V2-15 — The Joker got no official letter on becoming the Joker.** `medium` · ✅ **CLOSED (2026-12-17)**
The role was announced by nothing at all: a database section appearing halfway down
the board. The engine now issues a `JokerLetter` at `assignJoker` — recipient,
nickname, room pin, the Joker's own number, issue time — and `WireEncoding` sends
it only to the Joker. The client renders it as a sealed, foldable letter on the
question, answering and investigation screens; the words are translated, the facts
come from the host.
*Evidence:* `EngineTestSuite.testJokerReceivesACommissionLetter` (issued with the role, addressed by name, equal to the Joker's target, absent from a detective's view, survives `restoreFromSnapshot`); `game-screens.test.tsx` (letter renders, folds, reopens, never shown to a detective).

**V2-16 — The collective accusation penalty fired once per match *by accident*.** `high` · ✅ **CLOSED (2026-12-17)** · ⚠️ **RULE REVERSED (2026-12-17)**
Played report: "the half elimination system after accusing the right joker only
happens once … the next right joker accuser does not get eliminated." The check
compared the lifetime set of correct accusers with `ceil(original players / 2)`,
which stays true forever once it has fired, so later accusers were never judged —
the penalty was spent by arithmetic, not by design.
*First fix (shipped in `v2.0.0-test.5`, PR #137):* the threshold followed the
survivors (`max(1, ceil(active detectives / 2))`) and every later group reaching
it was eliminated, so two waves always finished the Joker.
*Owner ruling after playing it (2026-12-17):* the wave is meant to fire **exactly
once per case**. A fixed `ceil(table as dealt / 2)` names the size of the group
that is punished; the group leaves together once; a `collectivePenaltyServed` flag
is saved with the case so a restore cannot fire it twice; after it, a correct
accusation pays the Golden Envelope and costs nothing. The distinction retained
from this entry is that the one-shot behaviour is now *deliberate and visible*
(the board says whether the wave is armed or spent) rather than an accident of a
cumulative counter.
*Evidence:* `EngineTestSuite.testCollectivePenaltyIsServedOnce` (a fourth correct accuser survives, keeps the bonus, and reaches neither the Joker's target nor a second elimination), `testSnapshotAndRestoreWithNewRules` (the armed flag travels with the case), `game-screens.test.tsx` (the board shows which state the wave is in).

**V2-19 — The rules screen taught a wrong number and never taught the accusation.** `high` · ✅ **CLOSED (2026-12-17)**
Card 6 said the Joker wins by "2/3 of detectives". The engine's target is two
thirds of the **whole table**, rounded up — at four seats that is three, i.e.
every detective, not two. Worse, the accusation and half-wave rule lived on cards
8–10 and `OnboardingScreen` rendered only 1–7, so no player was ever told the rule
that punishes mass accusation. Card 6 now prints the real number for every even
table the engine seats; card 7 folds in the accusation, the once-per-case wave and
the will; the dead cards' copy is deleted from both locales.
*Evidence:* `apps/client/src/test/onboarding.test.tsx` renders the card, waits for
the engine, and asserts the printed pairs are `4→3 6→4 8→6 10→7 12→8 14→10 16→11
18→12 20→14` — the numbers come from the new `Rulebook` export
(`ValidationRules.calculateJokerTarget`), not from a table typed into the client.

**V2-20 — The Joker's stake was hidden from the table.** `medium` · ✅ **CLOSED (2026-12-17)**
`jokerTarget` and `eligibleEliminationCount` were sent only to the Joker (and to
everyone after the match ended), so no detective could see how close the Joker was
to winning — and nothing explained why voting him out by acclamation was suicidal.
Both numbers, plus whether the one-shot half-wave has been spent, are now public on
every seat's board. The Joker's identity material (dossier, commission letter,
end-of-match reveal) stays Joker-only, and `testOnlyTheJokerReceivesTheDatabase`
asserts both halves of that disclosure in one test.
*Evidence:* `EngineTestSuite.testJokerTargetIsPublicToEveryPlayer` (detective's view
and the wire allowlist), `host-api.test.ts` (parser), `game-screens.test.tsx` (the
board prints "2 / 4" and flips to "spent").

**V2-21 — A player could not remember their own papers.** `medium` · ✅ **CLOSED (2026-12-23)**
Reported from play: "players must be able to check again what they wrote — what they answered, to which
questions, and which questions they wrote — without seeing an answer." By the second round the answering
screen is gone and there was no way back to it. The board now carries a notebook (`MyNotebook`) fed by
`myQuestions` and `myAnswers` on the projection: the player's three questions and the three replies they
wrote, in their own words. The answer to their own question is deliberately absent — it travelled into
another detective's sealed package, and copying it here would hand out evidence nobody earned.
*Evidence:* `EngineTestSuite.testNotebookHandsBackMyOwnPapers` (own texts only, and no answer to the
player's own questions anywhere in the wire payload), `game-screens.test.tsx` (both sections render,
and the card says why the answers are missing).

**V2-22 — An elimination had no reason.** `high` · ✅ **CLOSED (2026-12-23)**
Reported from play: "after they are eliminated they must see why, in a letter that comes onto the
screen." Being thrown out was a red sentence and nothing else; the player had just lost their seat and
the game never said which rule caught them. `EliminationLetter` turns `eliminationReason` into a
document: what happened, the rule underneath, and the reminder that the board stays open as a witness.
Five reasons plus an honest "the host did not say", dismissed per room and per player.
*Evidence:* `game-screens.test.tsx` (the half-wave verdict, the rule line, and a dismissed verdict
staying closed).

**V2-23 — The Persian read like a translation.** `high` · ✅ **CLOSED (2026-12-23)**
Owner ruling: "the Persian texts were weak and unclear — make them better, clearer, friendlier."
The player-facing corpus was a mix of V1 slang, literal renderings of the English wire metaphor
("بی‌سیم دورهمی"), and inconsistent nouns for the same object. 204 strings across every screen a player
meets were rewritten in plain, warm Persian with one vocabulary (پرونده، کارآگاه، صندلی، پاکت، موج) and
the wire metaphor retired — the private channel is now «نامهٔ شخصی» and the public room «گفت‌وگوی میز».
The corpus rules still hold: no Latin beyond the allowlist, no rule formula in copy, identical
placeholders in both languages (`locales.test.ts`).

**V2-25 — The design named a typeface it never loaded.** `high` · ✅ **CLOSED (2026-12-24)**
`tokens.css` asked for `Vazirmatn` but nothing ever fetched it, so the shipped app rendered in whatever
the phone had: a different game on every device, and none of them the one designed. Four OFL faces are
now bundled, self-hosted and precached: Vazirmatn Variable (body, Arabic + Latin subsets), Lalezar
(Persian display), Cinzel Variable (Latin display, inscriptional capitals), Gulzar (the calligraphic hand
on letters, verdicts and the commission). The display face switches with `<html lang>`, never leaks into
a form control, and the whole set costs ~420 KB once — no network afterwards.
*Evidence:* `apps/client/src/styles/fonts.css` (the four imports), `tokens.css` (`--dg-font-display-*`
and `--dg-font-letter`, switched by `:root[lang='en']`), `check-budget` (display style stays within the
150 KB JS/CSS budget) and the precache manifest carrying the woff2 files.

**V2-26 — The Persian was correct but unproof-read, and held to no rule.** `medium` · ✅ **CLOSED (2026-12-24)**
Second pass on the Persian, this time against the language's own data: every token checked against
`shahind/Persian-Words-Database` and `b00f/lilak`'s lexicon (typos fixed, the rest confirmed), and the
register fixed from `rasoolims/Shekasteh` — colloquial in tone, standard in spelling, one voice (`تو`).
The rules that came out of that reading are enforced by `src/test/persian.test.ts`: half-spaces in
`می‌شود` compounds, Persian punctuation only, Persian `ی/ک`, Persian digits outside declared addresses,
no stray whitespace, no `شما`, and no return of V1's «بی‌سیم» metaphor.

**V2-24 — The interface was one colour and one mood.** `medium` · ✅ **CLOSED (2026-12-23)**
Owner ruling: "expand the palette, it is dull and monochrome; I do not want minimal — a maximalist
traditional-Achaemenid Iranian theme, in both night and day." The theme switch existed but swapped a few
values; night is now lapis, gold leaf, turquoise and pomegranate, day is ivory, terracotta and saffron,
with the ornament layer (tile band, lozenge rule, iwan arch, gold-leaf bevel, wax seals) drawn in
gradients and borders so it downloads nothing over a hotspot. `data-dg-theme` remains the single switch,
and the toggle now sits in the header of the hub and the board as well as in Settings.

**V2-17 — A pass-the-phone case had no chat at all.** `high` · ✅ **CLOSED (2026-12-17)**
Played report: "there is no public or private chatrooms. Need to add both." The
local transport refused the intent and the panel was not rendered. Chat is now
host state with one audience rule for both hosts, `ChatLog` in engine-core:
public lines belong to the room, private lines to exactly their sender and
recipient. Lines travel in the per-player projection, so the seat holding the
phone sees the room plus their own whispers, and the LAN host now uses the same
object (its inlined copy is gone).
*Evidence:* `local-game.test.ts` ("carries a public room and a private line, decided by the host" — the sender reads their line, the recipient reads it after the hand-over, a third detective never does; "refuses a chat line with nothing in it"); `EngineTestSuite.testChatLogKeepsPrivateLinesPrivate`; `verify-suites.sh --kotlin` → `PASS host-http` (`testPrivateChatIsDeliveredOnlyToItsRecipient`).

**V2-18 — The phone went hand to hand whether or not anybody needed it.** `medium` · ✅ **CLOSED (2026-12-17)**
Played report: "pass the phone should be able to chose who to pass to, right now it
goes hand to hand, sometimes a player doesn't need to get the phone." The holder
now names the next recipient: `passPhone(targetId)` on the local host, a seat list
in the turn bar (marking seats that are out of the case), a quick "pass the phone
on" for the next playable detective, and "I am not ⟨name⟩" on the cover. The
control is available in every stage, not only during the investigation.
*Evidence:* `local-game.test.ts` ("hands the phone to the seat the holder names, skipping the ones in between", including a refused unknown seat); `local-ui.test.tsx` ("lets the holder pass the phone in every stage").

---

## Tracking on GitHub

| ID | Issue | Severity | Title |
|---|---|---|---|
| SEC-01 | [#48](https://github.com/Saeidoscar/Detective-Genius/issues/48) | `blocker` | The V1 keystore is committed and its password is in the build script |
| SEC-02 | [#49](https://github.com/Saeidoscar/Detective-Genius/issues/49) | `high` | V2 has no upload key and no release signing path has ever run |
| SEC-03 | [#50](https://github.com/Saeidoscar/Detective-Genius/issues/50) | `medium` | The shell permits cleartext HTTP app-wide |
| SEC-04 | [#51](https://github.com/Saeidoscar/Detective-Genius/issues/51) | `medium` | No dependency or supply-chain scanning |
| D-2 | [#52](https://github.com/Saeidoscar/Detective-Genius/issues/52) | `blocker` | Key rotation path |
| D-3 | [#53](https://github.com/Saeidoscar/Detective-Genius/issues/53) | `high` | iOS scope and timing |
| D-5 | [#54](https://github.com/Saeidoscar/Detective-Genius/issues/54) | `low` | Confirm Persian-first default |
| D-6 | [#102](https://github.com/Saeidoscar/Detective-Genius/issues/102) | `high` | M8 step 4 would delete the shipped V1 UI |
| V-2 | [#55](https://github.com/Saeidoscar/Detective-Genius/issues/55) | `blocker` | The shell has never run on a device |
| V-3 | [#56](https://github.com/Saeidoscar/Detective-Genius/issues/56) | `high` | iOS |
| V-4 | [#57](https://github.com/Saeidoscar/Detective-Genius/issues/57) | `high` | The web build has no multiplayer at all |
| V-5 | [#58](https://github.com/Saeidoscar/Detective-Genius/issues/58) | `medium` | Host address discovery is manual |
| V-6 | [#59](https://github.com/Saeidoscar/Detective-Genius/issues/59) | `medium` | Poll cost is unmeasured |
| PAR-1 | [#101](https://github.com/Saeidoscar/Detective-Genius/issues/101) | `blocker` | 0 of 21 parity rows played on a device |
| ENG-1 | [#60](https://github.com/Saeidoscar/Detective-Genius/issues/60) | `medium` | Temporary JVM shims sit inside `networking` |
| ENG-2 | [#61](https://github.com/Saeidoscar/Detective-Genius/issues/61) | `low` | `/api/join` ignores the client's `playerId` |
| ENG-3 | [#62](https://github.com/Saeidoscar/Detective-Genius/issues/62) | `high` | The host state has no authoritative elimination or timer fields |
| ENG-4 | [#63](https://github.com/Saeidoscar/Detective-Genius/issues/63) | `medium` | The phase contract is only half verified |
| ENG-5 | [#64](https://github.com/Saeidoscar/Detective-Genius/issues/64) | `high` | V1's rules still live in `index.html` |
| ENG-11 | [#121](https://github.com/Saeidoscar/Detective-Genius/issues/121) | `high` | Persian request bodies were dropped (character vs byte count) |
| CLI-1 | [#65](https://github.com/Saeidoscar/Detective-Genius/issues/65) | `low` | No routing |
| CLI-2 | [#66](https://github.com/Saeidoscar/Detective-Genius/issues/66) | `high` | No persistence or resume-after-kill |
| CLI-3 | [#67](https://github.com/Saeidoscar/Detective-Genius/issues/67) | `high` | Most flows are unbuilt |
| CLI-4 | [#68](https://github.com/Saeidoscar/Detective-Genius/issues/68) | `medium` | "Create room" is a dead end |
| CLI-5 | [#69](https://github.com/Saeidoscar/Detective-Genius/issues/69) | `low` | `InMemoryTransport` is only reachable from tests |
| CLI-6 | [#70](https://github.com/Saeidoscar/Detective-Genius/issues/70) | `high` | ✅ Pass-the-phone mode ships (closed 2026-12-23) |
| CLI-7 | [#71](https://github.com/Saeidoscar/Detective-Genius/issues/71) | `medium` | A dropped poll is silent |
| CLI-8 | [#72](https://github.com/Saeidoscar/Detective-Genius/issues/72) | `low` | Bundle budget headroom is finite |
| CLI-9 | [#73](https://github.com/Saeidoscar/Detective-Genius/issues/73) | `medium` | Accessibility and RTL composition unaudited |
| CLI-10 | [#74](https://github.com/Saeidoscar/Detective-Genius/issues/74) | `low` | No error boundary |
| I18N-1 | [#75](https://github.com/Saeidoscar/Detective-Genius/issues/75) | `medium` | 29 Persian strings still contain Latin tokens |
| I18N-2 | [#76](https://github.com/Saeidoscar/Detective-Genius/issues/76) | `medium` | 541 keys, 18 rendered |
| I18N-3 | [#77](https://github.com/Saeidoscar/Detective-Genius/issues/77) | `medium` | No pluralisation or numeral-formatting policy |
| I18N-4 | [#78](https://github.com/Saeidoscar/Detective-Genius/issues/78) | `low` | Language tests cover two screens |
| REPO-1 | [#79](https://github.com/Saeidoscar/Detective-Genius/issues/79) | `low` | V1's Compose implementation is still in the tree |
| REPO-2 | [#80](https://github.com/Saeidoscar/Detective-Genius/issues/80) | `medium` | The `legacy/` move has not happened |
| REPO-3 | [#81](https://github.com/Saeidoscar/Detective-Genius/issues/81) | `low` | `docs/architecture/SYSTEM_OVERVIEW.md` remains aspirational |
| REPO-4 | [#82](https://github.com/Saeidoscar/Detective-Genius/issues/82) | `low` | `prototypes/` is outside CI by design |
| REPO-5 | [#83](https://github.com/Saeidoscar/Detective-Genius/issues/83) | `low` | No CONTRIBUTING/architecture onboarding doc |
| TEST-1 | [#84](https://github.com/Saeidoscar/Detective-Genius/issues/84) | `medium` | No end-to-end test of the client |
| TEST-2 | [#85](https://github.com/Saeidoscar/Detective-Genius/issues/85) | `medium` | No instrumented or emulator tests |
| TEST-3 | [#86](https://github.com/Saeidoscar/Detective-Genius/issues/86) | `low` | Kotlin suites are `main()`-based, not JUnit |
| TEST-4 | [#87](https://github.com/Saeidoscar/Detective-Genius/issues/87) | `medium` | The release signing path is never exercised |
| TEST-5 | [#88](https://github.com/Saeidoscar/Detective-Genius/issues/88) | `low` | No coverage measurement |
| TEST-6 | [#89](https://github.com/Saeidoscar/Detective-Genius/issues/89) | `medium` | No visual or RTL regression testing |
| PLAT-1 | [#90](https://github.com/Saeidoscar/Detective-Genius/issues/90) | `high` | iOS: nothing exists |
| PLAT-2 | [#91](https://github.com/Saeidoscar/Detective-Genius/issues/91) | `low` | Desktop: not scoped |
| TEST-7 | [#95](https://github.com/Saeidoscar/Detective-Genius/issues/95) | `medium` | The Android shell CI job is flaky |
