import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { artworkPreference, fetchArtworkMany } from "../services/album";
import { useMissingArtwork } from "./useMissingArtwork";

vi.mock("../services/album", () => ({
  artworkPreference: vi.fn(),
  fetchArtworkMany: vi.fn(),
}));

describe("useMissingArtwork", () => {
  beforeEach(() => {
    vi.mocked(artworkPreference).mockResolvedValue({
      allowed: true,
      cache: { files: 0, bytes: 0 },
    });
    vi.mocked(fetchArtworkMany).mockReset();
  });

  it("asks again until a batch has nothing left to do", async () => {
    vi.mocked(fetchArtworkMany)
      .mockResolvedValueOnce(24)
      .mockResolvedValueOnce(5)
      .mockResolvedValue(0);
    renderHook(() => {
      useMissingArtwork(["a", "b"]);
    });
    await waitFor(() => {
      expect(fetchArtworkMany).toHaveBeenCalledTimes(3);
    });
  });

  it("stops after a bounded number of rounds even if the backend never reports done", async () => {
    vi.mocked(fetchArtworkMany).mockResolvedValue(1);
    renderHook(() => {
      useMissingArtwork(["a"]);
    });
    await waitFor(() => {
      expect(fetchArtworkMany).toHaveBeenCalledTimes(30);
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchArtworkMany).toHaveBeenCalledTimes(30);
  });

  it("does nothing when downloads are off or there is nothing missing", async () => {
    vi.mocked(artworkPreference).mockResolvedValue({
      allowed: false,
      cache: { files: 0, bytes: 0 },
    });
    renderHook(() => {
      useMissingArtwork(["a"]);
    });
    renderHook(() => {
      useMissingArtwork([]);
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchArtworkMany).not.toHaveBeenCalled();
  });
});
