import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  addEntryToListenList,
  addListEntries,
  addUnlistenedToListenList,
  createList,
  fetchListCover,
  getList,
  linkListEntry,
  listLists,
  markListEntry,
  previewListImport,
  previewPlaylistCsv,
  reviewMissingOnMusicBrainz,
  type ListDetail,
} from "../../services/lists";
import { importRelease, loadEditions, searchAlbums } from "../../services/metadata";
import { renderApp } from "../../test/renderApp";

vi.mock("../../services/lists", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/lists")>()),
  listLists: vi.fn(),
  getList: vi.fn(),
  fetchListCover: vi.fn(() => Promise.resolve(null)),
  createList: vi.fn(() => Promise.resolve("0190f5c3-0000-7000-8000-0000000000aa")),
  addListEntries: vi.fn(() => Promise.resolve({ added: 1, duplicates: 0 })),
  addEntryToListenList: vi.fn(() => Promise.resolve({ added: 1, needsMatch: 0 })),
  addUnlistenedToListenList: vi.fn(() => Promise.resolve({ added: 1, needsMatch: 1 })),
  linkListEntry: vi.fn(() => Promise.resolve()),
  markListEntry: vi.fn(() => Promise.resolve()),
  reviewMissingOnMusicBrainz: vi.fn(() => Promise.resolve()),
  removeListEntry: vi.fn(() => Promise.resolve()),
  previewListImport: vi.fn(),
  previewPlaylistCsv: vi.fn(),
}));
vi.mock("../../services/metadata", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/metadata")>()),
  searchAlbums: vi.fn(),
  loadEditions: vi.fn(),
  importRelease: vi.fn(),
}));
vi.mock("../../services/health", () => ({
  checkHealth: vi.fn(() => new Promise(() => undefined)),
}));

function at<T>(items: readonly T[], i: number): NonNullable<T> {
  const item = items[i];
  if (item === undefined || item === null) throw new Error(`no item at ${String(i)}`);
  return item;
}

const LIST = "0190f5c3-0000-7000-8000-000000000001";
const COVER = "https://media2.ntslive.co.uk/resize/800x800/cover.jpeg";
const ALBUM = "0190f5c3-0000-7000-8000-000000000002";

function detail(overrides: Partial<ListDetail> = {}): ListDetail {
  return {
    id: LIST,
    name: "100 Best Indie Rock Albums",
    sourceUrl: "https://pitchfork.com/story/the-100-best/",
    progress: { total: 4, listened: 1, onListenList: 1, tracks: 0 },
    hasCover: false,
    entries: [
      {
        id: "e1",
        position: 1,
        artistName: "Pavement",
        title: "Crooked Rain, Crooked Rain",
        year: 1994,
        kind: "album",
        status: "listened",
        marked: false,
        albumId: ALBUM,
        albumTitle: null,
      },
      {
        id: "e2",
        position: 2,
        artistName: "Liz Phair",
        title: "Exile in Guyville",
        year: 1993,
        kind: "album",
        status: "listen_list",
        marked: false,
        albumId: null,
        albumTitle: null,
      },
      {
        id: "e3",
        position: 3,
        artistName: "Sonic Youth",
        title: "Daydream Nation",
        year: 1988,
        kind: "album",
        status: "in_library",
        marked: false,
        albumId: null,
        albumTitle: null,
      },
      {
        id: "e4",
        position: 4,
        artistName: "Slint",
        title: "Spiderland",
        year: null,
        kind: "album",
        status: "missing",
        marked: false,
        albumId: null,
        albumTitle: null,
      },
    ],
    ...overrides,
  };
}

describe("Lists", () => {
  it("is in the sidebar and shows each list with its progress", async () => {
    vi.mocked(listLists).mockResolvedValue([
      {
        id: LIST,
        name: "100 Best Indie Rock Albums",
        sourceUrl: "https://www.pitchfork.com/story/the-100-best/",
        progress: { total: 100, listened: 37, onListenList: 12, tracks: 0 },
      },
    ]);
    renderApp("/lists");
    expect(screen.getByRole("link", { name: "Lists" })).toHaveAttribute("aria-current", "page");
    const card = await screen.findByRole("link", { name: /100 Best Indie Rock Albums/ });
    expect(card).toHaveAttribute("href", `/lists/${LIST}`);
    expect(within(card).getByText("100 albums · from pitchfork.com")).toBeInTheDocument();
    expect(within(card).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "37");
    expect(within(card).getByText("12 more on your Listen List")).toBeInTheDocument();
  });

  it("explains an empty page and creates a list by name", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    vi.mocked(getList).mockResolvedValue(
      detail({ entries: [], progress: { total: 0, listened: 0, onListenList: 0, tracks: 0 } }),
    );
    renderApp("/lists");
    expect(await screen.findByText("No lists yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "New list" }));
    const dialog = await screen.findByRole("dialog", { name: "New list" });
    await userEvent.type(within(dialog).getByLabelText("List name"), "Summer");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create list" }));
    expect(createList).toHaveBeenCalledWith("Summer", null);
    expect(
      await screen.findByRole("heading", { level: 1, name: "100 Best Indie Rock Albums" }),
    ).toBeInTheDocument();
  });

  it("shows every album's state; only the Collection counts toward progress", async () => {
    vi.mocked(getList).mockResolvedValue(detail());
    renderApp(`/lists/${LIST}`);
    const entries = await screen.findByRole("list", {
      name: "Albums in 100 Best Indie Rock Albums",
    });
    const rows = within(entries).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(within(at(rows, 0)).getByText("Listened")).toBeInTheDocument();
    expect(
      within(at(rows, 0)).getByRole("link", { name: "Crooked Rain, Crooked Rain" }),
    ).toHaveAttribute("href", `/albums/${ALBUM}`);
    expect(within(at(rows, 1)).getByText("On Listen List")).toBeInTheDocument();
    expect(within(at(rows, 2)).getByText("In library")).toBeInTheDocument();
    expect(within(at(rows, 3)).getByText("Not in library")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Listened" })).toHaveAttribute(
      "aria-valuetext",
      "1 of 4 (25%)",
    );
    // Only albums that aren't listened to or already on the Listen List offer the button.
    expect(within(at(rows, 0)).queryByRole("button", { name: /Add to Listen List/ })).toBeNull();
    expect(within(at(rows, 1)).queryByRole("button", { name: /Add to Listen List/ })).toBeNull();
    expect(
      within(at(rows, 2)).getByRole("button", { name: /Add to Listen List/ }),
    ).toBeInTheDocument();
  });

  it("adds an album that is already in the library straight away", async () => {
    vi.mocked(getList).mockResolvedValue(detail());
    renderApp(`/lists/${LIST}`);
    const row = at([(await screen.findByText("Daydream Nation")).closest("li")], 0);
    await userEvent.click(within(row).getByRole("button", { name: /Add to Listen List/ }));
    expect(addEntryToListenList).toHaveBeenCalledWith("e3");
    expect(await screen.findByText("Added 1 album to your Listen List.")).toHaveAttribute(
      "role",
      "status",
    );
    expect(searchAlbums).not.toHaveBeenCalled();
  });

  it("adds the unlistened albums in the library and says the rest need a match", async () => {
    vi.mocked(getList).mockResolvedValue(detail());
    renderApp(`/lists/${LIST}`);
    await userEvent.click(
      await screen.findByRole("button", { name: "Add unlistened to Listen List" }),
    );
    expect(addUnlistenedToListenList).toHaveBeenCalledWith(LIST);
    expect(
      await screen.findByText(
        /Added 1 album to your Listen List. 1 album aren’t in your library yet/,
      ),
    ).toBeInTheDocument();
  });

  it("finds albums that aren't in the library on MusicBrainz for review, creating nothing", async () => {
    vi.mocked(getList).mockResolvedValue(detail());
    const { router } = renderApp(`/lists/${LIST}`);
    await userEvent.click(
      await screen.findByRole("button", { name: "Find 1 album on MusicBrainz…" }),
    );
    expect(reviewMissingOnMusicBrainz).toHaveBeenCalledWith(LIST);
    expect(router.state.location.pathname).toBe("/listen-list/import");
    expect(importRelease).not.toHaveBeenCalled();
  });

  it("matches one album that isn't in the library with review, then links it", async () => {
    vi.mocked(getList).mockResolvedValue(detail());
    const RG = "b1392450-e666-3926-a536-22c65f834433";
    const REL = "11111111-1111-4111-8111-111111111111";
    vi.mocked(searchAlbums).mockResolvedValue({
      value: {
        total: 1,
        offset: 0,
        candidates: [
          {
            id: RG,
            title: "Spiderland",
            disambiguation: null,
            primaryType: "Album",
            secondaryTypes: [],
            originalDate: { value: "1991-03-27", precision: "day", year: 1991 },
            artistCredit: [
              {
                artistId: "a1",
                artistName: "Slint",
                sortName: null,
                disambiguation: null,
                creditedName: null,
                joinPhrase: "",
              },
            ],
            score: 100,
            exactTitle: true,
            yearMatches: null,
          },
        ],
      },
      fetchedAt: "2026-09-01T10:00:00.000Z",
      source: "network",
    });
    vi.mocked(loadEditions).mockResolvedValue({
      value: {
        total: 1,
        truncated: false,
        editions: [
          {
            id: REL,
            title: "Spiderland",
            disambiguation: null,
            date: { value: "1991", precision: "year", year: 1991 },
            country: "US",
            status: "Official",
            formats: ["CD"],
            trackCount: 6,
          },
        ],
      },
      fetchedAt: "2026-09-01T10:00:00.000Z",
      source: "network",
    });
    vi.mocked(importRelease).mockResolvedValue({
      albumId: ALBUM,
      editionId: "e-new",
    } as Awaited<ReturnType<typeof importRelease>>);
    renderApp(`/lists/${LIST}`);
    const row = at([(await screen.findByText("Spiderland")).closest("li")], 0);
    await userEvent.click(within(row).getByRole("button", { name: /Add to Listen List/ }));
    const dialog = await screen.findByRole("dialog", { name: "Find “Spiderland”" });
    // Prefilled and searched, but nothing is chosen for the user.
    expect(searchAlbums).toHaveBeenCalledWith(
      { title: "Spiderland", artist: "Slint" },
      expect.anything(),
    );
    expect(importRelease).not.toHaveBeenCalled();
    await userEvent.click(await within(dialog).findByRole("radio", { name: /1991 · Album/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Add to Listen List" }));
    expect(importRelease).toHaveBeenCalledWith(
      expect.objectContaining({ releaseGroupId: RG, releaseId: REL, addToListenList: true }),
    );
    expect(linkListEntry).toHaveBeenCalledWith("e4", ALBUM);
    expect(await screen.findByText("Added “Spiderland” to your Listen List.")).toBeInTheDocument();
  });

  it("disables the bulk button with a visible reason when nothing is left to add", async () => {
    vi.mocked(getList).mockResolvedValue(
      detail({
        entries: detail().entries.slice(0, 2),
        progress: { total: 2, listened: 1, onListenList: 1, tracks: 0 },
      }),
    );
    renderApp(`/lists/${LIST}`);
    const button = await screen.findByRole("button", { name: "Add unlistened to Listen List" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByText("Every album is already listened to or on your Listen List."),
    ).toBeInTheDocument();
  });

  it("adds an album by hand", async () => {
    vi.mocked(getList).mockResolvedValue(detail());
    renderApp(`/lists/${LIST}`);
    await userEvent.click(await screen.findByRole("button", { name: "Add album" }));
    const dialog = await screen.findByRole("dialog", { name: "Add an album to this list" });
    await userEvent.type(within(dialog).getByLabelText("Artist"), "Bedhead");
    await userEvent.type(within(dialog).getByLabelText("Album title"), "WhatFunLifeWas");
    await userEvent.type(within(dialog).getByLabelText("Year (optional)"), "1994");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add album" }));
    expect(addListEntries).toHaveBeenCalledWith(LIST, [
      { artistName: "Bedhead", title: "WhatFunLifeWas", year: 1994 },
    ]);
  });

  it("reads a web page, shows what it found, and only then creates the list", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    vi.mocked(getList).mockResolvedValue(detail());
    vi.mocked(previewListImport).mockResolvedValue({
      name: "The 100 Best Indie Rock Albums of All Time",
      sourceUrl: "https://pitchfork.com/story/the-100-best/",
      imageUrl: null,
      summary: null,
      entries: [
        {
          artistName: "Pavement",
          title: "Crooked Rain, Crooked Rain",
          year: 1994,
          position: 1,
          kind: "album",
        },
        {
          artistName: "Liz Phair",
          title: "Exile in Guyville",
          year: 1993,
          position: 2,
          kind: "album",
        },
      ],
    });
    renderApp("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Import from web page" }));
    const dialog = await screen.findByRole("dialog", { name: "Import a list from a web page" });
    await userEvent.type(
      within(dialog).getByLabelText("Web address"),
      "https://pitchfork.com/story/the-100-best/",
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Read page" }));
    expect(previewListImport).toHaveBeenCalledWith("https://pitchfork.com/story/the-100-best/");
    expect(await within(dialog).findByText(/Found 2 albums/)).toBeInTheDocument();
    expect(createList).not.toHaveBeenCalled();
    expect(within(dialog).getByLabelText("List name")).toHaveValue(
      "The 100 Best Indie Rock Albums of All Time",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create list with 2 albums" }),
    );
    expect(createList).toHaveBeenCalledWith(
      "The 100 Best Indie Rock Albums of All Time",
      "https://pitchfork.com/story/the-100-best/",
      expect.arrayContaining([
        expect.objectContaining({ title: "Exile in Guyville", position: 2 }),
      ]),
      null,
    );
  });

  it("reports an address that can't be imported and saves nothing", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    const { NativeError } = await import("../../transport/native");
    vi.mocked(previewListImport).mockRejectedValue(
      new NativeError("validation", "That address isn’t supported."),
    );
    renderApp("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Import from web page" }));
    const dialog = await screen.findByRole("dialog", { name: "Import a list from a web page" });
    await userEvent.type(within(dialog).getByLabelText("Web address"), "https://example.com/x");
    await userEvent.click(within(dialog).getByRole("button", { name: "Read page" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("isn’t supported");
    expect(createList).not.toHaveBeenCalled();
  });

  it("reads a Spotify playlist CSV, shows the grouping, and only then creates the list", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    vi.mocked(getList).mockResolvedValue(detail());
    vi.mocked(previewPlaylistCsv).mockResolvedValue({
      name: "road trip",
      sourceUrl: null,
      imageUrl: null,
      summary: "Grouped 3 tracks into 2 albums.",
      entries: [
        { artistName: "Pavement", title: "Crooked Rain", year: 1994, position: 1, kind: "album" },
        { artistName: "Doves", title: "Rapture", year: 2020, position: 2, kind: "album" },
      ],
    });
    renderApp("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Import Spotify playlist" }));
    const dialog = await screen.findByRole("dialog", { name: "Import a Spotify playlist" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Choose CSV file" }));
    expect(await within(dialog).findByText("Found 2 albums.")).toBeInTheDocument();
    expect(within(dialog).getByText("Grouped 3 tracks into 2 albums.")).toBeInTheDocument();
    expect(createList).not.toHaveBeenCalled();
    expect(within(dialog).getByLabelText("List name")).toHaveValue("road trip");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create list with 2 albums" }),
    );
    expect(createList).toHaveBeenCalledWith(
      "road trip",
      null,
      expect.arrayContaining([expect.objectContaining({ title: "Rapture", position: 2 })]),
      null,
    );
  });

  it("reads only the singles of a playlist when asked, and keeps each single's album", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    vi.mocked(getList).mockResolvedValue(detail());
    vi.mocked(previewPlaylistCsv).mockResolvedValue({
      name: "my singles",
      sourceUrl: null,
      imageUrl: null,
      summary: "Found 2 singles among 5 tracks.",
      entries: [
        {
          artistName: "Doves",
          title: "Genesis",
          year: 2020,
          position: 1,
          kind: "track",
          albumTitle: "Genesis",
        },
        {
          artistName: "Ada",
          title: "Cola",
          year: 2021,
          position: 2,
          kind: "track",
          albumTitle: "Cola",
        },
      ],
    });
    renderApp("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Import Spotify playlist" }));
    const dialog = await screen.findByRole("dialog", { name: "Import a Spotify playlist" });
    await userEvent.click(within(dialog).getByRole("radio", { name: /Singles only/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Choose CSV file" }));
    expect(previewPlaylistCsv).toHaveBeenCalledWith("singles");
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Create list with 2 singles" }),
    );
    expect(createList).toHaveBeenCalledWith(
      "my singles",
      null,
      expect.arrayContaining([
        expect.objectContaining({ title: "Genesis", kind: "track", albumTitle: "Genesis" }),
      ]),
      null,
    );
  });

  it("groups a list by artist, album, year or title and back to list order", async () => {
    const track = (id: string, position: number, artist: string, title: string, year: number) => ({
      id,
      position,
      artistName: artist,
      title,
      year,
      kind: "track" as const,
      status: "track" as const,
      marked: false,
      albumId: null,
      albumTitle: title,
    });
    vi.mocked(getList).mockResolvedValue(
      detail({
        progress: { total: 3, listened: 0, onListenList: 0, tracks: 3 },
        entries: [
          track("t1", 1, "Doves", "Genesis", 2020),
          track("t2", 2, "Ada", "Cola", 2021),
          track("t3", 3, "Doves", "Black and White Town", 2005),
        ],
      }),
    );
    renderApp(`/lists/${LIST}`);
    const groupBy = await screen.findByRole("combobox", { name: "Group by" });
    expect(screen.queryByRole("heading", { level: 2, name: /Doves/ })).not.toBeInTheDocument();

    await userEvent.selectOptions(groupBy, "Artist");
    const doves = screen.getByRole("heading", { level: 2, name: /Doves/ });
    expect(doves).toHaveTextContent("2");
    expect(
      within(screen.getByRole("region", { name: "Doves" })).getAllByRole("listitem"),
    ).toHaveLength(2);
    expect(screen.getByRole("heading", { level: 2, name: /Ada/ })).toBeInTheDocument();

    await userEvent.selectOptions(groupBy, "Release year");
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.firstChild?.textContent),
    ).toEqual(["2021", "2020", "2005"]);

    await userEvent.selectOptions(groupBy, "Title (A–Z)");
    expect(screen.getByRole("heading", { level: 2, name: /^B/ })).toBeInTheDocument();

    await userEvent.selectOptions(groupBy, "List order");
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });

  it("does nothing when the playlist file dialog is cancelled", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    vi.mocked(previewPlaylistCsv).mockResolvedValue(null);
    renderApp("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Import Spotify playlist" }));
    const dialog = await screen.findByRole("dialog", { name: "Import a Spotify playlist" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Choose CSV file" }));
    expect(previewPlaylistCsv).toHaveBeenCalledTimes(1);
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Choose CSV file" })).toBeInTheDocument();
    expect(createList).not.toHaveBeenCalled();
  });

  it("reports a CSV that isn't a playlist export and saves nothing", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    const { NativeError } = await import("../../transport/native");
    vi.mocked(previewPlaylistCsv).mockRejectedValue(
      new NativeError("validation", "This doesn’t look like a Spotify playlist export."),
    );
    renderApp("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Import Spotify playlist" }));
    const dialog = await screen.findByRole("dialog", { name: "Import a Spotify playlist" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Choose CSV file" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Spotify playlist export");
    expect(createList).not.toHaveBeenCalled();
  });

  it("adds a playlist's albums to an existing list, skipping ones it has", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    vi.mocked(getList).mockResolvedValue(detail());
    vi.mocked(addListEntries).mockResolvedValue({ added: 1, duplicates: 1 });
    vi.mocked(previewPlaylistCsv).mockResolvedValue({
      name: "road trip",
      sourceUrl: null,
      imageUrl: null,
      summary: null,
      entries: [
        { artistName: "Pavement", title: "Crooked Rain", year: 1994, position: 1, kind: "album" },
        { artistName: "Doves", title: "Rapture", year: 2020, position: 2, kind: "album" },
      ],
    });
    renderApp(`/lists/${LIST}`);
    await userEvent.click(await screen.findByRole("button", { name: "Import Spotify playlist" }));
    const dialog = await screen.findByRole("dialog", { name: /Import albums into/ });
    await userEvent.click(within(dialog).getByRole("button", { name: "Choose CSV file" }));
    await userEvent.click(await within(dialog).findByRole("button", { name: "Add 2 albums" }));
    expect(addListEntries).toHaveBeenCalledWith(LIST, [
      {
        artistName: "Pavement",
        title: "Crooked Rain",
        year: 1994,
        kind: "album",
        albumTitle: null,
      },
      { artistName: "Doves", title: "Rapture", year: 2020, kind: "album", albumTitle: null },
    ]);
    expect(await screen.findByText(/1 already in this list/)).toBeInTheDocument();
  });
  it("puts lists imported from NTS in their own collapsible section", async () => {
    const summary = (id: string, name: string, sourceUrl: string | null, tracks: number) => ({
      id,
      name,
      sourceUrl,
      progress: { total: tracks > 0 ? tracks : 10, listened: 0, onListenList: 0, tracks },
    });
    vi.mocked(listLists).mockResolvedValue([
      summary("a", "Pitchfork ranking", "https://pitchfork.com/story/x/", 0),
      summary("b", "100 Elements — 2026-10-09", "https://www.nts.live/shows/s/episodes/e", 34),
      summary("c", "Hand made", null, 0),
      // Only the real NTS host counts, not a lookalike.
      summary("d", "Lookalike", "https://nts.live.example.com/x", 0),
    ]);
    renderApp("/lists");
    const toggle = await screen.findByRole("button", { name: /^NTS/ });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const nts = screen.getByRole("list", { name: "NTS" });
    const card = within(nts).getByRole("link", { name: /100 Elements/ });
    expect(within(card).getByText("34 tracks · from nts.live")).toBeInTheDocument();
    expect(within(card).getByRole("progressbar")).toHaveAttribute("aria-valuemax", "34");
    // The other lists stay in the main grid.
    const main = screen.getByRole("list", { name: "Lists" });
    expect(within(main).getAllByRole("link")).toHaveLength(3);
    expect(within(main).getByRole("link", { name: /Lookalike/ })).toBeInTheDocument();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: /100 Elements/ })).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(screen.getByRole("link", { name: /100 Elements/ })).toBeInTheDocument();
  });

  it("reads an NTS episode as tracks and saves them as track entries", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    vi.mocked(getList).mockResolvedValue(detail());
    const url = "https://www.nts.live/shows/s/episodes/e";
    vi.mocked(previewListImport).mockResolvedValue({
      name: "Show — 2026-10-09",
      sourceUrl: url,
      imageUrl: COVER,
      summary: "2 tracks without a known artist were skipped.",
      entries: [
        { artistName: "Biggavell", title: "So Hard", year: null, position: 1, kind: "track" },
        { artistName: "Aphex Twin", title: "Xtal", year: null, position: 2, kind: "track" },
      ],
    });
    renderApp("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Import from web page" }));
    const dialog = await screen.findByRole("dialog", { name: "Import a list from a web page" });
    await userEvent.type(within(dialog).getByLabelText("Web address"), url);
    await userEvent.click(within(dialog).getByRole("button", { name: "Read page" }));
    expect(await within(dialog).findByText(/Found 2 tracks/)).toBeInTheDocument();
    expect(within(dialog).getByText(/without a known artist/)).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create list with 2 tracks" }),
    );
    expect(createList).toHaveBeenCalledWith(
      "Show — 2026-10-09",
      url,
      expect.arrayContaining([expect.objectContaining({ title: "Xtal", kind: "track" })]),
      COVER,
    );
  });

  it("puts an eye on the left of each track to mark it listened, and counts it", async () => {
    const track = (id: string, position: number, title: string, marked: boolean) => ({
      id,
      position,
      artistName: "Biggavell",
      title,
      year: null,
      kind: "track" as const,
      status: marked ? ("listened" as const) : ("track" as const),
      marked,
      albumId: null,
      albumTitle: null,
    });
    vi.mocked(listLists).mockResolvedValue([]);
    vi.mocked(getList).mockResolvedValue(
      detail({
        name: "Show — 2026-10-09",
        sourceUrl: "https://www.nts.live/shows/s/episodes/e",
        progress: { total: 2, listened: 1, onListenList: 0, tracks: 2 },
        entries: [track("t1", 1, "So Hard", false), track("t2", 2, "Easy Does It", true)],
      }),
    );

    renderApp(`/lists/${LIST}`);
    expect(await screen.findByText("2 tracks · from nts.live")).toBeInTheDocument();
    // Progress counts the marked tracks.
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "2");

    const row = at([screen.getByText("So Hard").closest("li")], 0);
    // The eye is the first thing in the row, before the number.
    const eye = within(row).getByRole("button", { name: "Listened to: So Hard" });
    expect(eye).toHaveAttribute("aria-pressed", "false");
    expect(row.firstElementChild).toContainElement(eye);
    expect(within(row).getByText("Not listened")).toBeInTheDocument();
    await userEvent.click(eye);
    expect(markListEntry).toHaveBeenCalledWith("t1", true);

    // A marked track shows its eye pressed, and clicking it takes the mark away.
    const marked = at([screen.getByText("Easy Does It").closest("li")], 0);
    const pressed = within(marked).getByRole("button", { name: "Listened to: Easy Does It" });
    expect(pressed).toHaveAttribute("aria-pressed", "true");
    expect(within(marked).getByText("Listened")).toBeInTheDocument();
    await userEvent.click(pressed);
    expect(markListEntry).toHaveBeenCalledWith("t2", false);

    // Tracks have no album to add, and there is no album search for them.
    for (const li of [row, marked]) {
      expect(within(li).queryByRole("button", { name: /Add/ })).not.toBeInTheDocument();
    }
    expect(searchAlbums).not.toHaveBeenCalled();
  });

  it("shows the episode's cover on a list that has one, and nothing when it can't be had", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    vi.mocked(getList).mockResolvedValue(detail({ hasCover: true }));
    vi.mocked(fetchListCover).mockResolvedValueOnce("artwork://localhost/list%2Fabc?v=1");
    const { unmount } = renderApp(`/lists/${LIST}`);
    await waitFor(() => {
      expect(document.querySelector("img.artwork-image")).toHaveAttribute(
        "src",
        "artwork://localhost/list%2Fabc?v=1",
      );
    });
    expect(fetchListCover).toHaveBeenCalledWith(LIST, expect.any(AbortSignal));
    unmount();

    // Downloads off or offline: no cover and no error.
    vi.mocked(fetchListCover).mockRejectedValueOnce(new Error("artwork downloads are turned off"));
    renderApp(`/lists/${LIST}`);
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(document.querySelector("img.artwork-image")).toBeNull();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("doesn't ask for a cover when the list has none", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    vi.mocked(getList).mockResolvedValue(detail());
    vi.mocked(fetchListCover).mockClear();
    renderApp(`/lists/${LIST}`);
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(fetchListCover).not.toHaveBeenCalled();
  });
});

describe("Lists on a portrait phone", () => {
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

  it("keeps New list in the header and Import in a menu", async () => {
    vi.mocked(listLists).mockResolvedValue([]);
    renderApp("/lists");
    expect(await screen.findByText("No lists yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New list" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Import from web page" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "More list actions" }));
    expect(screen.getByRole("button", { name: "Import from web page" })).toBeInTheDocument();
  });

  it("shows a compact header and rows, with management and per-album actions in sheets", async () => {
    vi.mocked(getList).mockResolvedValue(detail());
    renderApp(`/lists/${LIST}`);
    expect(
      await screen.findByText("1 of 4 listened · 25% · 1 on your Listen List"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add unlistened to Listen List" }),
    ).toBeInTheDocument();
    for (const name of ["Rename", "Delete list", "Add album"]) {
      expect(screen.queryByRole("button", { name: name })).not.toBeInTheDocument();
    }
    await userEvent.click(screen.getByRole("button", { name: "List actions" }));
    const sheet = screen.getByRole("dialog", { name: "100 Best Indie Rock Albums" });
    for (const name of ["Add album", "Import from web page", "Rename", "Delete list"]) {
      expect(within(sheet).getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("offers per-album actions by state: add for a missing album, never for a listened one", async () => {
    vi.mocked(getList).mockResolvedValue(detail());
    renderApp(`/lists/${LIST}`);
    await userEvent.click(
      await screen.findByRole("button", { name: "Actions for Daydream Nation by Sonic Youth" }),
    );
    let sheet = screen.getByRole("dialog", { name: "Daydream Nation" });
    expect(within(sheet).getByRole("button", { name: "Add to Listen List" })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Add to Listen List" }));
    expect(addEntryToListenList).toHaveBeenCalledWith("e3");

    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Crooked Rain, Crooked Rain by Pavement" }),
    );
    sheet = screen.getByRole("dialog", { name: "Crooked Rain, Crooked Rain" });
    expect(
      within(sheet).queryByRole("button", { name: /Add to Listen List/ }),
    ).not.toBeInTheDocument();
    expect(within(sheet).getByRole("link", { name: "Open album" })).toBeInTheDocument();
  });
});
