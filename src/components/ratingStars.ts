import type { HalfStars } from "./ratingFormat";

/** How much of star `index` (0-based) a rating in half-stars fills. */
export function fillOf(value: HalfStars, index: number): 0 | 0.5 | 1 {
  if (value === null) return 0;
  const remaining = value - index * 2;
  return remaining >= 2 ? 1 : remaining === 1 ? 0.5 : 0;
}
