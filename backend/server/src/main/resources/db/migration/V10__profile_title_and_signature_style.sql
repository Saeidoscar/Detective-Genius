-- The equipped title (the player's badge) and signature style (the player's hand)
-- join frame/backdrop as stored profile cosmetics. Until now they lived only in
-- client-local inventory, so a room could not show another player's saved title
-- or hand; the member projection now carries them like frame/backdrop. Ids are
-- shape-validated at the API boundary, exactly like frame_id/backdrop_id.

ALTER TABLE player_profiles ADD COLUMN title_id TEXT;
ALTER TABLE player_profiles ADD COLUMN signature_style_id TEXT;
