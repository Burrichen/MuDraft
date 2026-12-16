# MuDraft — Project Spec

MuDraft (MusicDraft) is a local-first desktop music backlog, one-album picker, and personal collection/review app. Sections 1–8 are the product contract; later steps refine implementation details without changing it.

## 1. Platform and design

- Tauri 2, React, TypeScript, Vite. SQLite accessed only through narrow Rust commands.
- No hosted backend, accounts, telemetry, subscription, or runtime Node server. Optional GitHub sync (§7) uses the user's own GitHub account and private repository.
- Sleek dark UI inspired by FDraft: collapsible sidebar, artwork cards, restrained motion.
- Colour (supersedes the earlier navy/blue base): a neutral charcoal/grey app, after VS Code's default dark theme and FDraft, with blue accents only. Backgrounds, sidebar, cards, dialogs, inputs, and unselected bubbles stay grey (`#1E1E1E`, `#252526`, `#2D2D30`; borders `#3C3C3C`; text `#D4D4D4`/`#A6A6A6`). Blue (`#3794FF` family) is reserved for primary actions, links, focus rings, selected indicators, and progress fills; active nav/filter states may use restrained blue. No navy surfaces or broad blue gradients. Artwork, user tag colours, and success/warning/error colours are kept; Listen ASAP defaults to mustard yellow. Change colours only through shared theme tokens (`src/theme/tokens.css`), keeping WCAG AA contrast. No theme selector.
- Navigation: Listen List, Next Up, Collection, Lists (Update 1), Stats, Settings; nested Album, Artist and List pages. The sidebar footer shows the app version and storage status; Settings shows the version.
- Listen List and Collection tag bubbles cycle: only albums with the tag → albums without it (red, ✕) → off. Album pages have no About/description section.

## 2. Data

- Persistent artists, canonical albums, user-distinguished editions, edition tracklists, recording identities where known, global album tags, listen events, reviews, ratings, and metadata provenance.
- Standard and Deluxe editions may coexist when the user chooses; ordinary pressings must not create accidental duplicates.
- Artist credits support collaborations.

## 3. Acquisition

- Custom CSV is the only bulk-import format for albums; the one other file import is a Spotify playlist CSV into a list (§11). Manual creation and metadata search also work.
- MusicBrainz supplies metadata; Cover Art Archive supplies optional cached artwork. MusicBrainz is credited in Settings (Data sources, Metadata) only; elsewhere the UI says "online".
- Interviews, audiobooks, and audio dramas are out of scope: never offered in search, imported, or kept in artist catalogues.
- Match review and editable metadata are required.
- Normalize source genres into 2–3 useful broad genres where supported. Never invent missing facts.

## 4. Next Up

- Up to five Next Up slots at once. Each has its own method, choices, reroll pool, and current album; an album is the pick of at most one slot. Manual picks fill the lowest free slot, or ask which slot to replace when all five are in use.
- **Completely Random:** uniform selection from the Listen List.
- **Weighted Random:** uniform selection ONLY from albums with the built-in `Listen ASAP` tag. Do not change this to probability weighting or silently fall back. Every new library starts with `Listen ASAP`; the user may delete it (name fixed, colour editable), and it stays deleted, which makes Weighted Random unavailable.
- **Guided Recommendation:** one scrollable page with Decade, Genre, Tag. OR within a category, AND between categories. `Agnostic` is the default and is exclusive within its category. Offer represented decades, plus a current-year option when represented.
- Rerolls never repeat a result until that slot's session pool is exhausted.

## 5. Listening and ratings

- Collection allows direct manual additions and repeated listens without duplicate album entries.
- A full listen normally removes Listen List membership; this is configurable.
- Store real local listening dates; distinguish known dates from previously-listened history without dates.
- No Diary tab; Collection supports Recently Listened sorting.
- Album and track ratings: 0–5 in 0.5 steps. Zero is a rating, not unrated.
- Effective album rating: explicit album rating if set; otherwise the mean of rated tracks rounded to the nearest 0.5 (unrated tracks ignored).
- Keep written reviews and favourite tracks. Rating and listening are separate actions. One link between them: rating a track (zero stars included) on an album on the Listen List ticks that track as listened on the list's progress, the same tick as marking it by hand. It is progress only, not a logged listen; clearing a rating leaves the tick.

## 6. Artists and stats

- Artist pages: ranked discography; album and track completion bars with counts and percentages. Explain catalogue coverage and how editions are counted. Progress never counts library albums that are singles or live recordings (a single's songs still count through the albums they appear on); albums of unknown type count.
- Stats: equally prominent Listen List and Collection sections, including best-rated release year, genre, and artists.
- Stats "Top rated" rankings list the top 3 groups and consider only groups with at least 3 rated albums. A Rank by toggle switches them (and the rating-by-decade and genre tables) between album scores and individual track ratings; by tracks, each rated recording counts once per album and groups need rated tracks from at least 3 albums. Elsewhere, NO minimum sample sizes, Bayesian adjustments, or suppressed small-sample results; show counts without penalizing them. "Various Artists" is not counted as an artist.

## 7. Portability and release

- Profile export/import preserves all meaningful user data, relationships, overrides, settings, and optionally artwork.
- Core use works offline.
- Ship Windows x64 NSIS setup `.exe` and universal macOS `.dmg`.
- Signed in-app updates: at startup (and from Settings) check the latest GitHub release; when newer, show its short release notes and install only when the user confirms. Updates are verified against the bundled public key; failed checks stay silent.
- Native platform CI builds, honest signing status, and recoverable storage are required.
- Optional private GitHub sync (one person, several computers), manual only, from Settings → GitHub Sync (no background sync, no new sidebar page):
  - A separate, user-created private repository (suggested `MuDraft-Sync`), written only under `sync/` with a versioned format marker. Only an explicit, confirmed initialise writes to an empty repository; Sync treats uninitialised, unrelated, public, or newer-format repositories as setup errors, never overwriting them.
  - One fine-grained token per computer (that repository only, Contents read/write), kept in the OS secure store and used only from Rust.
  - A versioned, deterministic portable state (not a database copy); custom artwork as content-addressed assets; caches, credentials, paths, and window state excluded.
  - Deterministic three-way merge against the last common state; conflicting edits are returned for the user to resolve, never settled by clocks.
  - Discographies sync (fetched albums, tracklists, manual entries, exclusions, scope). Fetched online data is not a user edit: it merges by newest fetch and never needs resolving; exclusions, scope, and manual entries follow the rule above.
  - Backup before local changes, transactional apply, fast-forward-only commits; never force-push or rewrite history.
  - First sync previews both libraries and needs an explicit Upload, Download, or Merge choice; an existing library is never replaced silently.
  - Private storage is not end-to-end encryption.

## 8. Exclusions

External critic/community scores; RYM/Pitchfork score integrations (Update 1 only reads a ranked list from a Pitchfork page the user supplies, §11); Diary screen; streaming/playback integrations; playlists (Lists in §11 are not playlists); social features; challenges; events; streaks; hosted or automatic cloud sync (only the manual GitHub sync in §7); automatic updater.

## 9. Module map (planned)

- `src/` — React UI
  - `app/` shell, routing, sidebar; `theme/` design tokens
  - `features/` listen-list, next-up, collection, album, artist, stats, settings, import
  - `services/` typed, validated domain calls; `transport/` Tauri bridge (only IPC entry point)
- `src-tauri/src/` — Rust core
  - `commands/` narrow, validated Tauri commands
  - `db/` SQLite connection, migrations, transactions, backups
  - `domain/` ratings, dates, IDs, picker, stats, genre normalization (pure, unit-tested)
  - `library/` transactional persistence contracts (catalogue, personal data, selection, settings, provenance)
  - `import/` CSV parsing and match review; `metadata/` MusicBrainz + Cover Art Archive client and artwork cache
  - `portability/` profile export/import; `sync/` GitHub sync (state, merge, GitHub client, secure token store)
- `.github/workflows/` — native Windows/macOS build CI

## 10. Planned sequence

1. Documentation (this step).
2. Scaffold Tauri 2 + React + TS + Vite; pinned toolchain, lint/test/CI skeleton.
3. SQLite schema, migrations, storage safety/recovery.
4. Artists, albums, editions, tracks, tags: Rust commands + tests.
5. App shell, theme, navigation, Listen List UI.
6. Manual creation; MusicBrainz search, match review, artwork cache.
7. Custom CSV import with match review.
8. Next Up modes and session reroll pool.
9. Listening events, Collection, ratings, reviews, favourite tracks.
10. Album and Artist pages with completion/coverage.
11. Stats.
12. Settings and profile export/import.
13. Release packaging, signing status, CI artifacts.
14. Private GitHub sync: engine and safe merging (Prompt 22); sync UI and conflict resolution (Prompt 23).

## 11. Update 1 — Lists

- Sidebar page **Lists**: cards with a progress bar; a list page shows every album and whether it is listened to. Lists are tracking aids, not playlists: no playback and no sequencing.
- An entry is the list's own record (artist, title, year, rank). It is **listened** when a library album with the same title and artist is in the Collection, which is the only thing counted toward progress. Being on the Listen List is shown but never counted. Status is derived live; nothing is copied.
- Albums are added by hand, by importing a ranked list from a web page, or from a Spotify playlist exported to CSV (e.g. Exportify). The playlist CSV is read locally, with no Spotify account or network access: tracks are grouped into distinct albums (album artist preferred, first artist only), reissue wording such as "- Remastered 2009" or "(Deluxe Edition)" is trimmed from titles so they match the library, podcast episodes, local files and rows without an album are skipped, and the result is previewed before anything is saved. Tracks are not kept.
- Web import is native, https only, limited to Pitchfork pages and NTS episode links, previewed before anything is saved, and never overwrites existing data.
- An NTS episode (`nts.live/shows/…/episodes/…`) is read through NTS's public API. Its tracklist has artist and track title only, so each row becomes a **track** entry (an entry is an album or a track). Tracks are shown as written and never matched to library albums, so they have no album actions (no Listen List, no MusicBrainz search). Each track row has an eye on its left to mark it listened to (a stored mark on the entry, shown as pressed; clicking again removes it). Marked tracks count as listened, every entry counts in the list's progress bar, and albums can't be marked. Rows without a known artist are skipped and counted in the preview. Lists whose source is `nts.live` appear on the Lists page in their own collapsible **NTS** section; the section is derived from the source address, not stored. The episode's picture is the list's cover: only its address is stored (https, NTS image servers only), and the list page downloads it once into the artwork cache, only when artwork downloads are allowed and "Show artwork" is on (cache clearing removes it; it is not synced).
- "Add unlistened to Listen List" (whole list, or one album) puts albums already in the library on the Listen List and leaves listened or listed ones alone. An album not in the library is never created automatically: one album opens the MusicBrainz match dialog prefilled; the rest go through the existing CSV import review ("Find N on MusicBrainz"). Nothing is accepted without the user choosing the match, and matching reuses existing artists and albums by MusicBrainz ID, so nothing is duplicated. A reviewed match is linked back to its list entry even when its title is worded differently.
- Lists are included in profile export/import and GitHub sync. Deleting a list never touches albums, the Collection, or the Listen List.
- Album page: an extra edition can be deleted, but never the last one, and never one holding listens, ratings, liked tracks, or a review. Add-album shows no edition choice when MusicBrainz lists only one.

## 12. Vault read access

- The Vault (a separate local app on the same computer) may read MuDraft's library file read-only. This is the only integration: MuDraft gains no server, listener, inbox or write path for other apps, and does not know whether the Vault is running. Desktop only.
- The readable tables and columns, and the meanings the Vault relies on, are listed in `docs/VAULT_READ_CONTRACT.md`. A migration that changes any of them must update that page and `src-tauri/tests/vault_contract.rs` in the same change.
- Readers must check `PRAGMA user_version`: refuse versions older than they can read, read newer ones (the contract keeps the listed columns stable) and say clearly if a listed column is missing. Other tables are not part of the contract.
- Nothing is exported, copied or synced for the Vault; user data stays in MuDraft's own database, profile export and GitHub sync.
