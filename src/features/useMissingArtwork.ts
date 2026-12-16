import { useEffect } from "react";
import { artworkPreference, fetchArtworkMany } from "../services/album";

/** A safety stop: 30 batches of 24 covers is far more than one screen of albums. */
const MAX_ROUNDS = 30;

/**
 * Downloads cover art for the given editions when the user has allowed it. Artwork files
 * are per device, so an album that arrived by sync has none until something fetches it.
 * Rust takes a bounded batch each call and skips editions already tried, so this asks again
 * until a call has nothing left to do: a long list fills in without a revisit.
 */
export function useMissingArtwork(editionIds: readonly string[]): void {
  const key = editionIds.join(",");
  useEffect(() => {
    if (!key) return;
    const ids = key.split(",");
    const controller = new AbortController();
    void (async () => {
      try {
        if (!(await artworkPreference()).allowed) return;
        for (let round = 0; round < MAX_ROUNDS && !controller.signal.aborted; round += 1) {
          if ((await fetchArtworkMany(ids, controller.signal)) === 0) return;
        }
      } catch {
        // Offline or cancelled: the next visit tries again.
      }
    })();
    return () => {
      controller.abort();
    };
  }, [key]);
}
