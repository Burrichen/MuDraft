import { useId, useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { FilterBubble } from "../../components/Filters";
import type { MobileLayout } from "../../app/useMobileLayout";
import type { SortOrder } from "../../services/library";
import { LENGTH_BANDS } from "./lengthBands";

export type TagState = "any" | "has" | "not";

interface Named {
  name: string;
  count: number;
}

export interface MobileControlsProps {
  title: string;
  searchInput: string;
  onSearch: (value: string) => void;
  sort: SortOrder;
  sorts: readonly { value: SortOrder; label: string }[];
  onSort: (sort: SortOrder) => void;
  layout: MobileLayout;
  onLayout: (layout: MobileLayout) => void;
  selecting: boolean;
  onToggleSelecting: () => void;
  genres: readonly Named[];
  selectedGenres: readonly string[];
  onToggleGenre: (name: string) => void;
  tags: readonly (Named & { id: string })[];
  tagState: (id: string) => TagState;
  onTagState: (id: string, state: TagState) => void;
  /** The chosen album length band id, or "" for any. */
  length: string;
  onLength: (id: string | null) => void;
  /** Removable chips for what is filtering the list (genres, tags, drill-downs). */
  chips: readonly { key: string; label: string }[];
  onRemoveChip: (key: string) => void;
  /** Filters in force, not counting the search text. */
  filterCount: number;
  filtering: boolean;
  matching: number;
  total: number;
  onClear: () => void;
}

const TAG_STATES: readonly { state: TagState; label: string }[] = [
  { state: "any", label: "Any" },
  { state: "has", label: "Has" },
  { state: "not", label: "Hide" },
];

/**
 * The phone's search and filter bar: search, then Filters (n), sort and layout on one row.
 * Genres and tags live in a sheet instead of above the albums.
 */
export function MobileLibraryControls(p: MobileControlsProps) {
  const [open, setOpen] = useState(false);
  const searchId = useId();
  const sortId = useId();
  const lengthId = useId();
  return (
    <div className="m-controls">
      <div className="m-search">
        <label htmlFor={searchId} className="visually-hidden">
          Search {p.title}
        </label>
        <input
          id={searchId}
          type="search"
          enterKeyHint="search"
          className="tag-picker-input"
          placeholder="Search albums or artists"
          value={p.searchInput}
          onChange={(e) => {
            p.onSearch(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur(); // dismisses the keyboard
          }}
        />
        {p.searchInput !== "" && (
          <button
            type="button"
            className="m-search-clear"
            aria-label="Clear search"
            onClick={() => {
              p.onSearch("");
            }}
          >
            ×
          </button>
        )}
      </div>
      <div className="m-toolbar">
        <Button
          aria-haspopup="dialog"
          onClick={() => {
            setOpen(true);
          }}
        >
          {p.filterCount > 0 ? `Filters (${String(p.filterCount)})` : "Filters"}
        </Button>
        <label htmlFor={sortId} className="visually-hidden">
          Sort
        </label>
        <select
          id={sortId}
          className="import-select m-sort"
          value={p.sort}
          onChange={(e) => {
            p.onSort(e.target.value as SortOrder);
          }}
        >
          {p.sorts.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <Button
          aria-label={p.layout === "compact" ? "Switch to grid" : "Switch to list"}
          onClick={() => {
            p.onLayout(p.layout === "compact" ? "grid" : "compact");
          }}
        >
          {p.layout === "compact" ? "Grid" : "List"}
        </Button>
        <Button aria-pressed={p.selecting} onClick={p.onToggleSelecting}>
          {p.selecting ? "Done" : "Select"}
        </Button>
      </div>
      {p.chips.length > 0 && (
        <div className="filter-bubbles m-chips" role="group" aria-label="Active filters">
          {p.chips.map((c) => (
            <FilterBubble
              key={c.key}
              label={`${c.label} ×`}
              pressed
              onToggle={() => {
                p.onRemoveChip(c.key);
              }}
            />
          ))}
        </div>
      )}
      <p className="m-count" role="status">
        {p.filtering
          ? `${String(p.matching)} of ${String(p.total)} albums`
          : `${String(p.total)} album${p.total === 1 ? "" : "s"}`}
        {p.filtering && (
          <>
            {" · "}
            <button type="button" className="link-button" onClick={p.onClear}>
              Clear all
            </button>
          </>
        )}
      </p>
      <Dialog
        open={open}
        title="Filters"
        size="sheet"
        onClose={() => {
          setOpen(false);
        }}
        actions={
          <>
            <Button variant="ghost" onClick={p.onClear}>
              Clear all
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setOpen(false);
              }}
            >
              Show {p.matching} {p.matching === 1 ? "album" : "albums"}
            </Button>
          </>
        }
      >
        <div className="filter-sheet">
          <section>
            <h3 className="filter-sheet-title">
              <label htmlFor={lengthId}>Album length</label>
            </h3>
            <select
              id={lengthId}
              className="import-select"
              value={p.length}
              onChange={(e) => {
                p.onLength(e.target.value || null);
              }}
            >
              <option value="">Any length</option>
              {LENGTH_BANDS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </section>
          {p.genres.length === 0 && p.tags.length === 0 && (
            <p className="setting-hint">No genres or tags to filter by yet.</p>
          )}
          {p.genres.length > 0 && (
            <section aria-label="Genres">
              <h3 className="filter-sheet-title">Genres</h3>
              <div className="filter-bubbles">
                {p.genres.map((g) => (
                  <FilterBubble
                    key={g.name}
                    label={g.name}
                    count={g.count}
                    pressed={p.selectedGenres.includes(g.name)}
                    onToggle={() => {
                      p.onToggleGenre(g.name);
                    }}
                  />
                ))}
              </div>
            </section>
          )}
          {p.tags.length > 0 && (
            <section aria-label="Tags">
              <h3 className="filter-sheet-title">Tags</h3>
              <p className="setting-hint">Has: only albums with it. Hide: albums without it.</p>
              <ul className="tag-state-list">
                {p.tags.map((t) => {
                  const current = p.tagState(t.id);
                  return (
                    <li key={t.id} className="tag-state-row">
                      <span className="tag-state-name">
                        {t.name} <span className="filter-count">{t.count}</span>
                      </span>
                      <div
                        className="tag-state-choice"
                        role="group"
                        aria-label={`${t.name} filter`}
                      >
                        {TAG_STATES.map((o) => (
                          <button
                            key={o.state}
                            type="button"
                            aria-pressed={current === o.state}
                            data-state={o.state}
                            onClick={() => {
                              p.onTagState(t.id, o.state);
                            }}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </Dialog>
    </div>
  );
}
