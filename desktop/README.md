# Facetta desktop window (Electrobun)

Milestone 1. `bun scripts/desktop.ts` (from the repo root) builds the UI, the compiled `facetta`, vendors agentgateway and
produces `dist/Facetta.app` (Apple silicon only). Electrobun 2.0.8 is fetched by `bunx`; this folder has its own `package.json`.

How it works (`src/bun/index.ts`):
- Picks a free port, starts `Contents/Resources/app/bin/facetta serve --port N --data-dir ~/Library/Application Support/facetta --gateway-bin .../agentgateway`, waits for `/api/health` (or `/`), then opens a window on `http://127.0.0.1:N` (not `views://`: the server only accepts that Host).
- Quit, SIGTERM or force-quit of the app all stop facetta and agentgateway. Force-quit is covered by a small `sh` watchdog that outlives the app, remembers facetta's children, and kills them.
- Second launch: `open` focuses the running app; a direct second launch exits through a pid file.
- Signing and notarizing run only when APPLE_SIGNING_IDENTITY, APPLE_ID, APPLE_TEAM_ID and APPLE_APP_PASSWORD are all set.
- Release zip and Homebrew cask: `homebrew/`.

Known limits: the window has no menu bar items beyond Electrobun's defaults; no Linux/Windows; the first launch of a freshly copied unsigned app can take several seconds while macOS scans the binaries.
If this app lives on an external volume, macOS may stall the launch; build and run from the internal disk.
