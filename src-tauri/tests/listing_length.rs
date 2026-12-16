//! Filtering the Listen List by album length.

mod common;

use common::{album, artist, edition, open_temp};
use mudraft_lib::db::Database;
use mudraft_lib::library::listing::{self, ListQuery, Source};
use mudraft_lib::library::personal;

/// Every generated track is 200 s, so `tracks` tracks last `tracks * 200 / 60` minutes.
fn add(db: &mut Database, title: &str, tracks: i64) -> String {
    let a = artist(db, "Band");
    let id = album(db, title, &[&a]);
    let (ed, _) = edition(db, &id, "Standard", tracks);
    db.write(|tx| personal::add_to_listen_list(tx, &ed))
        .unwrap();
    ed
}

fn titles(db: &Database, q: &ListQuery) -> Vec<String> {
    let mut t: Vec<String> = db
        .read(|c| listing::query(c, Source::ListenList, q))
        .unwrap()
        .items
        .into_iter()
        .map(|i| i.title)
        .collect();
    t.sort();
    t
}

fn band(min: Option<u32>, max: Option<u32>) -> ListQuery {
    ListQuery {
        min_minutes: min,
        max_minutes: max,
        ..ListQuery::default()
    }
}

#[test]
fn filters_by_total_known_length_in_minutes() {
    let (_d, mut db) = open_temp();
    add(&mut db, "Short EP", 3); // 10:00
    add(&mut db, "Standard", 12); // 40:00
    add(&mut db, "Long", 20); // 66:40
    add(&mut db, "Double", 30); // 100:00

    assert_eq!(titles(&db, &band(None, Some(30))), ["Short EP"]);
    assert_eq!(titles(&db, &band(Some(30), Some(45))), ["Standard"]);
    assert_eq!(titles(&db, &band(Some(60), Some(80))), ["Long"]);
    assert_eq!(titles(&db, &band(Some(80), None)), ["Double"]);
    // The upper bound is exclusive and the lower inclusive: 40:00 is in 40-50 but not 30-40.
    assert_eq!(titles(&db, &band(Some(40), Some(50))), ["Standard"]);
    assert!(titles(&db, &band(Some(30), Some(40))).is_empty());
    // No bounds: everything.
    assert_eq!(titles(&db, &ListQuery::default()).len(), 4);
}

#[test]
fn albums_without_any_known_length_only_match_the_unknown_filter() {
    let (_d, mut db) = open_temp();
    add(&mut db, "Known", 12);
    let unknown = add(&mut db, "Unknown", 5);
    db.write(|tx| {
        tx.execute(
            "UPDATE track SET length_ms = NULL WHERE edition_id = ?1",
            [&unknown],
        )?;
        Ok(())
    })
    .unwrap();

    assert_eq!(titles(&db, &band(Some(0), None)), ["Known"]);
    let only_unknown = ListQuery {
        length_unknown: true,
        ..ListQuery::default()
    };
    assert_eq!(titles(&db, &only_unknown), ["Unknown"]);
    let item = db
        .read(|c| listing::query(c, Source::ListenList, &ListQuery::default()))
        .unwrap()
        .items
        .into_iter()
        .find(|i| i.title == "Known")
        .unwrap();
    assert_eq!(item.length_ms, Some(2_400_000));
}

#[test]
fn partly_unknown_lengths_use_the_known_total_and_bad_ranges_are_refused() {
    let (_d, mut db) = open_temp();
    let ed = add(&mut db, "Partial", 12); // 40:00 known
    db.write(|tx| {
        tx.execute(
            "UPDATE track SET length_ms = NULL WHERE edition_id = ?1 AND position = 12",
            [&ed],
        )?;
        Ok(())
    })
    .unwrap();
    // 11 known tracks: 36:40.
    assert_eq!(titles(&db, &band(Some(30), Some(40))), ["Partial"]);

    for bad in [
        band(Some(40), Some(40)),
        band(Some(50), Some(10)),
        ListQuery {
            length_unknown: true,
            min_minutes: Some(10),
            ..ListQuery::default()
        },
    ] {
        let err = db
            .read(|c| listing::query(c, Source::ListenList, &bad))
            .unwrap_err();
        assert_eq!(err.code(), "validation");
    }
}
