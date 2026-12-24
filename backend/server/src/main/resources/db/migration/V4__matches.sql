-- Phase 4: a match started from a room (§6.3, §8.4).
--
-- What this table is: the *record* of a match — which room, which seats, which protocol and
-- engine version started it, and how it ended. What it deliberately is **not** (yet): the
-- engine's state. `match_snapshots.engine_state` arrives with the snapshot codec in Phase 5,
-- together with the checksum that makes a restore trustworthy. Writing a JSON column before
-- there is a codec to read it back would be a promise nothing can keep.
--
-- Seats are `accountId -> engine playerId` as JSONB. The engine's player id is the account id
-- today (a rename must never move a player); the map exists so a restart can tell who was
-- seated without inventing a second membership table.

CREATE TABLE matches (
    id                UUID PRIMARY KEY,
    room_id           UUID NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
    status            TEXT NOT NULL,
    -- The engine's own wire contract (`CURRENT_PROTOCOL_VERSION`), not a number this module
    -- invented: a snapshot or intent from a different protocol must be refusable.
    protocol_version  INTEGER NOT NULL,
    -- Build identity of the process that started the match, so a resume can refuse an
    -- incompatible engine rather than restoring into one.
    engine_version    TEXT NOT NULL,
    seats             JSONB NOT NULL,
    started_at        TIMESTAMPTZ NOT NULL,
    updated_at        TIMESTAMPTZ NOT NULL,
    ended_at          TIMESTAMPTZ,
    end_reason        TEXT,
    CONSTRAINT matches_status_known CHECK (status IN ('IN_PROGRESS', 'FINISHED', 'ABANDONED')),
    CONSTRAINT matches_protocol_positive CHECK (protocol_version > 0),
    -- A match that is over says when, and one that is running does not.
    CONSTRAINT matches_ended_consistency CHECK ((status = 'IN_PROGRESS') = (ended_at IS NULL))
);

-- One running match per room, enforced rather than checked: two hosts tapping start in the
-- same second is a race the database should lose, not a service bug to reproduce later.
CREATE UNIQUE INDEX matches_one_active_per_room ON matches (room_id) WHERE status = 'IN_PROGRESS';
CREATE INDEX matches_room_idx ON matches (room_id, started_at DESC);

-- `rooms.current_match_id` existed from V3 with no writer. It now points at a real row, so it
-- can be a foreign key rather than a UUID that may or may not mean anything.
ALTER TABLE rooms
    ADD CONSTRAINT rooms_current_match_fk
    FOREIGN KEY (current_match_id) REFERENCES matches (id) ON DELETE SET NULL;
