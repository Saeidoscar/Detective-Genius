-- Phase 3: rooms and membership (§6.1, §8.2, §10.2).
--
-- The room code is a *locator*, not a credential: it is six characters from an alphabet
-- with no look-alikes (`ABCDEFGHJKMNPQRSTVWXYZ23456789`), stored unique so a collision is
-- a failed insert rather than two rooms sharing a door. Joining still needs an
-- authenticated account and passes capacity and lifecycle checks, so possession of a code
-- grants nothing on its own.
--
-- Six characters of a 30-symbol alphabet is ~29 bits: enough that guessing is a rate-limit
-- problem, not a lucky-hit problem, and short enough that a player can read it aloud. The
-- code is stored in plain text on purpose — see docs/online/SECURITY.md — because hashing
-- it would stop the owner from ever showing it again while doing nothing about the actual
-- attack, which is guessing.

CREATE TABLE rooms (
    id                UUID PRIMARY KEY,
    code              TEXT NOT NULL,
    owner_account_id  UUID NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    status            TEXT NOT NULL,
    visibility        TEXT NOT NULL,
    capacity          SMALLINT NOT NULL,
    protocol_version  INTEGER NOT NULL,
    settings          JSONB NOT NULL DEFAULT '{}'::jsonb,
    current_match_id  UUID,
    created_at        TIMESTAMPTZ NOT NULL,
    updated_at        TIMESTAMPTZ NOT NULL,
    expires_at        TIMESTAMPTZ NOT NULL,
    CONSTRAINT rooms_code_key UNIQUE (code),
    CONSTRAINT rooms_code_shape CHECK (code ~ '^[A-Z2-9]{6}$'),
    -- The lifecycle of §6.1. A status outside this set is a bug in code, not a typo a
    -- database should absorb.
    CONSTRAINT rooms_status_known CHECK (
        status IN ('WAITING', 'IN_PROGRESS', 'RECOVERY_REQUIRED', 'FINISHED', 'EXPIRED', 'CANCELLED')
    ),
    CONSTRAINT rooms_visibility_known CHECK (visibility IN ('CODE', 'PUBLIC')),
    -- The engine's own bounds right now are 4..20 (`ValidationRules.MIN_PLAYERS` /
    -- `MAX_PLAYERS`); Phase 4 makes that a compile-time dependency instead of a comment.
    CONSTRAINT rooms_capacity_range CHECK (capacity BETWEEN 4 AND 20),
    CONSTRAINT rooms_protocol_positive CHECK (protocol_version > 0),
    CONSTRAINT rooms_expiry_after_creation CHECK (expires_at > created_at)
);

CREATE INDEX rooms_owner_idx ON rooms (owner_account_id, created_at DESC);
-- The expiry sweep looks exactly for waiting rooms whose time is up.
CREATE INDEX rooms_waiting_expiry_idx ON rooms (expires_at) WHERE status = 'WAITING';

CREATE TABLE room_members (
    room_id      UUID NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
    account_id   UUID NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    -- The engine's seat identity, deliberately separate from the account: Phase 4 maps
    -- it to a seat, and a nickname change must never move a player.
    player_id    UUID NOT NULL,
    role         TEXT NOT NULL,
    is_ready     BOOLEAN NOT NULL DEFAULT FALSE,
    joined_at    TIMESTAMPTZ NOT NULL,
    left_at      TIMESTAMPTZ,
    last_seen_at TIMESTAMPTZ,
    PRIMARY KEY (room_id, account_id),
    CONSTRAINT room_members_role_known CHECK (role IN ('OWNER', 'PLAYER')),
    CONSTRAINT room_members_player_unique UNIQUE (room_id, player_id)
);

-- One owner per room, and a rejoin reactivates the existing row rather than adding one.
CREATE UNIQUE INDEX room_members_one_owner_idx ON room_members (room_id) WHERE role = 'OWNER' AND left_at IS NULL;
CREATE INDEX room_members_active_account_idx ON room_members (account_id) WHERE left_at IS NULL;
