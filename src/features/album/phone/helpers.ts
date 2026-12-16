import { formatDuration, type AlbumDetail } from "../../../services/album";
import { describeListening } from "../../../services/listening";
import type { RatingSummary } from "../../../services/ratings";

/** "9 tracks · 42:56", with a + when some tracks have no known length. */
export function compactRuntime(rt: AlbumDetail["runtime"]): string {
  const tracks = `${String(rt.trackCount)} track${rt.trackCount === 1 ? "" : "s"}`;
  if (rt.trackCount === 0) return "No tracklist";
  if (rt.knownMs === 0) return tracks;
  return `${tracks} · ${formatDuration(rt.knownMs)}${rt.unknownTracks > 0 ? "+" : ""}`;
}

/**
 * Collection membership and logged listens are separate facts: an album can be added to the
 * Collection without any listen on record. Say that, rather than "Not listened yet".
 */
export function listeningStatus(detail: AlbumDetail, inCollection: boolean): string {
  const s = detail.listening.summary;
  const none = s.listenCount === 0 && !s.lastListened && !s.earlierUndated;
  if (none && inCollection) return "In your Collection · no listen logged yet";
  return describeListening(s);
}

/** True while the review has unsaved edits. */
export function isDirty(draft: string | null, saved: string | null): boolean {
  return draft !== null && draft !== (saved ?? "");
}

/**
 * What tapping star `n` (1–5) does to a rating in half-stars: a first tap sets the whole
 * star, a second tap on that same star makes it a half star, a third clears it. Anything
 * else (another star, unrated, zero) goes straight to the whole star. Zero and precise
 * changes are in the rating sheet.
 */
export function nextRating(current: number | null, n: number): number | null {
  if (current === n * 2) return n * 2 - 1;
  if (current === n * 2 - 1) return null;
  return n * 2;
}

export function ratingBadge(r: RatingSummary): string {
  if (r.explicit !== null) return "Set by you";
  return r.source === "calculated" ? "Calculated" : "Unrated";
}

export function ratingText(r: RatingSummary): string {
  return r.effective === null ? "Unrated" : `${String(r.effective / 2)} / 5`;
}

/** "7 of 9 tracks rated", or just the count when the edition has no tracks. */
export function ratedText(r: RatingSummary): string {
  return `${String(r.ratedTracks)} of ${String(r.totalTracks)} tracks rated`;
}
