import type { IconName } from "../components/Icon";
import { STATS_ENABLED } from "./platform";

export interface NavItem {
  path: string;
  label: string;
  icon: IconName;
}

/**
 * The primary sections. Album and Artist are not listed here. Liked is opened from Stats;
 * without Stats (Android) it takes Stats's place so it stays reachable.
 */
export function navItemsFor(statsEnabled: boolean): readonly NavItem[] {
  return [
    { path: "/listen-list", label: "Listen List", icon: "listenList" },
    { path: "/next-up", label: "Next Up", icon: "nextUp" },
    { path: "/collection", label: "Collection", icon: "collection" },
    { path: "/lists", label: "Lists", icon: "lists" },
    statsEnabled
      ? { path: "/stats", label: "Stats", icon: "stats" }
      : { path: "/liked", label: "Liked", icon: "liked" },
    { path: "/settings", label: "Settings", icon: "settings" },
  ];
}

export const NAV_ITEMS: readonly NavItem[] = navItemsFor(STATS_ENABLED);

/** Human label for an in-app path, used by back buttons. */
export function labelForPath(path: string): string {
  const item = NAV_ITEMS.find((n) => n.path === path);
  if (item) return item.label;
  if (path === "/liked") return "Liked";
  if (path === MORE_PATH) return "More";
  if (path.startsWith("/albums/")) return "album";
  if (path.startsWith("/artists/")) return "artist";
  if (path.startsWith("/lists/")) return "list";
  return "previous page";
}

/** The bottom bar on portrait phones: four sections and More, which holds the rest. */
export const MORE_PATH = "/more";
export const BOTTOM_NAV_ITEMS: readonly NavItem[] = [
  ...navItemsFor(STATS_ENABLED).slice(0, 4),
  { path: MORE_PATH, label: "More", icon: "more" },
];

/** Where the More page leads. Order matches the sidebar. */
export const MORE_ITEMS: readonly NavItem[] = [
  ...(STATS_ENABLED ? [{ path: "/stats", label: "Stats", icon: "stats" } as const] : []),
  { path: "/settings", label: "Settings", icon: "settings" },
];

/** Pages that live under More, so its tab stays lit while the user is on one. */
export function isUnderMore(pathname: string): boolean {
  return pathname === MORE_PATH || MORE_ITEMS.some((i) => i.path === pathname);
}
