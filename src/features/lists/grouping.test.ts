import { describe, expect, it } from "vitest";
import type { ListEntry } from "../../services/lists";
import { groupEntries } from "./grouping";

let n = 0;
function entry(over: Partial<ListEntry>): ListEntry {
  n += 1;
  return {
    id: `e${String(n)}`,
    position: n,
    artistName: "Artist",
    title: `Title ${String(n)}`,
    year: null,
    kind: "track",
    status: "track",
    marked: false,
    albumId: null,
    albumTitle: null,
    ...over,
  };
}

const labels = (by: Parameters<typeof groupEntries>[1], items: ListEntry[]) =>
  groupEntries(items, by).map((g) => [g.label, g.entries.map((e) => e.title)]);

describe("groupEntries", () => {
  const list = [
    entry({
      position: 1,
      artistName: "The Doves",
      title: "Genesis",
      year: 2020,
      albumTitle: "Genesis",
    }),
    entry({ position: 2, artistName: "Ada", title: "Cola", year: 2021 }),
    entry({
      position: 3,
      artistName: "doves",
      title: "Black and White Town",
      year: 2005,
      albumTitle: "Some Cities",
    }),
    entry({
      position: 4,
      artistName: "Pavement",
      title: "Range Life",
      kind: "album",
      status: "listened",
    }),
  ];

  it("leaves one unlabelled group in list order", () => {
    const g = groupEntries(
      list.filter((e) => e.position === 3 || e.position === 1).reverse(),
      "order",
    );
    expect(g).toHaveLength(1);
    expect(g[0]?.label).toBeNull();
    expect(g[0]?.entries.map((e) => e.title)).toEqual(["Genesis", "Black and White Town"]);
  });

  it("groups by artist ignoring case and a leading The, alphabetically", () => {
    expect(labels("artist", list)).toEqual([
      ["Ada", ["Cola"]],
      ["The Doves", ["Genesis", "Black and White Town"]],
      ["Pavement", ["Range Life"]],
    ]);
  });

  it("groups by album, using an album entry as its own album and putting unknowns last", () => {
    expect(labels("album", list)).toEqual([
      ["Genesis", ["Genesis"]],
      ["Range Life", ["Range Life"]],
      ["Some Cities", ["Black and White Town"]],
      ["No album named", ["Cola"]],
    ]);
  });

  it("groups by release year, newest first, with unknown years last", () => {
    expect(labels("year", list)).toEqual([
      ["2021", ["Cola"]],
      ["2020", ["Genesis"]],
      ["2005", ["Black and White Town"]],
      ["Year unknown", ["Range Life"]],
    ]);
  });

  it("groups by the first letter of the title and sorts titles inside", () => {
    const more = [
      ...list,
      entry({ title: "The Cure", position: 5 }),
      entry({ title: "7 Seconds", position: 6 }),
    ];
    expect(labels("title", more)).toEqual([
      ["B", ["Black and White Town"]],
      ["C", ["Cola", "The Cure"]],
      ["G", ["Genesis"]],
      ["R", ["Range Life"]],
      ["#", ["7 Seconds"]],
    ]);
  });

  it("keeps an empty list as no groups when grouped", () => {
    expect(groupEntries([], "artist")).toEqual([]);
  });
});
