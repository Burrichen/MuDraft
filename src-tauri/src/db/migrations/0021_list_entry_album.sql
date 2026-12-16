-- v21: a track entry may remember the album it is on (a Spotify playlist's rows name one),
-- so a list can be grouped by album. Optional: other entries and older rows leave it empty.
ALTER TABLE list_entry ADD COLUMN album_title TEXT CHECK (album_title IS NULL OR length(trim(album_title)) > 0);
