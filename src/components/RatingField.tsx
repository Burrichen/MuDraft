import { useState, type ComponentProps } from "react";
import { useIsMobile } from "../app/useIsMobile";
import { formatRating } from "./ratingFormat";
import { RatingDisplay, RatingInput } from "./Rating";
import { RatingSheet } from "./RatingSheet";

/**
 * The one place a rating is edited. Pointer layouts get the inline half-star input; a
 * portrait phone gets the stars as a button that opens the touch rating sheet.
 */
export function RatingField(props: ComponentProps<typeof RatingInput>) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  if (!mobile) return <RatingInput {...props} />;
  const { label, value, onChange, disabledReason, compact } = props;
  return (
    <>
      <button
        type="button"
        className="rating-trigger"
        data-compact={compact}
        aria-label={`${label}: ${formatRating(value)}. Change`}
        aria-disabled={disabledReason !== undefined || undefined}
        onClick={() => {
          if (disabledReason === undefined) setOpen(true);
        }}
      >
        <RatingDisplay value={value} />
        {!compact && <span className="rating-trigger-text">{formatRating(value)}</span>}
      </button>
      {disabledReason !== undefined && <span className="disabled-reason">{disabledReason}</span>}
      <RatingSheet
        open={open}
        title={label}
        value={value}
        onChange={onChange}
        onClose={() => {
          setOpen(false);
        }}
      />
    </>
  );
}
