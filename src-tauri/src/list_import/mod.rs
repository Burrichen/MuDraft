//! Import a ranked album list (Pitchfork) or an episode tracklist (NTS) from a web page. Only addresses on a short allow-list of
//! sites are fetched (a user-supplied address must never make the app reach arbitrary
//! hosts), and nothing is saved here: the renderer shows the result for review first.
//! Networking is native (Rust), like every other provider call.

pub mod nts;
pub mod pitchfork;
pub mod spotify_csv;

use std::sync::Arc;
use std::time::Duration;

use reqwest::Url;
use serde::Serialize;

use crate::error::{AppError, AppResult};
use crate::library::lists::{EntryKind, MAX_ENTRIES};
use crate::metadata::BoxFuture;

const ALLOWED_HOSTS: &[&str] = &[
    "pitchfork.com",
    "www.pitchfork.com",
    "nts.live",
    "www.nts.live",
];
const MAX_PAGE_BYTES: usize = 16 * 1024 * 1024;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
const MAX_NAME_CHARS: usize = 300;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedEntry {
    pub artist_name: String,
    pub title: String,
    pub year: Option<i64>,
    pub position: i64,
    pub kind: EntryKind,
    /// The album a track is on, when the source names one (a Spotify playlist row does).
    pub album_title: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ListImport {
    pub name: String,
    /// The page the list came from; `None` for a file.
    pub source_url: Option<String>,
    /// The page's picture, when it has one (an NTS episode's artwork).
    pub image_url: Option<String>,
    pub entries: Vec<ImportedEntry>,
    /// One line for the review step, such as how many tracks were grouped.
    pub summary: Option<String>,
}

fn allowed_host(url: &Url) -> bool {
    url.host_str()
        .is_some_and(|h| ALLOWED_HOSTS.contains(&h.to_ascii_lowercase().as_str()))
}

/// Accept only an https address on a supported site, and drop its query and fragment.
pub fn supported_url(raw: &str) -> AppResult<Url> {
    let raw = raw.trim();
    if raw.is_empty() {
        return Err(AppError::validation("address", "enter a web address"));
    }
    let mut url = Url::parse(raw).map_err(|_| {
        AppError::validation("address", "that isn’t a web address (start with https://)")
    })?;
    if url.scheme() != "https"
        || !allowed_host(&url)
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
        || url.path().len() <= 1
    {
        return Err(AppError::validation(
            "address",
            "MuDraft can import lists from Pitchfork story pages (pitchfork.com) and NTS episodes (nts.live). That address isn’t supported.",
        ));
    }
    url.set_query(None);
    url.set_fragment(None);
    Ok(url)
}

/// Downloads one page as text.
pub trait PageFetcher: Send + Sync {
    fn get<'a>(&'a self, url: &'a Url) -> BoxFuture<'a, AppResult<String>>;
}

pub struct ReqwestPages {
    client: reqwest::Client,
}

impl ReqwestPages {
    pub fn new() -> Result<Self, String> {
        // Redirects stay on the allow-list, over https.
        let redirects = reqwest::redirect::Policy::custom(|attempt| {
            let ok = attempt.previous().len() < 5
                && attempt.url().scheme() == "https"
                && allowed_host(attempt.url());
            if ok { attempt.follow() } else { attempt.stop() }
        });
        let client = crate::net::client_builder()
            .timeout(REQUEST_TIMEOUT)
            .connect_timeout(Duration::from_secs(10))
            .https_only(true)
            .redirect(redirects)
            .build()
            .map_err(|e| format!("cannot build HTTP client: {e}"))?;
        Ok(Self { client })
    }
}

fn site_error(err: &reqwest::Error) -> AppError {
    if err.is_timeout() {
        AppError::Timeout("The list’s website".into())
    } else {
        AppError::Offline("the list’s website".into())
    }
}

impl PageFetcher for ReqwestPages {
    fn get<'a>(&'a self, url: &'a Url) -> BoxFuture<'a, AppResult<String>> {
        Box::pin(async move {
            let mut response = self
                .client
                .get(url.clone())
                .header(reqwest::header::ACCEPT, "text/html")
                .send()
                .await
                .map_err(|e| site_error(&e))?;
            let status = response.status();
            if !status.is_success() {
                return Err(AppError::Provider(format!(
                    "the website answered {status} for that page"
                )));
            }
            let too_big = || AppError::Provider("that page is too large to read".into());
            if response
                .content_length()
                .is_some_and(|n| n > MAX_PAGE_BYTES as u64)
            {
                return Err(too_big());
            }
            let mut body = Vec::new();
            while let Some(chunk) = response.chunk().await.map_err(|e| site_error(&e))? {
                if body.len() + chunk.len() > MAX_PAGE_BYTES {
                    return Err(too_big());
                }
                body.extend_from_slice(&chunk);
            }
            Ok(String::from_utf8_lossy(&body).into_owned())
        })
    }
}

pub struct ListImporter {
    pages: Arc<dyn PageFetcher>,
}

impl ListImporter {
    pub fn new(pages: Arc<dyn PageFetcher>) -> Self {
        Self { pages }
    }

    pub fn reqwest() -> Result<Self, String> {
        Ok(Self::new(Arc::new(ReqwestPages::new()?)))
    }

    /// Fetch and read the list at `raw_url`. Writes nothing.
    pub async fn preview(&self, raw_url: &str) -> AppResult<ListImport> {
        let url = supported_url(raw_url)?;
        let mut list = if nts::is_nts_host(&url) {
            nts::preview(self.pages.as_ref(), &url).await?
        } else {
            let html = self.pages.get(&url).await?;
            pitchfork::parse(&html, url.as_str())?
        };
        list.name = list.name.chars().take(MAX_NAME_CHARS).collect();
        list.entries.truncate(MAX_ENTRIES);
        Ok(list)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Canned(AppResult<String>);

    impl PageFetcher for Canned {
        fn get<'a>(&'a self, _: &'a Url) -> BoxFuture<'a, AppResult<String>> {
            Box::pin(async move { self.0.clone() })
        }
    }

    const PAGE: &str = r#"<title>Best Albums | Pitchfork</title>
<div role="heading" aria-level="3">2.</div><h2>B: <em>Two</em></h2><p>L ✦ 2001</p>
<div role="heading" aria-level="3">1.</div><h2>A: <em>One</em></h2><p>L ✦ 2000</p>"#;

    #[test]
    fn only_https_pitchfork_pages_are_fetched() {
        let ok = supported_url(" https://www.Pitchfork.com/story/best/?utm=1#top ").unwrap();
        assert_eq!(ok.as_str(), "https://www.pitchfork.com/story/best/");
        for bad in [
            "",
            "pitchfork.com/story/x",
            "http://pitchfork.com/story/x",
            "https://pitchfork.com",
            "https://pitchfork.com.evil.example/story/x",
            "https://evil.example/pitchfork.com/story/x",
            "https://user:pw@pitchfork.com/story/x",
            "https://pitchfork.com:8443/story/x",
            "https://127.0.0.1/story/x",
            "file:///etc/passwd",
        ] {
            assert_eq!(
                supported_url(bad).unwrap_err().code(),
                "validation",
                "{bad}"
            );
        }
    }

    #[tokio::test]
    async fn previews_a_page_without_saving_anything() {
        let importer = ListImporter::new(Arc::new(Canned(Ok(PAGE.into()))));
        let list = importer
            .preview("https://pitchfork.com/story/best/")
            .await
            .unwrap();
        assert_eq!(list.name, "Best Albums");
        assert_eq!(
            list.source_url.as_deref(),
            Some("https://pitchfork.com/story/best/")
        );
        assert_eq!(list.entries.len(), 2);
        assert_eq!(list.entries[0].title, "One");
        assert_eq!(list.entries[0].year, Some(2000));
    }

    /// Answers the NTS API calls by what the address ends with, and records them.
    struct Nts(std::sync::Mutex<Vec<String>>);

    impl PageFetcher for Nts {
        fn get<'a>(&'a self, url: &'a Url) -> BoxFuture<'a, AppResult<String>> {
            Box::pin(async move {
                self.0.lock().unwrap().push(url.as_str().to_owned());
                Ok(if url.path().ends_with("/tracklist") {
                    r#"{"results":[{"artist":"Biggavell","title":"So Hard"},{"artist":"Unknown Artist","title":"x"}]}"#
                } else {
                    r#"{"name":"Show w/ Host","broadcast":"2026-10-09T12:00:00+00:00","media":{"picture_medium_large":"https://media2.ntslive.co.uk/resize/800x800/p.jpeg"}}"#
                }
                .into())
            })
        }
    }

    #[tokio::test]
    async fn an_nts_episode_is_read_through_its_own_api_only() {
        let pages = Arc::new(Nts(Default::default()));
        let importer = ListImporter::new(pages.clone());
        let list = importer
            .preview("https://nts.live/shows/show/episodes/show-9th-october-2026?x=1")
            .await
            .unwrap();
        assert_eq!(list.name, "Show w/ Host — 2026-10-09");
        assert_eq!(list.entries.len(), 1);
        assert_eq!(list.entries[0].kind, EntryKind::Track);
        assert_eq!(
            list.image_url.as_deref(),
            Some("https://media2.ntslive.co.uk/resize/800x800/p.jpeg")
        );
        assert_eq!(
            list.source_url.as_deref(),
            Some("https://nts.live/shows/show/episodes/show-9th-october-2026")
        );
        assert_eq!(
            *pages.0.lock().unwrap(),
            [
                "https://www.nts.live/api/v2/shows/show/episodes/show-9th-october-2026",
                "https://www.nts.live/api/v2/shows/show/episodes/show-9th-october-2026/tracklist",
            ]
        );
        // A show page or the home page is not an episode.
        for bad in ["https://www.nts.live/shows/show", "https://www.nts.live/"] {
            assert_eq!(
                importer.preview(bad).await.unwrap_err().code(),
                "validation"
            );
        }
    }

    #[tokio::test]
    async fn fetch_errors_and_bad_addresses_are_reported() {
        let offline =
            ListImporter::new(Arc::new(Canned(Err(AppError::Offline("the site".into())))));
        let code = |r: AppResult<ListImport>| r.unwrap_err().code();
        assert_eq!(
            code(offline.preview("https://pitchfork.com/story/best/").await),
            "offline"
        );
        assert_eq!(
            code(offline.preview("https://example.com/list").await),
            "validation"
        );
    }
}
