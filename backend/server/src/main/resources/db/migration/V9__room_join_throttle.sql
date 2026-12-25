-- ONL-4: a room-code guess costs something that survives a restart.
--
-- One row per client key (an address, or a trusted proxy's forwarded address — the same key the
-- in-process limiter uses). Not one row per code: a counter keyed by code would answer "does this
-- code exist?" to whoever can watch it, and refusing to answer that is why an unknown room and a
-- room you are not in are the same 404.
--
-- `blocked_until` is null until the miss count reaches the threshold; `blocks` is the escalation
-- level, so a client that keeps coming back converges on the cap instead of resetting to the base.
CREATE TABLE room_join_throttle (
    client_key        TEXT PRIMARY KEY,
    failures          INT NOT NULL,
    window_started_at TIMESTAMPTZ NOT NULL,
    blocks            INT NOT NULL,
    blocked_until     TIMESTAMPTZ,
    CONSTRAINT room_join_throttle_failures_non_negative CHECK (failures >= 0),
    CONSTRAINT room_join_throttle_blocks_non_negative CHECK (blocks >= 0)
);

-- Housekeeping forgets records whose window is long past and whose block is over.
CREATE INDEX room_join_throttle_window_idx ON room_join_throttle (window_started_at);
