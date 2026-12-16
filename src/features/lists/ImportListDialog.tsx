import { useId, useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import {
  addListEntries,
  createList,
  previewListImport,
  previewPlaylistCsv,
  type PlaylistMode,
  type ListImport,
} from "../../services/lists";
import "../match/match.css";
import "./lists.css";

const PREVIEW_ROWS = 6;

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function plural(n: number, word: string): string {
  return `${String(n)} ${word}${n === 1 ? "" : "s"}`;
}

/**
 * Read a list from a web page (`source` "page") or a Spotify playlist CSV ("playlist"),
 * show what was found, and only then save it. With `target`
 * the albums are added to that list (skipping ones it already has); without it a new
 * list is created. Mount a fresh instance (new `key`) each time it opens.
 */
export function ImportListDialog({
  open,
  onClose,
  target,
  source = "page",
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  source?: "page" | "playlist";
  target?: { id: string; name: string };
  onImported: (listId: string, summary: string) => void;
}) {
  const urlId = useId();
  const nameId = useId();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ListImport | null>(null);
  const [mode, setMode] = useState<PlaylistMode>("albums");
  const [name, setName] = useState("");

  async function readPage() {
    setBusy(true);
    setError(null);
    try {
      const found = await previewListImport(url);
      setPreview(found);
      setName(found.name);
    } catch (err) {
      setPreview(null);
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function readFile() {
    setBusy(true);
    setError(null);
    try {
      const found = await previewPlaylistCsv(mode);
      if (found) {
        setPreview(found);
        setName(found.name);
      }
    } catch (err) {
      setPreview(null);
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      if (target) {
        const rows = preview.entries.map((e) => ({
          artistName: e.artistName,
          title: e.title,
          year: e.year,
          kind: e.kind,
          albumTitle: e.albumTitle ?? null,
        }));
        const { added, duplicates } = await addListEntries(target.id, rows);
        onImported(
          target.id,
          duplicates > 0
            ? `Added ${plural(added, noun)}; ${String(duplicates)} already in this list.`
            : `Added ${plural(added, noun)}.`,
        );
      } else {
        const id = await createList(name, preview.sourceUrl, preview.entries, preview.imageUrl);
        onImported(id, `Imported ${plural(preview.entries.length, noun)}.`);
      }
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  const count = preview?.entries.length ?? 0;
  // A tracklist (NTS) is read as tracks; everything else as albums.
  const playlist = source === "playlist";
  const noun = !preview?.entries.every((e) => e.kind === "track")
    ? "album"
    : playlist && mode === "singles"
      ? "single"
      : "track";
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={
        target
          ? `Import albums into ${target.name}`
          : playlist
            ? "Import a Spotify playlist"
            : "Import a list from a web page"
      }
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {preview ? (
            <Button
              variant="primary"
              onClick={() => void save()}
              disabledReason={
                busy
                  ? "Saving…"
                  : !target && !name.trim()
                    ? "Enter a name for the list."
                    : undefined
              }
            >
              {target ? `Add ${plural(count, noun)}` : `Create list with ${plural(count, noun)}`}
            </Button>
          ) : playlist ? (
            <Button
              variant="primary"
              onClick={() => void readFile()}
              disabledReason={busy ? "Reading the file…" : undefined}
            >
              Choose CSV file
            </Button>
          ) : (
            <Button
              variant="primary"
              type="submit"
              form={`${urlId}-form`}
              disabledReason={
                busy ? "Reading the page…" : url.trim() ? undefined : "Paste a web address first."
              }
            >
              Read page
            </Button>
          )}
        </>
      }
    >
      {playlist ? (
        !preview && (
          <>
            <fieldset className="list-mode">
              <legend>Import as</legend>
              <label>
                <input
                  type="radio"
                  name={`${urlId}-mode`}
                  checked={mode === "albums"}
                  onChange={() => {
                    setMode("albums");
                  }}
                />
                <span>
                  Albums
                  <small>One entry per album the playlist’s tracks are from.</small>
                </span>
              </label>
              <label>
                <input
                  type="radio"
                  name={`${urlId}-mode`}
                  checked={mode === "singles"}
                  onChange={() => {
                    setMode("singles");
                  }}
                />
                <span>
                  Singles only
                  <small>
                    Keeps tracks whose album has the same name and is the only one from it in the
                    playlist, as tracks. Spotify’s export doesn’t say which releases are singles, so
                    this is a guess you can review.
                  </small>
                </span>
              </label>
            </fieldset>
            <p className="match-note">
              Export your playlist to a CSV first (for example with Exportify). MuDraft shows you
              the result and saves nothing until you confirm.
              {mode === "albums" &&
                " Albums you don’t have yet go through a reviewed MusicBrainz match; nothing is added automatically."}
            </p>
          </>
        )
      ) : (
        <form
          id={`${urlId}-form`}
          className="list-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim() && !busy) void readPage();
          }}
        >
          <div className="match-field">
            <label htmlFor={urlId}>Web address</label>
            <input
              id={urlId}
              type="url"
              inputMode="url"
              placeholder="https://pitchfork.com/story/… or an NTS episode"
              value={url}
              disabled={preview !== null}
              onChange={(e) => {
                setUrl(e.target.value);
              }}
            />
          </div>
          <p className="match-note">
            Works with Pitchfork ranked-list pages and NTS episode links
            (nts.live/shows/…/episodes/…). An NTS tracklist is kept as tracks, since NTS doesn’t say
            which album each came from. MuDraft reads the page once, shows you what it found, and
            saves nothing until you confirm.
          </p>
        </form>
      )}
      {error && (
        <p className="match-note match-note-error" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <div className="list-form">
          {!target && (
            <div className="match-field">
              <label htmlFor={nameId}>List name</label>
              <input
                id={nameId}
                value={name}
                maxLength={300}
                onChange={(e) => {
                  setName(e.target.value);
                }}
              />
            </div>
          )}
          <p role="status">
            {preview.sourceUrl
              ? `Found ${plural(count, noun)} on “${preview.name}”.`
              : `Found ${plural(count, noun)}.`}
          </p>
          {preview.summary && <p className="list-muted">{preview.summary}</p>}
          <ol className="import-preview" aria-label={`First ${noun}s found`}>
            {preview.entries.slice(0, PREVIEW_ROWS).map((e) => (
              <li key={e.position}>
                <span className="import-rank">{e.position}.</span> {e.artistName} — {e.title}
                {e.year !== null && <span className="list-muted"> ({e.year})</span>}
              </li>
            ))}
          </ol>
          {count > PREVIEW_ROWS && (
            <p className="list-muted">…and {String(count - PREVIEW_ROWS)} more.</p>
          )}
        </div>
      )}
    </Dialog>
  );
}
