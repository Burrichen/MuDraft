import { useContext, useEffect, useId, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { PreferencesContext } from "../../app/preferencesContext";
import { useBack } from "../../app/useBack";
import { useIsMobile } from "../../app/useIsMobile";
import { Artwork } from "../../components/Artwork";
import { Button } from "../../components/Button";
import { PageHeader } from "../../components/PageHeader";
import { ProgressBar } from "../../components/ProgressBar";
import { EmptyState, ErrorState, LoadingState } from "../../components/States";
import { useLibraryVersion } from "../../services/libraryEvents";
import { addManualAlbum, importRelease } from "../../services/metadata";
import {
  addEntryToListenList,
  addListEntries,
  addUnlistenedToListenList,
  deleteList,
  fetchListCover,
  getList,
  linkListEntry,
  markListEntry,
  removeListEntry,
  renameList,
  reviewMissingOnMusicBrainz,
  type EntryStatus,
  type ListDetail,
  type ListEntry,
} from "../../services/lists";
import { Icon } from "../../components/Icon";
import { ActionSheet, MenuButton, type SheetAction } from "../library/ActionSheet";
import { MatchDialog, type MatchChoice } from "../match/MatchDialog";
import { GROUP_LABELS, groupEntries, type GroupBy } from "./grouping";
import { ImportListDialog } from "./ImportListDialog";
import { AddAlbumDialog, DeleteListDialog, NameListDialog } from "./ListDialogs";
import "./lists.css";

type Load =
  | { kind: "loading" }
  | { kind: "error"; code: string; message: string }
  | { kind: "ready"; list: ListDetail };

type DialogKind = "add" | "import" | "playlist" | "rename" | "delete";

const STATUS_LABEL: Record<EntryStatus, string> = {
  listened: "Listened",
  listen_list: "On Listen List",
  in_library: "In library",
  missing: "Not in library",
  track: "Not listened",
};

function errorInfo(err: unknown) {
  const code = typeof err === "object" && err && "code" in err ? String(err.code) : "unknown";
  return { code, message: err instanceof Error ? err.message : String(err) };
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Entries that "Add unlistened to Listen List" would add (not listened, not already on it). */
function addable(entry: ListEntry): boolean {
  return entry.status === "missing" || entry.status === "in_library";
}

function Entry({
  entry,
  from,
  leading,
  onAdd,
  onMark,
  onRemove,
}: {
  entry: ListEntry;
  from: string;
  /** The list has tracks, so every row reserves a left column for the eye. */
  leading: boolean;
  onAdd: () => void;
  onMark: (listened: boolean) => void;
  onRemove: () => void;
}) {
  const label = `${entry.title} by ${entry.artistName}`;
  const isTrack = entry.kind === "track";
  return (
    <li className="list-entry" data-status={entry.status}>
      {leading && (
        <span className="list-entry-lead">
          {isTrack && (
            <button
              type="button"
              className="mini-button list-mark-button"
              aria-pressed={entry.marked}
              aria-label={`Listened to: ${entry.title}`}
              title={entry.marked ? "Listened to" : "Mark as listened to"}
              onClick={() => {
                onMark(!entry.marked);
              }}
            >
              <Icon name={entry.marked ? "eyeCheck" : "eye"} size={16} />
            </button>
          )}
        </span>
      )}
      <span className="list-entry-rank">{entry.position}</span>
      <span className="list-entry-main">
        {entry.albumId ? (
          <Link className="list-entry-title" to={`/albums/${entry.albumId}`} state={{ from }}>
            {entry.title}
          </Link>
        ) : (
          <span className="list-entry-title">{entry.title}</span>
        )}
        <span className="list-muted">
          {entry.artistName}
          {entry.year !== null && ` · ${String(entry.year)}`}
        </span>
      </span>
      <span className="list-entry-status" data-status={entry.status}>
        {STATUS_LABEL[entry.status]}
      </span>
      <span className="list-entry-actions">
        {addable(entry) && (
          <Button aria-label={`Add to Listen List: ${label}`} onClick={onAdd}>
            {entry.status === "missing" ? "Add to Listen List…" : "Add to Listen List"}
          </Button>
        )}
        <Button variant="ghost" aria-label={`Remove from list: ${label}`} onClick={onRemove}>
          Remove
        </Button>
      </span>
    </li>
  );
}

/** A phone row: rank, title, artist and year, status, and a ⋮ sheet for the actions. */
function EntryRow({
  entry,
  from,
  onAdd,
  onRemove,
}: {
  entry: ListEntry;
  from: string;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const actions: SheetAction[] = [
    ...(addable(entry)
      ? [
          {
            key: "add",
            label: entry.status === "missing" ? "Add to Listen List…" : "Add to Listen List",
            onSelect: onAdd,
          },
        ]
      : []),
    { key: "remove", label: "Remove from list", danger: true, onSelect: onRemove },
  ];
  return (
    <li className="list-entry list-entry-row" data-status={entry.status}>
      <span className="list-entry-rank">{entry.position}</span>
      <span className="list-entry-main">
        {entry.albumId ? (
          <Link className="list-entry-title" to={`/albums/${entry.albumId}`} state={{ from }}>
            {entry.title}
          </Link>
        ) : (
          <span className="list-entry-title">{entry.title}</span>
        )}
        <span className="list-muted">
          {entry.artistName}
          {entry.year !== null && ` · ${String(entry.year)}`}
        </span>
        <span className="list-entry-status" data-status={entry.status}>
          {STATUS_LABEL[entry.status]}
        </span>
      </span>
      <MenuButton
        label={`Actions for ${entry.title} by ${entry.artistName}`}
        expanded={menu}
        onOpen={() => {
          setMenu(true);
        }}
      />
      <ActionSheet
        open={menu}
        title={entry.title}
        subtitle={entry.artistName}
        {...(entry.albumId
          ? { link: { to: `/albums/${entry.albumId}`, label: "Open album", from } }
          : {})}
        actions={actions}
        onClose={() => {
          setMenu(false);
        }}
      />
    </li>
  );
}

/** One list: progress, every album with its listened state, and the Listen List actions. */
export function ListPage() {
  const { listId = "" } = useParams();
  const version = useLibraryVersion();
  const location = useLocation();
  const navigate = useNavigate();
  const back = useBack("/lists");
  const mobile = useIsMobile();
  const [menu, setMenu] = useState(false);
  const [groupBy, setGroupBy] = useState<GroupBy>("order");
  const groupId = useId();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [retry, setRetry] = useState(0);
  const [dialog, setDialog] = useState<{ kind: DialogKind | null; nonce: number }>({
    kind: null,
    nonce: 0,
  });
  const [status, setStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [matching, setMatching] = useState<ListEntry | null>(null);
  const [fetched, setFetched] = useState<{ listId: string; url: string } | null>(null);
  // Settings → Artwork → "Show artwork"; shown when rendered outside the app shell.
  const showArtwork = useContext(PreferencesContext)?.prefs.showArtwork ?? true;
  const hasCover = load.kind === "ready" && load.list.hasCover;
  const cover = hasCover && showArtwork && fetched?.listId === listId ? fetched.url : null;

  // The list's cover is downloaded once (with the user's artwork consent) and then cached.
  useEffect(() => {
    if (!hasCover || !showArtwork) return;
    const controller = new AbortController();
    fetchListCover(listId, controller.signal).then(
      (url) => {
        if (!controller.signal.aborted && url) setFetched({ listId, url });
      },
      () => {
        // Downloads off, offline, or nothing found: the list simply has no cover to show.
      },
    );
    return () => {
      controller.abort();
    };
  }, [listId, hasCover, showArtwork]);

  useEffect(() => {
    let cancelled = false;
    getList(listId).then(
      (list) => {
        if (!cancelled) setLoad({ kind: "ready", list });
      },
      (err: unknown) => {
        if (!cancelled) setLoad({ kind: "error", ...errorInfo(err) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [listId, version, retry]);

  const show = (kind: DialogKind) => {
    setDialog((d) => ({ kind, nonce: d.nonce + 1 }));
  };
  const close = () => {
    setDialog((d) => ({ ...d, kind: null }));
  };

  async function run(action: () => Promise<string | null>) {
    setStatus(null);
    setActionError(null);
    try {
      setStatus(await action());
    } catch (err) {
      setActionError(errorInfo(err).message);
    }
  }

  const plural = (n: number) => `${String(n)} album${n === 1 ? "" : "s"}`;
  const listenListMessage = ({ added, needsMatch }: { added: number; needsMatch: number }) => {
    const pending =
      needsMatch > 0
        ? ` ${plural(needsMatch)} aren’t in your library yet: find them on MusicBrainz to add them.`
        : "";
    if (added > 0) return `Added ${plural(added)} to your Listen List.${pending}`;
    return needsMatch > 0
      ? pending.trim()
      : "Nothing new to add: those albums are already listened to or on your Listen List.";
  };
  const findMissing = () =>
    run(async () => {
      await reviewMissingOnMusicBrainz(listId);
      void navigate("/listen-list/import", { state: { from: location.pathname } });
      return null;
    });
  const addChoice = async (entry: ListEntry, choice: MatchChoice) => {
    const created =
      choice.kind === "manual"
        ? await addManualAlbum(choice.album, true)
        : await importRelease({
            releaseGroupId: choice.releaseGroupId,
            releaseId: choice.releaseId,
            addToListenList: true,
            ...(choice.editionName ? { editionName: choice.editionName } : {}),
          });
    await linkListEntry(entry.id, created.albumId);
    setMatching(null);
    setStatus(`Added “${entry.title}” to your Listen List.`);
  };

  if (load.kind === "loading") return <LoadingState label="Loading list…" />;
  if (load.kind === "error") {
    return (
      <ErrorState
        title={load.code === "not_found" ? "That list doesn’t exist" : "Couldn’t load this list"}
        message={load.message}
        code={load.code}
        {...(load.code === "not_found"
          ? {}
          : {
              onRetry: () => {
                setRetry((n) => n + 1);
              },
            })}
      />
    );
  }

  const { list } = load;
  const EntryItem = mobile ? EntryRow : Entry;
  const { total, listened, onListenList, tracks } = list.progress;
  const albums = total - tracks;
  const counts = [
    albums > 0 || tracks === 0 ? `${String(albums)} album${albums === 1 ? "" : "s"}` : null,
    tracks > 0 ? `${String(tracks)} track${tracks === 1 ? "" : "s"}` : null,
  ]
    .filter((c) => c !== null)
    .join(" · ");
  const toAdd = list.entries.filter(addable).length;
  const missing = list.entries.filter((e) => e.status === "missing").length;

  const addUnlistened = () => {
    void run(async () => listenListMessage(await addUnlistenedToListenList(list.id)));
  };
  const addUnlistenedReason =
    toAdd === 0
      ? albums === 0
        ? "This list has no albums to add."
        : "Every album is already listened to or on your Listen List."
      : undefined;
  const menuActions: SheetAction[] = [
    {
      key: "add",
      label: "Add album",
      onSelect: () => {
        show("add");
      },
    },
    {
      key: "import",
      label: "Import from web page",
      onSelect: () => {
        show("import");
      },
    },
    {
      key: "playlist",
      label: "Import Spotify playlist",
      onSelect: () => {
        show("playlist");
      },
    },
    {
      key: "rename",
      label: "Rename",
      onSelect: () => {
        show("rename");
      },
    },
    {
      key: "delete",
      label: "Delete list",
      danger: true,
      onSelect: () => {
        show("delete");
      },
    },
  ];
  const percent = total > 0 ? Math.round((listened / total) * 100) : 0;

  return (
    <section>
      <PageHeader
        title={list.name}
        description={list.sourceUrl ? `${counts} · from ${host(list.sourceUrl)}` : counts}
        back={{ label: back.label, onBack: back.goBack }}
        actions={
          mobile ? (
            <>
              <Button
                variant="primary"
                disabledReason={addUnlistenedReason}
                onClick={addUnlistened}
              >
                Add unlistened to Listen List
              </Button>
              <MenuButton
                label="List actions"
                expanded={menu}
                onOpen={() => {
                  setMenu(true);
                }}
              />
            </>
          ) : (
            <>
              <Button
                variant="primary"
                disabledReason={
                  toAdd === 0
                    ? albums === 0
                      ? "This list has no albums to add."
                      : "Every album is already listened to or on your Listen List."
                    : undefined
                }
                onClick={() => {
                  void run(async () => listenListMessage(await addUnlistenedToListenList(list.id)));
                }}
              >
                Add unlistened to Listen List
              </Button>
              <Button
                onClick={() => {
                  show("add");
                }}
              >
                Add album
              </Button>
              <Button
                onClick={() => {
                  show("import");
                }}
              >
                Import from web page
              </Button>
              <Button
                onClick={() => {
                  show("playlist");
                }}
              >
                Import Spotify playlist
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  show("rename");
                }}
              >
                Rename
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  show("delete");
                }}
              >
                Delete list
              </Button>
            </>
          )
        }
      />
      <ActionSheet
        open={menu}
        title={list.name}
        actions={menuActions}
        onClose={() => {
          setMenu(false);
        }}
      />
      {cover && (
        <div className="list-cover">
          <Artwork src={cover} title={list.name} size="hero" />
        </div>
      )}
      {total > 0 && (
        <div className="panel list-progress">
          <ProgressBar label="Listened" value={listened} max={total} />
          {mobile ? (
            <p className="list-muted">
              {listened} of {total} listened · {percent}%
              {onListenList > 0 ? ` · ${String(onListenList)} on your Listen List` : ""}
            </p>
          ) : (
            <p className="list-muted">
              Albums in your Collection count as listened. Albums only on your Listen List
              {onListenList > 0 ? ` (${String(onListenList)} here)` : ""} don’t count yet.
              {tracks > 0 && " A track counts once you mark it listened to with the eye."}
            </p>
          )}
          {missing > 0 && (
            <div className="list-missing">
              <p className="list-muted">
                {plural(missing)} aren’t in your library yet. They’re added only after you pick the
                right MusicBrainz match, so nothing is duplicated.
              </p>
              <Button onClick={() => void findMissing()}>
                Find {plural(missing)} on MusicBrainz…
              </Button>
            </div>
          )}
        </div>
      )}
      {actionError && (
        <p className="match-note match-note-error list-note" role="alert">
          {actionError}
        </p>
      )}
      {status && (
        <p className="list-note" role="status">
          {status}
        </p>
      )}
      {list.entries.length === 0 ? (
        <EmptyState
          icon="lists"
          title="No albums in this list yet"
          description="Add an album by hand, or import a whole ranked list from a web page."
        />
      ) : (
        <>
          {list.entries.length > 1 && (
            <div className="list-group-bar">
              <label htmlFor={groupId}>Group by</label>
              <select
                id={groupId}
                className="import-select"
                value={groupBy}
                onChange={(e) => {
                  setGroupBy(e.target.value as GroupBy);
                }}
              >
                {(Object.keys(GROUP_LABELS) as GroupBy[]).map((g) => (
                  <option key={g} value={g}>
                    {GROUP_LABELS[g]}
                  </option>
                ))}
              </select>
            </div>
          )}
          {groupEntries(list.entries, groupBy).map((group) => (
            <section key={group.key} className="list-group" aria-label={group.label ?? undefined}>
              {group.label !== null && (
                <h2 className="list-group-title">
                  {group.label}
                  <span className="list-group-count">{group.entries.length}</span>
                </h2>
              )}
              <ol
                className="list-entries"
                aria-label={group.label ?? `Albums in ${list.name}`}
                data-leading={tracks > 0 || undefined}
              >
                {group.entries.map((entry) => (
                  <EntryItem
                    key={entry.id}
                    entry={entry}
                    from={location.pathname}
                    leading={tracks > 0}
                    onAdd={() => {
                      if (entry.status === "missing") {
                        setMatching(entry);
                        return;
                      }
                      void run(async () => listenListMessage(await addEntryToListenList(entry.id)));
                    }}
                    onMark={(listened) => {
                      void run(async () => {
                        await markListEntry(entry.id, listened);
                        return null;
                      });
                    }}
                    onRemove={() => {
                      void run(async () => {
                        await removeListEntry(entry.id);
                        return `Removed “${entry.title}” from this list.`;
                      });
                    }}
                  />
                ))}
              </ol>
            </section>
          ))}
        </>
      )}

      {matching && (
        <MatchDialog
          key={matching.id}
          open
          autoSearch
          title={`Find “${matching.title}”`}
          confirmLabel="Add to Listen List"
          initialQuery={{
            title: matching.title,
            artist: matching.artistName,
            ...(matching.year !== null ? { year: matching.year } : {}),
          }}
          onClose={() => {
            setMatching(null);
          }}
          onConfirm={(choice) => addChoice(matching, choice)}
        />
      )}
      <AddAlbumDialog
        key={`add-${String(dialog.nonce)}`}
        open={dialog.kind === "add"}
        onClose={close}
        onSubmit={async (album) => {
          const { added } = await addListEntries(list.id, [album]);
          close();
          setStatus(
            added === 0 ? "That album is already in this list." : `Added “${album.title}”.`,
          );
        }}
      />
      <ImportListDialog
        key={`import-${String(dialog.nonce)}`}
        open={dialog.kind === "import"}
        onClose={close}
        target={{ id: list.id, name: list.name }}
        onImported={(_id, summary) => {
          close();
          setStatus(summary);
        }}
      />
      <ImportListDialog
        key={`playlist-${String(dialog.nonce)}`}
        source="playlist"
        open={dialog.kind === "playlist"}
        onClose={close}
        target={{ id: list.id, name: list.name }}
        onImported={(_id, summary) => {
          close();
          setStatus(summary);
        }}
      />
      <NameListDialog
        key={`rename-${String(dialog.nonce)}`}
        open={dialog.kind === "rename"}
        onClose={close}
        title="Rename list"
        confirmLabel="Save name"
        initialName={list.name}
        onSubmit={async (name) => {
          await renameList(list.id, name);
          close();
        }}
      />
      <DeleteListDialog
        key={`delete-${String(dialog.nonce)}`}
        open={dialog.kind === "delete"}
        onClose={close}
        name={list.name}
        onConfirm={async () => {
          await deleteList(list.id);
          void navigate("/lists", { replace: true });
        }}
      />
    </section>
  );
}
