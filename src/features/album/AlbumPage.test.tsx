import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  addEdition,
  albumDetail,
  artworkPreference,
  deleteEdition,
  editAlbum,
  editionCandidates,
  fetchArtwork,
  previewEditionSwitch,
  refreshAlbum,
  removeArtwork,
  switchEdition,
  unlockField,
  type AlbumDetail,
} from "../../services/album";
import { removeFromCollection } from "../../services/library";
import { markListenListTrack } from "../../services/listening";
import { resetAlbumGenres, setAlbumGenres } from "../../services/metadata";
import { renderApp } from "../../test/renderApp";
import { NativeError } from "../../transport/native";
import { setAlbumRating, setFavourite, setReview, setTrackRating } from "../../services/ratings";
import { nextRating } from "./phone/helpers";
import { runtimeText } from "./runtime";

vi.mock("../../services/album", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/album")>()),
  albumDetail: vi.fn(),
  artworkPreference: vi.fn(),
  fetchArtwork: vi.fn(),
  editAlbum: vi.fn(),
  unlockField: vi.fn(),
  refreshAlbum: vi.fn(),
  editionCandidates: vi.fn(),
  addEdition: vi.fn(),
  deleteEdition: vi.fn(() => Promise.resolve()),
  previewEditionSwitch: vi.fn(),
  switchEdition: vi.fn(),
  removeArtwork: vi.fn(),
  restoreArtwork: vi.fn(),
  replaceArtwork: vi.fn(),
  artworkUrl: vi.fn((ref: unknown) => (ref ? "artwork://localhost/x" : null)),
}));
vi.mock("../../services/ratings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/ratings")>()),
  setAlbumRating: vi.fn(() => Promise.resolve()),
  setTrackRating: vi.fn(() => Promise.resolve()),
  setFavourite: vi.fn(() => Promise.resolve()),
  setReview: vi.fn(() => Promise.resolve()),
}));
vi.mock("../../services/library", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/library")>()),
  removeFromCollection: vi.fn(() => Promise.resolve(1)),
}));
vi.mock("../../services/listening", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/listening")>()),
  markListenListTrack: vi.fn(() => Promise.resolve()),
}));
vi.mock("../../services/metadata", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/metadata")>()),
  genreVocabulary: vi.fn(() => Promise.resolve(["Rock", "Pop", "Electronic", "Jazz", "Folk"])),
  setAlbumGenres: vi.fn((_: string, g: string[]) => Promise.resolve(g)),
  resetAlbumGenres: vi.fn(() => Promise.resolve(["Rock", "Electronic"])),
}));
vi.mock("../../services/preferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/preferences")>()),
  updatePreferences: vi.fn((patch: object) =>
    Promise.resolve({
      sidebarCollapsed: false,
      lastRoute: "/listen-list",
      albumLayout: "grid",
      startPage: "last",
      showArtwork: true,
      ...patch,
    }),
  ),
}));
vi.mock("../../services/health", () => ({
  checkHealth: vi.fn(() => new Promise(() => undefined)),
}));

const ALBUM = "0190f5c3-0000-7000-8000-0000000000a1";
const STD = "0190f5c3-0000-7000-8000-0000000000e1";
const DLX = "0190f5c3-0000-7000-8000-0000000000e2";

function track(n: number, title: string, lengthMs: number | null, extra = {}) {
  return {
    id: `t${String(n)}`,
    position: n,
    title,
    lengthMs,
    credit: null,
    recordingId: null,
    rating: null,
    favourite: false,
    listened: false,
    marked: false,
    ...extra,
  };
}

function detail(over: Partial<AlbumDetail> = {}): AlbumDetail {
  return {
    albumId: ALBUM,
    title: "OK Computer",
    credits: [
      {
        artistId: "0190f5c3-0000-7000-8000-00000000aaaa",
        name: "Radiohead",
        creditedName: null,
        joinPhrase: "",
      },
    ],
    originalDate: { value: "1997-05-21", precision: "day", year: 1997 },
    musicbrainzReleaseGroupId: "b1392450-e666-3926-a536-22c65f834433",
    genres: ["Rock", "Electronic"],
    tags: [
      {
        id: "00000000-0000-7000-8000-000000000001",
        name: "Listen ASAP",
        color: "#d4a017",
        builtin: true,
      },
    ],
    description: { text: "Third studio album.", source: "musicbrainz" },
    summary: "“OK Computer” by Radiohead, first released 1997-05-21.",
    lockedFields: [],
    editions: [
      {
        id: STD,
        name: "Standard",
        releaseDate: { value: "1997", precision: "year", year: 1997 },
        musicbrainzReleaseId: "r1",
        trackCount: 3,
        onListenList: true,
        inCollection: false,
      },
      {
        id: DLX,
        name: "Deluxe",
        releaseDate: { value: "2017", precision: "year", year: 2017 },
        musicbrainzReleaseId: "r2",
        trackCount: 5,
        onListenList: false,
        inCollection: true,
      },
    ],
    editionId: DLX,
    discs: [
      {
        number: 1,
        tracks: [
          track(1, "Airbag", 284_000, { rating: 8, favourite: true }),
          track(2, "Lucky", null, { listened: true }),
        ],
      },
      { number: 2, tracks: [track(1, "Lucky (live)", 270_000)] },
    ],
    runtime: { knownMs: 554_000, unknownTracks: 1, trackCount: 3 },
    artwork: { current: null, removed: false },
    rating: {
      effective: 8,
      source: "calculated",
      explicit: null,
      calculated: 8,
      ratedTracks: 1,
      totalTracks: 3,
    },
    review: null,
    listening: {
      summary: { lastListened: null, listenCount: 0, undatedListens: 0, earlierUndated: false },
      listens: [],
    },
    ...over,
  };
}

beforeEach(() => {
  vi.mocked(albumDetail).mockResolvedValue(detail());
  vi.mocked(artworkPreference).mockResolvedValue({ allowed: false, cache: { files: 0, bytes: 0 } });
  vi.mocked(fetchArtwork).mockResolvedValue({ current: null, removed: false });
});

describe("Album page", () => {
  it("shows credits, badges, genres, tags, and the chosen edition, with no About section", async () => {
    renderApp(`/albums/${ALBUM}?edition=${DLX}`);
    expect(
      await screen.findByRole("heading", { level: 1, name: "OK Computer" }),
    ).toBeInTheDocument();
    expect(albumDetail).toHaveBeenCalledWith(ALBUM, DLX);
    expect(screen.getByRole("link", { name: "Radiohead" })).toHaveAttribute(
      "href",
      "/artists/0190f5c3-0000-7000-8000-00000000aaaa",
    );
    expect(screen.getByText("1997")).toHaveClass("edition-badge");
    expect(screen.getByText("Deluxe · 2017")).toHaveClass("edition-badge");
    expect(screen.getByText("Rock · Electronic")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Tags on OK Computer" })).toHaveTextContent(
      "Listen ASAP",
    );
    expect(screen.queryByRole("heading", { name: "About" })).not.toBeInTheDocument();
    expect(screen.queryByText("Third studio album.")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tracklist · Deluxe" })).toBeInTheDocument();
  });

  it("renders multi-disc tracklists with unknown lengths left unknown", async () => {
    renderApp(`/albums/${ALBUM}`);
    const disc1 = await screen.findByRole("table", { name: "Disc 1 of 2" });
    const lucky = within(disc1).getByText("Lucky").closest("tr") as HTMLElement;
    expect(within(lucky).getByText("Unknown")).toHaveClass("visually-hidden");
    expect(within(lucky).queryByText("0:00")).not.toBeInTheDocument();
    expect(within(lucky).getByText(/Listened/)).toBeInTheDocument();
    expect(within(disc1).getByText("4:44")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Disc 2 of 2" })).toHaveTextContent("Lucky (live)");
    expect(
      screen.getAllByText("3 tracks · at least 9:14 (1 track of unknown length)").length,
    ).toBeGreaterThan(0);
  });

  it("works without artwork or description", async () => {
    vi.mocked(albumDetail).mockResolvedValue(detail({ description: null }));
    renderApp(`/albums/${ALBUM}`);
    expect(await screen.findByText("No artwork.")).toBeInTheDocument();
    expect(screen.queryByText(/A summary of facts from your library/)).not.toBeInTheDocument();
    expect(screen.getByTestId("artwork-placeholder")).toBeInTheDocument();
    await waitFor(() => {
      expect(artworkPreference).toHaveBeenCalled();
    });
    expect(fetchArtwork).not.toHaveBeenCalled();
  });

  it("downloads missing artwork only after consent, and labels the canonical fallback", async () => {
    vi.mocked(artworkPreference).mockResolvedValue({
      allowed: true,
      cache: { files: 0, bytes: 0 },
    });
    const art = {
      current: {
        ownerType: "album" as const,
        ownerId: ALBUM,
        source: "cover_art_archive" as const,
        canonicalFallback: true,
        version: "v1",
      },
      removed: false,
    };
    vi.mocked(fetchArtwork).mockResolvedValue(art);
    vi.mocked(albumDetail)
      .mockResolvedValueOnce(detail())
      .mockResolvedValue(detail({ artwork: art }));
    renderApp(`/albums/${ALBUM}`);
    await waitFor(() => {
      expect(fetchArtwork).toHaveBeenCalledWith(DLX, expect.any(AbortSignal));
    });
    expect(await screen.findByText(/not specific to this edition/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(removeArtwork).toHaveBeenCalledWith(DLX);
  });

  it("edits only changed fields and can hand a field back to the online metadata", async () => {
    vi.mocked(albumDetail).mockResolvedValue(detail({ lockedFields: ["original_date"] }));
    renderApp(`/albums/${ALBUM}`);
    await userEvent.click(await screen.findByRole("button", { name: "Edit details" }));
    const dialog = screen.getByRole("dialog", { name: "Edit album details" });
    const title = within(dialog).getByLabelText("Title");
    await userEvent.clear(title);
    await userEvent.type(title, "OK Computer (mine)");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Update original release date on refresh again" }),
    );
    expect(within(dialog).queryByLabelText("Description")).not.toBeInTheDocument();
    expect(unlockField).toHaveBeenCalledWith(ALBUM, "original_date");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(editAlbum).toHaveBeenCalledWith(ALBUM, { title: "OK Computer (mine)" });
  });

  it("ticks tracks off only while the shown edition is on the Listen List", async () => {
    renderApp(`/albums/${ALBUM}`);
    await screen.findByRole("table", { name: "Disc 1 of 2" });
    expect(screen.queryByRole("button", { name: /^Listened to:/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Listened/)).toHaveClass("track-flag");
  });

  it("marks Listen List tracks as listened to, greying them out", async () => {
    vi.mocked(albumDetail).mockResolvedValue(
      detail({
        editionId: STD,
        discs: [
          {
            number: 1,
            tracks: [
              track(1, "Airbag", 284_000, { marked: true, listened: true }),
              track(2, "Paranoid Android", 383_000),
            ],
          },
        ],
      }),
    );
    renderApp(`/albums/${ALBUM}`);
    const airbag = await screen.findByRole("button", { name: "Listened to: Airbag" });
    expect(airbag).toHaveAttribute("aria-pressed", "true");
    expect(airbag.closest("tr")).toHaveClass("track-marked");
    expect(screen.queryByText(/· Listened/)).not.toBeInTheDocument();
    const android = screen.getByRole("button", { name: "Listened to: Paranoid Android" });
    expect(android).toHaveAttribute("aria-pressed", "false");
    expect(android.closest("tr")).not.toHaveClass("track-marked");
    // The eye sits before the heart.
    const controls = android.parentElement as HTMLElement;
    expect(controls.firstElementChild).toBe(android);
    await userEvent.click(android);
    expect(markListenListTrack).toHaveBeenCalledWith("t2", true);
    await userEvent.click(airbag);
    expect(markListenListTrack).toHaveBeenCalledWith("t1", false);
  });

  it("shows the highest and lowest rated tracks for an album in the Collection", async () => {
    vi.mocked(albumDetail).mockResolvedValue(
      detail({
        discs: [
          {
            number: 1,
            tracks: [
              track(1, "Airbag", 284_000, { rating: 8 }),
              track(2, "Lucky", null, { rating: 0 }),
              track(3, "Exit Music", null),
            ],
          },
          { number: 2, tracks: [track(1, "Lucky (live)", 270_000, { rating: 8 })] },
        ],
      }),
    );
    renderApp(`/albums/${ALBUM}`);
    const section = await screen.findByRole("region", { name: "Track ratings" });
    const highest = within(section).getByRole("heading", { name: "Highest rated track" })
      .parentElement as HTMLElement;
    expect(highest).toHaveTextContent("4 of 5 stars");
    expect(
      within(highest)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["Airbag", "Lucky (live)"]);
    const lowest = within(section).getByRole("heading", { name: "Lowest rated track" })
      .parentElement as HTMLElement;
    expect(lowest).toHaveTextContent("0 of 5 stars");
    expect(within(lowest).getByRole("listitem")).toHaveTextContent("Lucky");
  });

  it("asks for track ratings first, and leaves the section out before the Collection", async () => {
    vi.mocked(albumDetail).mockResolvedValue(
      detail({ discs: [{ number: 1, tracks: [track(1, "Airbag", 284_000)] }] }),
    );
    const { unmount } = renderApp(`/albums/${ALBUM}`);
    expect(
      await screen.findByText("Rate tracks above to see your highest and lowest rated."),
    ).toBeInTheDocument();
    unmount();

    const base = detail();
    vi.mocked(albumDetail).mockResolvedValue(
      detail({ editions: base.editions.map((e) => ({ ...e, inCollection: false })) }),
    );
    renderApp(`/albums/${ALBUM}`);
    await screen.findByRole("heading", { level: 1, name: "OK Computer" });
    expect(screen.queryByRole("region", { name: "Track ratings" })).not.toBeInTheDocument();
  });

  it("overrides genres by hand, capped at three", async () => {
    renderApp(`/albums/${ALBUM}`);
    expect(await screen.findByText("Rock · Electronic")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reset to default" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit genres for OK Computer" }));
    const dialog = screen.getByRole("dialog", { name: "Edit genres" });
    const genres = await within(dialog).findByRole("group", { name: "Genres" });
    expect(within(genres).getByRole("button", { name: "Rock" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await userEvent.click(within(genres).getByRole("button", { name: "Jazz" }));
    await userEvent.click(within(genres).getByRole("button", { name: "Folk" }));
    const save = within(dialog).getByRole("button", { name: "Save" });
    expect(save).toHaveAccessibleDescription("Choose at most 3 genres.");
    await userEvent.click(save);
    expect(setAlbumGenres).not.toHaveBeenCalled();

    await userEvent.click(within(genres).getByRole("button", { name: "Electronic" }));
    await userEvent.click(save);
    expect(setAlbumGenres).toHaveBeenCalledWith(ALBUM, ["Rock", "Jazz", "Folk"]);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("resets hand-picked genres to the defaults", async () => {
    vi.mocked(albumDetail).mockResolvedValue(
      detail({ genres: ["Jazz"], lockedFields: ["genres"] }),
    );
    renderApp(`/albums/${ALBUM}`);
    expect(await screen.findByText("Edited by you")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reset to default" }));
    expect(resetAlbumGenres).toHaveBeenCalledWith(ALBUM);
    expect(await screen.findByText("Genres reset to Rock · Electronic.")).toHaveAttribute(
      "role",
      "status",
    );
  });

  it("refreshes details and reports kept edits", async () => {
    vi.mocked(refreshAlbum).mockResolvedValue({
      albumId: ALBUM,
      editionId: DLX,
      albumCreated: false,
      editionCreated: false,
      lockedFieldsKept: ["album.title"],
      retainedTracks: 1,
      genres: [],
    });
    renderApp(`/albums/${ALBUM}`);
    await userEvent.click(await screen.findByRole("button", { name: "Refresh Details" }));
    expect(refreshAlbum).toHaveBeenCalledWith(ALBUM, DLX);
    expect(await screen.findByText(/Details refreshed\./)).toHaveTextContent(
      "Your edits were kept (album.title). 1 rated or listened tracks",
    );
  });

  it("previews an edition switch and copies only matched recordings when chosen", async () => {
    vi.mocked(previewEditionSwitch).mockResolvedValue({
      from: { id: STD, name: "Standard" },
      to: { id: DLX, name: "Deluxe" },
      carry: [
        {
          from: { trackId: "a", title: "Airbag", disc: 1, position: 1 },
          to: { trackId: "b", title: "Airbag", disc: 1, position: 2 },
          rating: 8,
          favourite: false,
          targetHasData: false,
        },
      ],
      stay: [
        {
          track: { trackId: "c", title: "Lucky", disc: 1, position: 3 },
          rating: null,
          favourite: false,
          listened: true,
        },
      ],
      listensKept: 1,
    });
    vi.mocked(switchEdition).mockResolvedValue(1);
    renderApp(`/albums/${ALBUM}`);
    await userEvent.click(await screen.findByRole("button", { name: "Use on Listen List…" }));
    const dialog = await screen.findByRole("dialog", { name: "Use “Deluxe” on your Listen List?" });
    expect(dialog).toHaveTextContent("Airbag → Airbag (disc 1, track 2): 4 of 5 stars");
    expect(dialog).toHaveTextContent("Lucky: listened");
    expect(dialog).toHaveTextContent("Its 1 listen stay with it");
    const copy = within(dialog).getByRole("checkbox", { name: /Copy 1 rating/ });
    expect(copy).toBeChecked();
    await userEvent.click(within(dialog).getByRole("button", { name: "Switch edition" }));
    expect(switchEdition).toHaveBeenCalledWith(ALBUM, DLX, true);
    expect(await screen.findByText(/Copied 1 ratings to matching recordings/)).toBeInTheDocument();
  });

  it("adds a deliberate edition and explains refused ordinary pressings", async () => {
    vi.mocked(editionCandidates).mockResolvedValue({
      fetchedAt: "2026-10-01T00:00:00.000Z",
      source: "network",
      value: [
        {
          id: "r1",
          title: "OK Computer",
          disambiguation: null,
          date: { value: "1997", precision: "year", year: 1997 },
          country: "GB",
          status: "Official",
          formats: ["CD"],
          trackCount: 12,
          inLibraryAs: "Standard",
        },
        {
          id: "r2",
          title: "OK Computer",
          disambiguation: "180g vinyl",
          date: { value: "2008", precision: "year", year: 2008 },
          country: "US",
          status: "Official",
          formats: ['12" Vinyl'],
          trackCount: 12,
          inLibraryAs: null,
        },
        {
          id: "r3",
          title: "OK Computer",
          disambiguation: "Remastered",
          date: { value: "1997", precision: "year", year: 1997 },
          country: "US",
          status: "Official",
          formats: ["CD"],
          trackCount: 12,
          inLibraryAs: null,
        },
      ],
    });
    vi.mocked(addEdition).mockRejectedValue(
      new NativeError(
        "conflict",
        "it has exactly the same recordings as your “Standard” edition — an ordinary pressing isn’t added again",
      ),
    );
    renderApp(`/albums/${ALBUM}`);
    await userEvent.click(await screen.findByRole("button", { name: "Add another edition…" }));
    const dialog = await screen.findByRole("dialog", { name: "Add an edition of “OK Computer”" });
    // The vinyl pressing of the Standard edition is not offered separately.
    expect(await within(dialog).findAllByRole("radio")).toHaveLength(2);
    const existing = within(dialog).getByRole("radio", { name: /Already in your library/ });
    expect(existing).toBeDisabled();
    expect(existing).toHaveAccessibleDescription("Already in your library as “Standard”.");
    await userEvent.click(within(dialog).getByRole("radio", { name: /Remastered/ }));
    expect(within(dialog).getByLabelText("Edition name")).toHaveValue("Remastered");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add edition" }));
    expect(addEdition).toHaveBeenCalledWith(ALBUM, "r3", "Remastered");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("ordinary pressing");
  });

  it("deletes an edition only after confirming, and explains what changes", async () => {
    renderApp(`/albums/${ALBUM}`);
    await userEvent.click(await screen.findByRole("button", { name: "Delete edition Deluxe" }));
    const dialog = screen.getByRole("dialog", { name: "Delete this edition?" });
    expect(deleteEdition).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent("This edition will leave your Collection.");
    expect(dialog).toHaveTextContent("can’t be deleted");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete edition" }));
    expect(deleteEdition).toHaveBeenCalledWith(ALBUM, DLX);
    expect(await screen.findByText("Deleted the “Deluxe” edition.")).toBeInTheDocument();
  });

  it("shows why an edition can't be deleted and offers no delete for the only edition", async () => {
    vi.mocked(deleteEdition).mockRejectedValueOnce(
      new NativeError("conflict", "the “Deluxe” edition has 1 listen. It was kept"),
    );
    renderApp(`/albums/${ALBUM}`);
    await userEvent.click(await screen.findByRole("button", { name: "Delete edition Deluxe" }));
    await userEvent.click(
      within(screen.getByRole("dialog", { name: "Delete this edition?" })).getByRole("button", {
        name: "Delete edition",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("has 1 listen");
  });

  it("offers no edition delete when the album has a single edition", async () => {
    const one = detail();
    vi.mocked(albumDetail).mockResolvedValue({ ...one, editions: one.editions.slice(1) });
    renderApp(`/albums/${ALBUM}`);
    await screen.findByRole("heading", { level: 2, name: "Editions" });
    expect(screen.queryByRole("button", { name: /Delete edition/ })).toBeNull();
  });

  it("removes the album from the Collection after confirming", async () => {
    renderApp(`/albums/${ALBUM}`);
    await userEvent.click(await screen.findByRole("button", { name: "Remove from Collection" }));
    const dialog = screen.getByRole("dialog", { name: "Remove from Collection?" });
    expect(removeFromCollection).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(removeFromCollection).toHaveBeenCalledWith([ALBUM]);
    expect(await screen.findByText(/Removed from your Collection/)).toBeInTheDocument();
  });

  it("explains a missing album", async () => {
    vi.mocked(albumDetail).mockRejectedValue(
      new NativeError("not_found", "album x does not exist"),
    );
    renderApp(`/albums/${ALBUM}`);
    expect(await screen.findByRole("heading", { name: "Album not found" })).toBeInTheDocument();
  });
});

describe("ratings on the album page", () => {
  it("labels the calculated rating and sets, zeroes, and clears the explicit one", async () => {
    renderApp(`/albums/${ALBUM}`);
    expect(await screen.findByText("Calculated from 1/3 rated tracks")).toBeInTheDocument();
    const panel = screen.getByRole("region", { name: /Your rating and notes/ });
    await userEvent.click(
      within(panel).getByRole("button", { name: "Set Your album rating to 0 stars" }),
    );
    expect(setAlbumRating).toHaveBeenCalledWith(DLX, 0);
    expect(
      within(panel).queryByRole("button", { name: "Clear Your album rating" }),
    ).not.toBeInTheDocument();
  });

  it("shows an explicit zero as a rating and clears it separately", async () => {
    vi.mocked(albumDetail).mockResolvedValue(
      detail({
        rating: {
          effective: 0,
          source: "explicit",
          explicit: 0,
          calculated: 8,
          ratedTracks: 1,
          totalTracks: 3,
        },
      }),
    );
    renderApp(`/albums/${ALBUM}`);
    const panel = await screen.findByRole("region", { name: /Your rating and notes/ });
    expect(
      within(panel).getByText("Your rating (tracks alone would give 4 from 1/3 rated tracks)"),
    ).toBeInTheDocument();
    expect(within(panel).getByRole("slider", { name: "Your album rating" })).toHaveAttribute(
      "aria-valuetext",
      "0 of 5 stars",
    );
    await userEvent.click(within(panel).getByRole("button", { name: "Clear Your album rating" }));
    expect(setAlbumRating).toHaveBeenCalledWith(DLX, null);
  });

  it("saves notes and rates or favourites tracks without marking them listened", async () => {
    vi.mocked(albumDetail).mockResolvedValue(detail({ review: "Old note" }));
    renderApp(`/albums/${ALBUM}`);
    const notes = await screen.findByLabelText("Review and notes");
    expect(notes).toHaveValue("Old note");
    await userEvent.clear(notes);
    await userEvent.type(notes, "Better on vinyl.");
    await userEvent.click(screen.getByRole("button", { name: "Save notes" }));
    expect(setReview).toHaveBeenCalledWith(DLX, "Better on vinyl.");

    const lucky = screen.getByRole("slider", { name: "Rating for Lucky" });
    lucky.focus();
    await userEvent.keyboard("{Home}");
    expect(setTrackRating).toHaveBeenCalledWith("t2", 0);
    const fav = screen.getByRole("button", { name: "Like: Airbag" });
    expect(fav).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(fav);
    expect(setFavourite).toHaveBeenCalledWith("t1", false);
  });
});

describe("runtimeText", () => {
  it("never treats unknown lengths as zero", () => {
    expect(runtimeText({ knownMs: 0, unknownTracks: 2, trackCount: 2 })).toBe(
      "2 tracks · length unknown",
    );
    expect(runtimeText({ knownMs: 4_500_000, unknownTracks: 0, trackCount: 150 })).toBe(
      "150 tracks · 1:15:00",
    );
    expect(runtimeText({ knownMs: 0, unknownTracks: 0, trackCount: 0 })).toBe("No tracklist");
  });
});

describe("album page on a portrait phone", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const row = (title: string) => screen.getByRole("listitem", { name: title });

  it("puts the rating and the tracklist first and the housekeeping after", async () => {
    renderApp(`/albums/${ALBUM}`);
    const rating = await screen.findByRole("region", { name: "Overall rating" });
    const tracks = screen.getByRole("heading", { name: "Tracklist" });
    const review = screen.getByRole("button", { name: /Review and notes/ });
    const before = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(rating, tracks)).toBe(true);
    expect(before(tracks, review)).toBe(true);
    expect(before(row("Lucky (live)"), review)).toBe(true);
    // The row of desktop buttons is gone from the page; they live in the ⋮ sheet.
    for (const name of ["Edit details", "Refresh Details", "Remove from Collection"]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
    expect(screen.getByRole("heading", { level: 1, name: "OK Computer" })).toBeInTheDocument();
  });

  it("shows the effective rating, whether it is calculated, and how many tracks feed it", async () => {
    renderApp(`/albums/${ALBUM}`);
    const rating = await screen.findByRole("region", { name: "Overall rating" });
    expect(within(rating).getByText("4 / 5")).toBeInTheDocument();
    expect(within(rating).getByText("Calculated")).toBeInTheDocument();
    expect(within(rating).getByText("1 of 3 tracks rated")).toBeInTheDocument();
  });

  it("says a Collection album has no listen logged, rather than that it was never heard", async () => {
    renderApp(`/albums/${ALBUM}`);
    expect(
      await screen.findByText("In your Collection · no listen logged yet"),
    ).toBeInTheDocument();
  });

  it("rates a track with one tap, then a half star, then clears it; zero is in the sheet", async () => {
    renderApp(`/albums/${ALBUM}`);
    await screen.findByRole("region", { name: "Overall rating" });
    await userEvent.click(within(row("Lucky")).getByRole("button", { name: "3 stars" }));
    expect(setTrackRating).toHaveBeenLastCalledWith("t2", 6);
    // Airbag is 4 stars (8): the same star again is a half star (7).
    await userEvent.click(within(row("Airbag")).getByRole("button", { name: "4 stars" }));
    expect(setTrackRating).toHaveBeenLastCalledWith("t1", 7);

    await userEvent.click(
      within(row("Lucky")).getByRole("button", { name: /Rating for Lucky: .*Open rating options/ }),
    );
    const sheet = screen.getByRole("dialog", { name: "Rate Lucky" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Rate 0 stars" }));
    expect(setTrackRating).toHaveBeenLastCalledWith("t2", 0);
  });

  it("shows a tapped rating and heart at once, before the save returns", async () => {
    vi.mocked(setTrackRating).mockReturnValueOnce(new Promise(() => undefined));
    vi.mocked(setFavourite).mockReturnValueOnce(new Promise(() => undefined));
    renderApp(`/albums/${ALBUM}`);
    await screen.findByRole("region", { name: "Overall rating" });
    const lucky = within(row("Lucky"));
    expect(lucky.getByRole("button", { name: "3 stars" })).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(lucky.getByRole("button", { name: "3 stars" }));
    expect(lucky.getByRole("button", { name: "3 stars" })).toHaveAttribute("aria-pressed", "true");
    const like = within(row("Lucky")).getByRole("button", { name: "Like: Lucky" });
    expect(like).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(like);
    expect(within(row("Lucky")).getByRole("button", { name: "Like: Lucky" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("puts a rating back and explains when the save fails", async () => {
    vi.mocked(setTrackRating).mockRejectedValueOnce(
      new NativeError("storage_unavailable", "disk full"),
    );
    renderApp(`/albums/${ALBUM}`);
    await screen.findByRole("region", { name: "Overall rating" });
    const lucky = within(row("Lucky"));
    await userEvent.click(lucky.getByRole("button", { name: "3 stars" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("disk full");
    expect(lucky.getByRole("button", { name: "3 stars" })).toHaveAttribute("aria-pressed", "false");
  });

  it("pins a slim rating summary only once the main rating has scrolled away, and keeps it in step", async () => {
    let notify: (visible: boolean) => void = () => undefined;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
          notify = (visible) => {
            cb([{ isIntersecting: visible }]);
          };
        }
        observe() {}
        disconnect() {}
      },
    );
    renderApp(`/albums/${ALBUM}`);
    await screen.findByRole("region", { name: "Overall rating" });
    const bar = () => document.querySelector(".ap-sticky");
    expect(bar()).toHaveAttribute("data-visible", "false");
    act(() => {
      notify(false);
    });
    expect(bar()).toHaveAttribute("data-visible", "true");
    expect(bar()).toHaveTextContent("OK Computer");
    expect(bar()).toHaveTextContent("4");
    expect(bar()).toHaveTextContent("1 of 3 rated");
    act(() => {
      notify(true);
    });
    expect(bar()).toHaveAttribute("data-visible", "false");
  });

  it("keeps the heart independent of the rating", async () => {
    vi.mocked(setTrackRating).mockClear();
    renderApp(`/albums/${ALBUM}`);
    await userEvent.click(await screen.findByRole("button", { name: "Like: Airbag" }));
    expect(setFavourite).toHaveBeenLastCalledWith("t1", false);
    expect(setTrackRating).not.toHaveBeenCalled();
  });

  it("returns to the calculated rating by clearing the album override", async () => {
    vi.mocked(albumDetail).mockResolvedValue(
      detail({
        rating: {
          effective: 7,
          source: "explicit",
          explicit: 7,
          calculated: 8,
          ratedTracks: 1,
          totalTracks: 3,
        },
      }),
    );
    renderApp(`/albums/${ALBUM}`);
    const rating = await screen.findByRole("region", { name: "Overall rating" });
    expect(within(rating).getByText("Set by you")).toBeInTheDocument();
    await userEvent.click(within(rating).getByRole("button", { name: "Edit overall rating" }));
    const sheet = screen.getByRole("dialog", { name: "Overall rating" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Use calculated rating" }));
    expect(setAlbumRating).toHaveBeenLastCalledWith(DLX, null);
  });

  it("switches edition from the selector next to the heading", async () => {
    const { router } = renderApp(`/albums/${ALBUM}`);
    await userEvent.click(await screen.findByRole("button", { name: /Deluxe/ }));
    const sheet = screen.getByRole("dialog", { name: "Editions" });
    expect(within(sheet).getByRole("button", { name: "Deluxe (showing)" })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Show Standard" }));
    expect(router.state.location.search).toBe(`?edition=${STD}`);
  });

  it("keeps every management action reachable in the ⋮ sheet", async () => {
    renderApp(`/albums/${ALBUM}`);
    await userEvent.click(await screen.findByRole("button", { name: "Album actions" }));
    const sheet = screen.getByRole("dialog", { name: "OK Computer" });
    for (const name of [
      "Add to Next Up",
      "Edit details",
      "Refresh details",
      "Edit review",
      "Edit genres",
      "Manage tags",
      "Replace artwork…",
      "Remove from Collection",
    ]) {
      expect(within(sheet).getByRole("button", { name })).toBeInTheDocument();
    }
    await userEvent.click(within(sheet).getByRole("button", { name: "Remove from Collection" }));
    expect(removeFromCollection).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Remove from Collection?" })).toBeInTheDocument();
  });

  it("keeps the review closed until asked, and says when it has unsaved changes", async () => {
    vi.mocked(albumDetail).mockResolvedValue(detail({ review: "Old note" }));
    renderApp(`/albums/${ALBUM}`);
    const head = await screen.findByRole("button", { name: /Review and notes/ });
    expect(head).toHaveAttribute("aria-expanded", "false");
    expect(head).toHaveTextContent("Old note");
    await userEvent.click(head);
    const notes = screen.getByRole("textbox", { name: "Review and notes" });
    expect(screen.getByRole("button", { name: "Save notes" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await userEvent.type(notes, " plus more");
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save notes" }));
    expect(setReview).toHaveBeenLastCalledWith(DLX, "Old note plus more");
  });
});

describe("tap-to-rate", () => {
  it("cycles whole star, half star, then unrated on the same star", () => {
    expect(nextRating(null, 4)).toBe(8);
    expect(nextRating(8, 4)).toBe(7);
    expect(nextRating(7, 4)).toBeNull();
    expect(nextRating(0, 3)).toBe(6);
    expect(nextRating(10, 2)).toBe(4);
  });
});
