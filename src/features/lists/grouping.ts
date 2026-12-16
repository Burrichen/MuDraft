import type { ListEntry } from "../../services/lists";

export type GroupBy = "order" | "artist" | "album" | "year" | "title";

export const GROUP_LABELS: Record<GroupBy, string> = {
  order: "List order",
  artist: "Artist",
  album: "Album",
  year: "Release year",
  title: "Title (A–Z)",
};

export interface EntryGroup {
  key: string;
  /** Null when the list is not grouped. */
  label: string | null;
  entries: ListEntry[];
}

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/** Case, accents and a leading "The" shouldn't split or reorder groups. */
function sortKey(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/^(the|a|an)\s+/, "")
    .trim();
}

function byPosition(a: ListEntry, b: ListEntry): number {
  return a.position - b.position || collator.compare(a.title, b.title);
}

/** The album a group should use: a track's own album, or the album entry itself. */
function albumOf(entry: ListEntry): string | null {
  return entry.kind === "album" ? entry.title : entry.albumTitle;
}

function firstLetter(title: string): string {
  const first = sortKey(title).charAt(0).toUpperCase();
  return /\p{L}/u.test(first) ? first : "#";
}

interface Bucket {
  key: string;
  label: string;
  /** Orders the groups; unknown groups go last. */
  order: string | number;
  unknown?: boolean;
}

function bucket(entry: ListEntry, by: Exclude<GroupBy, "order">): Bucket {
  switch (by) {
    case "artist":
      return {
        key: sortKey(entry.artistName),
        label: entry.artistName,
        order: sortKey(entry.artistName),
      };
    case "album": {
      const album = albumOf(entry);
      if (!album) return { key: "", label: "No album named", order: "", unknown: true };
      return { key: sortKey(album), label: album, order: sortKey(album) };
    }
    case "year":
      return entry.year === null
        ? { key: "", label: "Year unknown", order: 0, unknown: true }
        : { key: String(entry.year), label: String(entry.year), order: -entry.year };
    case "title": {
      const letter = firstLetter(entry.title);
      return { key: letter, label: letter, order: letter === "#" ? "￿" : letter };
    }
  }
}

/**
 * Splits a list's entries into labelled groups. Within a group entries keep the list's
 * order; "Title" sorts by title instead. Groups are alphabetical, newest year first, with
 * "unknown" groups last. `order` returns one unlabelled group in the list's own order.
 */
export function groupEntries(entries: readonly ListEntry[], by: GroupBy): EntryGroup[] {
  if (by === "order") {
    return [{ key: "all", label: null, entries: [...entries].sort(byPosition) }];
  }
  const groups = new Map<string, EntryGroup & { order: string | number; unknown: boolean }>();
  for (const entry of entries) {
    const b = bucket(entry, by);
    const existing = groups.get(b.key);
    if (existing) existing.entries.push(entry);
    else
      groups.set(b.key, {
        key: b.key || "unknown",
        label: b.label,
        entries: [entry],
        order: b.order,
        unknown: b.unknown ?? false,
      });
  }
  const sorted = [...groups.values()].sort((a, b) => {
    if (a.unknown !== b.unknown) return a.unknown ? 1 : -1;
    if (typeof a.order === "number" && typeof b.order === "number") return a.order - b.order;
    return collator.compare(String(a.order), String(b.order));
  });
  return sorted.map(({ key, label, entries: items }) => ({
    key,
    label,
    entries: [...items].sort(
      by === "title" ? (a, b) => collator.compare(sortKey(a.title), sortKey(b.title)) : byPosition,
    ),
  }));
}
