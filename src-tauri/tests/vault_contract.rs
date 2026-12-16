//! The Vault read contract (spec §12, `docs/VAULT_READ_CONTRACT.md`): the tables and columns
//! The Vault reads from `mudraft.sqlite3`. If this test fails, a migration changed something
//! the Vault depends on. Update the contract doc and tell the Vault; do not just edit this list.

mod common;

use std::collections::BTreeSet;

use common::open_temp;
use mudraft_lib::db::SCHEMA_VERSION;
use rusqlite::Connection;

/// Keep in step with `docs/VAULT_READ_CONTRACT.md`.
const CONTRACT: &[(&str, &[&str])] = &[
    (
        "album",
        &[
            "id",
            "title",
            "original_year",
            "original_date",
            "original_date_precision",
            "musicbrainz_release_group_id",
            "primary_type",
            "secondary_types",
        ],
    ),
    ("edition", &["id", "album_id", "name"]),
    ("artist", &["id", "name"]),
    (
        "album_artist_credit",
        &[
            "album_id",
            "position",
            "artist_id",
            "credited_name",
            "join_phrase",
        ],
    ),
    (
        "track_artist_credit",
        &[
            "track_id",
            "position",
            "artist_id",
            "credited_name",
            "join_phrase",
        ],
    ),
    ("genre", &["id", "name"]),
    ("album_genre", &["album_id", "genre_id", "position"]),
    ("tag", &["id", "name"]),
    ("album_tag", &["album_id", "tag_id"]),
    (
        "artwork",
        &["owner_type", "owner_id", "source", "file_name"],
    ),
    (
        "track",
        &[
            "id",
            "edition_id",
            "disc_number",
            "position",
            "title",
            "length_ms",
        ],
    ),
    ("track_rating", &["track_id", "rating", "is_favourite"]),
    ("album_review", &["edition_id", "rating", "review"]),
    (
        "listen_event",
        &[
            "id",
            "album_id",
            "edition_id",
            "listened_on",
            "is_full",
            "kind",
            "created_at",
            "deleted_at",
        ],
    ),
    ("listen_event_track", &["listen_event_id", "track_id"]),
    ("listen_list_entry", &["album_id", "edition_id", "added_at"]),
    ("collection_entry", &["album_id", "edition_id", "added_at"]),
    ("current_selection", &["slot", "attempt_id"]),
    ("selection_attempt", &["id", "album_id", "edition_id"]),
    (
        "catalogue_entry",
        &[
            "id",
            "artist_id",
            "title",
            "original_year",
            "musicbrainz_release_group_id",
            "primary_type",
            "secondary_types",
            "excluded",
        ],
    ),
    (
        "catalogue_reference",
        &["musicbrainz_release_group_id", "musicbrainz_release_id"],
    ),
    (
        "catalogue_track",
        &[
            "musicbrainz_release_id",
            "disc",
            "position",
            "title",
            "length_ms",
        ],
    ),
];

fn columns(conn: &Connection, table: &str) -> BTreeSet<String> {
    // table_xinfo, not table_info: it also lists generated columns such as album.original_year.
    let mut stmt = conn
        .prepare(&format!("SELECT name FROM pragma_table_xinfo('{table}')"))
        .unwrap();
    stmt.query_map([], |r| r.get::<_, String>(0))
        .unwrap()
        .map(Result::unwrap)
        .collect()
}

#[test]
fn contract_tables_and_columns_exist() {
    let (_dir, db) = open_temp();
    let mut missing = Vec::new();
    db.read(|conn| {
        for (table, wanted) in CONTRACT {
            let have = columns(conn, table);
            if have.is_empty() {
                missing.push(format!("table {table}"));
                continue;
            }
            for col in *wanted {
                if !have.contains(*col) {
                    missing.push(format!("{table}.{col}"));
                }
            }
        }
        Ok(())
    })
    .unwrap();
    assert!(
        missing.is_empty(),
        "Vault read contract broken (see docs/VAULT_READ_CONTRACT.md): {missing:?}"
    );
}

#[test]
fn file_is_readable_by_a_second_read_only_connection_while_open() {
    // The Vault opens the live file read-only while MuDraft is running (WAL mode).
    let (dir, db) = open_temp();
    let path = dir.path().join("mudraft.sqlite3");
    let ro = Connection::open_with_flags(&path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
        .expect("read-only open while MuDraft holds the database");
    let version: i64 = ro
        .pragma_query_value(None, "user_version", |r| r.get(0))
        .unwrap();
    assert_eq!(version, SCHEMA_VERSION);
    let n: i64 = ro
        .query_row("SELECT COUNT(*) FROM album", [], |r| r.get(0))
        .unwrap();
    assert_eq!(n, 0);
    drop(db);
}
