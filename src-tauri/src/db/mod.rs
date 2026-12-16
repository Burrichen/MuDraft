pub mod backup;

use std::path::{Path, PathBuf};

use rusqlite::{Connection, OpenFlags, Transaction, TransactionBehavior};

use crate::error::{AppError, AppResult};

/// Ordered migrations; index + 1 is the resulting `user_version`. Never edit a shipped entry.
const MIGRATIONS: &[&str] = &[
    include_str!("migrations/0001_foundation.sql"),
    include_str!("migrations/0002_library.sql"),
    include_str!("migrations/0003_metadata.sql"),
    include_str!("migrations/0004_csv_import.sql"),
    include_str!("migrations/0005_tags.sql"),
    include_str!("migrations/0006_album_detail.sql"),
    include_str!("migrations/0007_listening.sql"),
    include_str!("migrations/0008_next_up.sql"),
    include_str!("migrations/0009_discography.sql"),
    include_str!("migrations/0010_catalogue_credits.sql"),
    include_str!("migrations/0011_asap_mustard.sql"),
    include_str!("migrations/0012_sync.sql"),
    include_str!("migrations/0013_listen_list_progress.sql"),
    include_str!("migrations/0014_next_up_slots.sql"),
    include_str!("migrations/0015_deletable_listen_asap.sql"),
    include_str!("migrations/0016_release_types.sql"),
    include_str!("migrations/0017_lists.sql"),
    include_str!("migrations/0018_list_entry_kind.sql"),
    include_str!("migrations/0019_list_cover.sql"),
    include_str!("migrations/0020_list_track_listened.sql"),
    include_str!("migrations/0021_list_entry_album.sql"),
];

pub const SCHEMA_VERSION: i64 = MIGRATIONS.len() as i64;

pub struct Database {
    conn: Connection,
    backup_dir: PathBuf,
}

impl Database {
    /// Open (creating if absent) and migrate. An unreadable, damaged, or newer-schema
    /// file is reported as an error and left exactly as found — never reset.
    /// An existing database is backed up before any migration touches it.
    pub fn open(path: &Path) -> AppResult<Self> {
        let conn = Connection::open_with_flags(
            path,
            OpenFlags::SQLITE_OPEN_READ_WRITE
                | OpenFlags::SQLITE_OPEN_CREATE
                | OpenFlags::SQLITE_OPEN_NO_MUTEX,
        )?;
        conn.busy_timeout(std::time::Duration::from_secs(5))?;
        // Reading user_version first surfaces NotADatabase before any write happens.
        let found = user_version(&conn)?;
        if found > SCHEMA_VERSION {
            return Err(AppError::SchemaTooNew {
                found,
                supported: SCHEMA_VERSION,
            });
        }
        conn.pragma_update(None, "foreign_keys", true)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        let backup_dir = backup::backup_dir_for(path)?;
        let mut db = Self { conn, backup_dir };
        db.migrate(found)?;
        Ok(db)
    }

    fn migrate(&mut self, from: i64) -> AppResult<()> {
        if from == SCHEMA_VERSION {
            return Ok(());
        }
        if from > 0 {
            // Online backup API: a consistent copy even with WAL, never a raw file copy.
            backup::create(
                &self.conn,
                &self.backup_dir,
                &format!("pre-v{SCHEMA_VERSION}"),
            )?;
        }
        // SQLite's table-rebuild procedure: foreign keys off (only possible outside a
        // transaction) so dropping a rebuilt parent cannot cascade, then every reference is
        // verified before commit and enforcement is restored whatever the outcome.
        self.conn.pragma_update(None, "foreign_keys", false)?;
        let result = self.apply_migrations(from);
        self.conn.pragma_update(None, "foreign_keys", true)?;
        result
    }

    fn apply_migrations(&mut self, from: i64) -> AppResult<()> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        for (i, sql) in MIGRATIONS.iter().enumerate().skip(from as usize) {
            tx.execute_batch(sql)?;
            tx.pragma_update(None, "user_version", i as i64 + 1)?;
        }
        check_foreign_keys(&tx)?;
        tx.commit()?;
        Ok(())
    }

    /// A new, empty database at exactly `version` (foreign keys off) for loading a profile
    /// archive made at that schema. The caller verifies references, closes it, and then
    /// opens it with [`Database::open`], which upgrades it with the normal migrations.
    pub(crate) fn create_at_version(path: &Path, version: i64) -> AppResult<Connection> {
        if !(1..=SCHEMA_VERSION).contains(&version) {
            return Err(AppError::validation(
                "schema version",
                format!("{version} is not a version this MuDraft can read"),
            ));
        }
        let mut conn = Connection::open_with_flags(
            path,
            OpenFlags::SQLITE_OPEN_READ_WRITE
                | OpenFlags::SQLITE_OPEN_CREATE
                | OpenFlags::SQLITE_OPEN_NO_MUTEX,
        )?;
        if user_version(&conn)? != 0 {
            return Err(AppError::Conflict(format!(
                "{} already holds a database",
                path.display()
            )));
        }
        conn.pragma_update(None, "foreign_keys", false)?;
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        for (i, sql) in MIGRATIONS.iter().enumerate().take(version as usize) {
            tx.execute_batch(sql)?;
            tx.pragma_update(None, "user_version", i as i64 + 1)?;
        }
        tx.commit()?;
        Ok(conn)
    }

    /// Read-only access for queries.
    pub fn read<T>(&self, f: impl FnOnce(&Connection) -> AppResult<T>) -> AppResult<T> {
        f(&self.conn)
    }

    /// Run `f` in one IMMEDIATE transaction: all of its writes commit together, or none do.
    pub fn write<T>(&mut self, f: impl FnOnce(&Transaction<'_>) -> AppResult<T>) -> AppResult<T> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let value = f(&tx)?; // dropping `tx` on error rolls back
        tx.commit()?;
        Ok(value)
    }

    /// Like [`Database::write`], but with foreign-key actions off so rows can be replaced
    /// in any order without cascades or RESTRICT failures (SQLite only allows switching
    /// this outside a transaction). Every reference is verified before commit, and
    /// enforcement is restored whatever the outcome.
    pub(crate) fn write_unordered<T>(
        &mut self,
        f: impl FnOnce(&Transaction<'_>) -> AppResult<T>,
    ) -> AppResult<T> {
        self.conn.pragma_update(None, "foreign_keys", false)?;
        let result = (|| {
            let tx = self
                .conn
                .transaction_with_behavior(TransactionBehavior::Immediate)?;
            let value = f(&tx)?;
            check_foreign_keys(&tx)?;
            tx.commit()?;
            Ok(value)
        })();
        let restored = self.conn.pragma_update(None, "foreign_keys", true);
        match (result, restored) {
            (Ok(v), Ok(())) => Ok(v),
            (Err(e), _) => Err(e),
            (Ok(_), Err(e)) => Err(e.into()),
        }
    }

    pub fn schema_version(&self) -> AppResult<i64> {
        user_version(&self.conn)
    }

    /// Fast structural check; anything other than "ok" is reported, not repaired.
    pub fn quick_check(&self) -> AppResult<()> {
        quick_check(&self.conn)
    }

    pub fn backup_dir(&self) -> &Path {
        &self.backup_dir
    }
}

fn user_version(conn: &Connection) -> AppResult<i64> {
    Ok(conn.pragma_query_value(None, "user_version", |row| row.get(0))?)
}

pub(crate) fn quick_check(conn: &Connection) -> AppResult<()> {
    let result: String = conn.query_row("PRAGMA quick_check", [], |row| row.get(0))?;
    if result == "ok" {
        Ok(())
    } else {
        Err(AppError::StorageCorrupt(result))
    }
}

pub(crate) fn check_foreign_keys(conn: &Connection) -> AppResult<()> {
    let mut stmt = conn.prepare("PRAGMA foreign_key_check")?;
    let mut rows = stmt.query([])?;
    if let Some(row) = rows.next()? {
        let table: String = row.get(0)?;
        return Err(AppError::StorageCorrupt(format!(
            "foreign key violation in {table}"
        )));
    }
    Ok(())
}

pub fn sqlite_version() -> &'static str {
    rusqlite::version()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn v8_rebuild_keeps_next_up_history_and_foreign_keys() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v7.sqlite3");
        {
            let conn = Connection::open(&path).unwrap();
            for (i, sql) in MIGRATIONS.iter().take(7).enumerate() {
                conn.execute_batch(sql).unwrap();
                conn.pragma_update(None, "user_version", i as i64 + 1)
                    .unwrap();
            }
            conn.execute_batch(
                "INSERT INTO album (id, title) VALUES ('al', 'A');
                 INSERT INTO edition (id, album_id, name) VALUES ('ed', 'al', 'Standard');
                 INSERT INTO selection_session (id, mode) VALUES ('s1', 'completely_random');
                 INSERT INTO selection_attempt (id, session_id, sequence, pool_cycle, album_id, edition_id, source)
                     VALUES ('at', 's1', 1, 2, 'al', 'ed', 'completely_random');
                 INSERT INTO current_selection (slot, attempt_id) VALUES (1, 'at');
                 INSERT INTO listen_event (id, edition_id, album_id, date_status, is_full, selection_attempt_id)
                     VALUES ('le', 'ed', 'al', 'undated', 1, 'at');",
            )
            .unwrap();
        }
        let db = Database::open(&path).unwrap();
        let c = &db.conn;
        let (cycle, ended): (i64, Option<String>) = c
            .query_row(
                "SELECT pool_cycle, ended_at FROM selection_session WHERE id = 's1'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert_eq!(cycle, 2);
        assert!(ended.is_some(), "pre-v8 sessions are closed");
        let kept: i64 = c
            .query_row(
                "SELECT (SELECT COUNT(*) FROM selection_attempt) + (SELECT COUNT(*) FROM current_selection)
                      + (SELECT COUNT(*) FROM listen_event WHERE selection_attempt_id = 'at')",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(kept, 3);
        // References still point at the rebuilt table and are enforced again.
        assert!(
            c.execute(
                "INSERT INTO selection_attempt (id, session_id, sequence, album_id, edition_id, source)
                 VALUES ('x', 'missing', 1, 'al', 'ed', 'manual')",
                [],
            )
            .is_err()
        );
        c.execute("DELETE FROM selection_session WHERE id = 's1'", [])
            .unwrap();
        let attempts: i64 = c
            .query_row("SELECT COUNT(*) FROM selection_attempt", [], |r| r.get(0))
            .unwrap();
        assert_eq!(attempts, 0, "cascade from the rebuilt parent still works");
    }

    #[test]
    fn v16_backfills_album_types_and_drops_spoken_word_catalogue_entries() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v15.sqlite3");
        {
            let conn = Connection::open(&path).unwrap();
            for (i, sql) in MIGRATIONS.iter().take(15).enumerate() {
                conn.execute_batch(sql).unwrap();
                conn.pragma_update(None, "user_version", i as i64 + 1)
                    .unwrap();
            }
            conn.execute_batch(
                r#"INSERT INTO artist (id, name) VALUES ('ar', 'Artist');
                 INSERT INTO album (id, title, musicbrainz_release_group_id) VALUES
                     ('from-catalogue', 'Single', 'rg-1'),
                     ('from-cache', 'Live', 'rg-2'),
                     ('unknown', 'Unknown', 'rg-3'),
                     ('manual', 'Manual', NULL);
                 INSERT INTO catalogue_entry (id, artist_id, source, musicbrainz_release_group_id,
                     title, primary_type, secondary_types) VALUES
                     ('c1', 'ar', 'musicbrainz', 'rg-1', 'Single', 'Single', '[]'),
                     ('c2', 'ar', 'musicbrainz', 'rg-9', 'Talk', 'Other', '["Interview"]'),
                     ('c3', 'ar', 'musicbrainz', 'rg-8', 'Book', 'Other', '["Audiobook"]');
                 INSERT INTO catalogue_entry (id, artist_id, source, title, secondary_types)
                     VALUES ('c4', 'ar', 'manual', 'Mine', '["Audio drama"]');
                 INSERT INTO metadata_cache (key, body, fetched_at, expires_at) VALUES
                     ('https://musicbrainz.org/ws/2/release-group/rg-2?inc=x&fmt=json',
                      '{"id": "rg-2", "primary-type": "Album", "secondary-types": ["Live"]}', 't', 't'),
                     ('https://musicbrainz.org/ws/2/release-group/rg-3?inc=x&fmt=json', 'not json', 't', 't');"#,
            )
            .unwrap();
        }
        let db = Database::open(&path).unwrap();
        let types = |id: &str| -> (Option<String>, Option<String>) {
            db.conn
                .query_row(
                    "SELECT primary_type, secondary_types FROM album WHERE id = ?1",
                    [id],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .unwrap()
        };
        assert_eq!(
            types("from-catalogue"),
            (Some("Single".into()), Some("[]".into()))
        );
        assert_eq!(
            types("from-cache"),
            (Some("Album".into()), Some(r#"["Live"]"#.into()))
        );
        assert_eq!(
            types("unknown"),
            (None, None),
            "unreadable cache is ignored"
        );
        assert_eq!(types("manual"), (None, None));
        let left: Vec<String> = db
            .conn
            .prepare("SELECT id FROM catalogue_entry ORDER BY id")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(
            left,
            ["c1", "c4"],
            "fetched spoken-word entries go; manual ones stay"
        );
    }

    #[test]
    fn v14_moves_the_open_session_and_current_pick_into_slot_one() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v13.sqlite3");
        {
            let conn = Connection::open(&path).unwrap();
            for (i, sql) in MIGRATIONS.iter().take(13).enumerate() {
                conn.execute_batch(sql).unwrap();
                conn.pragma_update(None, "user_version", i as i64 + 1)
                    .unwrap();
            }
            conn.execute_batch(
                "INSERT INTO album (id, title) VALUES ('al', 'A');
                 INSERT INTO edition (id, album_id, name) VALUES ('ed', 'al', 'Standard');
                 INSERT INTO selection_session (id, mode, ended_at) VALUES ('old', 'guided', 'x');
                 INSERT INTO selection_session (id, mode) VALUES ('open', 'completely_random');
                 INSERT INTO selection_attempt (id, session_id, sequence, album_id, edition_id, source)
                     VALUES ('at', 'open', 1, 'al', 'ed', 'completely_random');
                 INSERT INTO current_selection (slot, attempt_id, set_at) VALUES (1, 'at', 'then');",
            )
            .unwrap();
        }
        let db = Database::open(&path).unwrap();
        let c = &db.conn;
        let slots: Vec<(String, i64)> = c
            .prepare("SELECT id, slot FROM selection_session ORDER BY id")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(slots, [("old".into(), 1), ("open".into(), 1)]);
        let current: (i64, String, String) = c
            .query_row(
                "SELECT slot, attempt_id, set_at FROM current_selection",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();
        assert_eq!(current, (1, "at".into(), "then".into()));
        // Five slots, each with at most one open reroll session.
        c.execute_batch(
            "INSERT INTO selection_session (id, slot, mode) VALUES ('s5', 5, 'weighted_random');
             INSERT INTO selection_attempt (id, session_id, sequence, album_id, edition_id, source)
                 VALUES ('a5', 's5', 1, 'al', 'ed', 'weighted_random');
             INSERT INTO current_selection (slot, attempt_id) VALUES (5, 'a5');",
        )
        .unwrap();
        for bad in [
            "INSERT INTO selection_session (id, slot, mode) VALUES ('s6', 6, 'completely_random')",
            "INSERT INTO selection_session (id, slot, mode) VALUES ('dup', 5, 'completely_random')",
            "INSERT INTO current_selection (slot, attempt_id) VALUES (0, 'at')",
        ] {
            assert!(c.execute(bad, []).is_err(), "{bad}");
        }
        c.execute(
            "INSERT INTO selection_session (id, slot, mode) VALUES ('m', 5, 'manual')",
            [],
        )
        .unwrap();
    }

    #[test]
    fn v11_recolours_only_the_untouched_listen_asap_default() {
        let asap = |version_10_colour: Option<&str>| {
            let dir = tempfile::tempdir().unwrap();
            let path = dir.path().join("v10.sqlite3");
            {
                let conn = Connection::open(&path).unwrap();
                for (i, sql) in MIGRATIONS.iter().take(10).enumerate() {
                    conn.execute_batch(sql).unwrap();
                    conn.pragma_update(None, "user_version", i as i64 + 1)
                        .unwrap();
                }
                if let Some(c) = version_10_colour {
                    conn.execute(
                        "UPDATE tag SET color = ?1 WHERE builtin_key = 'listen_asap'",
                        [c],
                    )
                    .unwrap();
                }
            }
            let db = Database::open(&path).unwrap();
            db.conn
                .query_row(
                    "SELECT color FROM tag WHERE builtin_key = 'listen_asap'",
                    [],
                    |r| r.get::<_, String>(0),
                )
                .unwrap()
        };
        assert_eq!(asap(None), "#d4a017", "old default becomes mustard");
        assert_eq!(asap(Some("#22d3ee")), "#22d3ee", "a chosen colour is kept");
    }

    #[test]
    fn v21_keeps_every_list_entry_and_leaves_the_new_album_empty() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v20.sqlite3");
        {
            let conn = Connection::open(&path).unwrap();
            for (i, sql) in MIGRATIONS.iter().take(20).enumerate() {
                conn.execute_batch(sql).unwrap();
                conn.pragma_update(None, "user_version", i as i64 + 1)
                    .unwrap();
            }
            conn.execute_batch(
                "INSERT INTO list (id, name) VALUES ('l', 'L');
                 INSERT INTO list_entry (id, list_id, position, artist_name, title, year, kind, listened)
                     VALUES ('e1', 'l', 1, 'Doves', 'Genesis', 2020, 'track', 1),
                            ('e2', 'l', 2, 'Pavement', 'Range Life', NULL, 'album', 0);",
            )
            .unwrap();
        }
        let db = Database::open(&path).unwrap();
        let rows: Vec<(String, String, bool, Option<String>)> = db
            .conn
            .prepare("SELECT id, title, listened, album_title FROM list_entry ORDER BY position")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(
            rows,
            [
                ("e1".into(), "Genesis".into(), true, None),
                ("e2".into(), "Range Life".into(), false, None)
            ]
        );
    }

    #[test]
    fn v19_keeps_every_artwork_row_and_its_cleanup_triggers() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v18.sqlite3");
        {
            let conn = Connection::open(&path).unwrap();
            for (i, sql) in MIGRATIONS.iter().take(18).enumerate() {
                conn.execute_batch(sql).unwrap();
                conn.pragma_update(None, "user_version", i as i64 + 1)
                    .unwrap();
            }
            conn.execute_batch(
                "INSERT INTO album (id, title) VALUES ('al', 'OK Computer');
                 INSERT INTO artwork (owner_type, owner_id, source, file_name, mime, bytes, source_url, checked_at)
                     VALUES ('album', 'al', 'local', 'f.jpg', 'image/jpeg', 10, NULL, '2026-01-02T03:04:05.000Z');
                 INSERT INTO artwork (owner_type, owner_id, source, source_url)
                     VALUES ('edition', 'gone', 'none', 'https://coverartarchive.org/x');",
            )
            .unwrap();
        }
        let db = Database::open(&path).unwrap();
        let rows: Vec<(String, String, String, Option<String>, String)> = db
            .conn
            .prepare("SELECT owner_type, owner_id, source, file_name, checked_at FROM artwork ORDER BY owner_type")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(
            rows,
            [
                (
                    "album".into(),
                    "al".into(),
                    "local".into(),
                    Some("f.jpg".into()),
                    "2026-01-02T03:04:05.000Z".into()
                ),
                (
                    "edition".into(),
                    "gone".into(),
                    "none".into(),
                    None,
                    rows[1].4.clone()
                ),
            ]
        );
        // The triggers still remove an album's art, and lists can own art now.
        db.conn
            .execute("DELETE FROM album WHERE id = 'al'", [])
            .unwrap();
        db.conn
            .execute_batch(
                "INSERT INTO list (id, name) VALUES ('l', 'L');
                 INSERT INTO artwork (owner_type, owner_id, source, file_name, mime, bytes)
                     VALUES ('list', 'l', 'nts', 'n.jpg', 'image/jpeg', 5);
                 DELETE FROM list WHERE id = 'l';",
            )
            .unwrap();
        let left: Vec<String> = db
            .conn
            .prepare("SELECT owner_type FROM artwork")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(left, ["edition"]);
    }

    #[test]
    fn creates_and_migrates_new_database() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("t.sqlite3")).unwrap();
        assert_eq!(db.schema_version().unwrap(), SCHEMA_VERSION);
        db.quick_check().unwrap();
        let fk: bool = db
            .conn
            .pragma_query_value(None, "foreign_keys", |r| r.get(0))
            .unwrap();
        assert!(fk);
    }

    #[test]
    fn reopening_preserves_data() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.sqlite3");
        {
            let db = Database::open(&path).unwrap();
            db.conn
                .execute("INSERT INTO app_meta VALUES ('k', 'v')", [])
                .unwrap();
        }
        let db = Database::open(&path).unwrap();
        let v: String = db
            .conn
            .query_row("SELECT value FROM app_meta WHERE key = 'k'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(v, "v");
    }

    #[test]
    fn refuses_newer_schema_without_modifying_it() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.sqlite3");
        {
            let conn = Connection::open(&path).unwrap();
            conn.execute_batch("CREATE TABLE future (x); PRAGMA user_version = 99;")
                .unwrap();
        }
        let before = std::fs::read(&path).unwrap();
        let err = Database::open(&path).err().unwrap();
        assert_eq!(
            err,
            AppError::SchemaTooNew {
                found: 99,
                supported: SCHEMA_VERSION
            }
        );
        assert_eq!(std::fs::read(&path).unwrap(), before);
    }

    #[test]
    fn reports_non_database_file_and_leaves_it_intact() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.sqlite3");
        let garbage = vec![0xAB_u8; 8192];
        std::fs::write(&path, &garbage).unwrap();
        let err = Database::open(&path).err().unwrap();
        assert_eq!(err.code(), "storage_corrupt");
        assert_eq!(std::fs::read(&path).unwrap(), garbage);
    }

    #[test]
    fn failed_migration_rolls_back() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.sqlite3");
        {
            // Pre-existing conflicting table makes migration 1 fail mid-transaction.
            let conn = Connection::open(&path).unwrap();
            conn.execute_batch("CREATE TABLE app_meta (other INTEGER);")
                .unwrap();
        }
        assert!(Database::open(&path).is_err());
        let conn = Connection::open(&path).unwrap();
        assert_eq!(user_version(&conn).unwrap(), 0);
    }
}
