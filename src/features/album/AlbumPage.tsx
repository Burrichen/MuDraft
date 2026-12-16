import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { usePreferences } from "../../app/preferencesContext";
import { useBack } from "../../app/useBack";
import { useIsMobile } from "../../app/useIsMobile";
import { Artwork } from "../../components/Artwork";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { PageHeader } from "../../components/PageHeader";
import { useMakeNextUp } from "../next-up/useMakeNextUp";
import { Popover } from "../../components/Popover";
import { Toast } from "../../components/Toast";
import type { SheetAction } from "../library/ActionSheet";
import { ErrorState, LoadingState } from "../../components/States";
import { TagChip } from "../../components/TagChip";
import {
  albumDetail,
  artworkPreference,
  artworkUrl,
  deleteEdition,
  fetchArtwork,
  refreshAlbum,
  removeArtwork,
  renameEdition,
  replaceArtwork,
  restoreArtwork,
  type AlbumDetail,
  type EditionView,
} from "../../services/album";
import { removeFromCollection } from "../../services/library";
import { resetAlbumGenres } from "../../services/metadata";
import { useLibraryVersion } from "../../services/libraryEvents";
import { TagPicker } from "../tags/TagPicker";
import { EditAlbumDialog } from "./EditAlbumDialog";
import { EditGenresDialog } from "./EditGenresDialog";
import { AddEditionDialog, SwitchEditionDialog } from "./EditionDialogs";
import { markListenListTrack } from "../../services/listening";
import { setFavourite, setTrackRating } from "../../services/ratings";
import { ListeningPanel } from "../listening/ListeningPanel";
import { RatingPanel } from "./RatingPanel";
import { PhoneAlbum } from "./phone/PhoneAlbum";
import { dropConfirmed, withPending, type PendingTrack } from "./phone/helpers";
import { runtimeText } from "./runtime";
import { TrackHighlights } from "./TrackHighlights";
import { Tracklist } from "./Tracklist";
import "./album.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Load =
  | { kind: "loading" }
  | { kind: "error"; code: string; message: string }
  | { kind: "ready"; data: AlbumDetail };

function errorInfo(err: unknown) {
  const code = typeof err === "object" && err && "code" in err ? String(err.code) : "unknown";
  return { code, message: err instanceof Error ? err.message : String(err) };
}

function editionFacts(e: EditionView): string {
  return [e.releaseDate.value ?? "Date unknown", `${String(e.trackCount)} tracks`].join(" · ");
}

export function AlbumPage() {
  const { albumId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const editionParam = params.get("edition");
  const { label, goBack } = useBack("/listen-list");
  const { prefs } = usePreferences();
  const mobile = useIsMobile();
  const [reviewOpen, setReviewOpen] = useState(false);
  const makeNextUp = useMakeNextUp();
  const version = useLibraryVersion();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editingGenres, setEditingGenres] = useState(false);
  const [adding, setAdding] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<EditionView | null>(null);
  const [deleting, setDeleting] = useState<EditionView | null>(null);
  const [newName, setNewName] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [pending, setPending] = useState<Record<string, PendingTrack>>({});
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const tagButton = useRef<HTMLButtonElement | null>(null);
  const valid = UUID.test(albumId);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    albumDetail(albumId, editionParam).then(
      (data) => {
        if (cancelled) return;
        setLoad({ kind: "ready", data });
        setPending((p) => dropConfirmed(p, data));
      },
      (err: unknown) => {
        if (!cancelled) setLoad({ kind: "error", ...errorInfo(err) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [albumId, editionParam, version, retry, valid]);

  const loaded = load.kind === "ready" ? load.data : null;
  const detail = useMemo(
    () => (loaded && mobile ? withPending(loaded, pending) : loaded),
    [loaded, mobile, pending],
  );

  // Download artwork for the shown edition when missing — only with the user's consent.
  const needsArt =
    detail && !detail.artwork.current && !detail.artwork.removed ? detail.editionId : null;
  useEffect(() => {
    if (!needsArt) return;
    const controller = new AbortController();
    artworkPreference()
      .then((p) => (p.allowed ? fetchArtwork(needsArt, controller.signal) : null))
      .then((state) => {
        if (state?.current) setRetry((n) => n + 1);
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
    };
  }, [needsArt]);

  const run = async (task: () => Promise<string | null>) => {
    setActionError(null);
    setStatus(null);
    try {
      const done = await task();
      if (done) setStatus(done);
    } catch (err) {
      setActionError(errorInfo(err).message);
    }
  };

  if (!valid) {
    return (
      <section>
        <PageHeader title="Album" back={{ label, onBack: goBack }} />
        <ErrorState
          title="This link doesn’t point to an album"
          message={`“${albumId}” isn’t a valid album ID.`}
        />
      </section>
    );
  }
  if (!detail) {
    return (
      <section>
        <PageHeader title="Album" back={{ label, onBack: goBack }} />
        {load.kind === "loading" && <LoadingState label="Loading album…" />}
        {load.kind === "error" && (
          <ErrorState
            title={load.code === "not_found" ? "Album not found" : "Couldn’t load this album"}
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
        )}
      </section>
    );
  }

  const edition = detail.editions.find((e) => e.id === detail.editionId);
  const listEdition = detail.editions.find((e) => e.onListenList);
  const inCollection = detail.editions.some((e) => e.inCollection);
  const art = detail.artwork;
  const linked = detail.musicbrainzReleaseGroupId !== null;
  const genresEdited = detail.lockedFields.includes("genres");
  const showBadge =
    edition && (detail.editions.length > 1 || edition.name.toLowerCase() !== "standard");
  const editionYear = edition?.releaseDate.year;

  const doRefresh = () =>
    void run(async () => {
      setRefreshing(true);
      try {
        const out = await refreshAlbum(detail.albumId, detail.editionId);
        const kept =
          out.lockedFieldsKept.length > 0
            ? ` Your edits were kept (${out.lockedFieldsKept.join(", ")}).`
            : "";
        const retained =
          out.retainedTracks > 0
            ? ` ${String(out.retainedTracks)} rated or listened tracks no longer listed online were kept.`
            : "";
        return `Details refreshed.${kept}${retained}`;
      } finally {
        setRefreshing(false);
      }
    });
  const doResetGenres = () =>
    void run(async () => {
      const genres = await resetAlbumGenres(detail.albumId);
      if (genres.length > 0) return `Genres reset to ${genres.join(" · ")}.`;
      return linked
        ? "Genres reset. The online metadata has no genres MuDraft can use for this album."
        : "Genres cleared. This album isn’t linked to online metadata, so there are no defaults.";
    });
  // Phone only: show a tap at once, and drop the guess if the save fails or fresh data arrives.
  const settle = (trackId: string, key: keyof PendingTrack) => {
    setPending((p) => {
      const current: PendingTrack | undefined = p[trackId];
      if (!current || !(key in current)) return p;
      const rest: PendingTrack = { ...current };
      if (key === "rating") delete rest.rating;
      else delete rest.favourite;
      const others = Object.fromEntries(Object.entries(p).filter(([id]) => id !== trackId));
      return Object.keys(rest).length > 0 ? { ...others, [trackId]: rest } : others;
    });
  };
  const rateTrack = (trackId: string, v: number | null) => {
    setActionError(null);
    if (mobile) setPending((p) => ({ ...p, [trackId]: { ...p[trackId], rating: v } }));
    setTrackRating(trackId, v).catch((err: unknown) => {
      settle(trackId, "rating");
      setActionError(errorInfo(err).message);
    });
  };
  const likeTrack = (trackId: string, favourite: boolean) => {
    setActionError(null);
    if (mobile) setPending((p) => ({ ...p, [trackId]: { ...p[trackId], favourite } }));
    setFavourite(trackId, favourite).catch((err: unknown) => {
      settle(trackId, "favourite");
      setActionError(errorInfo(err).message);
    });
  };
  const markTrack = edition?.onListenList
    ? (trackId: string, marked: boolean) => {
        setActionError(null);
        markListenListTrack(trackId, marked).catch((err: unknown) => {
          setActionError(errorInfo(err).message);
        });
      }
    : undefined;

  // Phone: everything that used to be a row of buttons lives in two sheets.
  const menuActions: SheetAction[] = [
    ...(listEdition
      ? [
          {
            key: "next-up",
            label: "Add to Next Up",
            onSelect: () => {
              makeNextUp.start(listEdition.id, detail.title);
            },
          },
        ]
      : []),
    {
      key: "edit",
      label: "Edit details",
      onSelect: () => {
        setEditing(true);
      },
    },
    {
      key: "refresh",
      label: "Refresh details",
      disabledReason: !linked
        ? "This album isn’t linked to online metadata."
        : refreshing
          ? "Refreshing…"
          : undefined,
      onSelect: doRefresh,
    },
    {
      key: "review",
      label: "Edit review",
      onSelect: () => {
        setReviewOpen(true);
      },
    },
    {
      key: "genres",
      label: "Edit genres",
      onSelect: () => {
        setEditingGenres(true);
      },
    },
    {
      key: "tags",
      label: "Manage tags",
      onSelect: () => {
        setTagsOpen(true);
      },
    },
    {
      key: "replace-art",
      label: "Replace artwork…",
      onSelect: () =>
        void run(async () =>
          (await replaceArtwork(detail.editionId)) ? "Artwork replaced." : null,
        ),
    },
    ...(art.current
      ? [
          {
            key: "remove-art",
            label: "Remove artwork",
            onSelect: () =>
              void run(async () => {
                await removeArtwork(detail.editionId);
                return "Artwork removed. It won’t be downloaded again unless you restore it.";
              }),
          },
        ]
      : []),
    ...(art.removed || art.current?.source === "local"
      ? [
          {
            key: "restore-art",
            label: "Restore default artwork",
            onSelect: () =>
              void run(async () => {
                await restoreArtwork(detail.editionId);
                return "Artwork restored.";
              }),
          },
        ]
      : []),
    ...(inCollection
      ? [
          {
            key: "remove",
            label: "Remove from Collection",
            danger: true,
            onSelect: () => {
              setConfirmingRemove(true);
            },
          },
        ]
      : []),
  ];
  const editionActions: SheetAction[] = [
    ...detail.editions.map((e) => ({
      key: `show-${e.id}`,
      label: e.id === detail.editionId ? `${e.name} (showing)` : `Show ${e.name}`,
      onSelect: () => {
        if (e.id !== detail.editionId) setParams({ edition: e.id }, { replace: true });
      },
    })),
    ...(edition
      ? [
          {
            key: "rename",
            label: `Rename “${edition.name}”`,
            onSelect: () => {
              setRenaming(edition);
              setNewName(edition.name);
            },
          },
          ...(listEdition && !edition.onListenList
            ? [
                {
                  key: "use",
                  label: `Use “${edition.name}” on Listen List…`,
                  onSelect: () => {
                    setSwitching(edition.id);
                  },
                },
              ]
            : []),
          ...(detail.editions.length > 1
            ? [
                {
                  key: "delete",
                  label: `Delete “${edition.name}”`,
                  danger: true,
                  onSelect: () => {
                    setDeleting(edition);
                  },
                },
              ]
            : []),
        ]
      : []),
    {
      key: "add",
      label: "Add another edition…",
      disabledReason: linked
        ? undefined
        : "Editions come from online metadata; this album isn’t linked.",
      onSelect: () => {
        setAdding(true);
      },
    },
  ];

  return (
    <section className="album-page">
      {mobile ? (
        <>
          {makeNextUp.element}
          {actionError && (
            <p className="match-note match-note-error library-note" role="alert">
              {actionError}
            </p>
          )}
          <PhoneAlbum
            detail={detail}
            backLabel={label}
            onBack={goBack}
            showArtwork={prefs.showArtwork}
            inCollection={inCollection}
            genresEdited={genresEdited}
            onError={setActionError}
            menuActions={menuActions}
            editionActions={editionActions}
            onRate={rateTrack}
            onFavourite={likeTrack}
            onMark={markTrack}
            onEditGenres={() => {
              setEditingGenres(true);
            }}
            onResetGenres={doResetGenres}
            onEditTags={() => {
              setTagsOpen(true);
            }}
            onReviewSaved={() => {
              setStatus("Notes saved.");
            }}
            reviewOpen={reviewOpen}
            onReviewOpenChange={setReviewOpen}
          />
          <Toast
            message={status}
            onDone={() => {
              setStatus(null);
            }}
          />
        </>
      ) : (
        <>
          <PageHeader
            title={detail.title}
            back={{ label, onBack: goBack }}
            actions={
              <>
                {listEdition && (
                  <Button
                    onClick={() => {
                      makeNextUp.start(listEdition.id, detail.title);
                    }}
                  >
                    Add to Next Up
                  </Button>
                )}
                <Button
                  onClick={() => {
                    setEditing(true);
                  }}
                >
                  Edit details
                </Button>
                {inCollection && (
                  <Button
                    onClick={() => {
                      setConfirmingRemove(true);
                    }}
                  >
                    Remove from Collection
                  </Button>
                )}
                <Button
                  disabledReason={
                    !linked
                      ? "This album isn’t linked to online metadata."
                      : refreshing
                        ? "Refreshing…"
                        : undefined
                  }
                  onClick={doRefresh}
                >
                  Refresh Details
                </Button>
              </>
            }
          />
          {makeNextUp.element}
          {status && (
            <p className="banner banner-ok" role="status">
              {status}
            </p>
          )}
          {actionError && (
            <p className="match-note match-note-error library-note" role="alert">
              {actionError}
            </p>
          )}

          <div className="album-hero">
            <figure className="album-art">
              <Artwork
                src={prefs.showArtwork ? artworkUrl(art.current) : null}
                title={detail.title}
                size="hero"
              />
              <figcaption className="setting-hint">
                {art.removed
                  ? "Artwork removed for this edition."
                  : !art.current
                    ? "No artwork."
                    : art.current.source === "local"
                      ? "Your image."
                      : art.current.canonicalFallback
                        ? "Album artwork from Cover Art Archive (not specific to this edition)."
                        : "Edition artwork from Cover Art Archive."}
              </figcaption>
              <div className="page-actions">
                <Button
                  variant="ghost"
                  className="button-small"
                  onClick={() =>
                    void run(async () =>
                      (await replaceArtwork(detail.editionId)) ? "Artwork replaced." : null,
                    )
                  }
                >
                  Replace…
                </Button>
                {art.current && (
                  <Button
                    variant="ghost"
                    className="button-small"
                    onClick={() =>
                      void run(async () => {
                        await removeArtwork(detail.editionId);
                        return "Artwork removed. It won’t be downloaded again unless you restore it.";
                      })
                    }
                  >
                    Remove
                  </Button>
                )}
                {(art.removed || art.current?.source === "local") && (
                  <Button
                    variant="ghost"
                    className="button-small"
                    onClick={() =>
                      void run(async () => {
                        await restoreArtwork(detail.editionId);
                        return "Artwork restored.";
                      })
                    }
                  >
                    Restore default
                  </Button>
                )}
              </div>
            </figure>

            <div className="album-facts">
              <p className="album-credits">
                {detail.credits.length === 0
                  ? "Unknown artist"
                  : detail.credits.map((c) => (
                      <span key={c.artistId}>
                        <Link to={`/artists/${c.artistId}`}>{c.creditedName ?? c.name}</Link>
                        {c.joinPhrase}
                      </span>
                    ))}
              </p>
              <p className="album-badges">
                <span className="edition-badge">{detail.originalDate.year ?? "Year unknown"}</span>
                {showBadge && (
                  <span className="edition-badge">
                    {edition.name}
                    {editionYear && editionYear !== detail.originalDate.year
                      ? ` · ${String(editionYear)}`
                      : ""}
                  </span>
                )}
              </p>
              <div className="album-tag-row">
                <span className="filter-group-label">Genres </span>
                <span>{detail.genres.length > 0 ? detail.genres.join(" · ") : "None yet"}</span>
                {genresEdited && <span className="setting-hint">Edited by you</span>}
                <Button
                  variant="ghost"
                  className="button-small"
                  aria-label={`Edit genres for ${detail.title}`}
                  onClick={() => {
                    setEditingGenres(true);
                  }}
                >
                  Edit
                </Button>
                {genresEdited && (
                  <Button variant="ghost" className="button-small" onClick={doResetGenres}>
                    Reset to default
                  </Button>
                )}
              </div>
              <div className="album-tag-row">
                <span className="filter-group-label">Tags </span>
                {detail.tags.length > 0 ? (
                  <ul className="tag-list" aria-label={`Tags on ${detail.title}`}>
                    {detail.tags.map((t) => (
                      <li key={t.id}>
                        <TagChip name={t.name} color={t.color} builtin={t.builtin} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="setting-hint">None</span>
                )}
                <button
                  ref={tagButton}
                  type="button"
                  className="mini-button"
                  aria-label={`Edit tags for ${detail.title}`}
                  aria-haspopup="dialog"
                  aria-expanded={tagsOpen}
                  onClick={() => {
                    setTagsOpen(true);
                  }}
                >
                  +
                </button>
              </div>
              <p className="setting-hint">{runtimeText(detail.runtime)}</p>
            </div>
          </div>

          <ListeningPanel detail={detail} />

          <RatingPanel detail={detail} onError={setActionError} />

          <section className="panel section album-section" aria-labelledby="album-editions">
            <div className="toolbar">
              <h2 id="album-editions" className="section-title">
                Editions
              </h2>
              <Button
                disabledReason={
                  linked
                    ? undefined
                    : "Editions come from online metadata; this album isn’t linked."
                }
                onClick={() => {
                  setAdding(true);
                }}
              >
                Add another edition…
              </Button>
            </div>
            <ul className="edition-list">
              {detail.editions.map((e) => (
                <li key={e.id} className="edition-row" data-current={e.id === detail.editionId}>
                  <div className="edition-text">
                    <span className="track-title">{e.name}</span>
                    <span className="setting-hint">{editionFacts(e)}</span>
                    <span className="setting-hint">
                      {[
                        e.onListenList && "On your Listen List",
                        e.inCollection && "In your Collection",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                  <div className="page-actions">
                    {e.id === detail.editionId ? (
                      <span className="edition-badge" aria-current="true">
                        Showing
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        className="button-small"
                        onClick={() => {
                          setParams({ edition: e.id }, { replace: true });
                        }}
                      >
                        Show tracks
                      </Button>
                    )}
                    {listEdition && !e.onListenList && (
                      <Button
                        variant="ghost"
                        className="button-small"
                        onClick={() => {
                          setSwitching(e.id);
                        }}
                      >
                        Use on Listen List…
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      className="button-small"
                      aria-label={`Rename edition ${e.name}`}
                      onClick={() => {
                        setRenaming(e);
                        setNewName(e.name);
                      }}
                    >
                      Rename
                    </Button>
                    {detail.editions.length > 1 && (
                      <Button
                        variant="ghost"
                        className="button-small"
                        aria-label={`Delete edition ${e.name}`}
                        onClick={() => {
                          setDeleting(e);
                        }}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel section album-section" aria-labelledby="album-tracks">
            <h2 id="album-tracks" className="section-title">
              Tracklist{edition ? ` · ${edition.name}` : ""}
            </h2>
            <Tracklist
              detail={detail}
              onRate={(trackId, v) => {
                setActionError(null);
                setTrackRating(trackId, v).catch((err: unknown) => {
                  setActionError(errorInfo(err).message);
                });
              }}
              onFavourite={(trackId, favourite) => {
                setActionError(null);
                setFavourite(trackId, favourite).catch((err: unknown) => {
                  setActionError(errorInfo(err).message);
                });
              }}
              onMark={
                edition?.onListenList
                  ? (trackId, marked) => {
                      setActionError(null);
                      markListenListTrack(trackId, marked).catch((err: unknown) => {
                        setActionError(errorInfo(err).message);
                      });
                    }
                  : undefined
              }
            />
          </section>

          {inCollection && <TrackHighlights detail={detail} />}
        </>
      )}

      {mobile && (
        <Dialog
          open={tagsOpen}
          title={`Tags for ${detail.title}`}
          size="sheet"
          onClose={() => {
            setTagsOpen(false);
          }}
        >
          {tagsOpen && (
            <TagPicker
              albumIds={[detail.albumId]}
              assigned={new Map(detail.tags.map((t) => [t.id, 1]))}
              onDone={() => {
                setTagsOpen(false);
              }}
            />
          )}
        </Dialog>
      )}
      <Popover
        open={tagsOpen && !mobile}
        label={`Tags for ${detail.title}`}
        anchorRef={tagButton}
        onClose={() => {
          setTagsOpen(false);
        }}
      >
        {tagsOpen && (
          <TagPicker
            albumIds={[detail.albumId]}
            assigned={new Map(detail.tags.map((t) => [t.id, 1]))}
            onDone={() => {
              setTagsOpen(false);
              tagButton.current?.focus();
            }}
          />
        )}
      </Popover>

      {editing && (
        <EditAlbumDialog
          detail={detail}
          onClose={() => {
            setEditing(false);
          }}
        />
      )}
      {editingGenres && (
        <EditGenresDialog
          detail={detail}
          onClose={() => {
            setEditingGenres(false);
          }}
        />
      )}
      {adding && (
        <AddEditionDialog
          albumId={detail.albumId}
          albumTitle={detail.title}
          onClose={() => {
            setAdding(false);
          }}
          onAdded={(editionId, name) => {
            setAdding(false);
            setStatus(
              `Added the “${name}” edition. Its tracks are kept separately from your other editions.`,
            );
            setParams({ edition: editionId }, { replace: true });
          }}
        />
      )}
      {switching && (
        <SwitchEditionDialog
          albumId={detail.albumId}
          toEditionId={switching}
          onClose={() => {
            setSwitching(null);
          }}
          onSwitched={(copied) => {
            setSwitching(null);
            setStatus(
              `Your Listen List now uses this edition.${copied > 0 ? ` Copied ${String(copied)} ratings to matching recordings.` : ""}`,
            );
          }}
        />
      )}
      <Dialog
        open={renaming !== null}
        title="Rename edition"
        onClose={() => {
          setRenaming(null);
        }}
        actions={
          <>
            <Button
              onClick={() => {
                setRenaming(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabledReason={newName.trim() ? undefined : "Enter a name."}
              onClick={() =>
                void run(async () => {
                  if (!renaming) return null;
                  await renameEdition(renaming.id, newName);
                  setRenaming(null);
                  return "Edition renamed.";
                })
              }
            >
              Save
            </Button>
          </>
        }
      >
        <div className="match-field">
          <label htmlFor="edition-rename">Edition name</label>
          <input
            id="edition-rename"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
            }}
          />
        </div>
      </Dialog>

      <Dialog
        open={deleting !== null}
        title="Delete this edition?"
        onClose={() => {
          setDeleting(null);
        }}
        actions={
          <>
            <Button
              onClick={() => {
                setDeleting(null);
              }}
            >
              Keep
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                void run(async () => {
                  const target = deleting;
                  setDeleting(null);
                  if (!target) return null;
                  await deleteEdition(detail.albumId, target.id);
                  if (target.id === detail.editionId) setParams({}, { replace: true });
                  return `Deleted the “${target.name}” edition.`;
                })
              }
            >
              Delete edition
            </Button>
          </>
        }
      >
        <p>
          The “{deleting?.name}” edition and its tracklist will be deleted from “{detail.title}”.
        </p>
        <p className="setting-hint">
          {[
            deleting?.onListenList && "Your Listen List will use another edition instead.",
            deleting?.inCollection && "This edition will leave your Collection.",
            "An edition with listens, ratings, liked tracks, or a review can’t be deleted.",
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      </Dialog>

      <Dialog
        open={confirmingRemove}
        title="Remove from Collection?"
        onClose={() => {
          setConfirmingRemove(false);
        }}
        actions={
          <>
            <Button
              onClick={() => {
                setConfirmingRemove(false);
              }}
            >
              Keep
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                void run(async () => {
                  setConfirmingRemove(false);
                  await removeFromCollection([detail.albumId]);
                  return "Removed from your Collection. Reviews, listens and tags are kept.";
                })
              }
            >
              Remove
            </Button>
          </>
        }
      >
        “{detail.title}” will leave your Collection. The album stays in your library with its tags,
        ratings, reviews, and listening history.
      </Dialog>
    </section>
  );
}
