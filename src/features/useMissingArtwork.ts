import { useEffect } from "react";
import { artworkPreference, fetchArtworkMany } from "../services/album";

/**
 * Downloads cover art for the given editions when the user has allowed it. Artwork files
 * are per device, so an album that arrived by sync has none until something fetches it.
 * Rust bounds the batch and rate-limits; a repeat of the same ids does nothing here.
 */
export function useMissingArtwork(editionIds: readonly string[]): void {
  const key = editionIds.join(",");
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    artworkPreference()
      .then((p) => (p.allowed ? fetchArtworkMany(key.split(","), controller.signal) : 0))
      .catch(() => 0);
    return () => {
      controller.abort();
    };
  }, [key]);
}
