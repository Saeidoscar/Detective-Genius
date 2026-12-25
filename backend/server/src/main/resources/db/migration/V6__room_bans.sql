-- Phase 8: moderation.
--
-- A **kick** already existed (Phase 3): the host removes a seat, the seat frees up, and the
-- player may rejoin — which is what a game between friends wants when somebody taps the wrong
-- row. A **ban** is the other thing a host needs, and it is a different object: it survives the
-- seat, it refuses the next join, and it is written down.
--
-- Three decisions are in this file rather than in a comment somewhere else:
--
--   * A ban is **room-scoped**. There is no account-wide ban list, because there is no
--     moderator: the host of one room is not an authority over an account anywhere else, and
--     a global list would be a moderation system nobody asked for and could not review.
--   * A ban **dies with the room**. No `expires_at`: the room itself expires (`ROOM_TTL_MINUTES`)
--     and is deleted with it (`ON DELETE CASCADE`), so "until the case is over" is the whole
--     lifetime a ban can have. A shorter lifetime would need a policy for when it lifts
--     mid-case, which is a rule, and rules belong to the engine.
--   * The **reason is optional and short**. It is shown to the host in the ban list and to the
--     banned player in the refusal, so it is a sentence for a person, not a ticket field. 200
--     characters is enough for "kept posting spoilers" and short enough that it cannot become a
--     free-text store of personal data.

CREATE TABLE room_bans (
    room_id              UUID NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
    account_id           UUID NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    -- Who did it. Kept even if the host's account is later deleted, because the record is the
    -- point; `ON DELETE CASCADE` on accounts is deliberate: a ban by a deleted account is a ban
    -- nobody can review, and the room's own owner row would be gone too.
    banned_by_account_id UUID NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    reason               TEXT,
    created_at           TIMESTAMPTZ NOT NULL,
    -- One ban per account per room: banning again is a refusal (409), not a second row, so the
    -- list a host reads and the check a join makes cannot disagree.
    PRIMARY KEY (room_id, account_id),
    CONSTRAINT room_bans_reason_length CHECK (reason IS NULL OR length(reason) <= 200),
    -- A host cannot ban themself; that is closing the room, and it has its own route.
    CONSTRAINT room_bans_not_self CHECK (account_id <> banned_by_account_id)
);

-- "Which rooms banned me?" is not asked today, but "is this account banned here?" is asked on
-- every join, and it already has the primary key. This index is for the account's own view
-- (issue ONL-2's follow-up) and costs one small tree.
CREATE INDEX room_bans_account_idx ON room_bans (account_id, created_at DESC);
