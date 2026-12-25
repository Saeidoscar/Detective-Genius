# Online API

**Status:** Phase 4. Identity, rooms and the start of a match exist over HTTP; match
intents (Phase 5) and the WebSocket transport (Phase 6) are not built, and this file says
nothing about them beyond where they will live. Base path is `/api/v1`; the LAN host's `/api/v2` is a
different contract and is documented in `docs/architecture/`.

## Conventions

- **JSON only**, `Content-Type: application/json`. Unknown fields in a request body are
  **refused** (`400 INVALID_BODY`) rather than ignored: a client that sends `role:
  "admin"` has a bug, and silently dropping it hides the bug until it matters.
- **Identity comes from the header.** `Authorization: Bearer <accessToken>`. No route
  accepts an account id in a body as proof of anything.
- **Timestamps** are ISO-8601 UTC (`2026-12-24T18:18:11.412Z`).
- **Errors** are one envelope: `{"error":{"code":"…","message":"…"}}`. The message is
  written for a player, never for a stack trace.
- **Retries**: a client refreshes when it sees `401 SESSION_EXPIRED`, and backs off for
  `Retry-After` seconds on `429`.

## Tokens

| | Prefix | Lifetime (default) | Stored server-side as |
|---|---|---|---|
| Access token | `dga_` | 15 minutes (`AUTH_ACCESS_TTL_SECONDS=900`) | SHA-256 hex, indexed, unique |
| Refresh token | `dgr_` | 30 days (`AUTH_REFRESH_TTL_SECONDS=2592000`) | SHA-256 hex, indexed, unique |

Both are 32 random bytes, base64url, and both are **single-use in effect**: the access
token dies with its session row, and the refresh token dies when it is exchanged. A
refresh token presented twice revokes the whole family — the second presentation is
treated as theft, not as a retry.

## Endpoints

### `POST /api/v1/auth/guest`

Bootstraps a guest identity: an account, a profile with safe defaults, and a session.

```json
{ "deviceLabel": "Pixel 7", "locale": "en" }
```

Both fields are optional; `deviceLabel` is free text (≤ 64 chars, control characters
stripped), `locale` falls back to `en` if it is not `xx` or `xx-YY`.

`201 Created`:

```json
{
  "accountId": "3f2a…",
  "isGuest": true,
  "profile": { "nickname": "Detective-3F2A", "avatarId": "detective", "locale": "en" },
  "accessToken": "dga_…",
  "accessExpiresAt": "2026-12-24T18:33:11.412Z",
  "refreshToken": "dgr_…",
  "refreshExpiresAt": "2027-01-23T18:18:11.412Z",
  "sessionId": "9c11…"
}
```

Rate limit: 10/hour per client (`RATE_LIMIT_GUEST_PER_HOUR`).

### `POST /api/v1/auth/refresh`

```json
{ "refreshToken": "dgr_…" }
```

`200 OK` with the same shape as guest bootstrap, including the profile (so a client
does not need a second round trip after a reload).

- the presented token is consumed and replaced;
- presenting a token that was already consumed → `401 SESSION_INVALID`, and **the whole
  family is revoked**, so the token that replaced it stops working too;
- an expired refresh token → `401 SESSION_EXPIRED`.

Rate limit: 60/hour per client (`RATE_LIMIT_REFRESH_PER_HOUR`).

### `POST /api/v1/auth/logout`

Requires a bearer token. Revokes the caller's session family. `204 No Content`, and
idempotent: signing out twice is not an error.

### `GET /api/v1/auth/sessions`

Requires a bearer token. The caller's live sessions:

```json
{ "sessions": [ { "id": "9c11…", "deviceLabel": "Pixel 7",
                  "createdAt": "…", "lastUsedAt": "…", "expiresAt": "…", "current": true } ] }
```

### `DELETE /api/v1/auth/sessions/{id}`

Requires a bearer token. Revokes one session the caller owns — `204`, or `404` if it is
not theirs. Deliberately `404` and not `403`: a `403` would confirm that the id exists.

### `GET /api/v1/me`

Requires a bearer token.

```json
{ "accountId": "3f2a…", "isGuest": true, "createdAt": "…",
  "profile": { "nickname": "Reem", "avatarId": "owl", "frameId": "frame_gold",
               "backdropId": null, "locale": "pt-BR" } }
```

### `GET /api/v1/me/audit`

Requires a bearer token. The caller's own audit trail, newest first (`ONL-7`): what
this account did, or what was done to it — `account.guest_created`, `session.refreshed`,
`session.reuse_detected`, `profile.updated`, `room.member_removed`, `match.started`.

Query: `limit` (1–100, default 50), `type` (one event type), and the cursor
`before` + `beforeId` taken from the previous response. Sending one half of the
cursor is a `400`, not a guess.

```json
{ "events": [
    { "id": "8c1e…", "type": "session.reuse_detected", "requestId": "…",
      "createdAt": "2026-12-17T09:41:02Z",
      "metadata": "{\"tokenFamilyId\":\"…\"}" } ],
  "nextBefore": "2026-12-17T09:41:02Z", "nextBeforeId": "8c1e…" }
```

There is **no account id in the response** and no parameter to ask for one: the
query is scoped to the session's account, so reading another person's trail is not
a permission this API can express. `nextBefore` is null when the page took
everything, which is how a client stops.

### `PATCH /api/v1/me/profile`

Requires a bearer token. Fields are optional and independent:

```json
{ "nickname": "Reem", "avatarId": "owl", "frameId": "", "locale": "pt-BR" }
```

- absent field → unchanged;
- `""` → clears `frameId`/`backdropId` (the only fields that can be cleared);
- `nickname`: 2–24 characters of letters, digits, space, `-`, `_`, `.`; internal runs of
  whitespace collapse to one space;
- `avatarId`/`frameId`/`backdropId`: lowercase slug (`^[a-z][a-z0-9_-]{0,39}$`). Whether
  an id exists in the catalogue is a client-side question until the catalogue is shared;
  a malformed id is refused, an unknown-but-well-formed one is accepted;
- `locale`: `xx` or `xx-YY`.

`200 OK` with the full profile. Rate limit: 20/minute per **account**
(`RATE_LIMIT_PROFILE_WRITES_PER_MINUTE`) — an authenticated caller is limited by
account, not by an IP a household might share.

## Rooms

Every room route requires a bearer token. A room code is a **locator**, never a
credential: it says where the room is, never that you may enter it. So an anonymous
request is `401`, and a signed-in stranger gets the *same* `404 ROOM_NOT_FOUND` an
unknown code produces — which is what stops a code from being probed for existence.

Codes are six characters from an alphabet with no `0/O`, `1/I/L` or `U` (read aloud,
written down, typed by a human).

### `POST /api/v1/rooms`

```json
{ "capacity": 6, "visibility": "CODE" }
```

Both fields are optional; defaults come from `ROOM_DEFAULT_CAPACITY` (6) and
`CODE`. `capacity` must be 4–20 (the engine's `MIN_PLAYERS`/`MAX_PLAYERS`);
`visibility` accepts `CODE` only. `PUBLIC` is `400 UNSUPPORTED` with a sentence
about what this server does — a room is reachable by its code and nothing lists it
(`ONL-3`; the column no longer accepts the value either, migration 8). `CODE` means
"reachable by its code", which is exactly what a private room is.

`201 Created`:

```json
{ "room": { "code": "K7QM2X", "status": "WAITING", "visibility": "CODE",
            "capacity": 6, "protocolVersion": 1,
            "createdAt": "…", "expiresAt": "…" },
  "members": [ { "accountId": "…", "nickname": "Reem", "role": "OWNER",
                 "ready": false, "joinedAt": "…", "isConnected": false } ] }
```

The owner is seated by the same insert that creates the room. Limits: 3 rooms owned and
5 joined, both per account — fixed numbers in `RoomPolicy` for now, promoted to
settings when play shows they are wrong.

### `GET /api/v1/rooms`

The rooms the caller is still in, newest first. Rooms the caller has left or that have
expired are not listed — this is a resume list, not history.

### `GET /api/v1/rooms/{code}`

The room and its members. Members only.

Every member carries `isConnected`, and it is always present so a client can render "offline" from
the value rather than from a missing key. It is **presence, not a claim about being online**: true
means this account holds a socket subscribed to this room's *current match* in the process answering
the request. A waiting room has no match, so it reports `false` for everybody — a poll is not
presence. Multi-instance presence is `ONL-15`. A reload may offer the same seat back (`ONL-17`): the
client remembers the session and the room in the tab and calls `POST /join` again with the *same*
account, so the seat is the server's to restore — nothing is reconstructed client-side, and a room
that has since closed or started ends the offer rather than inventing a player.

### `POST /api/v1/rooms/{code}/join`

**Wrong codes are throttled durably** (`ONL-4`): twenty `ROOM_NOT_FOUND` answers in ten minutes block
that client address for five minutes (`429 RATE_LIMITED`, `Retry-After`), doubling on each repeat up to
an hour, and a restart does not clear it. A successful join clears the record. Nothing is counted per
code — an unknown room and a room you are not in are the same `404`, and a per-code counter would
answer the question that `404` refuses to.

Joins, or re-joins if this account already holds a seat (the same seat, not a second
one — re-joining is how a client recovers from a dropped connection). `200` with the
room view. Joining a full room, a closed room or an expired room is `409`; the room in
the message says which.

If the host has **banned** this account from this room, the answer is `403 ROOM_BANNED` and the
message carries the host's reason, if they wrote one. It is checked before the seat (a banned player
is never also a member) and inside the room's row lock, so a ban and a join cannot cross. A stranger
still gets `ROOM_NOT_FOUND`, which is what keeps "banned" from being a way to probe rooms.

Not a queue: if the room is full the answer is "full", not "wait".

### `POST /api/v1/rooms/{code}/leave`

`204`. A player's seat is marked left and the seat is available again. When the
**owner** leaves, the room is cancelled (`CANCELLED`) and emptied in the same
transaction — a room cannot outlive the person running it, and there is no ownership
transfer in Phase 3.

### `POST /api/v1/rooms/{code}/close`

`204`. Owner only. Cancels the room and marks every seat left. A second close is `409
ROOM_NOT_ACTIVE`: closing is not idempotent, because "it was already closed" is
information a client should be told, not have hidden.

### `PATCH /api/v1/rooms/{code}/me`

```json
{ "ready": true }
```

`200` with the room view. A member's own ready flag, the host's included — the host
plays a seat like anybody else, and the engine's start rule counts every seat. Persisted,
so a restart keeps it and the host's screen still shows who is ready.

### `DELETE /api/v1/rooms/{code}/members/{accountId}`

Owner only. `200` with the room view; the removed seat is marked left and the capacity
frees up. Being removed is **not** a ban — the player can rejoin, which is the behaviour a game
between friends wants when somebody taps the wrong row.

What a removal *does* do since Phase 8 is end that player's socket: the connection receives
`CLOSED` with `reason: "removed"` and is closed, so a kicked screen stops showing a room its owner
has been thrown out of instead of leaving it stale until a reload.

### `POST /api/v1/rooms/{code}/bans`

```json
{ "accountId": "…", "reason": "posting spoilers" }
```

Owner only. `200` with the room view. A ban is a different object from a removal: it frees the seat,
ends the player's socket (`CLOSED reason: "banned"`), and refuses the **next join** with
`403 ROOM_BANNED` until it is lifted. `reason` is optional and at most 200 characters — it is shown
to the host in the ban list and to the player in the refusal.

The target must be somebody who was in this room: an account id that never joined answers the room's
own `404 ROOM_NOT_FOUND`, so the endpoint cannot be used to ask whether an account exists or to
pre-ban a guessed id. Banning twice is `400 INVALID_ROOM` rather than a second row; banning yourself
is `400 INVALID_ROOM` (that is closing the room). Bucket: `room.ban`, 60/hour per host.

A ban is **room-scoped** and dies with the room. There is no account-wide ban list, because there is
no moderator: the host of one room is not an authority over an account anywhere else, and a global
list would be a review process nobody has. The room itself is the lifetime — no `expires_at`,
`ON DELETE CASCADE`.

### `GET /api/v1/rooms/{code}/bans`

Owner only, `200`:

```json
{ "bans": [ { "accountId": "…", "nickname": "Reem", "bannedByAccountId": "…",
              "reason": "posting spoilers", "createdAt": "…" } ] }
```

Newest first. `nickname` is `null` if the account no longer has a profile; it is read from the
profile, never invented. Non-members get `404 ROOM_NOT_FOUND`, members who are not the host get
`403 ROOM_FORBIDDEN` — bans are the host's business, not the table's.

### `DELETE /api/v1/rooms/{code}/bans/{accountId}`

Owner only. `200` with the room view; the player may join again. A ban that is not there is `409
ROOM_NOT_BANNED`, not a silent success: lifting a ban is an action somebody meant to take, and
"already not banned" is the answer they need.

### Expiry

A room expires `ROOM_TTL_MINUTES` (default 120) after creation. Expiry is *lazy*: every
room operation first runs one indexed `UPDATE` that marks waiting rooms past
`expires_at` as `EXPIRED`, so there is no timer to miss, no scheduler to be down, and
a restart cannot leave a room waiting forever. `RoomService.sweepExpired` is the same
statement exposed for the scheduler Phase 6 adds.

## Matches

Starting is a room action, and the rules are the engine's: at least 4 seats, an **even**
number of seats, and every seat ready (`ValidationRules.canStartGame`). A refusal carries
the engine's own sentence, because a paraphrase here would be a second rule set.

### `POST /api/v1/rooms/{code}/start`

Host only. `201 Created`:

```json
{ "matchId": "…", "playerId": "<yours>", "stateVersion": 1, "outcome": "started",
  "view": { "phase": "QUESTION_CREATION", … } }
```

`view` is `WireEncoding.encodeView` — the engine's per-player allowlist, converted to JSON
and passed through unchanged. Nothing is added by the transport, which is why a detective's
payload does not contain `jokerLetter` or `jokerCompleteDatabase`: those keys are only ever
written for the Joker.

Refusals: `403 MATCH_FORBIDDEN` (not the host), `409 MATCH_NOT_STARTABLE` (the engine's
reason, verbatim), `409 MATCH_ALREADY_STARTED`, `409 ROOM_NOT_ACTIVE`, `404 ROOM_NOT_FOUND`.
The room moves `WAITING → IN_PROGRESS` and records the match in `rooms.current_match_id`.

### `GET /api/v1/rooms/{code}/match`

The caller's own projection:
`{ "matchId", "playerId", "stateVersion", "outcome", "finished", "view" }`. `outcome` is `null` for
a plain read, and `finished` is true when the case is over — this view is final. There is **no** route that takes a player id, so "read
another player's view" is not a check that can be forgotten — the id comes from the session.

`404 ROOM_NOT_FOUND` for a non-member (the same answer an unknown code gets),
`404 MATCH_NOT_FOUND` when nothing has started, `409 MATCH_NOT_ACTIVE` when the match is
over, and `409 MATCH_UNAVAILABLE` when the match cannot be resumed — see below.

### `POST /api/v1/rooms/{code}/match/intents`

Every in-match action, one route. Membership is the caller's (`404 ROOM_NOT_FOUND`), the
player is the session's account, and the engine's own refusal is the message.

```json
{ "type": "SUBMIT_QUESTIONS", "questions": ["…", "…", "…"], "expectedVersion": 4 }
```

| `type` | Fields | Engine call |
| --- | --- | --- |
| `SUBMIT_QUESTIONS` | `questions` (exactly 3) | `submitQuestions` |
| `SUBMIT_ANSWERS` | `answers` (`questionId → text`) | `submitAnswers` |
| `SUBMIT_GUESS` | `challengeType`, `singleSuspectId` / `suspectPair` | `submitGuess` |
| `SUBMIT_JOKER_IDENTIFICATION` | `accusedPlayerId` | `submitJokerIdentification` |
| `SUBMIT_WILL` | `willType`, `targetPlayerId`, `payloadText`, `isSelfInference` | `submitWill` |
| `ANSWER_WILL` | `willId`, `answerText` | `answerWillQuestion` |
| `SKIP_WILL` | — | `skipWill` |
| `ADVANCE_TIMEOUTS` | — (host only) | `evaluateRoundTimeout` |

`200 OK` with the same envelope as the read, plus `outcome`: `questions_submitted`,
`answers_submitted`, `correct`, `incorrect`, `incorrect_eliminated`, `already_solved`,
`identified`, `incorrect_first`, `incorrect_second_eliminated`, `will_submitted`,
`will_answered`, `will_skipped`, `round_resolved`. A guess that completes the round's
threshold answers `"…;round_advanced"` — the advancement is the engine's side effect, not a
second intent.

`expectedVersion` is optional and is the optimistic guard: a client that sends the
`stateVersion` it last saw is refused with `409 MATCH_STALE_STATE` if the match has moved,
rather than acting on a state it never rendered. The message names both versions.

Refusals: `409 MATCH_REJECTED` (the engine's sentence, verbatim — a question shorter than
five characters, an answer set that is not the assignment, a guess in the wrong phase),
`400 INVALID_INTENT` (the intent is understandable but incomplete: the message names the
field), `400 INVALID_BODY` (unknown field or unparseable body — `playerId` is not accepted
anywhere), `403 MATCH_FORBIDDEN` (`ADVANCE_TIMEOUTS` from a player), `409 MATCH_NOT_ACTIVE`,
`404 ROOM_NOT_FOUND`.

A refusal writes nothing: no version bump, no snapshot.

### `GET /api/v1/rooms/{code}/match/snapshot`

Metadata about the snapshot trail, for any member:

```json
{ "matchId": "…", "stateVersion": 7, "schemaVersion": 1, "protocolVersion": 2,
  "engineVersion": "1.4.0", "snapshots": 7 }
```

Deliberately metadata only. `match_snapshots.engine_state` holds the Joker's answer key; a
route that returned it "for debugging" would be a permanent hole, so this route answers with
versions and never with state.

### `POST /api/v1/rooms/{code}/match/abandon`

Host only, `204`. Ends the match (`ABANDONED`) and finishes the room in one transaction.
Intents now drive a match forward, so this is the host's escape hatch rather than the only
ending: a room is never unclosable.

### What a restart does

Every accepted mutation writes a snapshot at the next state version, in the same transaction
that bumps `matches.state_version`. A match therefore exists in the database as a verifiable
trail, not only in the process that played it.

After a restart, the first read or intent restores the match from the newest snapshot that
verifies:

- the schema (`snapshotSchema`) is one this build knows,
- the protocol and engine version are this build's,
- the SHA-256 checksum in the envelope matches its canonical contents, and the row's
  `checksum` column matches the envelope.

If it verifies, play continues from `matches.state_version` with `appliedAt`-exact state: same
phase, same round, same papers. If there is no snapshot, if the checksum does not match, or if
the snapshot came from another engine build, the match is **not** restored on a guess: it is
closed (`ABANDONED`, `end_reason = server_restart_no_snapshot` /
`snapshot_checksum_mismatch` / `snapshot_rejected: …`), the room finishes, and the answer is
`409 MATCH_UNAVAILABLE`. Refusing a lie is the point of the checksum.

Known limit: the engine's `RoundState` stores absolute deadlines, so a round restored after a
long outage can already be expired. Timers are evaluated on request (`ADVANCE_TIMEOUTS`), so
the round resolves on the next action rather than at the instant it expired.

## Realtime (Phase 6)

One WebSocket, one protocol, at `GET /api/v1/ws`. It carries the **same** intents and the **same**
per-player projections as the HTTP routes — it is a transport, not a second API — and it exists so a
table sees each other's moves without polling.

### Connecting

A browser's WebSocket API cannot set an `Authorization` header, and a token in a query string ends
up in every access log on the path. So a connection opens **anonymous** and must send `AUTH` within
5 seconds:

```json
{ "type": "AUTH", "accessToken": "<access token>" }
```

Answer: `{"type":"AUTHENTICATED","accountId":"…","protocolVersion":2}`. No `AUTH` in time closes the
connection (`1008`, reason `auth_required`); a token that is not a live session closes it with the
same `SESSION_INVALID`/`SESSION_EXPIRED` code the HTTP routes use (`auth_failed`).

### Frames

Client → server (all text, strict JSON: an unknown field is an error, not a silent no-op):

| `type` | Fields | Effect |
| --- | --- | --- |
| `AUTH` | `accessToken` | authenticates the connection (once) |
| `SUBSCRIBE` | `code` | subscription to that room's current match; membership checked exactly as `GET /match` checks it |
| `INTENT` | `intent` (the same body the HTTP route takes) | the same `MatchService.intent` call |
| `CHAT` | `text` (≤ 200 characters) | table talk, broadcast to the match's subscribers |
| `PING` | — | `PONG` |

Server → client:

| `type` | Meaning |
| --- | --- |
| `AUTHENTICATED` | the token was accepted; `protocolVersion` is the engine's |
| `SUBSCRIBED` | `matchId`, `stateVersion` — then a `STATE` frame |
| `STATE` | `matchId`, `stateVersion`, `outcome`, `finished`, `view` — **this caller's** projection. `outcome` is present only on the answer to this connection's own `INTENT`; a state pushed because somebody else moved the match carries the new `stateVersion` and no outcome (a projection is not a reply) |
| `CHAT` | `playerId`, `nickname`, `text`, `at` |
| `PONG` | answer to `PING` |
| `ERROR` | `code`, `message`, optionally `matchId`; the connection stays open unless the limit that produced it says otherwise |
| `CLOSED` | the subscription or the connection is ending: `reason` — `match_over` (the final `STATE` carries `finished: true`), `subscription_ended`, `auth_required`, `auth_failed`, `rate_limited`, `FRAME_TOO_LARGE`, and the three the room sends: `removed` (the host kicked you), `banned` (the host banned you), `left` (you left) |

**Read the reason from `CLOSED`, not from the close code.** A WebSocket close code is best-effort by
specification: a proxy may drop it, and a session that ends abruptly carries none. The `CLOSED` frame
travels in the same ordered stream as every other frame, so it is the part a client can rely on — and
the close code (`1008` for the auth refusals, `1009` for size, `1013` for rate) still carries the
same reason wherever the transport does deliver it.

`STATE` frames are authoritative snapshots of `stateVersion`: they are **duplicates when they are
duplicates**, and a client that ignores any frame whose version it already has is correct. A player
who sends an `INTENT` receives both the direct reply and the hub's publish for the same version.

### Limits, and what a client should do

| Limit | Value | On exceeding |
| --- | --- | --- |
| Anonymous connection | 5 s | `ERROR AUTH_REQUIRED` + `CLOSED auth_required`, then close `1008` |
| Frame size | 64 KiB (`maxRequestBytes`, capped) | `ERROR FRAME_TOO_LARGE` + `CLOSED FRAME_TOO_LARGE`, then close `1009` |
| Frames per connection | 120 per 10 s | `ERROR RATE_LIMITED` + `CLOSED rate_limited`, then close `1013` |
| Chat | 10 lines per 10 s, ≤ 200 chars | `ERROR RATE_LIMITED` (chat only) / `ERROR INVALID_CHAT` |
| One match per connection | — | `ERROR ALREADY_SUBSCRIBED` |

The three room reasons are **terminal**: one of them may be retried by asking the host, the other
two are exactly the answer a retry would get again. A client must not reconnect silently on
`removed`, `banned` or `left` — it should show what happened and go back to the lobby.

A `rate_limited` close is a reconnect-and-slow-down, not a ban: the budget is a fixed window per
account, like every other limit in this backend (`Retry-After` semantics do not exist on a frame, so
the `ERROR` message names the seconds).

### Chat is table talk, and it is not stored

Every seat of the match receives it; nobody else does, and it is written to no table, no log line
and no audit event. A restart loses it — the engine has no chat log, so pretending otherwise would
need a table this phase does not have. Private channels (a will's question to one player, or
anything the Joker alone may read) are **not** in this protocol yet; see `ONL-14`.

### What the socket does not do

No match is *started* over the socket (that is still `POST …/start`), no room is joined over it, and
nothing is pushed for a match this process does not hold. A connection that subscribes to a match
mid-restore gets the same refusal the HTTP read would give.

## Error codes

| Code | Status | Meaning |
|---|---|---|
| `AUTH_REQUIRED` | 401 | No bearer token, or one that is not a bearer token |
| `SESSION_INVALID` | 401 | Unknown, revoked, rotated, reused or suspended — start a new session |
| `SESSION_EXPIRED` | 401 | Access or refresh lifetime is over; refresh, or start a new session |
| `RATE_LIMITED` | 429 | See `Retry-After` |
| `PROFILE_INVALID` | 400 | A field failed its rule; the message says which rule |
| `INVALID_BODY` | 400 | Missing, unparseable, or containing unknown fields |
| `INVALID_SESSION_ID` | 400 | The path segment is not a UUID |
| `INVALID_ACCOUNT_ID` | 400 | The member path segment is not an account id |
| `NOT_FOUND` | 404 | No such endpoint or session |
| `PAYLOAD_TOO_LARGE` | 413 | Declared body over `MAX_REQUEST_BYTES` (1 MB) |
| `INVALID_ROOM_CODE` | 400 | Not six characters from the code alphabet (also the answer for look-alikes) |
| `ROOM_NOT_FOUND` | 404 | No such room — or you are not in it; the two are indistinguishable on purpose |
| `ROOM_FULL` | 409 | Every seat is taken |
| `ROOM_NOT_ACTIVE` | 409 | The room is closed or expired |
| `ROOM_FORBIDDEN` | 403 | Members only, or owner only |
| `ROOM_BANNED` | 403 | The host banned this account from this room; the message carries their reason |
| `ROOM_NOT_BANNED` | 409 | Lifting a ban that is not there |
| `TOO_MANY_ROOMS` | 409 | The per-account owned/joined ceiling |
| `INVALID_ROOM` | 400 | A room field failed its rule (capacity outside 4–20, malformed body) |
| `UNSUPPORTED` | 400 | A documented field the phase does not implement, e.g. `PUBLIC` |
| `MATCH_FORBIDDEN` | 403 | The host's action, attempted by a player |
| `MATCH_NOT_FOUND` | 404 | Nothing has started in that room |
| `MATCH_NOT_STARTABLE` | 409 | The engine refused the table; its sentence is the message |
| `MATCH_ALREADY_STARTED` | 409 | One match per room at a time |
| `MATCH_NOT_ACTIVE` | 409 | The match is over |
| `MATCH_UNAVAILABLE` | 409 | No snapshot of the match could be verified; the match was closed |
| `MATCH_REJECTED` | 409 | The engine refused the intent; its sentence is the message |
| `MATCH_STALE_STATE` | 409 | `expectedVersion` is older than `stateVersion`; the message names both |
| `INVALID_INTENT` | 400 | The intent is understandable but incomplete; the message names the field |
| `INTERNAL` | 500 | The server failed; the message carries a request id, nothing else |

`SESSION_INVALID` and `SESSION_EXPIRED` are the only two distinctions a client gets,
and both are actionable. Everything else about a failed authentication — unknown vs
revoked, this account vs another — is deliberately indistinguishable.

## Rate limits

| Bucket | Key | Default | Configurable |
|---|---|---|---|
| Guest creation | client address | 10/hour | `RATE_LIMIT_GUEST_PER_HOUR` |
| Refresh | client address | 60/hour | `RATE_LIMIT_REFRESH_PER_HOUR` |
| Profile writes | account id | 20/minute | `RATE_LIMIT_PROFILE_WRITES_PER_MINUTE` |
| Room creation | account id | 10/hour | `RATE_LIMIT_ROOM_CREATE_PER_HOUR` |
| Room joins | account id | 30/minute | `RATE_LIMIT_ROOM_JOIN_PER_MINUTE` |
| Room joins | client address | 60/minute (2× the account bucket) | derived from the above |
| Bans | host account | 60/hour | `RoomPolicy.bansPerHour` (a field, not yet an env var) |
| Game intents | account id + room code | 120/minute | `MatchService.intentLimit` (a field, not yet an env var) |

Fixed windows, in process, one instance. A boundary can let `2 × limit` through; that
is enough for abuse control and is written down rather than papered over. Multi-instance
deployments need shared state (plan §9) before these numbers mean anything globally.

## Example session

```bash
BASE=http://127.0.0.1:8080

# 1. become a guest
curl -sS -X POST "$BASE/api/v1/auth/guest" \
  -H 'content-type: application/json' \
  -d '{"deviceLabel":"curl","locale":"en"}'

# 2. use the access token
curl -sS "$BASE/api/v1/me" -H "authorization: Bearer $ACCESS"

# 3. rotate
curl -sS -X POST "$BASE/api/v1/auth/refresh" \
  -H 'content-type: application/json' -d "{\"refreshToken\":\"$REFRESH\"}"

# 4. the old refresh token is now theft, not a retry:
#    401 SESSION_INVALID, and the new pair is revoked with it
curl -sS -X POST "$BASE/api/v1/auth/refresh" \
  -H 'content-type: application/json' -d "{\"refreshToken\":\"$OLD_REFRESH\"}"
```
