import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Star } from "./Rating";
import { fillOf } from "./ratingStars";
import { formatRating, type HalfStars } from "./ratingFormat";

/**
 * Touch rating: five large stars set a whole rating, and the ± ½ buttons move by half a star,
 * so a half star never depends on tapping half of a small target. Only taps change anything,
 * so scrolling the sheet cannot rate by accident. Zero and Clear are separate buttons because
 * a zero-star rating is different from no rating.
 */
export function RatingSheet({
  open,
  title,
  value,
  note,
  clearLabel = "Clear rating",
  clearReason,
  onChange,
  onClose,
}: {
  open: boolean;
  title: string;
  value: HalfStars;
  /** Extra context under the value, e.g. what an unrated album falls back to. */
  note?: string | undefined;
  clearLabel?: string;
  /** Overrides the default reason shown when there is nothing to clear. */
  clearReason?: string;
  onChange: (value: HalfStars) => void;
  onClose: () => void;
}) {
  const set = (next: HalfStars) => {
    if (next === null) {
      if (value !== null) onChange(null);
      return;
    }
    const clamped = Math.min(10, Math.max(0, next));
    if (clamped !== value) onChange(clamped);
  };
  return (
    <Dialog
      open={open}
      title={title}
      size="sheet"
      onClose={onClose}
      actions={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="rating-sheet">
        <p className="rating-sheet-value" role="status">
          {formatRating(value)}
        </p>
        {note && <p className="rating-sheet-note">{note}</p>}
        <div className="rating-sheet-stars" role="group" aria-label="Whole stars">
          {[1, 2, 3, 4, 5].map((n) => {
            const fill = fillOf(value, n - 1);
            return (
              <button
                key={n}
                type="button"
                className="rating-sheet-star"
                data-fill={fill}
                aria-label={`${String(n)} ${n === 1 ? "star" : "stars"}`}
                aria-pressed={value === n * 2}
                onClick={() => {
                  set(n * 2);
                }}
              >
                <Star fill={fill} />
              </button>
            );
          })}
        </div>
        <div className="rating-sheet-steps">
          <Button
            aria-label="Half a star less"
            disabledReason={
              value === null || value <= 0 ? "Already at the lowest rating." : undefined
            }
            onClick={() => {
              set((value ?? 0) - 1);
            }}
          >
            − ½
          </Button>
          <Button
            aria-label="Half a star more"
            disabledReason={value !== null && value >= 10 ? "Already at five stars." : undefined}
            onClick={() => {
              set(value === null ? 1 : value + 1);
            }}
          >
            + ½
          </Button>
        </div>
        <div className="rating-sheet-extra">
          <Button
            aria-pressed={value === 0}
            onClick={() => {
              set(0);
            }}
          >
            Rate 0 stars
          </Button>
          <Button
            variant="ghost"
            disabledReason={
              value === null ? (clearReason ?? "There is no rating to clear.") : undefined
            }
            onClick={() => {
              set(null);
            }}
          >
            {clearLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
