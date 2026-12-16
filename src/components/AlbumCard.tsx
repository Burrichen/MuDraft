import { useContext, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { PreferencesContext } from "../app/preferencesContext";
import { Artwork } from "./Artwork";
import { RatingDisplay } from "./Rating";
import { TagChip } from "./TagChip";

/** Presentation shape for an album tile; services map domain data into it. */
export interface AlbumSummary {
  albumId: string;
  title: string;
  artists: readonly { id: string; name: string }[];
  year: number | null;
  editionName?: string | null;
  artworkUrl?: string | null;
  /** Half-stars 0–10; null or absent means unrated. */
  rating?: number | null;
  /** Where the rating comes from, e.g. "Calculated from 3/12 rated tracks". */
  ratingNote?: string | null;
  /** Distinguishes two editions of one album shown side by side. */
  editionId?: string;
  /** Shown as a badge (e.g. "Deluxe"); omit for a lone standard edition. */
  editionBadge?: string | null;
  genres?: readonly string[];
  tags?: readonly { id: string; name: string; color: string; builtin: boolean }[];
  /** ISO timestamp; shown as "Added …". */
  addedAt?: string | null;
  /** e.g. "Last listened 30 Sep 2026 · 3 listens". */
  listeningNote?: string | null;
}

/** Optional per-card controls supplied by the page. */
export interface CardExtras {
  /** Rendered right after the genres (the tag "+" button). */
  genreAction?: ReactNode;
  selection?: { checked: boolean; onChange: (checked: boolean) => void };
  actions?: ReactNode;
  /** Phone browsing: the ⋮ button that opens the album's action sheet. */
  menu?: ReactNode;
  /** Phone browsing: tapping the rating opens the rating sheet. */
  onRate?: () => void;
}

const addedFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** "compact" is the phone list row; "grid" and "list" are unchanged. */
export type AlbumLayout = "grid" | "list" | "compact";

function ArtistLine({ artists }: { artists: AlbumSummary["artists"] }) {
  if (artists.length === 0) return <span className="album-artists">Unknown artist</span>;
  const full = artists.map((a) => a.name).join(", ");
  return (
    <span className="album-artists clamp-1" title={full}>
      {artists.map((a, i) => (
        <span key={a.id}>
          {i > 0 && ", "}
          <Link className="album-artist-link" to={`/artists/${a.id}`}>
            {a.name}
          </Link>
        </span>
      ))}
    </span>
  );
}

/**
 * Grid tile or list row. The title link covers the whole card for pointer users while
 * artist links stay separately reachable. Long names clamp visually; the full text stays
 * in the DOM (and in `title`) so nothing is lost to assistive tech.
 */
/** The rating as text for a dense row: "★ 3.5", "★ 0", or "☆ Rate" when unrated. */
function RatingChip({
  rating,
  title,
  onRate,
}: {
  rating: number | null | undefined;
  title: string;
  onRate: (() => void) | undefined;
}) {
  const text = rating === null || rating === undefined ? "☆ Rate" : `★ ${String(rating / 2)}`;
  const spoken =
    rating === null || rating === undefined ? "Unrated" : `${String(rating / 2)} stars`;
  if (!onRate) {
    return (
      <span className="rating-chip" data-unrated={rating == null || undefined}>
        <span aria-hidden="true">{text}</span>
        <span className="visually-hidden">{spoken}</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      className="rating-chip"
      data-unrated={rating == null || undefined}
      aria-label={`Rating for ${title}: ${spoken}. Change`}
      onClick={onRate}
    >
      {text}
    </button>
  );
}

export function AlbumCard({
  album,
  layout,
  dense = false,
  extras = {},
}: {
  album: AlbumSummary;
  layout: AlbumLayout;
  /** Phone browsing: only title, artist, year, rating and status; the rest is on the album page. */
  dense?: boolean;
  extras?: CardExtras;
}) {
  const location = useLocation();
  // Settings → Artwork → "Show artwork"; shown when rendered outside the app shell.
  const showArtwork = useContext(PreferencesContext)?.prefs.showArtwork ?? true;
  const year = album.year !== null ? String(album.year) : "Year unknown";
  const meta = [year, album.editionBadge === undefined ? album.editionName : null]
    .filter(Boolean)
    .join(" · ");
  const showGenres = album.genres !== undefined && !dense;
  if (layout === "compact") {
    const status = [
      ...(album.tags ?? []).slice(0, 2).map((t) => t.name),
      ...((album.tags?.length ?? 0) > 2 ? [`+${String((album.tags?.length ?? 0) - 2)}`] : []),
      ...(album.editionBadge ? [album.editionBadge] : []),
    ];
    return (
      <article
        className="album-card"
        data-layout="compact"
        data-selected={extras.selection?.checked}
      >
        {extras.selection && (
          <label className="album-select">
            <input
              type="checkbox"
              checked={extras.selection.checked}
              onChange={(e) => {
                extras.selection?.onChange(e.target.checked);
              }}
            />
            <span className="visually-hidden">Select {album.title}</span>
          </label>
        )}
        <Artwork src={showArtwork ? album.artworkUrl : null} title={album.title} size="row" />
        <div className="album-text">
          <h3 className="album-title clamp-1" title={album.title}>
            <Link
              className="album-link"
              to={`/albums/${album.albumId}`}
              state={{ from: location.pathname }}
            >
              {album.title}
            </Link>
          </h3>
          <span className="album-meta-line">
            <ArtistLine artists={album.artists} />
            {album.year !== null && <span className="album-year"> · {album.year}</span>}
          </span>
          {(album.rating !== undefined || status.length > 0) && (
            <span className="album-status-line">
              {album.rating !== undefined && (
                <RatingChip rating={album.rating} title={album.title} onRate={extras.onRate} />
              )}
              {status.length > 0 && <span className="album-status">{status.join(" · ")}</span>}
            </span>
          )}
        </div>
        {extras.menu}
      </article>
    );
  }
  return (
    <article
      className="album-card"
      data-layout={layout}
      data-dense={dense || undefined}
      data-selected={extras.selection?.checked}
    >
      {extras.selection && (
        <label className="album-select">
          <input
            type="checkbox"
            checked={extras.selection.checked}
            onChange={(e) => {
              extras.selection?.onChange(e.target.checked);
            }}
          />
          <span className="visually-hidden">Select {album.title}</span>
        </label>
      )}
      <Artwork
        src={showArtwork ? album.artworkUrl : null}
        title={album.title}
        size={layout === "grid" ? "card" : "row"}
      />
      <div className="album-text">
        <h3 className="album-title clamp-2" title={album.title}>
          <Link
            className="album-link"
            to={`/albums/${album.albumId}`}
            state={{ from: location.pathname }}
          >
            {album.title}
          </Link>
        </h3>
        <ArtistLine artists={album.artists} />
        <span className="album-meta">
          {meta}
          {album.editionBadge && <span className="edition-badge">{album.editionBadge}</span>}
        </span>
        {showGenres && (
          <span className="album-genres">
            <span className="album-genre-names">
              <span className="visually-hidden">Genres: </span>
              {album.genres && album.genres.length > 0 ? album.genres.join(" · ") : "No genres"}
            </span>
            {extras.genreAction}
          </span>
        )}
        {!dense && album.tags && album.tags.length > 0 && (
          <ul className="tag-list album-tags" aria-label={`Tags on ${album.title}`}>
            {album.tags.map((t) => (
              <li key={t.id}>
                <TagChip name={t.name} color={t.color} builtin={t.builtin} />
              </li>
            ))}
          </ul>
        )}
        {!dense && album.listeningNote && <span className="album-meta">{album.listeningNote}</span>}
        {!dense && album.addedAt && (
          <span className="album-meta">Added {addedFormat.format(new Date(album.addedAt))}</span>
        )}
      </div>
      {album.rating !== undefined && !dense && (
        <div className="album-rating">
          <RatingDisplay value={album.rating} />
          {album.ratingNote && <span className="album-meta">{album.ratingNote}</span>}
        </div>
      )}
      {dense && (album.rating !== undefined || extras.menu) && (
        <div className="album-dense-foot">
          {album.rating !== undefined && (
            <RatingChip rating={album.rating} title={album.title} onRate={extras.onRate} />
          )}
          {extras.menu}
        </div>
      )}
      {extras.actions && <div className="album-actions">{extras.actions}</div>}
    </article>
  );
}

export function AlbumCollection({
  albums,
  layout,
  dense = false,
  label,
  empty,
  cardExtras,
}: {
  albums: readonly AlbumSummary[];
  layout: AlbumLayout;
  dense?: boolean;
  label: string;
  empty: ReactNode;
  cardExtras?: (album: AlbumSummary) => CardExtras;
}) {
  if (albums.length === 0) return <>{empty}</>;
  return (
    <ul
      className="album-collection"
      data-layout={layout}
      data-dense={dense || undefined}
      aria-label={label}
    >
      {albums.map((album) => (
        <li key={`${album.albumId}:${album.editionId ?? ""}`}>
          <AlbumCard
            album={album}
            layout={layout}
            dense={dense}
            {...(cardExtras ? { extras: cardExtras(album) } : {})}
          />
        </li>
      ))}
    </ul>
  );
}
