-- ONL-3: the schema stops offering a setting nothing honours.
--
-- `rooms.visibility` allowed `PUBLIC` from Phase 3, and every route refused it: there is no lobby,
-- no listing endpoint, and no privacy rule for a room that strangers may discover. A column that
-- accepts a value the service answers `400` for is a promise the schema makes and the code breaks —
-- so the value is gone rather than left as a trap for the next writer.
--
-- Bringing it back is one migration and one route, when a lobby exists and someone has decided what
-- being listed means. Until then `CODE` is the only visibility, and the app-level enum agrees.
ALTER TABLE rooms DROP CONSTRAINT rooms_visibility_known;
ALTER TABLE rooms ADD CONSTRAINT rooms_visibility_known CHECK (visibility = 'CODE');
