import { useState } from "react";
import { Icon } from "../../../components/Icon";
import { Star } from "../../../components/Rating";
import { formatRating } from "../../../components/ratingFormat";
import { fillOf } from "../../../components/ratingStars";
import { RatingSheet } from "../../../components/RatingSheet";
import { nextRating } from "./helpers";
import { formatDuration, type AlbumDetail, type TrackView } from "../../../services/album";

function Stars({
  track,
  onRate,
}: {
  track: TrackView;
  onRate: (trackId: string, value: number | null) => void;
}) {
  return (
    <div className="pt-stars" role="group" aria-label={`Rating for ${track.title}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className="pt-star"
          aria-label={`${String(n)} ${n === 1 ? "star" : "stars"}`}
          aria-pressed={track.rating === n * 2}
          onClick={() => {
            onRate(track.id, nextRating(track.rating, n));
          }}
        >
          <Star fill={fillOf(track.rating, n - 1)} />
        </button>
      ))}
    </div>
  );
}

/**
 * The phone tracklist: a plain list, one row per track. Stars rate in one tap; the number
 * next to them opens the rating sheet for half stars, zero and clearing. The heart (and, on
 * the Listen List, the eye) are separate 44px buttons so nothing is hit by accident.
 */
export function PhoneTracklist({
  detail,
  onRate,
  onFavourite,
  onMark,
}: {
  detail: AlbumDetail;
  onRate: (trackId: string, halfStars: number | null) => void;
  onFavourite: (trackId: string, favourite: boolean) => void;
  onMark?: ((trackId: string, marked: boolean) => void) | undefined;
}) {
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  if (detail.discs.length === 0) {
    return <p className="setting-hint">This edition has no tracklist yet.</p>;
  }
  const multi = detail.discs.length > 1;
  const sheetTrack = detail.discs.flatMap((d) => d.tracks).find((t) => t.id === sheetFor);
  return (
    <div className="pt-list">
      {detail.discs.map((disc) => (
        <section key={disc.number} aria-label={multi ? `Disc ${String(disc.number)}` : "Tracks"}>
          {multi && (
            <h3 className="pt-disc">
              Disc {disc.number} of {detail.discs.length}
            </h3>
          )}
          <ol className="pt-tracks">
            {disc.tracks.map((t) => (
              <li
                key={t.id}
                className="pt-row"
                data-marked={(onMark && t.marked) || undefined}
                aria-label={t.title}
              >
                <span className="pt-num">{t.position}</span>
                <span className="pt-title">
                  {t.title}
                  {t.credit && <span className="setting-hint"> · {t.credit}</span>}
                  {!onMark && t.listened && <span className="track-flag"> · Listened</span>}
                </span>
                <span className="pt-len">
                  {t.lengthMs === null ? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="visually-hidden">Length unknown</span>
                    </>
                  ) : (
                    formatDuration(t.lengthMs)
                  )}
                </span>
                <div className="pt-controls">
                  <Stars track={t} onRate={onRate} />
                  <button
                    type="button"
                    className="pt-value"
                    aria-label={`Rating for ${t.title}: ${formatRating(t.rating)}. Open rating options`}
                    data-unrated={t.rating === null || undefined}
                    onClick={() => {
                      setSheetFor(t.id);
                    }}
                  >
                    {t.rating === null ? "Rate" : String(t.rating / 2)}
                  </button>
                  <span className="pt-icons">
                    {onMark && (
                      <button
                        type="button"
                        className="pt-icon"
                        aria-pressed={t.marked}
                        aria-label={`Listened to: ${t.title}`}
                        onClick={() => {
                          onMark(t.id, !t.marked);
                        }}
                      >
                        <Icon name={t.marked ? "eyeCheck" : "eye"} size={20} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="pt-icon"
                      aria-pressed={t.favourite}
                      aria-label={`Like: ${t.title}`}
                      onClick={() => {
                        onFavourite(t.id, !t.favourite);
                      }}
                    >
                      <span aria-hidden="true">{t.favourite ? "♥" : "♡"}</span>
                    </button>
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <RatingSheet
        open={sheetTrack !== undefined}
        title={sheetTrack ? `Rate ${sheetTrack.title}` : "Rate"}
        value={sheetTrack?.rating ?? null}
        onChange={(v) => {
          if (sheetTrack) onRate(sheetTrack.id, v);
        }}
        onClose={() => {
          setSheetFor(null);
        }}
      />
    </div>
  );
}
