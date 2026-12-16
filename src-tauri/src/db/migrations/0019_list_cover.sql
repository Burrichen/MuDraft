-- v19: a list can have a cover image, taken from the page it was imported from (an NTS
-- episode's picture). Only the address is stored on the list; the image is downloaded on
-- demand, with the user's artwork consent, into the artwork cache like album art.
ALTER TABLE list ADD COLUMN image_url TEXT;

-- The artwork table must now accept lists as owners and 'nts' as a download source, which
-- a CHECK constraint can only change by rebuilding the table. Every row is copied as is.
CREATE TABLE artwork_new (
    owner_type  TEXT NOT NULL CHECK (owner_type IN ('album', 'edition', 'list')),
    owner_id    TEXT NOT NULL,
    source      TEXT NOT NULL CHECK (source IN ('cover_art_archive', 'nts', 'local', 'removed', 'none')),
    file_name   TEXT,
    mime        TEXT CHECK (mime IS NULL OR mime IN ('image/jpeg', 'image/png', 'image/gif', 'image/webp')),
    bytes       INTEGER CHECK (bytes IS NULL OR bytes > 0),
    source_url  TEXT,
    checked_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (owner_type, owner_id),
    CHECK ((source IN ('cover_art_archive', 'nts', 'local')) = (file_name IS NOT NULL AND mime IS NOT NULL AND bytes IS NOT NULL))
) STRICT;
INSERT INTO artwork_new (owner_type, owner_id, source, file_name, mime, bytes, source_url, checked_at)
    SELECT owner_type, owner_id, source, file_name, mime, bytes, source_url, checked_at FROM artwork;
-- The cleanup triggers on album and edition name this table, so they go and come back.
DROP TRIGGER album_artwork_cleanup;
DROP TRIGGER edition_artwork_cleanup;
DROP TABLE artwork;
ALTER TABLE artwork_new RENAME TO artwork;

CREATE TRIGGER album_artwork_cleanup AFTER DELETE ON album BEGIN
    DELETE FROM artwork WHERE owner_type = 'album' AND owner_id = OLD.id;
END;
CREATE TRIGGER edition_artwork_cleanup AFTER DELETE ON edition BEGIN
    DELETE FROM artwork WHERE owner_type = 'edition' AND owner_id = OLD.id;
END;

CREATE TRIGGER list_artwork_cleanup AFTER DELETE ON list BEGIN
    DELETE FROM artwork WHERE owner_type = 'list' AND owner_id = OLD.id;
END;
