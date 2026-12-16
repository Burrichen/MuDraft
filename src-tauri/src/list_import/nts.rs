//! Reads an NTS Radio episode's tracklist through NTS's public JSON API.
//!
//! A tracklist holds artist and track title only (no album, no year), so every row becomes
//! a *track* entry. Rows without a known artist can't be told apart or searched for and are
//! skipped, and the review step says how many.

use reqwest::Url;
use serde::Deserialize;

use super::{ImportedEntry, ListImport, PageFetcher};
use crate::error::{AppError, AppResult};
use crate::library::lists::EntryKind;

const API: &str = "https://www.nts.live/api/v2/shows";

pub fn is_nts_host(url: &Url) -> bool {
    url.host_str()
        .is_some_and(|h| matches!(h.to_ascii_lowercase().as_str(), "nts.live" | "www.nts.live"))
}

/// The show and episode of `https://www.nts.live/shows/<show>/episodes/<episode>`.
pub fn episode_of(url: &Url) -> AppResult<(String, String)> {
    let unsupported = || {
        AppError::validation(
            "address",
            "paste the link to one NTS episode (nts.live/shows/…/episodes/…)",
        )
    };
    let segments: Vec<&str> = url
        .path_segments()
        .map_or_else(Vec::new, |s| s.filter(|part| !part.is_empty()).collect());
    let [shows, show, episodes, episode] = segments.as_slice() else {
        return Err(unsupported());
    };
    // Aliases are lowercase words joined by hyphens; anything else never reaches the API.
    let alias = |s: &str| {
        !s.is_empty()
            && s.len() <= 200
            && s.chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    };
    if *shows != "shows" || *episodes != "episodes" || !alias(show) || !alias(episode) {
        return Err(unsupported());
    }
    Ok(((*show).to_owned(), (*episode).to_owned()))
}

#[derive(Deserialize)]
struct Episode {
    name: Option<String>,
    broadcast: Option<String>,
    media: Option<Media>,
}

#[derive(Deserialize)]
struct Media {
    picture_medium_large: Option<String>,
}

#[derive(Deserialize)]
struct Tracklist {
    results: Vec<Track>,
}

#[derive(Deserialize)]
struct Track {
    artist: Option<String>,
    title: Option<String>,
}

fn bad_answer() -> AppError {
    AppError::Provider("NTS sent a tracklist MuDraft couldn’t read".into())
}

pub async fn preview(pages: &dyn PageFetcher, url: &Url) -> AppResult<ListImport> {
    let (show, episode) = episode_of(url)?;
    let api = |tail: &str| {
        Url::parse(&format!("{API}/{show}/episodes/{episode}{tail}")).map_err(|_| bad_answer())
    };
    let info: Episode =
        serde_json::from_str(&pages.get(&api("")?).await?).map_err(|_| bad_answer())?;
    let tracklist: Tracklist =
        serde_json::from_str(&pages.get(&api("/tracklist")?).await?).map_err(|_| bad_answer())?;
    parse(info, tracklist, url)
}

fn parse(info: Episode, tracklist: Tracklist, url: &Url) -> AppResult<ListImport> {
    let total = tracklist.results.len();
    let mut entries = Vec::new();
    for track in tracklist.results {
        let (artist, title) = (clean(track.artist), clean(track.title));
        let (Some(artist), Some(title)) = (artist, title) else {
            continue;
        };
        if artist.eq_ignore_ascii_case("unknown artist") {
            continue;
        }
        entries.push(ImportedEntry {
            artist_name: artist,
            title,
            year: None,
            position: i64::try_from(entries.len() + 1).unwrap_or(i64::MAX),
            kind: EntryKind::Track,
            album_title: None,
        });
    }
    if total == 0 {
        return Err(AppError::validation(
            "address",
            "that NTS episode has no tracklist",
        ));
    }
    if entries.is_empty() {
        return Err(AppError::validation(
            "address",
            "that NTS tracklist has no tracks with a known artist",
        ));
    }
    let skipped = total - entries.len();
    let name = clean(info.name).unwrap_or_else(|| "NTS episode".to_owned());
    let name = match info.broadcast.as_deref().and_then(|b| b.get(..10)) {
        Some(day) => format!("{name} — {day}"),
        None => name,
    };
    Ok(ListImport {
        name,
        source_url: Some(url.as_str().to_owned()),
        // Only a picture on NTS's own image servers is kept.
        image_url: info
            .media
            .and_then(|m| m.picture_medium_large)
            .filter(|u| crate::artwork::cover_url_allowed(u)),
        summary: (skipped > 0).then(|| {
            format!(
                "{skipped} track{} without a known artist {} skipped.",
                if skipped == 1 { "" } else { "s" },
                if skipped == 1 { "was" } else { "were" },
            )
        }),
        entries,
    })
}

fn clean(raw: Option<String>) -> Option<String> {
    raw.map(|s| s.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|s| !s.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(path: &str) -> Url {
        Url::parse(&format!("https://www.nts.live{path}")).unwrap()
    }

    #[test]
    fn finds_the_show_and_episode() {
        let ok = url("/shows/100-elements/episodes/100-elements-9th-october-2026/");
        assert_eq!(
            episode_of(&ok).unwrap(),
            (
                "100-elements".into(),
                "100-elements-9th-october-2026".into()
            )
        );
        for bad in [
            "/",
            "/shows/100-elements",
            "/shows/a/episodes",
            "/shows/a/episodes/b/c",
            "/radio/a/episodes/b",
            "/shows/a%2F..%2Fb/episodes/c",
            "/shows/a/episodes/b%20c",
        ] {
            assert_eq!(
                episode_of(&url(bad)).unwrap_err().code(),
                "validation",
                "{bad}"
            );
        }
    }

    fn read(json: &str) -> AppResult<ListImport> {
        let info = Episode {
            name: Some("  Show  w/ Host ".into()),
            broadcast: Some("2026-10-09T12:00:00+00:00".into()),
            media: Some(Media {
                picture_medium_large: Some(
                    "https://media2.ntslive.co.uk/resize/800x800/x.jpeg".into(),
                ),
            }),
        };
        parse(
            info,
            serde_json::from_str(json).unwrap(),
            &url("/shows/s/episodes/e"),
        )
    }

    #[test]
    fn tracks_keep_their_order_and_unknown_artists_are_skipped() {
        let list = read(
            r#"{"results":[
                {"artist":"Unknown Artist","title":"Dey Know"},
                {"artist":"Biggavell","title":"So Hard Remix","uid":"x"},
                {"artist":" Aphex  Twin ","title":"Xtal"},
                {"artist":"Nobody","title":null}
            ]}"#,
        )
        .unwrap();
        assert_eq!(list.name, "Show w/ Host — 2026-10-09");
        assert_eq!(
            list.image_url.as_deref(),
            Some("https://media2.ntslive.co.uk/resize/800x800/x.jpeg")
        );
        let got: Vec<_> = list
            .entries
            .iter()
            .map(|e| (e.position, e.artist_name.as_str(), e.title.as_str(), e.kind))
            .collect();
        assert_eq!(
            got,
            vec![
                (1, "Biggavell", "So Hard Remix", EntryKind::Track),
                (2, "Aphex Twin", "Xtal", EntryKind::Track),
            ]
        );
        assert_eq!(
            list.summary.as_deref(),
            Some("2 tracks without a known artist were skipped.")
        );
    }

    #[test]
    fn a_picture_outside_ntss_image_servers_is_dropped() {
        for picture in [
            "http://media.ntslive.co.uk/x.jpeg",
            "https://evil.example/x.jpeg",
            "https://ntslive.co.uk.evil.example/x.jpeg",
        ] {
            let info = Episode {
                name: None,
                broadcast: None,
                media: Some(Media {
                    picture_medium_large: Some(picture.into()),
                }),
            };
            let tracks = serde_json::from_str(r#"{"results":[{"artist":"A","title":"B"}]}"#);
            let list = parse(info, tracks.unwrap(), &url("/shows/s/episodes/e")).unwrap();
            assert_eq!(list.image_url, None, "{picture}");
        }
    }

    #[test]
    fn an_empty_or_anonymous_tracklist_is_reported() {
        let empty = read(r#"{"results":[]}"#).unwrap_err();
        assert_eq!(empty.code(), "validation");
        let anonymous = read(r#"{"results":[{"artist":"Unknown Artist","title":"x"}]}"#);
        assert_eq!(anonymous.unwrap_err().code(), "validation");
    }
}
