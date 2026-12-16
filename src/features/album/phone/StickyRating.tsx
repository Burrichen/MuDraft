import { RatingDisplay } from "../../../components/Rating";
import { Icon } from "../../../components/Icon";
import type { RatingSummary } from "../../../services/ratings";
import { ratedText, ratingBadge, ratingText } from "./helpers";

/**
 * A slim bar pinned to the top of the page once the main rating has scrolled away, so the
 * effect of each track rating is visible without scrolling back. It takes no space in the
 * page (a zero-height sticky anchor), so showing and hiding it moves nothing.
 */
export function StickyRating({
  visible,
  title,
  rating: r,
  backLabel,
  onBack,
}: {
  visible: boolean;
  title: string;
  rating: RatingSummary;
  backLabel: string;
  onBack: () => void;
}) {
  return (
    <div className="ap-sticky-anchor">
      <div
        className="ap-sticky"
        data-visible={visible}
        aria-hidden={!visible || undefined}
        inert={!visible}
      >
        <button type="button" className="ap-sticky-back" aria-label={backLabel} onClick={onBack}>
          <Icon name="back" size={20} />
        </button>
        <span className="ap-sticky-title">{title}</span>
        <span
          className="ap-sticky-rating"
          aria-label={`Overall rating ${ratingText(r)}, ${ratingBadge(r)}`}
        >
          <RatingDisplay value={r.effective} />
          <span className="ap-sticky-detail">
            <strong>{r.effective === null ? "—" : String(r.effective / 2)}</strong>
            <span>{ratedText(r).replace(" tracks rated", " rated")}</span>
          </span>
        </span>
      </div>
    </div>
  );
}
