# Vault read contract

The Vault (a separate local app, the `The-Vault` repo) reads MuDraft's library file **read-only**. This page lists exactly what it may depend on. MuDraft never writes on the Vault's behalf and has no server, so this is the only integration surface. Desktop only; Android is out of scope. Spec §12.

## Rules

- **File:** `mudraft.sqlite3` in the app data folder (`app.mudraft.desktop`: `%LOCALAPPDATA%` on Windows, `~/Library/Application Support` on macOS). The Vault opens it read-only while MuDraft may be running; MuDraft keeps it in WAL mode, so `-wal` and `-shm` files sit beside it.
- **Version:** `PRAGMA user_version` is the schema version. A reader should refuse a version older than it can read, and not-MuDraft files (version 0). A newer version is safe to read, because the columns below do not change; if a listed column is missing anyway, the reader should say its copy is out of date. The Vault reads v16 (MuDraft 1.4.0) and up.
- **Stability:** the tables and columns below do not change meaning, and are not renamed or dropped, without a note here and a matching Vault change. New columns and tables may appear at any time. `tests/vault_contract.rs` fails if a listed column disappears.
- **Not part of the contract:** every other table (including `list`, `list_entry`, sync, import and cache tables), indexes, triggers, and anything not named below.

## Tables and columns

| Table                  | Columns                                                                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `album`                | id, title, original_year (generated), original_date, original_date_precision, musicbrainz_release_group_id, primary_type, secondary_types |
| `edition`              | id, album_id, name                                                                                                                        |
| `artist`               | id, name                                                                                                                                  |
| `album_artist_credit`  | album_id, position, artist_id, credited_name, join_phrase                                                                                 |
| `track_artist_credit`  | track_id, position, artist_id, credited_name, join_phrase                                                                                 |
| `genre`, `album_genre` | genre: id, name. album_genre: album_id, genre_id, position                                                                                |
| `tag`, `album_tag`     | tag: id, name. album_tag: album_id, tag_id                                                                                                |
| `artwork`              | owner_type, owner_id, source, file_name                                                                                                   |
| `track`                | id, edition_id, disc_number, position, title, length_ms                                                                                   |
| `track_rating`         | track_id, rating, is_favourite                                                                                                            |
| `album_review`         | edition_id, rating, review                                                                                                                |
| `listen_event`         | id, album_id, edition_id, listened_on, is_full, kind, created_at, deleted_at                                                              |
| `listen_event_track`   | listen_event_id, track_id                                                                                                                 |
| `listen_list_entry`    | album_id, edition_id, added_at                                                                                                            |
| `collection_entry`     | album_id, edition_id, added_at                                                                                                            |
| `current_selection`    | slot, attempt_id                                                                                                                          |
| `selection_attempt`    | id, album_id, edition_id                                                                                                                  |
| `catalogue_entry`      | id, artist_id, title, original_year, musicbrainz_release_group_id, primary_type, secondary_types, excluded                                |
| `catalogue_reference`  | musicbrainz_release_group_id, musicbrainz_release_id                                                                                      |
| `catalogue_track`      | musicbrainz_release_id, disc, position, title, length_ms                                                                                  |

## Meanings the Vault relies on

- **Ratings** (`track_rating.rating`, `album_review.rating`): half-stars 0 to 10. `NULL` is unrated; 0 is a real rating. The effective album rating is the explicit one if set, otherwise the mean of rated tracks rounded to the nearest half star (spec §5); calculated ratings are never stored.
- **Listens:** a row with `deleted_at` set is deleted. `kind = 'prior_history'` means "listened before, no date"; it is not a dated listen. `listened_on` is `NULL` when undated.
- **Next Up:** `current_selection.slot` is 1 to 5; each row points at one `selection_attempt` for the album and edition in that slot.
- **Artwork:** `source` is `cover_art_archive`, `local`, `removed` or `none`. Only the first two have a `file_name` (a file in the artwork cache folder). An edition's own row wins over its album's; `removed` means show no cover.
- **Catalogue:** `catalogue_entry.excluded = 1` means the user removed it from the artist's discography. `secondary_types` is JSON text.
- **Membership:** Listen List and Collection are rows in `listen_list_entry` and `collection_entry`; there are no other flags.

## Changing the schema

If a migration touches anything above: update this page and `tests/vault_contract.rs` in the same change, and note it in `BUILD_STATUS.md` so the Vault can follow. Adding things the Vault needs (for example Lists) means adding them here first.
