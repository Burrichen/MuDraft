import { useCallback, useState } from "react";

export type MobileLayout = "compact" | "grid";

const KEY = "mudraft.mobileLayout";

function read(): MobileLayout {
  try {
    return window.localStorage.getItem(KEY) === "grid" ? "grid" : "compact";
  } catch {
    return "compact";
  }
}

/**
 * How albums are browsed on a portrait phone: a compact list unless the user chose the grid.
 * Kept on this device only, apart from the desktop `albumLayout` preference, which is
 * left exactly as stored so choosing a layout on the phone never changes the desktop one.
 */
export function useMobileLayout(): [MobileLayout, (next: MobileLayout) => void] {
  const [layout, setLayout] = useState<MobileLayout>(read);
  const set = useCallback((next: MobileLayout) => {
    setLayout(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // Storage unavailable: the choice lasts until the page closes.
    }
  }, []);
  return [layout, set];
}
