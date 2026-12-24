# Online API

**Status:** Phase 2. Only identity exists; rooms (Phase 3), matches (Phases 4–6) and the
WebSocket transport (Phase 6) are not built, and this file says nothing about them
beyond where they will live. Base path is `/api/v1`; the LAN host's `/api/v2` is a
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
| `NOT_FOUND` | 404 | No such endpoint or session |
| `PAYLOAD_TOO_LARGE` | 413 | Declared body over `MAX_REQUEST_BYTES` (1 MB) |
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
