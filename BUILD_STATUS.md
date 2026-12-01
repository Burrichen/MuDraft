# BUILD_STATUS

## Completed steps

- **Foundation → 1.4.0** (published): Tauri 2.12/React 19/TS 6/Vite 8 (Node 24.21.0, Rust 1.97.1); spec §§1–7, GitHub sync, signed updates, schema v14–v16.
- **Update 1 — Lists** (§11), **1.5.0** (published): schema v17, Pitchfork importer, lists in export and sync.
- **Android APK** (`docs/ANDROID.md`), merged: no Stats, Lists included.
- **Vault integration, steps 1–2**: spec §12, `docs/VAULT_READ_CONTRACT.md`, `tests/vault_contract.rs`; `../The-Vault` changes uncommitted. No app code changed.
- **Spotify playlist CSV** (branch `feature/spotify-playlist-csv`, unmerged): albums only.
- **Rating ticks listened** (same branch, uncommitted): rating a track on a Listen List album ticks it (`ratings::set_track`).
- **NTS episode import** (same branch, uncommitted): tracklist → track entries (schema v18); collapsible NTS section; episode picture as list cover (schema v19, artwork cache, consent-gated); eye on the left marks a track listened (v20). Track-to-album adding was tried and removed.

## Checks run

- Playlist CSV and NTS: typecheck, eslint, 291 web tests, rustfmt, clippy, all Rust tests; cover URL fetched with curl.
- Not run: real Exportify file, live NTS in the app (API shape checked with curl only), native E2E, macOS by hand, live Pitchfork, APK on a phone.

## Notes

- `npm test` from PowerShell; `CARGO_BUILD_JOBS=2`.
- Android signing key: `~/.mudraft-android/` and `ANDROID_KEYSTORE_*` secrets. Back up.

## Blockers

- First real in-app update (1.4.0 → next) unverified.
- `docs/RELEASE_BLOCKERS.md`: two-computer acceptance, real GitHub sync pending.

## Next step

Vault reads Lists (contract first). Commit both repos.
