# Online security

**Status:** Phase 2 (identity). This file records what is enforced **now**, the reasoning
behind the choices, and what is knowingly not enforced yet. The plan's threat-model list
(§10.4) is the checklist; every row below says which phase owns it.

## The model in one paragraph

A player is a row in `accounts`. A session is a family of rows in `auth_sessions`, one per
refresh token ever issued in that family. A request is authenticated by an opaque bearer
token whose SHA-256 the server looks up; nothing in a request body can name an account.
Losing the database exposes hashes of 256-bit random strings and no tokens. Losing a
single token exposes that session until it is refreshed, revoked or expires — and if it
was a refresh token that had already been used, presenting it again revokes the family
instead of extending the attacker's access.

## Tokens

| Decision | Why |
|---|---|
| Opaque random tokens, not JWT | The plan prefers them and forbids a home-grown signed-token scheme (§5.3). Revocation is a `UPDATE`, not a blocklist. |
| 32 bytes from `SecureRandom` | 256 bits: guessing is not a threat model, it is an arithmetic one. |
| SHA-256 at rest, not bcrypt/argon2 | Password hashes exist to make *low-entropy* secrets expensive to guess. Here there is nothing to guess, so a slow hash would add a millisecond to every request and remove no attack. |
| The prefix is hashed too | A refresh token cannot be replayed as an access token: the kinds are stored in different columns and the prefix is checked before any query. |
| Access token 15 min, refresh 30 days | A leaked access token is a quarter-hour problem; a leaked refresh token is a one-shot that is also detectable. |
| Rotation on every refresh | Rotation is what makes reuse detection meaningful: the old row remains as evidence. |
| Reuse revokes the family, and the revocation is committed before the refusal | The first draft threw inside the transaction and rolled its own revocation back — a silent hole, caught by the test that checks the trail. |

**Never in a log, an error body or an audit row.** The audit metadata holds field names,
device labels, session ids and reasons — never a token or a hash. Two tests assert that
directly rather than trusting the reviewers.

## Where the client keeps them

`apps/client/src/auth/credentialStore.ts`:

- **memory** (default): a reload costs a guest session and a nickname. Nothing survives
  the page, so nothing can be found later by a script, a backup or devtools.
- **`sessionStorage`** (opt-in adapter): survives a tab reload, dies with the tab, and is
  **not** shared between tabs. Still readable by XSS for the tab's lifetime; that is
  stated in the file and is why it is not the default.
- **`sessionStorage`, on: the online door uses it** (`ONL-17`, `apps/client/src/state/onlineResume.ts`).
  A guest who joins a room is a guest who has something to lose, and what they lost on every
  reload was the seat the server was still holding. One record — session plus room code — is
  written to the tab only, expires after twelve hours, is rewritten whenever the link rotates
  the refresh token (a replay of a spent token revokes), and is deleted on a deliberate leave
  or a refusal. The cost is stated plainly: **XSS on this origin can steal a live guest session
  for as long as the tab lives**. The alternative is not "no token in storage" — it is a player
  who cannot get back to their own table, which is the state this replaced. The tab-scoped
  choice, not a cookie, is what keeps `localStorage`, the browser history and a device backup
  out of it.
- **never `localStorage`**: the plan forbids long-lived bearer tokens there (§5.2), and a
  test asserts the adapter does not touch it.
- Android will use the platform keystore through the Capacitor shell; the interface is
  what that adapter will implement.

## Rate limits and abuse

One limit is not in memory, and it is the one that stops a guesser: `room_join_throttle` stores a
client key — an address, or a trusted proxy's forwarded address, the same key the in-process limiter
already uses — beside a miss count and a block expiry. It is the only place in this schema where an
address is persisted. It holds no account id, no request, no device label; a successful join deletes
the row, a window that expires is forgotten by housekeeping after seven days, and the row cannot
refuse anything after that. If you would rather not store addresses at all, the cost is `ONL-4`'s
original behaviour: a restart is a fresh allowance, and a guesser who waits for your next deploy gets
one.

| Bucket | Default | Owner |
|---|---|---|
| Guest creation, per client | 10/hour | Phase 2 — implemented |
| Refresh, per client | 60/hour | Phase 2 — implemented |
| Profile writes, per account | 20/minute | Phase 2 — implemented |
| Room creation, per account | 10/hour | Phase 3 — implemented |
| Room joins, per account | 30/minute | Phase 3 — implemented |
| Room joins, per client address | 60/minute (2× the account bucket) | Phase 3 — implemented |
| Chat, per account per match | 10 lines/10 s (socket) | Phase 6 — implemented |
| Game intents, per account per room | 120/minute | added in the operator-hardening pass — refused **before** the match lock, with `Retry-After` |
| Audit trail reads | per account (own events only) | `ONL-7` — `GET /api/v1/me/audit` is scoped by the session, not by a parameter |
| Wrong room codes, per client address | 20 misses/10 min → 5 min block, doubling to 60 min | `ONL-4` — **durable** (`room_join_throttle`), cleared by a successful join, record forgotten after 7 days |
| Failed room-code cooldowns | — | inert: an unknown code and a forbidden room are the same 404, and the per-address join bucket already bounds guessing |

In-process and fixed-window, which is honest for one instance and insufficient for
several. The limiter is injected everywhere it is used, so moving it behind shared state
is a constructor change, not a refactor.

The client key is the peer address, unless the peer is a configured proxy — see the next section.
Trusting `X-Forwarded-For` unconditionally would let any caller choose its own bucket, so before
Phase 9 there was no such setting and the header was ignored; now it is ignored for everyone who is
not named in `TRUSTED_PROXIES`.

## TLS, and what the proxy is trusted to say

TLS terminates at the edge (Caddy, [`DEPLOY.md`](DEPLOY.md)), and the backend never sees a session
key. Two things follow, and both are enforced rather than documented:

**The server refuses a production deployment it cannot describe.** With `APP_ENV=production`, a
`PUBLIC_BASE_URL` that is not `https`, a loopback `APP_HOST`, or a missing `DB_MIGRATE_ON_START` is
a startup failure with exit code 2 and every problem listed at once — not a warning in a log nobody
reads. HSTS, `X-Content-Type-Options` and `Referrer-Policy` are set by the edge, because that is the
layer that knows it is speaking HTTPS.

**Forwarded addresses are believed only from an allowlist.** `TRUSTED_PROXIES` names peers —
addresses or CIDR blocks, never hostnames, because resolving a name a caller controls on every
request would be its own vulnerability. The rules, all covered by `ProxyTrustTest`:

| Situation | Result |
|---|---|
| Peer is not in the list | The header is ignored entirely; the peer is the client. A spoofed `X-Forwarded-For` buys nothing. |
| Peer is trusted, chain `client, proxy` | Right-most untrusted hop wins: `client`. |
| Peer is trusted, whole chain trusted | The left-most hop is the client (the only entry that came from outside). |
| Missing, empty or malformed chain | The peer is the client — never a header that failed to parse. |
| One unparsable entry in the list | Startup fails. A half-parsed allowlist silently trusts a different set than the one written. |
| The engine reports the peer as a host name | It is resolved to an address, because Netty reports `localhost` for loopback connections on some connections and `127.0.0.1` on others. **Only single-label names** are resolved (`localhost`, a container name), never a dotted one: an FQDN or a PTR record is written by the owner of the connecting address, and resolving it forward would let that owner choose what their connection claims to be. Lookups are cached per name, so a numeric peer — the normal case behind a proxy — never resolves anything (`ONL-18`). |

The failure mode to keep in mind is the *wrong* one, and it is not a security hole but an
availability one: if the proxy's address changes and `TRUSTED_PROXIES` is not updated, every client
shares one bucket and the server answers `429` under almost no load. `/api/v1/meta` reports
`proxyHeaders` so the deployment can tell which of the two states it is in, and `DEPLOY.md` pins the
compose subnet for that reason.

**Backups are as sensitive as the database.** `match_snapshots` stores the engine's state, which
includes the answer key ([`DATABASE.md`](DATABASE.md)). A dump is therefore a file that would let
anyone holding it read solutions: it is written with mode 600 on the host, it is never committed,
`.gitignore` and `.dockerignore` keep dumps out of the repository and out of images, and copying one
off the host is a decision to protect it there as well. There is no at-rest encryption in
`scripts/backup-db.sh`; a deployment that needs it puts the dump on an encrypted volume or pipes it
through `age`/`gpg`.

## A room code is a locator, not a credential

Phase 3's central decision, and the one worth stating in this file. A six-character code
is short enough to read aloud, which means it is short enough to guess — the honest
answer is not a longer code, it is to make the code *not be the thing that grants
access*:

- every room route authenticates first: `401` without a session, whatever the code;
- membership is checked per account against `room_members`; a signed-in stranger and an
  unknown code receive the **same** `404 ROOM_NOT_FOUND`, so a code cannot be probed for
  existence even by someone with an account;
- guessing is bounded per address as well as per account, because one leaky client IP
  (a household, a café) should not turn into unlimited guesses;
- being removed is not a ban and does not become one: the code is not a secret, so
  treating it as one in either direction would be security theatre.

The code is stored in plain text and appears in `audit_events.metadata` (with capacity and
membership counts, never tokens), because it is an address, and addresses are things you
write down. The threat this design does **not** address is a code leaked to a third
party: they can join if there is a seat — which is why the host can remove them, and why
Phase 6's live view shows every join.

## The Joker's answer key never leaves the server

Phase 4 is where a projection stops being hypothetical: `EngineMatch` renders
`createClientView` through `WireEncoding.encodeView`, and the transport's only job is to turn
that map into JSON. Two consequences worth stating:

- the Joker-only fields are **omitted**, not nulled, for everyone else — so a detective's
  payload cannot even tell that the field exists (`WireEncoding` writes them inside
  `if (view.isJoker)`);
- the field that *is* per-player (`isJoker`) comes from the engine's own view, and the player
  id that selects the view comes from the session. There is no request body field that can
  change whose view is rendered.

The full answer key (`jokerCompleteDatabase`) is now a live value inside the backend process.
That raises the bar for what may be logged: audit metadata for `match.started` carries the
match id, the room code, the seat count and both versions — never a snapshot, never a player's
hand, never the key.

Phase 5 makes that value **durable**, which is a different risk from making it live: it now
sits in `match_snapshots.engine_state`. The controls are:

- the column is server-only, and the only route over it (`GET …/match/snapshot`) returns the
  version, both build numbers and the snapshot count — never `engine_state`, never `state`;
- the snapshot envelope is checksummed (SHA-256 over canonical JSON), so a row modified in
  place is refused at restore rather than trusted: a tampered answer key cannot become a
  played game;
- a refusal names its reason in the audit trail (`snapshot_checksum_mismatch`,
  `snapshot_rejected: …`, `server_restart_no_snapshot`) and the audit metadata carries the
  reason, the version and the match id — never the state;
- `SnapshotCodec` is the only code that reads or writes that column, and it is explicit: no
  reflection, no `@Serializable` on the engine, so a new engine field cannot silently join the
  wire.

Residual risk, stated rather than hidden: an operator with database access can read the answer
key, exactly as they can read any row. Encryption at rest is a deployment control (Phase 9);
what the schema does today is refuse to *share* it — no client route, no log line, no export.

## The socket's authentication, and why the token is not in the URL

A browser's WebSocket API cannot set an `Authorization` header. The three ways around that are
unequal:

| Approach | Why not (or why) |
| --- | --- |
| `?access_token=…` in the URL | A URL lands in access logs, proxy logs, `Referer` headers and browser history. Rejected. |
| `Sec-WebSocket-Protocol` as a token carrier | Works, but abuses a negotiation header, and a proxy that rewrites or drops it fails confusingly. |
| **`AUTH` as the first frame, with a deadline** | The token travels in the same body as every other credential, an anonymous connection lives 5 seconds at most, and a client that forgets to authenticate is closed rather than left half-open. Chosen. |

Two consequences are enforced, not assumed: an unauthenticated connection is closed with reason
`auth_required` after `authTimeout` (5 s), and a `SUBSCRIBE` runs the *same* membership check the HTTP
read runs — the socket is not a way around a room's door. Every push re-checks membership, so a
removed player stops receiving frames immediately rather than fading out. Since Phase 8 a removal is
also *announced*: the connection receives `CLOSED reason: removed` and is closed, so "removed" is a
fact the client is told rather than a silence it has to interpret (`ONL-13`; what is left of that
item is the per-process part, `ONL-15`).

Per-connection limits (frame size, frame rate, chat rate) are in [`ONLINE_API.md`](ONLINE_API.md).
They are in-process like every other limit here — `ONL-5` (#153) is the honest owner of that.

Chat is **not** persisted and **not** logged: no table, no audit event, no log line, no frame
dumped into an error message. It is table talk between the seats of one match, and a process
restart loses it. That is a deliberate limit, not an accident of the schema.

## Moderation: what a host can do, and what it is worth

A room has one authority — its owner — and three actions, in ascending order of consequence:

| Action | Route | Who is affected | Undone by |
|---|---|---|---|
| Remove (kick) | `DELETE …/members/{accountId}` | one seat, now; the player may rejoin | themselves, by joining |
| Ban | `POST …/bans` | one seat now, and every future join by that account | the host, `DELETE …/bans/{accountId}` |
| Close | `POST …/close` | the room and everyone in it | nothing; the code is dead |

What this is **not**: there is no moderator, no account-wide ban, no mute and no report queue. A ban
is scoped to the room it was made in and dies with that room, because the host of one game has
authority over that game and nothing else. Inventing wider authority would need a review process,
an appeal and somebody accountable for it — none of which a phase can conjure.

The refusals are chosen so a ban cannot be used as a probe:

- a banned account's join is `403 ROOM_BANNED` with the host's reason (they were already inside, so
  hiding the room would only confuse the one person the answer is for);
- an account that never joined that room is `404 ROOM_NOT_FOUND`, indistinguishable from a bad code
  — so "does this account exist" and "is this room real" are not answerable through the ban routes;
- a non-member is `404` on all three routes; a member who is not the host is `403 ROOM_FORBIDDEN`,
  and bans are not listed to the table.

The reason field is the one place a host writes free text. It is capped at 200 characters, shown only
to the host (in the list) and to the banned player (in the refusal), and copied into the
`room.member_banned` audit row — so when the room is deleted and its ban rows cascade away, the
decision survives with the words that explain it. Ban and unban are `60/hour` per host, so an account
cannot empty a room faster than people can join it.

Presence (`isConnected`) is deliberately unauthenticated information about a member: it is shown to
members of the same room, and it says only whether a socket is currently subscribed in this process.
It is not a login indicator, and it must never be used for authorization.

## Input, output and SQL



- Every statement is parameterised; a nickname that reads like SQL is stored as a nickname,
  and a test asserts the table is still there afterwards.
- Nicknames are validated by code point (letters, digits, space, `-`, `_`, `.`), so control
  characters and angle brackets never reach the database.
- The API returns JSON only, and the client renders nicknames as text — the online service
  never emits HTML, so there is nothing to escape on the way out.
- Unknown JSON fields are refused (`INVALID_BODY`), so a client cannot quietly smuggle a
  field past validation into a future handler that might read it.
- Bodies over `MAX_REQUEST_BYTES` (1 MB default) are refused on the declared
  `Content-Length` before routing.

## What the database can and cannot tell you

- `auth_sessions` holds `refresh_token_hash`, `access_token_hash` and the revocation
  reason, so "was this token ever issued, and what happened to it?" is answerable, which is
  the whole point of keeping rotated rows.
- `audit_events` records: `account.guest_created`, `session.refreshed`, `session.logout`,
  `session.revoked`, `session.reuse_detected`, `profile.updated`, and Phase 3's
  `room.created`, `room.joined`, `room.left`, `room.cancelled`, `room.member_removed`.
  It is not a second copy of the profile: field *names* only, never values, and room
  metadata is the code and the seat counts, never a token; Phase 4 adds `match.started` and
  `match.abandoned`, with the match id and a reason string. Phase 5 adds no new audit event
  type: an intent is not audited (a match can carry a few hundred of them, and none is an
  administrative act), while `match.abandoned` now also records `stateVersion` and, for a
  failed restore, the reason the snapshot was refused.
- `match_snapshots` holds the engine's state, including the answer key. It is not an audit
  table and it is not read by anything that answers a player: only `SnapshotCodec` decodes it,
  and only for a restore.
- Phase 6 adds one event, `match.finished`, for a case the *engine* ended (every mystery solved, or
  a round clock that decided it) — with the match id, the code, the state version and the engine's
  reason sentence, never the state. Intents, socket frames and chat lines are not audited: there are
  hundreds per match and none is an administrative act. Chat is not recorded anywhere at all.

## Deferred, and why

| Control | Phase | Note |
|---|---|---|
| HTTPS/WSS in production | 9 | **Done in Phase 9**: the edge terminates TLS and redirects HTTP, and the process still refuses a non-https `PUBLIC_BASE_URL`. |
| Trusted client IP behind a proxy | 9 | **Done in Phase 9**: `ProxyTrust` + `TRUSTED_PROXIES`, measured end-to-end in `LocalServerTest` and in CI through a real container. |
| Shared rate-limit state | 9+ | Still open and still honest: `ONL-5` (#153). Needs more than one instance to matter. |
| Password/email accounts, account recovery, guest→account upgrade | after this milestone | The plan defers them explicitly (§5.2). |
| Dependency and image scanning, secret rotation procedure | 10 | The image exists now (`backend/Dockerfile`), is built and smoke-tested in CI, but nothing scans its layers and no secret has been rotated. |
| Backups and a restore test | 9 | **Done in Phase 9**: `scripts/backup-db.sh`, `scripts/restore-db.sh` and a drill in CI that dumps the CI database, restores it into a second one, and compares every table's row count. |
| WebSocket authentication and per-message limits | 6 | Done in Phase 6 (`ONLINE_API.md`). |
| A removed or banned player cannot keep watching, and is told why | 8 | `MatchSocketTest` — a kick, a ban and a leave each end the socket with their own reason. |

## Threat-model status (plan §10.4)

| Test | State |
|---|---|
| Revoked session cannot reconnect | ✅ Phase 2 — logout/revoke tests |
| Expired refresh token cannot be used | ✅ Phase 2 |
| Refresh token reuse revokes the token family | ✅ Phase 2 |
| Rate limits work | ✅ Phase 2 (identity routes) |
| Oversized payload is rejected | ✅ Phase 1 |
| SQL injection strings are treated as data | ✅ Phase 2 |
| No bearer token in a database column, log or body | ✅ Phase 2 |
| Player A cannot read Player B's private view | ⏳ Phase 6 (no private view exists yet) |
| Ordinary detective cannot obtain the Joker database | ✅ Phase 4 for the projection — `MatchHttpTest.each player reads their own view…` asserts a detective's payload does not name `jokerLetter` or `jokerCompleteDatabase`; Phase 5 must keep that true once intents and snapshots exist |
| Cannot submit an intent for another player | ✅ Phase 4 for reads: no route takes a player id, so a caller can only read the seat the session belongs to (`MatchHttpTest.each player reads their own view…`); intents arrive in Phase 5 with the same rule |
| Player outside a room cannot subscribe to its events | ⏳ Phase 6 |
| Room code alone cannot authorize membership | ⏳ Phase 3 |
| Private message is not broadcast to others | ⏳ Phase 6 |
| Client cannot forge a winner | ⏳ Phase 5 (no intents yet; the winner is the engine's field and is never read from a request) |
| Replayed idempotency key applies once | ⏳ Phase 5 |
