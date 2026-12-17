# BUILD_STATUS

## Completed steps

- **Foundation → 1.4.0** (published): Tauri 2.12/React 19/TS 6/Vite 8 (Node 24.21.0, Rust 1.97.1); spec §§1–7, GitHub sync, signed updates, schema v14–v16.
- **Update 1 — Lists** (§11), 1.5.0 (published): schema v17, Pitchfork importer, reviewed MusicBrainz matches, lists in export and sync.
- **Android APK** (`docs/ANDROID.md`), merged: no Stats, Lists included.
- **Mobile overhaul, step 1** (branch `feat/mobile-overhaul`, from main): portrait phones (≤45rem) get a bottom bar (Listen List, Next Up, Collection, Lists, More) instead of the sidebar; `/more` holds Settings (and Stats on desktop) and the storage status. Liked is out of scope.
- **Mobile P1** (same branch): phone-only (portrait, ≤45rem, touch) compact rows, Filters sheet, ⋮ sheets, rating sheet. Desktop unchanged.
- **Mobile Next Up, Lists, Settings, Sync on More** (same branch).
- **Mobile album page** (same branch): rating and tracklist first, tap-to-rate stars, sticky rating, sheets, collapsed extras.

## Checks run

- Mobile step 1: typecheck, eslint, 316 web tests. Earlier: Rust and release checks passed.
- **1.6.0 prepared**: versions bumped, notes written, `npm run check` passed.
- Not run: mobile screenshots, native E2E, macOS by hand.

## Notes

- Run `npm test` from PowerShell, not Git Bash. Build Rust with `CARGO_BUILD_JOBS=2`.
- Android signing key: `~/.mudraft-android/`; CI uses `ANDROID_KEYSTORE_*`. Back up.

## Blockers

- **1.6.1 (release/1.6.1, draft via CI): Android token store fix in `sync/secrets.rs`**: fallback store when the default Keystore key is orphaned, and error text now names the failing step. Unverified on a device; the Android target can't be compiled here (no NDK). Build the APK and test Save token.
- First real in-app update (1.4.0 → next) is unverified.
- `docs/RELEASE_BLOCKERS.md`: two-computer acceptance and real GitHub sync pending.

## Next step

Test the 1.6.0 draft installers, publish by hand, then the remaining spec items.
