-- Phase 5: the snapshot codec's landing place (§8.4).
--
-- `match_snapshots.engine_state` is the engine's **complete** state: the Joker's identity,
-- the target, and `jokerCompleteDatabase` — the answer key. It is server-only. It is never
-- included in a client payload, a log line, an export or an admin view; the projection a
-- player receives is built from a live engine (`WireEncoding`), never from this column.
--
-- Rows are append-only: every state version that was ever live is kept, so a resume can pick
-- the newest one that verifies, and an investigation of "what did the server believe at 20:41"
-- is possible later. Retention is a Phase 9 concern (see docs/online/KNOWN limits in
-- ONLINE_ARCHITECTURE.md); nothing in this phase deletes a row.

ALTER TABLE matches
    ADD COLUMN state_version BIGINT NOT NULL DEFAULT 0;

ALTER TABLE matches
    ADD CONSTRAINT matches_state_version_nonnegative CHECK (state_version >= 0);

CREATE TABLE match_snapshots (
    match_id         UUID NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
    state_version    BIGINT NOT NULL,
    snapshot_schema  INTEGER NOT NULL,
    protocol_version INTEGER NOT NULL,
    engine_version   TEXT NOT NULL,
    -- SHA-256 hex over the canonical form of the envelope, so a restore can refuse a lie.
    checksum         TEXT NOT NULL,
    engine_state     JSONB NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (match_id, state_version),
    CONSTRAINT match_snapshots_version_positive CHECK (state_version > 0),
    CONSTRAINT match_snapshots_schema_positive CHECK (snapshot_schema > 0),
    CONSTRAINT match_snapshots_protocol_positive CHECK (protocol_version > 0),
    CONSTRAINT match_snapshots_checksum_shape CHECK (checksum ~ '^[0-9a-f]{64}$')
);

CREATE INDEX match_snapshots_latest_idx ON match_snapshots (match_id, state_version DESC);

COMMENT ON COLUMN match_snapshots.engine_state IS
    'SERVER ONLY — the engine''s full state, including the Joker''s answer key. Never sent to a client.';
