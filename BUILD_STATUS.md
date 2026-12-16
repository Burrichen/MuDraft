# BUILD_STATUS

## Completed steps

- **Foundation → 1.4.0** (published): Tauri 2.12/React 19/TS 6/Vite 8 (Node 24.21.0, Rust 1.97.1); spec §§1–7, GitHub sync, signed updates, schema v14–v16.
- **Update 1 — Lists** (§11), 1.5.0 (published): schema v17, Pitchfork importer, reviewed MusicBrainz matches, lists in export and sync.
- **Android APK** (`docs/ANDROID.md`), merged: no Stats, Lists included.
- **Mobile overhaul** (1.6.0, published): phone-only layout (portrait, ≤45rem, touch): bottom bar, compact rows, sheets, album page, Next Up, Lists, Settings, Sync on More. Desktop unchanged.

## Checks run

- 1.6.0: `npm run check` passed. Use `tsc -b` (not `tsc -p .`).
- **Spotify singles** (`feat/spotify-singles`, with the Spotify/NTS branch; schema v21 adds `list_entry.album_title`): singles import (guessed) and list grouping. Checks passed; no device.
- Not run: mobile screenshots, native E2E, macOS by hand.

## Notes

- Run `npm test` from PowerShell, not Git Bash. Build Rust with `CARGO_BUILD_JOBS=2`.
- Android signing key: `~/.mudraft-android/`; CI uses `ANDROID_KEYSTORE_*`. Back up.

## Blockers

- First real in-app update (1.4.0 → next) is unverified.
- `docs/RELEASE_BLOCKERS.md`: two-computer acceptance and real GitHub sync pending.

## Next step

Review these branches, then release.
