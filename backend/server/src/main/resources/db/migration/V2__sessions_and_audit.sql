-- Phase 2: sessions, and the audit trail the security plan asks for (§5, §8.2, §10.1).
--
-- One row per refresh token, linked by `token_family_id`. Rotation inserts a new row
-- in the same family and marks the old one `rotated`, which is what makes reuse
-- detection possible at all: a token that was already exchanged is still a row, so
-- presenting it again is a *fact* the database can answer rather than a guess.
--
-- Neither token is stored. Both columns hold the SHA-256 of the token string, hex
-- encoded; the token itself exists only in the response that mints it and in the
-- client's credential store. A read of this table cannot be replayed (plan §5.3).

CREATE TABLE auth_sessions (
    id                UUID PRIMARY KEY,
    account_id        UUID NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    token_family_id   UUID NOT NULL,
    refresh_token_hash TEXT NOT NULL,
    access_token_hash  TEXT NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL,
    access_expires_at TIMESTAMPTZ NOT NULL,
    expires_at        TIMESTAMPTZ NOT NULL,
    last_used_at      TIMESTAMPTZ,
    revoked_at        TIMESTAMPTZ,
    revoked_reason    TEXT,
    device_label      TEXT,
    CONSTRAINT auth_sessions_refresh_hash_key UNIQUE (refresh_token_hash),
    CONSTRAINT auth_sessions_access_hash_key UNIQUE (access_token_hash),
    CONSTRAINT auth_sessions_revoke_reason_known CHECK (
        revoked_reason IS NULL OR revoked_reason IN ('rotated', 'logout', 'revoked', 'reuse', 'expired')
    ),
    -- A revoked row always says why, and a row that says why is always revoked.
    CONSTRAINT auth_sessions_revoked_consistency CHECK ((revoked_at IS NULL) = (revoked_reason IS NULL)),
    CONSTRAINT auth_sessions_expiry_after_creation CHECK (expires_at > created_at),
    CONSTRAINT auth_sessions_access_expiry_after_creation CHECK (access_expires_at > created_at)
);

CREATE INDEX auth_sessions_account_idx ON auth_sessions (account_id, created_at DESC);
CREATE INDEX auth_sessions_family_idx ON auth_sessions (token_family_id);
-- Pruning and the "expired token cannot be used" path both look for live rows.
CREATE INDEX auth_sessions_live_expiry_idx ON auth_sessions (expires_at) WHERE revoked_at IS NULL;

-- Sensitive account/session actions, so an incident has a record that is not a log
-- line (plan §10.1). `metadata` describes the action, never the credential: field
-- names, a device label, a reason. No tokens, no hashes, no IP-derived identifier
-- beyond what the caller already sends.
CREATE TABLE audit_events (
    id         UUID PRIMARY KEY,
    account_id UUID REFERENCES accounts (id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    request_id TEXT,
    metadata   JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX audit_events_account_idx ON audit_events (account_id, created_at DESC);
CREATE INDEX audit_events_type_idx ON audit_events (event_type, created_at DESC);
