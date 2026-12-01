-- v20: the user can mark a track entry of a list as listened to (the eye on a tracklist
-- such as an NTS episode's), independent of whether the album it is from is in the
-- Collection. Only track entries use it; an album entry is listened when it is in the
-- Collection.
ALTER TABLE list_entry ADD COLUMN listened INTEGER NOT NULL DEFAULT 0 CHECK (listened IN (0, 1));
