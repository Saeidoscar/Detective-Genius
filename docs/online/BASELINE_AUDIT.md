# Baseline audit — online multiplayer

**Phase:** 0 (reconnaissance). No production code was changed by this phase.
**Commit audited:** `7cd890434c7bb075d3c371f1a118508ab7ef2503` (`main`, 2026-12-24).
**Plan:** `DETECTIVE_GENIUS_ONLINE_MULTIPLAYER_WSL2_MASTER_PLAN.md` §15 Phase 0.
**Environment used:** GitHub Codespaces-style Linux sandbox, not WSL2 — see §9, which is the
reason Phase 1 has not started.

This document records what the repository actually contains, what the suites actually report, and
where the plan and the code disagree. Where a document and the code disagree, **the code is
described here and the document is flagged** (§8).

---

## 1. What exists, by area

| Area | Reality in the tree | Evidence |
|---|---|---|
| V1 shipped app | Kotlin + frozen WebView under `app/`, package `com.detectivegenius`, built by `build-apk.sh` with a hand-rolled `aapt2`/`d8`/`apksigner` pipeline | `build-apk.sh`, `app/build.gradle.kts` |
| V2 client | React 18 + TypeScript + Vite + Zustand + i18next, `apps/client/`; Capacitor shell in `apps/client/android/`, package `com.detectivegenius.online` | `apps/client/package.json`, `apps/client/android/app/build.gradle` |
| Canonical rules | Kotlin Multiplatform `packages/engine-core/`; the V2 client never computes a rule (`src/test/no-rules.test.ts` guards this) | `packages/engine-core/src/commonMain/.../DetectiveGameEngine.kt` |
| LAN host | `networking/` — `DetectiveHostServer` (rules + sessions + limits), `HostHttpGateway` (`/api/v2/*`), `EmbeddedHttpServer` (raw `ServerSocket`), `HostMain` (CLI) | `networking/src/main/kotlin/com/detectivegenius/networking/server/` |
| Host launcher | `scripts/run-v2-host.sh` compiles those sources with the same `kotlinc` pipeline as the suites and runs `HostMain`; default port 8099 | `scripts/run-v2-host.sh:1-20`, `HostMain.kt:26` |
| Client transport | `apps/client/src/transport/{types,hostApi,HttpPollTransport,LocalHostTransport,InMemoryTransport}.ts`; LAN entry/exit in `src/state/lanJoin.ts` | see §5 |
| Persistence | **None on the server side.** Client-side only: `localStorage` via `src/state/storage.ts` (profile, cosmetics, question sets, history, settings) | `apps/client/src/state/` |
| Online backend | **Does not exist.** No `backend/`, no `deploy/`, no `docs/online/` before this file, no PostgreSQL, no Ktor application, no WebSocket server, no account/session service | `git ls-tree` of this commit |

Ktor **is** already pinned in the repository's version catalog (`ktor = "2.3.11"` in
`gradle/libs.versions.toml`), but nothing consumes it today: it is pinned for the Android shell's
toolchain, not for a server.

---

## 2. The one reusable runtime boundary

`DetectiveHostServer` (`networking/.../DetectiveHostServer.kt`) is the object an online backend
should reuse. It already owns, in one place:

- **Rules execution** — `processPacket(packet: ClientPacket, channel: ClientConnectionChannel)`
  (line 99) is the only entry point; every intent is a `ClientPacket` validated against phase and
  membership.
- **Rate limits** — `guessRateLimits` / `chatRateLimits` sliding windows (lines 27-49).
- **Message de-duplication** — `seenMessageIds` bound to a time window (line 25).
- **Per-player projection** — `engine.createClientView(playerId)` (`DetectiveGameEngine.kt:932`)
  fed through `WireEncoding.encodeView` (`core/protocol/WireEncoding.kt`), a field-by-field
  allowlist. Joker-only fields are emitted only when `isJoker` or the match is `FINISHED`.
- **Chat audience** — `ChatLog.visibleTo(playerId)`; private lines are filtered in the engine, not
  in each host.
- **Snapshot/restore** — `createSnapshot()` (line 545), `restoreSnapshot(snapshot)` (line 549).

What it does **not** have: persistence, accounts, token expiry, room codes distinct from the human
PIN, or any notion of a room separate from a running process. Sessions are a
`ConcurrentHashMap<String, Session>` inside `HostHttpGateway` (lines 74-78) and die with the
process. `HostMain` builds `DetectiveHostServer(roomPin = pin, hostPlayerId = ...)` straight from
CLI arguments (`HostMain.kt:41-43`).

**Conclusion for Phase 4:** the extractable interface is `processPacket` + `createClientView` +
`createSnapshot/restoreSnapshot`, not a new engine facade. A backend `MatchRuntime` should wrap
this class rather than re-implement anything.

---

## 3. Engine persistence capability — the critical unknown, resolved

The plan (§8.4) says not to assume the engine can serialize itself. It can, in memory:

- `GameSessionSnapshot` is an explicit data class (`DetectiveGameEngine.kt:17-45`), not a
  reflective dump. It carries the whole authoritative state, **including the secrets**:
  `jokerPlayerId`, `jokerTarget`, `jokerCompleteDatabase`, `jokerLetter`, `packages`.
- `createSnapshot()` (line 1061) copies the live state into it.
- `restoreFromSnapshot()` (line 1095) **clears every collection first** and then repopulates. It
  does not merge, so restoring into a fresh engine is safe; restoring into a dirty one is
  *also* safe because of the clears.
- Both are already exercised: `EngineTestSuite.kt:1067-1080` (snapshot in one engine, restore in
  another, state compared) and `:1135-1141`, plus `:900`.

What does **not** exist, and is therefore Phase 4/5 work rather than an assumption:

1. **No JSON encoding of the snapshot.** `MiniJson` (networking, 226 lines) parses/emits maps of
   primitives; there is no codec from `GameSessionSnapshot` ↔ JSON anywhere in the tree.
2. **No schema version on the snapshot**, and no engine-version field inside it. Phase 4 must add
   an explicit envelope (`snapshotSchema`, `engineVersion`, `protocolVersion`) — not reflection.
3. **No checksum.** The plan's `match_snapshots.checksum` has nothing to compute it over yet.
4. **No event log.** There is no append-only event stream to replay; recovery today would be
   snapshot-only, which the plan permits if the checksum is verified.

The snapshot is also a **server-only secret surface**: `jokerCompleteDatabase` is the entire
answer key. It must never be logged, exported or sent to a client, and the plan's warning about
`match_snapshots.engine_state` applies verbatim.

---

## 4. The current wire, precisely

`HostHttpGateway` (`/api/v2/*`, implemented 2026-12-22) is the first transport that reaches the
authoritative runtime from another device:

| Method | Path | Auth today |
|---|---|---|
| GET | `/api/v2/health` | none |
| POST | `/api/v2/join` | nickname + PIN in the body; host issues a random session token |
| GET | `/api/v2/state` | `X-DG-Session` header, or `?session=` (client uses the header) |
| POST | `/api/v2/intent` | `X-DG-Session` header; the player is taken from the session, never the body |

Properties worth carrying into the online API: deny-by-default routing (`else -> 404`), the
session-not-body identity rule (`HostHttpGateway.kt:113-170`), field-by-field output encoding,
and `1 MB` `MAX_PAYLOAD_BYTES` (`EmbeddedHttpServer.kt:29`).

Gaps against the plan's §7 and §10: no token expiry or rotation, no revocation, no per-account
rate limit on join, no TLS, no WebSocket, no event sequence numbers, no idempotency keys, and
**the LAN host speaks to `0.0.0.0` with cleartext** — the plan's §13.2 forbids publishing it as an
internet service, and this audit agrees.

The older V1 relay routes (`/api/join`, `/api/poll`, `/api/action`, `/api/sync*`) in
`EmbeddedHttpServer` are a separate, weaker path (V1's state object carries `jokerPlayerId`). They
are out of scope for the backend and stay untouched — but note that they exist on the same port.

---

## 5. Client transport surface

- `src/transport/types.ts` — `MatchTransport`, `MatchView`, `ConnectionState`
  (`connected | unstable | offline`). This is the abstraction the plan (§9.1) asks to extend.
- `src/transport/hostApi.ts` — `HostApiTransport`, the `/api/v2/*` client; 1 s polling
  (`HOST_POLL_INTERVAL_MS`), backoff to 8 s, session kept in memory (`sessionToken`, line 593),
  sent as `X-DG-Session` (line 747). No token is persisted to `localStorage` — good, and the
  online transport must keep it that way (§5.2 of the plan).
- `src/transport/HttpPollTransport.ts` — the V1 relay client, still used by LAN join fallback.
- `src/transport/LocalHostTransport.ts`, `InMemoryTransport.ts` — pass-the-phone and test paths.
- `src/state/lanJoin.ts` — address normalisation (`192.168.1.5`, `:8099`, `http://…`), join and
  leave; `DEFAULT_HOST_PORT = 8099`.
- `src/config.ts` — `isLanJoinEnabled()` reads `VITE_LAN_JOIN`, true only in the native shell
  (`npm run build:shell`). The web build deliberately cannot reach a plain-HTTP LAN host
  (ADR-0009, mixed content). **An online mode over HTTPS/WSS is the only way the web build can
  ever play cross-device** — that is an argument for the plan's architecture, not against it.

No auth state, no account concept, no create-room flow, no lobby-over-network screen exists yet;
`src/state/session.ts` is screen/UI state only.

---

## 6. Build and toolchain reality

- Pin file: `scripts/toolchain.env` — `KOTLINC_NPM_VERSION=2.5.0`, `JDK4PY_VERSION=25.0.5.1`,
  `APKUTILS_VERSION=4.1.0`, `BARE_APK_VERSION=0.2.0`, `ANDROID_PLATFORMS_REF` by commit.
- `scripts/verify-suites.sh` installs the JDK via `pip install jdk4py` and `kotlinc` via
  `npm install -g kotlin-compiler`, then compiles the suites with plain `kotlinc`. It does not use
  Gradle.
- Gradle **is** used, but only for the Android shell and the JS/Wasm engine targets:
  `settings.gradle.kts` includes `:app`, `:engine-core`, `:networking`, `:design-system`;
  CI's `shell` and `engine-js` jobs run `./gradlew …` / `gradle jsNodeDevelopmentRun`.
- Kotlin versions are already mixed inside one Gradle build, and this audit originally stated it
  too simply: `networking/` and `app/` use the catalog alias (**2.0.0**), while
  `packages/engine-core/build.gradle.kts:5` pins `kotlin("multiplatform") version "2.5.0"`
  directly, and the shell pipeline uses kotlinc 2.5.0. Both coexist today because the Jobs that
  run Gradle pass. Phase 1's backend takes the catalog alias, so it compiles with the same plugin
  as `networking/` and does not add a third version to the tree.
- CI jobs today: `suites`, `client`, `parity`, `shell`, `targets`, `engine-js`, `build`,
  `gitleaks`, `secrets`. **No backend, migration or integration job exists.**

---

## 7. Baseline evidence (executed 2026-12-24 on `7cd8904`)

| Command | Result |
|---|---|
| `scripts/verify-suites.sh` | **5/5 suites PASS** — `engine`, `network`, `http-server`, `host-http`, `javascript (jsdom)`; "RESULT: ALL SUITES PASSED" (259 s, toolchain installed on demand) |
| `node scripts/check-local-engine.mjs` | PASS — "the offline engine matches 12 engine sources (a82bc5c8…)" |
| `node scripts/check-parity.mjs` | no integrity errors; 0/26 device rows, 21 partial, 1 missing; gate **OPEN**; matrix up to date |
| `bash scripts/check-secrets.sh` | 5 known findings, all waived and unexpired (SEC-01 family, until 2027-01-31) |
| `cd apps/client && npm ci` | clean install |
| `npm test` | **265 passed, 1 skipped** (25 files, 1 skipped file = the live-host integration test) |
| `npm run typecheck` | clean (`tsc --noEmit`) |
| `npm run build` | built; precache manifest generated |
| `node scripts/check-budget.mjs` | PASS — launch **148.9 / 150 KB gz**, deferred 14.7 / 40, engine 44.5 / 60 |
| `npm run check:shell` | 9/9 invariants |
| `npm run check:pwa` | 7/7 invariants |

Nothing in this baseline was degraded by the V2 work; these are the numbers Phase 1 must not move.

---

## 8. Documentation that is stale (code wins)

| Document | Claim | Reality |
|---|---|---|
| `docs/architecture/SECURITY_THREAT_MODEL.md` THR-03 | "**No rate limiting exists** — grepping the server returns no limiter" | `DetectiveHostServer.kt:27-49` implements sliding-window guess (5/s) and chat (10/s) limits, and `processPacket` applies them. The document's own scope note says it covers the V1 relay; the statement is nonetheless wrong for the tree. |
| Same, THR-01 | "the host returns one `roomStateRef` JSON to every caller" | True of the **V1 relay** routes in `EmbeddedHttpServer`; false of `/api/v2/*`, which projects per player through `WireEncoding`. Two different hosts on one port is exactly the confusion the online work must end. |
| Same, THR-02/04 | "no authentication that a request comes from the player it names" | `/api/v2/intent` derives the player from the session token (`HostHttpGateway.kt:183+`), and the `host-http` suite tests impersonation refusal. Again a V1-relay statement applied to the whole server. |
| `docs/architecture/DATA_MODEL.md` | accounts, `currency_ledger`, `inventory_items`, `friendships`, `clubs`, `achievements_progress` | **None of it exists.** It is a V2 product aspiration, not a schema. The plan's §8.2 schema is the one to implement, and it deliberately omits currency/friends/clubs. |
| `docs/architecture/API_CONTRACTS.md` | already carries a 2026-12-19 correction separating implemented transport from target WSS design | Accurate; keep it as the wire reference for the LAN side. |

No document is edited in Phase 0 beyond adding this audit and a pointer to it; correcting the
threat model belongs with the security phase, when there is a backend to describe.

---

## 9. Environment blockers for Phase 1 (why this audit is where the work stops today)

The sandbox that ran this audit is **not** WSL2 and is missing everything Phase 1 needs:

| Requirement | State here |
|---|---|
| JDK | ✅ present (Temurin 25 via `jdk4py`, installed by `verify-suites.sh`) — plain `kotlinc` suites compile and run |
| Kotlin compiler | ✅ `kotlin-compiler@2.5.0` via npm |
| Gradle dependency resolution (Maven Central, Gradle Plugin Portal) | ❌ unreachable — `repo1.maven.org`, `plugins.gradle.org` both fail TLS handshake. **Ktor, Exposed, HikariCP, Flyway cannot be downloaded**, so a Ktor backend cannot be compiled or run here |
| Docker / Docker Compose | ❌ not installed; no container runtime, so no PostgreSQL 17, no `deploy/compose.yaml` verification |
| PostgreSQL client/server | ❌ absent |
| Public HTTPS tunnel / second device / phone on mobile data | ❌ impossible from this sandbox |

CI is the only place with Maven access, and it has **no backend job** yet. A backend module could
be written here and compiled only by CI, at the cost of one push-and-wait cycle per error — but
the plan's Phase 1 acceptance ("backend starts in WSL2, PostgreSQL passes its health check,
migrations run from an empty database") could not be *evidenced* locally in any case.

That is a genuine blocker, not a preference, and the plan's rule 21 says to ask rather than
invent: **the accurate move is to stop at Phase 0 and say so**, which is what this section does.

---

## 10. Decisions proposed for Phase 1

> **Taken in Phase 1** (see [`ONLINE_ARCHITECTURE.md`](ONLINE_ARCHITECTURE.md)): the backend is a
> Gradle build rooted at `backend/` (module `:server`), not a subproject of the APK build — the root
> build's plugin classpath is AGP's, and Phase 1's CI runs proved it cannot host a plain JVM module; it uses the catalog's Kotlin 2.0.0 and the pinned
> Ktor 2.3.11; Flyway + HikariCP + plain JDBC is the one data layer; one instance, one database, no
> Redis. The fourth proposal (protocol reuse through `WireEncoding`) is Phase 4 work and is still
> a proposal.

1. **Build system:** add `backend/*` to the existing Gradle build (`settings.gradle.kts`) using the
   pinned catalog, and add a CI job (`backend`) that runs `./gradlew :backend:server:test` against a
   PostgreSQL service container. Rationale: Gradle already exists, already appears in CI, and is
   the only build that can resolve Ktor; adding a second build system is forbidden by the plan
   (§2.3).
2. **Kotlin version for the backend:** Gradle compiles with 2.0.0 while the shell pipeline uses
   2.5.0. Use the Gradle pin (2.0.0) for `backend/` and do **not** bump the catalog as a side
   effect; the engine must keep compiling on both.
3. **Database access:** plain JDBC + explicit SQL (or Exposed if the team prefers DSL) — one
   approach only, migrations authored by hand (plan §8.1). Flyway is the natural migration runner
   with PostgreSQL.
4. **Protocol reuse:** the online API returns the same `WireEncoding.encodeView` projection and
   accepts the same `ClientPacket` intents; only the envelope (auth, sequence, idempotency) is new.
   This keeps one disclosure rule for LAN, local and online (§6.4 of the plan is release-blocking).

Open questions that need an answer before Phase 1 code is written:

1. Confirm the Gradle + CI path above (it changes how the repository builds, which the plan says to
   reconcile rather than assume).
2. Confirm Flyway (vs. a shell-script migration runner) so the `schema_migrations` table and the
   readiness gate are designed once.
3. Confirm that the first milestone keeps **one** backend instance and **one** database, with no
   Redis — the plan says yes; stating it here so it is a decision, not a drift.

---

## 11. Phase 0 acceptance check

- [x] Required documents read (`AGENTS.md`, `CONTRIBUTING.md`, `README.md`, the five architecture
      documents, `docs/operations/HOST_FROM_LAPTOP.md`, `docs/KNOWN_ISSUES.md`,
      `docs/OWNER_ACTIONS.md`, `docs/gameplay/CANONICAL_RULES.md`, `docs/qa/TEST_PLAN.md`,
      `docs/qa/PARITY_MATRIX.md`, `docs/migration/V2_IMPLEMENTATION_PLAN.md`).
- [x] Kotlin module/build configuration inspected; toolchain pins recorded.
- [x] `DetectiveHostServer`, `HostHttpGateway`, `EmbeddedHttpServer`, `HostMain` inspected.
- [x] Engine serialization/restore capability inspected and its gaps named (§3).
- [x] Client transports, `lanJoin`, `config.ts`, session state inspected.
- [x] Existing suites executed and recorded (§7).
- [x] **No production code changed** (this file is documentation).
- [x] No assumption made about engine persistence beyond the four facts in §3.
