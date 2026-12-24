-- Phase 1 baseline: the identity half of the schema in the online plan (§8.2).
--
-- Only what the next phase writes to. Rooms, members, matches, snapshots, events and
-- records arrive with the migrations of the phases that create them — a table with no
-- writer is a guess, and a guess in a migration is permanent. Applied and tracked by
-- Flyway; never edited after it has been applied anywhere, because its checksum is
-- validated on every start (plan §8.1).
--
-- Deliberately absent: currency, inventory, friendships, clubs. The product documents
-- describe them; the plan names them non-goals for this milestone (§0).

CREATE TABLE accounts (
    id               UUID PRIMARY KEY,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    is_guest         BOOLEAN NOT NULL,
    status           TEXT NOT NULL,
    auth_provider    TEXT,
    provider_subject TEXT,
    CONSTRAINT accounts_status_known CHECK (status IN ('active', 'suspended', 'deleted'))
);

-- A provider identity is unique when it exists; guests have no provider at all, and
-- an index on NULLs would forbid the second guest.
CREATE UNIQUE INDEX accounts_provider_subject_key
    ON accounts (auth_provider, provider_subject)
    WHERE provider_subject IS NOT NULL;

CREATE TABLE player_profiles (
    account_id  UUID PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
    nickname    VARCHAR(24) NOT NULL,
    avatar_id   TEXT NOT NULL,
    frame_id    TEXT,
    backdrop_id TEXT,
    locale      TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT player_profiles_nickname_present CHECK (length(btrim(nickname)) > 0)
);
