import { callNative, NativeError } from "../transport/native";
import { artworkUrl, withCancel, type ArtworkRef } from "./album";
import { notifyLibraryChanged } from "./libraryEvents";

/** Mirrors `src-tauri/src/library/lists.rs` and `src-tauri/src/list_import`. */
export type EntryStatus = "listened" | "listen_list" | "in_library" | "missing" | "track";

/** A track entry comes from a tracklist (for example NTS): kept as written, listened when marked. */
export type EntryKind = "album" | "track";

export interface ListProgress {
  /** Every entry, albums and tracks. */
  total: number;
  /** In the Collection (a track: marked with the eye): the only entries that count. */
  listened: number;
  /** On the Listen List but not yet listened to. Never counted. */
  onListenList: number;
  /** How many of the entries are tracks. */
  tracks: number;
}

export interface ListSummary {
  id: string;
  name: string;
  sourceUrl: string | null;
  progress: ListProgress;
}

export interface ListEntry {
  id: string;
  position: number;
  artistName: string;
  title: string;
  year: number | null;
  kind: EntryKind;
  status: EntryStatus;
  /** The user marked this track as listened to (the eye); never set on an album. */
  marked: boolean;
  /** The library album this entry matches, if any; never set on a track. */
  albumId: string | null;
  /** The album a track is on, when the source named one (a Spotify playlist does). */
  albumTitle: string | null;
}

export interface ListDetail extends ListSummary {
  /** The list has a cover image (see `fetchListCover`). */
  hasCover: boolean;
  entries: ListEntry[];
}

export interface NewListEntry {
  artistName: string;
  title: string;
  year?: number | null;
  position?: number | null;
  /** Defaults to an album. */
  kind?: EntryKind;
  /** The album a track is on; only used to group a list. */
  albumTitle?: string | null;
}

export interface ListImport {
  name: string;
  /** The page the list came from; null for a file. */
  sourceUrl: string | null;
  /** The page's own picture (an NTS episode's artwork), if it has one. */
  imageUrl: string | null;
  /** A line about what was read, shown while reviewing. */
  summary: string | null;
  entries: (NewListEntry & { year: number | null; position: number; kind: EntryKind })[];
}

const STATUSES: readonly EntryStatus[] = [
  "listened",
  "listen_list",
  "in_library",
  "missing",
  "track",
];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function invalid(what: string): NativeError {
  return new NativeError("invalid_response", `${what} had an unexpected shape`);
}

function progress(raw: unknown): ListProgress {
  if (
    !isRecord(raw) ||
    typeof raw.total !== "number" ||
    typeof raw.listened !== "number" ||
    typeof raw.onListenList !== "number" ||
    typeof raw.tracks !== "number"
  ) {
    throw invalid("List progress");
  }
  return {
    total: raw.total,
    listened: raw.listened,
    onListenList: raw.onListenList,
    tracks: raw.tracks,
  };
}

function summary(raw: unknown): ListSummary {
  if (
    !isRecord(raw) ||
    typeof raw.id !== "string" ||
    typeof raw.name !== "string" ||
    (raw.sourceUrl !== null && typeof raw.sourceUrl !== "string")
  ) {
    throw invalid("List");
  }
  return {
    id: raw.id,
    name: raw.name,
    sourceUrl: raw.sourceUrl,
    progress: progress(raw.progress),
  };
}

function entry(raw: unknown): ListEntry {
  if (
    !isRecord(raw) ||
    typeof raw.id !== "string" ||
    typeof raw.position !== "number" ||
    typeof raw.artistName !== "string" ||
    typeof raw.title !== "string" ||
    (raw.year !== null && typeof raw.year !== "number") ||
    (raw.kind !== "album" && raw.kind !== "track") ||
    typeof raw.marked !== "boolean" ||
    !STATUSES.includes(raw.status as EntryStatus) ||
    (raw.albumId !== null && typeof raw.albumId !== "string") ||
    (raw.albumTitle !== null && typeof raw.albumTitle !== "string")
  ) {
    throw invalid("List entry");
  }
  return raw as unknown as ListEntry;
}

/** Only the fields Rust accepts; anything else would be refused. */
function outgoing(entries: readonly NewListEntry[]) {
  return entries.map((e) => ({
    artistName: e.artistName,
    title: e.title,
    year: e.year ?? null,
    position: e.position ?? null,
    kind: e.kind ?? "album",
    albumTitle: e.albumTitle ?? null,
  }));
}

export async function listLists(): Promise<ListSummary[]> {
  const raw = await callNative("lists_overview");
  if (!Array.isArray(raw)) throw invalid("Lists");
  return raw.map(summary);
}

export async function getList(listId: string): Promise<ListDetail> {
  const raw = await callNative("list_detail", { listId });
  if (!isRecord(raw) || !Array.isArray(raw.entries) || typeof raw.hasCover !== "boolean") {
    throw invalid("List");
  }
  return { ...summary(raw), hasCover: raw.hasCover, entries: raw.entries.map(entry) };
}

/** Creates the list (with the albums of a reviewed import, if given); resolves to its ID. */
export async function createList(
  name: string,
  sourceUrl: string | null,
  entries: readonly NewListEntry[] = [],
  imageUrl: string | null = null,
): Promise<string> {
  const raw = await callNative("list_create", {
    name,
    sourceUrl,
    imageUrl,
    entries: outgoing(entries),
  });
  notifyLibraryChanged();
  if (!isRecord(raw) || typeof raw.id !== "string") throw invalid("New list");
  return raw.id;
}

export async function renameList(listId: string, name: string): Promise<void> {
  await callNative("list_rename", { listId, name });
  notifyLibraryChanged();
}

/** Deletes the list only; albums, the Collection and the Listen List are untouched. */
export async function deleteList(listId: string): Promise<void> {
  await callNative("list_delete", { listId });
  notifyLibraryChanged();
}

export async function addListEntries(
  listId: string,
  entries: readonly NewListEntry[],
): Promise<{ added: number; duplicates: number }> {
  const raw = await callNative("list_entries_add", { listId, entries: outgoing(entries) });
  notifyLibraryChanged();
  if (!isRecord(raw) || typeof raw.added !== "number" || typeof raw.duplicates !== "number") {
    throw invalid("Added albums");
  }
  return { added: raw.added, duplicates: raw.duplicates };
}

/** Mark a track entry as listened to, or take the mark away. */
export async function markListEntry(entryId: string, listened: boolean): Promise<void> {
  await callNative("list_entry_mark", { entryId, listened });
  notifyLibraryChanged();
}

export async function removeListEntry(entryId: string): Promise<void> {
  await callNative("list_entry_remove", { entryId });
  notifyLibraryChanged();
}

function listImport(raw: unknown): ListImport {
  if (
    !isRecord(raw) ||
    typeof raw.name !== "string" ||
    (raw.sourceUrl !== null && typeof raw.sourceUrl !== "string") ||
    (raw.summary !== null && typeof raw.summary !== "string") ||
    (raw.imageUrl !== null && typeof raw.imageUrl !== "string") ||
    !Array.isArray(raw.entries)
  ) {
    throw invalid("List import");
  }
  return raw as unknown as ListImport;
}

/** Reads the list on a supported web page. Nothing is saved until the user confirms. */
export async function previewListImport(url: string): Promise<ListImport> {
  return listImport(await callNative("list_import_preview", { url }));
}

/** Read a playlist as one entry per album, or only its guessed singles as tracks. */
export type PlaylistMode = "albums" | "singles";

/** Reads a Spotify playlist CSV chosen by the user. Null if the dialog is cancelled. */
export async function previewPlaylistCsv(
  mode: PlaylistMode = "albums",
): Promise<ListImport | null> {
  const raw = await callNative("list_import_playlist_csv", { mode });
  return raw === null ? null : listImport(raw);
}

export interface ListenListResult {
  /** Albums newly put on the Listen List. */
  added: number;
  /** Albums that aren't in the library yet and need a reviewed MusicBrainz match. */
  needsMatch: number;
}

function listenListResult(raw: unknown): ListenListResult {
  if (!isRecord(raw) || typeof raw.added !== "number" || typeof raw.needsMatch !== "number") {
    throw invalid("Listen List update");
  }
  return { added: raw.added, needsMatch: raw.needsMatch };
}

/** Adds the entry's album if it is already in the library; otherwise reports needsMatch. */
export async function addEntryToListenList(entryId: string): Promise<ListenListResult> {
  const raw = await callNative("list_entry_add_to_listen_list", { entryId });
  notifyLibraryChanged();
  return listenListResult(raw);
}

/**
 * Puts every unlistened album that is already in the library on the Listen List. Albums
 * not in the library are counted in needsMatch, never created without review.
 */
export async function addUnlistenedToListenList(listId: string): Promise<ListenListResult> {
  const raw = await callNative("list_add_unlistened_to_listen_list", { listId });
  notifyLibraryChanged();
  return listenListResult(raw);
}

/** Remember which library album the user chose for an entry. */
export async function linkListEntry(entryId: string, albumId: string): Promise<void> {
  await callNative("list_entry_link", { entryId, albumId });
  notifyLibraryChanged();
}

/**
 * Stage the albums that aren't in the library (a list's, or one entry's) as an import to
 * review against MusicBrainz. The import page picks the staged import up.
 */
export async function reviewMissingOnMusicBrainz(listId: string, entryId?: string): Promise<void> {
  await callNative("list_review_missing", { listId, entryId: entryId ?? null });
}

/** The Lists page groups lists from NTS into their own section; everything else stays above. */
export function isNtsList(list: Pick<ListSummary, "sourceUrl">): boolean {
  try {
    const host = new URL(list.sourceUrl ?? "").hostname.toLowerCase();
    return host === "nts.live" || host.endsWith(".nts.live");
  } catch {
    return false;
  }
}

/**
 * The list's cover image address for display, downloading it first if artwork downloads
 * are allowed and it isn't cached yet. Null when there is none (or downloads are off).
 */
export async function fetchListCover(listId: string, signal?: AbortSignal): Promise<string | null> {
  const raw = await withCancel(
    (requestId) => callNative("list_cover_fetch", { requestId, listId }),
    signal,
  );
  if (raw === null) return null;
  if (!isRecord(raw) || typeof raw.ownerId !== "string" || typeof raw.version !== "string") {
    throw invalid("List cover");
  }
  return artworkUrl(raw as unknown as ArtworkRef);
}
