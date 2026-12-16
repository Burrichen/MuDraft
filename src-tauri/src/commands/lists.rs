//! Lists: reading, editing, importing from a web page, and adding to the Listen List.

use serde::Serialize;
use tauri::{AppHandle, State};

use super::files;

use super::metadata::MetadataService;
use crate::artwork::{ArtworkRef, ArtworkService};
use crate::csv_import::MAX_FILE_BYTES;
use crate::csv_import::staging::SessionSummary;
use crate::error::{AppError, AppResult};
use crate::library::lists::{
    self, EntriesAdded, ListDetail, ListSummary, ListenListAdded, NewEntry,
};
use crate::list_import::{ListImport, ListImporter, spotify_csv, spotify_csv::PlaylistMode};
use crate::state::AppState;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ListCreated {
    pub id: String,
}

#[tauri::command]
pub async fn lists_overview(state: State<'_, AppState>) -> AppResult<Vec<ListSummary>> {
    state.with_db(|db| db.read(lists::overview))
}

#[tauri::command]
pub async fn list_detail(state: State<'_, AppState>, list_id: String) -> AppResult<ListDetail> {
    state.with_db(|db| db.read(|c| lists::detail(c, &list_id)))
}

/// Create a list, with the albums of a reviewed import when `entries` is given.
#[tauri::command]
pub async fn list_create(
    state: State<'_, AppState>,
    name: String,
    source_url: Option<String>,
    image_url: Option<String>,
    entries: Vec<NewEntry>,
) -> AppResult<ListCreated> {
    let id = state.with_db(|db| {
        db.write(|tx| {
            let id = lists::create(tx, &name, source_url.as_deref(), &entries)?;
            if let Some(url) = image_url.as_deref() {
                lists::set_image_url(tx, &id, url)?;
            }
            Ok(id)
        })
    })?;
    Ok(ListCreated { id })
}

/// Download the list's cover image if artwork downloads are allowed and it isn't cached yet.
/// `None` when the list has no cover or it couldn't be found.
#[tauri::command]
pub async fn list_cover_fetch(
    service: State<'_, MetadataService>,
    art: State<'_, ArtworkService>,
    state: State<'_, AppState>,
    request_id: String,
    list_id: String,
) -> AppResult<Option<ArtworkRef>> {
    let guard = service.requests().begin(&request_id)?;
    art.fetch_list_cover(&state, &list_id, &guard.token).await
}

#[tauri::command]
pub async fn list_rename(
    state: State<'_, AppState>,
    list_id: String,
    name: String,
) -> AppResult<()> {
    state.with_db(|db| db.write(|tx| lists::rename(tx, &list_id, &name)))
}

/// Delete a list only; albums, the Collection and the Listen List are untouched.
#[tauri::command]
pub async fn list_delete(state: State<'_, AppState>, list_id: String) -> AppResult<()> {
    state.with_db(|db| db.write(|tx| lists::delete(tx, &list_id)))
}

#[tauri::command]
pub async fn list_entries_add(
    state: State<'_, AppState>,
    list_id: String,
    entries: Vec<NewEntry>,
) -> AppResult<EntriesAdded> {
    state.with_db(|db| db.write(|tx| lists::add_entries(tx, &list_id, &entries)))
}

/// Mark a track entry as listened to (or clear the mark).
#[tauri::command]
pub async fn list_entry_mark(
    state: State<'_, AppState>,
    entry_id: String,
    listened: bool,
) -> AppResult<()> {
    state.with_db(|db| db.write(|tx| lists::mark_entry(tx, &entry_id, listened)))
}

#[tauri::command]
pub async fn list_entry_remove(state: State<'_, AppState>, entry_id: String) -> AppResult<()> {
    state.with_db(|db| db.write(|tx| lists::remove_entry(tx, &entry_id)))
}

/// Read the list on a web page for review. Nothing is saved.
#[tauri::command]
pub async fn list_import_preview(
    importer: State<'_, ListImporter>,
    url: String,
) -> AppResult<ListImport> {
    importer.preview(&url).await
}

/// Choose a Spotify playlist CSV and read it as albums, or as its singles, for review.
/// Nothing is saved; `None` when the dialog is cancelled.
#[tauri::command]
pub async fn list_import_playlist_csv(
    app: AppHandle,
    mode: Option<PlaylistMode>,
) -> AppResult<Option<ListImport>> {
    let Some(file) = files::pick_open(
        &app,
        "playlist-csv",
        "Import a Spotify playlist CSV",
        ("CSV", &["csv"]),
        MAX_FILE_BYTES as u64,
        "playlist.csv",
    )
    .await?
    else {
        return Ok(None);
    };
    let bytes = std::fs::read(file.path())
        .map_err(|e| AppError::validation("file", format!("couldn't read it: {e}")))?;
    spotify_csv::parse(&bytes, file.name(), mode.unwrap_or_default()).map(Some)
}

#[tauri::command]
pub async fn list_entry_add_to_listen_list(
    state: State<'_, AppState>,
    entry_id: String,
) -> AppResult<ListenListAdded> {
    state.with_db(|db| db.write(|tx| lists::add_entry_to_listen_list(tx, &entry_id)))
}

/// Link an entry to the album the user chose for it in a reviewed MusicBrainz match.
#[tauri::command]
pub async fn list_entry_link(
    state: State<'_, AppState>,
    entry_id: String,
    album_id: String,
) -> AppResult<()> {
    state.with_db(|db| db.write(|tx| lists::link_entry(tx, &entry_id, &album_id)))
}

/// Stage the albums that aren't in the library (all of a list's, or one entry's) as an
/// import to review against MusicBrainz. Nothing is added until the user confirms it.
#[tauri::command]
pub async fn list_review_missing(
    state: State<'_, AppState>,
    list_id: String,
    entry_id: Option<String>,
) -> AppResult<SessionSummary> {
    state.with_db(|db| db.write(|tx| lists::review_session(tx, &list_id, entry_id.as_deref())))
}

/// Every entry that isn't listened to yet, in one transaction.
#[tauri::command]
pub async fn list_add_unlistened_to_listen_list(
    state: State<'_, AppState>,
    list_id: String,
) -> AppResult<ListenListAdded> {
    state.with_db(|db| db.write(|tx| lists::add_unlistened_to_listen_list(tx, &list_id)))
}
