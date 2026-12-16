import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Artwork } from "../../../components/Artwork";
import { Button } from "../../../components/Button";
import { Dialog } from "../../../components/Dialog";
import { Icon } from "../../../components/Icon";
import { TagChip } from "../../../components/TagChip";
import { artworkUrl, type AlbumDetail } from "../../../services/album";
import { ActionSheet, MenuButton, type SheetAction } from "../../library/ActionSheet";
import { ListeningPanel } from "../../listening/ListeningPanel";
import { TrackHighlights } from "../TrackHighlights";
import { Collapsible } from "./Collapsible";
import { compactRuntime, listeningStatus } from "./helpers";
import { PhoneReview } from "./PhoneReview";
import { PhoneTracklist } from "./PhoneTracklist";
import { RatingCard } from "./RatingCard";
import { StickyRating } from "./StickyRating";

export interface PhoneAlbumProps {
  detail: AlbumDetail;
  backLabel: string;
  onBack: () => void;
  showArtwork: boolean;
  inCollection: boolean;
  genresEdited: boolean;
  onError: (message: string | null) => void;
  menuActions: readonly SheetAction[];
  editionActions: readonly SheetAction[];
  onRate: (trackId: string, halfStars: number | null) => void;
  onFavourite: (trackId: string, favourite: boolean) => void;
  onMark?: ((trackId: string, marked: boolean) => void) | undefined;
  onEditGenres: () => void;
  onResetGenres: () => void;
  onEditTags: () => void;
  onReviewSaved: () => void;
  reviewOpen: boolean;
  onReviewOpenChange: (open: boolean) => void;
}

export function PhoneAlbum(p: PhoneAlbumProps) {
  const { detail } = p;
  const edition = detail.editions.find((e) => e.id === detail.editionId);
  const art = detail.artwork;
  const artSrc = p.showArtwork ? artworkUrl(art.current) : null;
  const [menu, setMenu] = useState(false);
  const [editionMenu, setEditionMenu] = useState(false);
  const [enlarged, setEnlarged] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [historyEl, setHistoryEl] = useState<HTMLElement | null>(null);

  // The sticky summary appears once the main rating card has scrolled out of view.
  const ratingRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const el = ratingRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry) setPinned(!entry.isIntersecting);
    });
    io.observe(el);
    return () => {
      io.disconnect();
    };
  }, []);

  const toggle = (key: string) => (next: boolean) => {
    setOpen((o) => ({ ...o, [key]: next }));
  };
  const genres = detail.genres;
  const review = detail.review?.trim() ?? "";
  const listens = detail.listening.listens.length;
  const tracks = detail.discs.flatMap((d) => d.tracks);
  const ratedCount = tracks.filter((t) => t.rating !== null).length;

  return (
    <div className="ap">
      <StickyRating
        visible={pinned}
        title={detail.title}
        rating={detail.rating}
        backLabel={p.backLabel}
        onBack={p.onBack}
      />
      <header className="ap-header">
        <div className="ap-topbar">
          <button type="button" className="ap-back" aria-label={p.backLabel} onClick={p.onBack}>
            <Icon name="back" size={20} />
            <span>{p.backLabel.replace(/^Back to /, "")}</span>
          </button>
          <MenuButton
            label="Album actions"
            expanded={menu}
            onOpen={() => {
              setMenu(true);
            }}
          />
        </div>
        <div className="ap-id">
          {art.current ? (
            <button
              type="button"
              className="ap-art"
              aria-label="Enlarge artwork"
              onClick={() => {
                setEnlarged(true);
              }}
            >
              <Artwork src={artSrc} title={detail.title} size="row" />
            </button>
          ) : (
            <div className="ap-art">
              <Artwork src={null} title={detail.title} size="row" />
            </div>
          )}
          <div className="ap-id-text">
            <h1 className="page-title ap-title" tabIndex={-1}>
              {detail.title}
            </h1>
            <p className="ap-credits">
              {detail.credits.length === 0
                ? "Unknown artist"
                : detail.credits.map((c) => (
                    <span key={c.artistId}>
                      <Link to={`/artists/${c.artistId}`}>{c.creditedName ?? c.name}</Link>
                      {c.joinPhrase}
                    </span>
                  ))}
              {" · "}
              {detail.originalDate.year ?? "Year unknown"}
            </p>
            <p className="setting-hint">{compactRuntime(detail.runtime)}</p>
            {genres.length > 0 && (
              <p className="setting-hint ap-genres">{genres.slice(0, 3).join(" · ")}</p>
            )}
          </div>
        </div>
      </header>

      <div ref={ratingRef}>
        <RatingCard editionId={detail.editionId} rating={detail.rating} onError={p.onError}>
          <ListeningPanel
            detail={detail}
            phone={{ historyTarget: historyEl, status: listeningStatus(detail, p.inCollection) }}
          />
        </RatingCard>
      </div>

      <section className="ap-tracks" aria-labelledby="ap-tracks-title">
        <div className="ap-tracks-head">
          <h2 id="ap-tracks-title" className="ap-section-title">
            Tracklist
          </h2>
          {edition && (
            <button
              type="button"
              className="ap-edition"
              aria-haspopup="dialog"
              aria-expanded={editionMenu}
              onClick={() => {
                setEditionMenu(true);
              }}
            >
              <span className="clamp-1">{edition.name}</span>
              <span aria-hidden="true"> ▾</span>
            </button>
          )}
        </div>
        <PhoneTracklist
          detail={detail}
          onRate={p.onRate}
          onFavourite={p.onFavourite}
          onMark={p.onMark}
        />
      </section>

      <div className="ap-sections">
        <Collapsible
          title="Review and notes"
          hint={review ? review.slice(0, 80) : "Add your review"}
          open={p.reviewOpen}
          onToggle={p.onReviewOpenChange}
        >
          <PhoneReview detail={detail} onError={p.onError} onSaved={p.onReviewSaved} />
        </Collapsible>
        <Collapsible
          title="Tags and genres"
          hint={`${String(genres.length)} genre${genres.length === 1 ? "" : "s"} · ${String(detail.tags.length)} tag${detail.tags.length === 1 ? "" : "s"}`}
          open={open.tags ?? false}
          onToggle={toggle("tags")}
        >
          <div className="ap-tagrow">
            <span className="filter-group-label">Genres</span>
            <span>{genres.length > 0 ? genres.join(" · ") : "None yet"}</span>
            {p.genresEdited && <span className="setting-hint">Edited by you</span>}
            <Button variant="ghost" onClick={p.onEditGenres}>
              Edit genres
            </Button>
            {p.genresEdited && (
              <Button variant="ghost" onClick={p.onResetGenres}>
                Reset to default
              </Button>
            )}
          </div>
          <div className="ap-tagrow">
            <span className="filter-group-label">Tags</span>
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
            <Button variant="ghost" onClick={p.onEditTags}>
              Edit tags
            </Button>
          </div>
        </Collapsible>
        <Collapsible
          title="Listening history"
          hint={listens > 0 ? `${String(listens)} logged` : "No listens logged"}
          open={open.history ?? false}
          onToggle={toggle("history")}
        >
          <div ref={setHistoryEl} />
          {listens === 0 && <p className="setting-hint">No listens logged yet.</p>}
        </Collapsible>
        <Collapsible
          title="Editions"
          hint={`${String(detail.editions.length)} edition${detail.editions.length === 1 ? "" : "s"}`}
          open={open.editions ?? false}
          onToggle={toggle("editions")}
        >
          <ul className="ap-editions">
            {detail.editions.map((e) => (
              <li key={e.id} data-current={e.id === detail.editionId}>
                <span className="track-title">{e.name}</span>
                <span className="setting-hint">
                  {[
                    e.releaseDate.value ?? "Date unknown",
                    `${String(e.trackCount)} tracks`,
                    e.onListenList && "On your Listen List",
                    e.inCollection && "In your Collection",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
          <Button
            onClick={() => {
              setEditionMenu(true);
            }}
          >
            Manage editions
          </Button>
        </Collapsible>
        {p.inCollection && (
          <Collapsible
            title="Track ratings"
            hint={ratedCount > 0 ? `${String(ratedCount)} rated` : "Nothing rated yet"}
            open={open.stats ?? false}
            onToggle={toggle("stats")}
          >
            <TrackHighlights detail={detail} />
          </Collapsible>
        )}
      </div>

      <ActionSheet
        open={menu}
        title={detail.title}
        subtitle={detail.credits.map((c) => c.creditedName ?? c.name).join(", ")}
        actions={p.menuActions}
        onClose={() => {
          setMenu(false);
        }}
      />
      <ActionSheet
        open={editionMenu}
        title="Editions"
        actions={p.editionActions}
        onClose={() => {
          setEditionMenu(false);
        }}
      />
      <Dialog
        open={enlarged}
        title={detail.title}
        size="sheet"
        onClose={() => {
          setEnlarged(false);
        }}
      >
        <Artwork src={artSrc} title={detail.title} size="hero" />
      </Dialog>
    </div>
  );
}
