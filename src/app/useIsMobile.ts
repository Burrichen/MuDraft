import { useMediaQuery } from "./useMediaQuery";

/**
 * Portrait phones swap the sidebar for a bottom bar. Landscape, tablets and desktop windows
 * keep the existing layout; `pointer: coarse` keeps a narrow, tall desktop window (mouse) on it.
 */
export const MOBILE_QUERY = "(max-width: 45rem) and (orientation: portrait) and (pointer: coarse)";

export function useIsMobile(): boolean {
  return useMediaQuery(MOBILE_QUERY);
}
