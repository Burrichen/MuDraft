//! Reads a Spotify playlist exported to CSV (for example by Exportify) as a list of albums.
//!
//! The export has one row per track. Rows are grouped into distinct albums in the order
//! each album first appears; tracks are not kept, because a list entry is an album. Rows
//! with no album (podcast episodes, local files) are skipped and counted. Pure: bytes in,
//! a reviewable [`ListImport`] out. Nothing is saved here.

use std::collections::HashSet;

use super::{ImportedEntry, ListImport};
use crate::csv_import::parse::{ParsedFile, parse as parse_csv};
use crate::error::{AppError, AppResult};
use crate::library::lists::{EntryKind, MAX_ENTRIES, artist_key, key};

const MAX_NAME_CHARS: usize = 300;
const FALLBACK_NAME: &str = "Spotify playlist";

/// Header spellings by priority, compared with [`key`] so case and punctuation don't matter.
/// The album artist is preferred so a compilation isn't split by its track artists.
const ALBUM: &[&str] = &["Album Name", "Album"];
const ARTIST: &[&str] = &[
    "Album Artist Name(s)",
    "Album Artist Name",
    "Album Artist",
    "Artist Name(s)",
    "Artist Name",
    "Artists",
    "Artist",
];
const DATE: &[&str] = &["Album Release Date", "Release Date"];
const URI: &[&str] = &["Track URI", "Spotify URI", "URI"];

fn column(headers: &[String], names: &[&str]) -> Option<usize> {
    let keys: Vec<String> = headers.iter().map(|h| key(h)).collect();
    names
        .iter()
        .find_map(|name| keys.iter().position(|h| *h == key(name)))
}

/// The list name for a file: its name without the extension, underscores as spaces.
pub fn name_from_file(file_name: &str) -> String {
    let stem = file_name.rsplit_once('.').map_or(file_name, |(s, _)| s);
    let name = stem.replace('_', " ");
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() {
        FALLBACK_NAME.to_owned()
    } else {
        name.chars().take(MAX_NAME_CHARS).collect()
    }
}

/// Words that mark a reissue rather than a different album. "Version" is deliberately absent:
/// "(Taylor's Version)" is a separate recording.
const REISSUE_WORDS: &[&str] = &[
    "remaster",
    "deluxe",
    "expanded",
    "anniversary",
    "edition",
    "bonus",
    "reissue",
];

fn is_reissue_note(note: &str) -> bool {
    let note = note.to_lowercase();
    REISSUE_WORDS.iter().any(|w| note.contains(w))
}

/// Spotify titles reissues as "Abbey Road - Remastered 2009" or "Rumours (Super Deluxe)".
/// Drop such trailing notes so the album matches the one in the library; the original
/// is kept if nothing else would be left.
fn album_title(raw: &str) -> String {
    let mut title = raw.trim();
    loop {
        let cut = if let Some(open) = title
            .strip_suffix(')')
            .and_then(|t| t.rfind('(').map(|i| (t, i)))
            .or_else(|| {
                title
                    .strip_suffix(']')
                    .and_then(|t| t.rfind('[').map(|i| (t, i)))
            }) {
            let (inner, at) = open;
            is_reissue_note(&inner[at + 1..]).then_some(at)
        } else {
            title
                .rfind(" - ")
                .filter(|&at| is_reissue_note(&title[at + 3..]))
        };
        match cut.map(|at| title[..at].trim_end()) {
            Some(rest) if !rest.is_empty() => title = rest,
            _ => break,
        }
    }
    title.to_owned()
}

/// Exportify joins a track's artists with `;`. The first is the main artist.
fn first_artist(cell: &str) -> &str {
    cell.split(';').next().unwrap_or("").trim()
}

fn year(cell: &str) -> Option<i64> {
    let digits: String = cell.trim().chars().take(4).collect();
    digits
        .parse::<i64>()
        .ok()
        .filter(|y| digits.len() == 4 && (1000..=9999).contains(y))
}

fn is_not_music(uri: &str) -> bool {
    let uri = uri.trim();
    uri.starts_with("spotify:local:") || uri.starts_with("spotify:episode:")
}

pub fn parse(bytes: &[u8], file_name: &str) -> AppResult<ListImport> {
    let ParsedFile { headers, records } = parse_csv(bytes)?;
    let (Some(album), Some(artist)) = (column(&headers, ALBUM), column(&headers, ARTIST)) else {
        return Err(AppError::validation(
            "playlist CSV",
            "this doesn’t look like a Spotify playlist export: it needs Album and Artist columns",
        ));
    };
    let date = column(&headers, DATE);
    let uri = column(&headers, URI);

    let mut seen = HashSet::new();
    let mut entries: Vec<ImportedEntry> = Vec::new();
    let (mut tracks, mut skipped, mut over_limit) = (0_usize, 0_usize, false);
    for record in &records {
        let cell = |i: usize| record.cells.get(i).map_or("", String::as_str);
        let title = album_title(cell(album));
        let artist_name = first_artist(cell(artist));
        let not_music = uri.is_some_and(|i| is_not_music(cell(i)));
        if record.problem.is_some() || not_music || title.is_empty() || artist_name.is_empty() {
            skipped += 1;
            continue;
        }
        tracks += 1;
        if !seen.insert((artist_key(artist_name), key(&title))) {
            continue;
        }
        if entries.len() == MAX_ENTRIES {
            over_limit = true;
            continue;
        }
        entries.push(ImportedEntry {
            artist_name: artist_name.to_owned(),
            title,
            year: date.and_then(|i| year(cell(i))),
            position: i64::try_from(entries.len() + 1).unwrap_or(i64::MAX),
            kind: EntryKind::Album,
        });
    }
    if entries.is_empty() {
        return Err(AppError::validation(
            "playlist CSV",
            "no tracks with an album and artist were found in this file",
        ));
    }

    let mut summary = format!(
        "Grouped {} into {}.",
        plural(tracks, "track"),
        plural(entries.len(), "album")
    );
    if skipped > 0 {
        summary.push_str(&format!(
            " Skipped {} with no album (podcast episodes, local files or unreadable rows).",
            plural(skipped, "row")
        ));
    }
    if over_limit {
        summary.push_str(&format!(
            " Only the first {MAX_ENTRIES} albums are kept; a list holds at most that many."
        ));
    }
    Ok(ListImport {
        name: name_from_file(file_name),
        source_url: None,
        image_url: None,
        entries,
        summary: Some(summary),
    })
}

fn plural(n: usize, word: &str) -> String {
    format!("{n} {word}{}", if n == 1 { "" } else { "s" })
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEADER: &str =
        "Track URI,Track Name,Album Name,Artist Name(s),Release Date,Duration (ms)";

    fn csv(rows: &[&str]) -> Vec<u8> {
        let mut text = String::from(HEADER);
        for r in rows {
            text.push('\n');
            text.push_str(r);
        }
        text.into_bytes()
    }

    fn titles(list: &ListImport) -> Vec<(&str, &str)> {
        list.entries
            .iter()
            .map(|e| (e.artist_name.as_str(), e.title.as_str()))
            .collect()
    }

    #[test]
    fn groups_tracks_into_albums_in_first_appearance_order() {
        let bytes = csv(&[
            "spotify:track:1,Cut Your Hair,Crooked Rain,Pavement,1994-02-08,1",
            "spotify:track:2,Genesis,Rapture,Doves,2020-07-03,1",
            "spotify:track:3,Gold Soundz,Crooked Rain,Pavement,1994-02-08,1",
        ]);
        let list = parse(&bytes, "indie_picks.csv").unwrap();
        assert_eq!(
            titles(&list),
            [("Pavement", "Crooked Rain"), ("Doves", "Rapture")]
        );
        assert_eq!(list.name, "indie picks");
        assert_eq!(list.source_url, None);
        assert_eq!(
            list.entries.iter().map(|e| e.position).collect::<Vec<_>>(),
            [1, 2]
        );
        assert_eq!(list.entries[0].year, Some(1994));
        assert_eq!(
            list.summary.as_deref(),
            Some("Grouped 3 tracks into 2 albums.")
        );
    }

    #[test]
    fn reads_quoted_commas_a_bom_and_takes_the_first_artist() {
        let mut bytes = vec![0xEF, 0xBB, 0xBF];
        bytes.extend(csv(&[
            r#"spotify:track:1,"Hello, Goodbye","Past Masters, Vol. 2","The Beatles;George Martin",1988,1"#,
        ]));
        let list = parse(&bytes, "x.csv").unwrap();
        assert_eq!(titles(&list), [("The Beatles", "Past Masters, Vol. 2")]);
        assert_eq!(list.entries[0].year, Some(1988));
    }

    #[test]
    fn prefers_the_album_artist_so_compilations_stay_together() {
        let text = "Track URI,Track Name,Album Name,Artist Name(s),Album Artist Name(s),Album Release Date\n\
                    spotify:track:1,A,Now 99,Artist One,Various Artists,2018-03-01\n\
                    spotify:track:2,B,Now 99,Artist Two,Various Artists,2018-03-01\n";
        let list = parse(text.as_bytes(), "x.csv").unwrap();
        assert_eq!(titles(&list), [("Various Artists", "Now 99")]);
    }

    #[test]
    fn skips_episodes_local_files_and_rows_without_an_album() {
        let bytes = csv(&[
            "spotify:episode:9,Ep 1,Some Podcast,Host,2023-01-01,1",
            "spotify:local:a:b:c:1,Demo,,Me,,1",
            "spotify:track:1,Genesis,Rapture,Doves,2020,1",
            "spotify:track:2,Orphan,,Doves,2020,1",
        ]);
        let list = parse(&bytes, "x.csv").unwrap();
        assert_eq!(titles(&list), [("Doves", "Rapture")]);
        assert_eq!(list.entries[0].year, Some(2020));
        assert!(list.summary.unwrap().contains("Skipped 3 rows"));
    }

    #[test]
    fn same_album_spelled_with_different_case_or_the_is_one_entry() {
        let bytes = csv(&[
            "spotify:track:1,A,Let’s Stay Friends,The Replacements,1982,1",
            "spotify:track:2,B,lets stay friends,Replacements,1982,1",
        ]);
        assert_eq!(parse(&bytes, "x.csv").unwrap().entries.len(), 1);
    }

    #[test]
    fn rejects_files_that_are_not_playlist_exports() {
        let err = parse(b"Name,Age\nAda,36\n", "people.csv").unwrap_err();
        assert!(err.to_string().contains("Album and Artist"));
        let err = parse(HEADER.as_bytes(), "empty.csv").unwrap_err();
        assert!(err.to_string().contains("no tracks"));
    }

    #[test]
    fn trims_reissue_notes_but_keeps_real_titles() {
        for (raw, want) in [
            ("Abbey Road - Remastered 2009", "Abbey Road"),
            ("Abbey Road - 2019 Mix Remaster", "Abbey Road"),
            ("Rumours (Super Deluxe)", "Rumours"),
            ("Rumours [Deluxe Edition]", "Rumours"),
            ("OK Computer (Remastered) (Deluxe)", "OK Computer"),
            ("1989 (Taylor's Version)", "1989 (Taylor's Version)"),
            ("Live - At The Roxy", "Live - At The Roxy"),
            ("Deluxe", "Deluxe"),
            ("(Deluxe Edition)", "(Deluxe Edition)"),
            ("Cut Copy (Live)", "Cut Copy (Live)"),
        ] {
            assert_eq!(album_title(raw), want, "{raw}");
        }
    }

    #[test]
    fn a_standard_and_a_deluxe_of_one_album_are_one_entry() {
        let bytes = csv(&[
            "spotify:track:1,A,Rumours,Fleetwood Mac,1977,1",
            "spotify:track:2,B,Rumours (Super Deluxe),Fleetwood Mac,1977,1",
        ]);
        assert_eq!(parse(&bytes, "x.csv").unwrap().entries.len(), 1);
    }

    #[test]
    fn names_the_list_from_the_file() {
        assert_eq!(name_from_file("my_road_trip.csv"), "my road trip");
        assert_eq!(name_from_file("Workout Mix"), "Workout Mix");
        assert_eq!(name_from_file(".csv"), FALLBACK_NAME);
    }
}
