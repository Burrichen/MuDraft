//! A Spotify playlist CSV read into a list, then judged against a real library.

mod common;

use common::{album, artist, edition, open_temp};
use mudraft_lib::library::lists::{self, EntryStatus, NewEntry};
use mudraft_lib::library::personal;
use mudraft_lib::list_import::spotify_csv::{self, PlaylistMode};

const EXPORT: &str = "\u{feff}Track URI,Track Name,Album Name,Artist Name(s),Release Date,Duration (ms),Popularity,Explicit,Added By,Added At,Genres,Record Label\n\
spotify:track:1,Cut Your Hair,\"Crooked Rain, Crooked Rain\",Pavement,1994-02-08,189000,60,false,u,2024-01-01T00:00:00Z,\"indie rock;lo-fi\",Matador\n\
spotify:track:2,Gold Soundz,\"Crooked Rain, Crooked Rain\",Pavement,1994-02-08,160000,62,false,u,2024-01-01T00:00:00Z,\"indie rock\",Matador\n\
spotify:track:3,Genesis,Rapture,Doves,2020-07-03,200000,50,false,u,2024-01-01T00:00:00Z,\"\",Virgin\n\
spotify:track:4,Come Together,Abbey Road - Remastered 2009,The Beatles,1969-09-26,259000,80,false,u,2024-01-01T00:00:00Z,\"\",Apple\n\
spotify:track:5,Go Your Own Way,Rumours (Super Deluxe),Fleetwood Mac,1977-02-04,218000,80,false,u,2024-01-01T00:00:00Z,\"\",Warner\n\
spotify:episode:9,Ep 1,A Podcast,Host,2023-01-01,1,1,false,u,2024-01-01T00:00:00Z,\"\",X\n";

fn new_entries(list: &mudraft_lib::list_import::ListImport) -> Vec<NewEntry> {
    list.entries
        .iter()
        .map(|e| NewEntry {
            artist_name: e.artist_name.clone(),
            title: e.title.clone(),
            year: e.year,
            position: Some(e.position),
            kind: e.kind,
            album_title: e.album_title.clone(),
        })
        .collect()
}

#[test]
fn a_playlist_export_becomes_a_list_judged_against_the_library() {
    let list =
        spotify_csv::parse(EXPORT.as_bytes(), "road_trip.csv", PlaylistMode::Albums).unwrap();
    assert_eq!(list.entries.len(), 4);
    println!("{:?}", list.summary);

    let (_d, mut db) = open_temp();
    // The library already has these albums, collected.
    for (who, title) in [
        ("Pavement", "Crooked Rain, Crooked Rain"),
        ("The Beatles", "Abbey Road"),
        ("Fleetwood Mac", "Rumours"),
    ] {
        let a = artist(&mut db, who);
        let al = album(&mut db, title, &[&a]);
        let (ed, _) = edition(&mut db, &al, "Standard", 1);
        db.write(|tx| personal::add_to_collection(tx, &ed, personal::CollectionSource::Manual))
            .unwrap();
    }
    let id = db
        .write(|tx| lists::create(tx, &list.name, None, &new_entries(&list)))
        .unwrap();
    let detail = db.read(|c| lists::detail(c, &id)).unwrap();
    assert_eq!(detail.name, "road trip");
    assert_eq!(detail.source_url, None);
    for e in &detail.entries {
        println!("{:<14} {:<32} {:?}", e.artist_name, e.title, e.status);
    }
    let status = |title: &str| {
        detail
            .entries
            .iter()
            .find(|e| e.title == title)
            .unwrap()
            .status
    };
    assert_eq!(status("Crooked Rain, Crooked Rain"), EntryStatus::Listened);
    assert_eq!(status("Rapture"), EntryStatus::Missing);
    // Reissue wording is trimmed, so these match the library's plain titles.
    assert_eq!(status("Abbey Road"), EntryStatus::Listened);
    assert_eq!(status("Rumours"), EntryStatus::Listened);
    assert_eq!((detail.progress.total, detail.progress.listened), (4, 3));
}
