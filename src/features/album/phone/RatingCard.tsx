import { useState } from "react";
import { RatingDisplay } from "../../../components/Rating";
import { RatingSheet } from "../../../components/RatingSheet";
import { Dialog } from "../../../components/Dialog";
import { Icon } from "../../../components/Icon";
import { Button } from "../../../components/Button";
import type { RatingSummary } from "../../../services/ratings";
import { setAlbumRating } from "../../../services/ratings";
import { ratedText, ratingBadge, ratingText } from "./helpers";

/**
 * The overall rating, right under the header: the effective value, whether it's calculated or
 * set by you, how many tracks feed it, and one tap to change it. The long explanation is behind ⓘ.
 */
export function RatingCard({
  editionId,
  rating: r,
  onError,
  children,
}: {
  editionId: string;
  rating: RatingSummary;
  onError: (message: string | null) => void;
  /** The listening action sits in the same card. */
  children?: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [info, setInfo] = useState(false);
  return (
    <section className="ap-rating" aria-labelledby="ap-rating-title">
      <div className="ap-rating-top">
        <h2 id="ap-rating-title" className="ap-rating-title">
          Overall rating
        </h2>
        <span className="ap-badge" data-kind={r.explicit !== null ? "manual" : r.source}>
          {ratingBadge(r)}
        </span>
        <button
          type="button"
          className="ap-icon-button"
          aria-label="How the overall rating works"
          onClick={() => {
            setInfo(true);
          }}
        >
          <Icon name="info" size={18} />
        </button>
      </div>
      <div className="ap-rating-main" role="status">
        <strong className="ap-rating-number">{ratingText(r)}</strong>
        <RatingDisplay value={r.effective} />
        <button
          type="button"
          className="ap-icon-button ap-edit"
          aria-label="Edit overall rating"
          onClick={() => {
            setEditing(true);
          }}
        >
          <span aria-hidden="true">✎</span>
        </button>
      </div>
      <p className="setting-hint ap-rated">{ratedText(r)}</p>
      {children}

      <RatingSheet
        open={editing}
        title="Overall rating"
        value={r.explicit}
        note={
          r.explicit === null
            ? r.effective === null
              ? "Rate some tracks, or set a rating yourself."
              : `Using the rating calculated from your tracks (${String(r.effective / 2)}).`
            : "Your rating replaces the calculated one."
        }
        clearLabel="Use calculated rating"
        clearReason="You haven’t set your own rating, so the calculated one is in use."
        onChange={(v) => {
          onError(null);
          setAlbumRating(editionId, v).catch((err: unknown) => {
            onError(err instanceof Error ? err.message : String(err));
          });
        }}
        onClose={() => {
          setEditing(false);
        }}
      />
      <Dialog
        open={info}
        title="How the overall rating works"
        size="sheet"
        onClose={() => {
          setInfo(false);
        }}
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setInfo(false);
            }}
          >
            Got it
          </Button>
        }
      >
        <p>
          Unless you set your own, the overall rating is calculated from the tracks you’ve rated.
          Unrated tracks don’t count.
        </p>
        <p>
          Setting an overall rating replaces the calculated one. “Use calculated rating” brings it
          back. Track ratings are never changed by it.
        </p>
      </Dialog>
    </section>
  );
}
