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
- **never `localStorage`**: the plan forbids long-lived bearer tokens there (§5.2), and a
  test asserts the adapter does not touch it.
- Android will use the platform keystore through the Capacitor shell; the interface is
  what that adapter will implement.

## Rate limits and abuse

| Bucket | Default | Owner |
|---|---|---|
| Guest creation, per client | 10/hour | Phase 2 — implemented |
| Refresh, per client | 60/hour | Phase 2 — implemented |
| Profile writes, per account | 20/minute | Phase 2 — implemented |
| Room lookup/join | — | Phase 3 |
| Chat, game intents | — | Phase 6 |
| Failed room-code cooldowns | — | Phase 3 |

In-process and fixed-window, which is honest for one instance and insufficient for
several. The limiter is injected everywhere it is used, so moving it behind shared state
is a constructor change, not a refactor. The client key is the remote address: trusting
`X-Forwarded-For` before there is a proxy would let any caller choose its own bucket, so
that stays a Phase 9 change with a proxy to configure.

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
  `session.revoked`, `session.reuse_detected`, `profile.updated`. It is not a second copy of
  the profile: field *names* only, never values.

## Deferred, and why

| Control | Phase | Note |
|---|---|---|
| HTTPS/WSS in production | 9 | The process refuses to start with a non-https `PUBLIC_BASE_URL`, but the certificate and tunnel are operational work. |
| Trusted client IP behind a proxy | 9 | Needs a proxy to exist; see above. |
| Shared rate-limit state | 9 | Needs more than one instance. |
| Password/email accounts, account recovery, guest→account upgrade | after this milestone | The plan defers them explicitly (§5.2). |
| Dependency and image scanning, secret rotation procedure | 9–10 | Container image does not exist yet. |
| Backups and a restore test | 9 | Never claim durability without having restored one. |
| WebSocket authentication and per-message limits | 6 | No socket exists yet. |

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
| Ordinary detective cannot obtain the Joker database | ⏳ Phase 4–5 |
| Cannot submit an intent for another player | ⏳ Phase 4 |
| Player outside a room cannot subscribe to its events | ⏳ Phase 6 |
| Room code alone cannot authorize membership | ⏳ Phase 3 |
| Private message is not broadcast to others | ⏳ Phase 6 |
| Client cannot forge a winner | ⏳ Phase 4–5 |
| Replayed idempotency key applies once | ⏳ Phase 5 |
