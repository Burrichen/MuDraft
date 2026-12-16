import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  listLibrary,
  listTags,
  removeFromCollection,
  removeFromListenList,
  type ListItem,
  type ListResult,
} from "../services/library";
import { setAlbumRating } from "../services/ratings";
import { updatePreferences } from "../services/preferences";
import { renderApp } from "../test/renderApp";

vi.mock("../services/library", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/library")>()),
  listLibrary: vi.fn(),
  listTags: vi.fn(),
  removeFromListenList: vi.fn(),
  removeFromCollection: vi.fn(),
}));
vi.mock("../services/ratings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/ratings")>()),
  setAlbumRating: vi.fn(),
}));
vi.mock("../services/preferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/preferences")>()),
  updatePreferences: vi.fn(),
}));
vi.mock("../services/album", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/album")>()),
  artworkUrl: vi.fn(() => null),
  artworkPreference: vi.fn(() =>
    Promise.resolve({ allowed: false, cache: { files: 0, bytes: 0 } }),
  ),
}));
vi.mock("../services/health", () => ({ checkHealth: vi.fn(() => new Promise(() => undefined)) }));

const ASAP = {
  id: "00000000-0000-7000-8000-000000000001",
  name: "Listen ASAP",
  color: "#d4a017",
  builtin: true,
};
const ROAD = {
  id: "0190f5c3-0000-7000-8000-00000000000b",
  name: "Road trip",
  color: "#1d4ed8",
  builtin: false,
};

function item(n: number, over: Partial<ListItem> = {}): ListItem {
  return {
    lengthMs: null,
    albumId: `0190f5c3-0000-7000-8000-00000000000${String(n)}`,
    editionId: `0190f5c3-0000-7000-8000-0000000000e${String(n)}`,
    title: `Album ${String(n)}`,
    artists: [{ id: "0190f5c3-0000-7000-8000-0000000000a1", name: "Björk" }],
    credit: "Björk",
    originalYear: 1997,
    editionName: "Standard",
    editionCount: 1,
    genres: ["Electronic"],
    tags: [],
    addedAt: "2026-09-12T10:00:00.000Z",
    artwork: null,
    listening: { lastListened: null, listenCount: 0, undatedListens: 0, earlierUndated: false },
    rating: {
      effective: null,
      source: "unrated",
      explicit: null,
      calculated: null,
      ratedTracks: 0,
      totalTracks: 0,
    },
    ...over,
  };
}

const ITEMS = [
  item(1, {
    title: "Homogenic",
    tags: [ASAP, ROAD],
    rating: {
      effective: 7,
      source: "explicit",
      explicit: 7,
      calculated: null,
      ratedTracks: 0,
      totalTracks: 0,
    },
  }),
  item(2, { title: "Vespertine", tags: [ROAD] }),
];

const RESULT: ListResult = {
  items: ITEMS,
  total: 2,
  genres: [{ name: "Electronic", count: 2 }],
  tags: [
    { ...ASAP, count: 1 },
    { ...ROAD, count: 2 },
  ],
};

beforeEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  vi.mocked(listLibrary).mockResolvedValue(RESULT);
  vi.mocked(listTags).mockResolvedValue([]);
  vi.mocked(removeFromListenList).mockResolvedValue(1);
  vi.mocked(removeFromCollection).mockResolvedValue(1);
  vi.mocked(setAlbumRating).mockResolvedValue(ITEMS[0]?.rating as ListItem["rating"]);
});

const lastQuery = () => vi.mocked(listLibrary).mock.calls.at(-1)?.[1];

describe("Listen List on a portrait phone", () => {
  it("browses compact rows: no button rows, no genres, one ⋮ menu per album", async () => {
    renderApp("/listen-list");
    expect(await screen.findByText("Homogenic")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Listen List" })).toHaveAttribute(
      "data-layout",
      "compact",
    );
    expect(
      screen.queryByRole("button", { name: /Mark Homogenic listened/ }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("list", { name: "Listen List" })).queryByText(/Electronic/),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actions for Homogenic" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Rating for Homogenic: 3.5 stars/ }),
    ).toHaveTextContent("★ 3.5");
    expect(
      screen.getByRole("button", { name: /Rating for Vespertine: Unrated/ }),
    ).toHaveTextContent("☆ Rate");
  });

  it("switches to a two-column grid without touching the desktop preference", async () => {
    renderApp("/listen-list");
    await userEvent.click(await screen.findByRole("button", { name: "Switch to grid" }));
    const list = screen.getByRole("list", { name: "Listen List" });
    expect(list).toHaveAttribute("data-layout", "grid");
    expect(list).toHaveAttribute("data-dense");
    expect(updatePreferences).not.toHaveBeenCalledWith(
      expect.objectContaining({ albumLayout: "grid" }),
    );
    expect(window.localStorage.getItem("mudraft.mobileLayout")).toBe("grid");
  });

  it("keeps genres and tags out of the way until Filters is opened, then applies tag states", async () => {
    renderApp("/listen-list");
    await screen.findByText("Homogenic");
    expect(screen.queryByRole("group", { name: "Road trip filter" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = screen.getByRole("dialog", { name: "Filters" });
    await userEvent.click(
      within(within(sheet).getByRole("group", { name: "Road trip filter" })).getByRole("button", {
        name: "Has",
      }),
    );
    await userEvent.click(
      within(within(sheet).getByRole("group", { name: "Listen ASAP filter" })).getByRole("button", {
        name: "Hide",
      }),
    );
    await userEvent.click(within(sheet).getByRole("button", { name: /^Electronic/ }));
    expect(lastQuery()).toMatchObject({
      tagIds: [ROAD.id],
      excludedTagIds: [ASAP.id],
      genres: ["Electronic"],
    });
    expect(screen.getByRole("button", { name: "Filters (3)" })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Has", pressed: true })).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole("button", { name: "Clear all" }));
    expect(lastQuery()).toMatchObject({ tagIds: [], excludedTagIds: [], genres: [] });
    expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument();
  });

  it("puts album length in the Filters sheet, counts it, and removes it from its chip", async () => {
    renderApp("/listen-list");
    await screen.findByText("Homogenic");
    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = screen.getByRole("dialog", { name: "Filters" });
    await userEvent.selectOptions(within(sheet).getByLabelText("Album length"), "45–60 min");
    expect(lastQuery()).toMatchObject({ minMinutes: 45, maxMinutes: 60 });
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeInTheDocument();
    const chips = screen.getByRole("group", { name: "Active filters" });
    await userEvent.click(within(chips).getByRole("button", { name: /Length: 45–60 min/ }));
    expect(lastQuery()).not.toHaveProperty("minMinutes");
    expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument();
  });

  it("clears the search from the field and from an active filter chip", async () => {
    renderApp("/listen-list?genre=Electronic");
    await screen.findByText("Homogenic");
    const chips = screen.getByRole("group", { name: "Active filters" });
    await userEvent.click(within(chips).getByRole("button", { name: /Electronic/ }));
    expect(lastQuery()).toMatchObject({ genres: [] });
    await userEvent.type(screen.getByRole("searchbox", { name: "Search Listen List" }), "ves");
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByRole("searchbox", { name: "Search Listen List" })).toHaveValue("");
  });

  it("offers state-dependent actions in a sheet and confirms before removing", async () => {
    renderApp("/listen-list");
    await userEvent.click(await screen.findByRole("button", { name: "Actions for Homogenic" }));
    const sheet = screen.getByRole("dialog", { name: "Homogenic" });
    for (const name of [
      "Open album",
      "Mark listened",
      "Rate album",
      "Add to Next Up",
      "Manage tags",
      "Remove from Listen List",
    ]) {
      expect(within(sheet).getByText(name)).toBeInTheDocument();
    }
    await userEvent.click(within(sheet).getByRole("button", { name: "Remove from Listen List" }));
    expect(removeFromListenList).not.toHaveBeenCalled();
    const confirm = screen.getByRole("dialog", { name: "Remove from Listen List?" });
    await userEvent.click(within(confirm).getByRole("button", { name: "Remove" }));
    expect(removeFromListenList).toHaveBeenCalledWith([ITEMS[0]?.albumId]);
  });

  it("has no Listen List-only actions on the Collection", async () => {
    renderApp("/collection");
    await userEvent.click(await screen.findByRole("button", { name: "Actions for Homogenic" }));
    const sheet = screen.getByRole("dialog", { name: "Homogenic" });
    expect(within(sheet).queryByText("Mark listened")).not.toBeInTheDocument();
    expect(within(sheet).queryByText("Add to Next Up")).not.toBeInTheDocument();
    expect(within(sheet).getByText("Remove from Collection")).toBeInTheDocument();
  });

  it("rates by whole star, half star, zero and clear, keeping zero distinct from unrated", async () => {
    renderApp("/listen-list");
    await userEvent.click(await screen.findByRole("button", { name: /Rating for Vespertine/ }));
    const sheet = screen.getByRole("dialog", { name: "Rate Vespertine" });
    expect(within(sheet).getByRole("status")).toHaveTextContent("Unrated");
    expect(within(sheet).getByRole("button", { name: "Clear rating" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    const edition = ITEMS[1]?.editionId;

    await userEvent.click(within(sheet).getByRole("button", { name: "3 stars" }));
    expect(setAlbumRating).toHaveBeenLastCalledWith(edition, 6);
    await userEvent.click(within(sheet).getByRole("button", { name: "Half a star more" }));
    expect(setAlbumRating).toHaveBeenLastCalledWith(edition, 7);
    await userEvent.click(within(sheet).getByRole("button", { name: "Rate 0 stars" }));
    expect(setAlbumRating).toHaveBeenLastCalledWith(edition, 0);
    await userEvent.click(within(sheet).getByRole("button", { name: "Clear rating" }));
    expect(setAlbumRating).toHaveBeenLastCalledWith(edition, null);
  });
});

describe("Desktop is unchanged", () => {
  it("keeps the desktop controls in a narrow, tall window driven by a mouse", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: !query.includes("pointer: coarse"),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    renderApp("/listen-list");
    expect(
      await screen.findByRole("button", { name: "Mark Homogenic listened" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Grid" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Actions for Homogenic" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Filters" })).not.toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Listen List" })).not.toHaveAttribute("data-dense");
    expect(screen.getByRole("complementary", { name: "Sidebar" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "More" })).not.toBeInTheDocument();
  });
});
