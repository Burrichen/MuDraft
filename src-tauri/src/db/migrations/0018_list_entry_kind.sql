-- v18: a list entry is an album (the default) or a track. A track entry comes from a
-- tracklist (for example an NTS episode): it is shown as written, is never matched to a
-- library album, and does not count toward a list's progress.
ALTER TABLE list_entry ADD COLUMN kind TEXT NOT NULL DEFAULT 'album' CHECK (kind IN ('album', 'track'));
