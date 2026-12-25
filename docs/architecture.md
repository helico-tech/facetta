# Architecture

```
Facetta.app (one download)
├── Desktop window: Electrobun, using the web view built into macOS
├── Web UI: chat and canvases
├── Backend: model calls, tool calls, limits
├── SQLite: canvases and versions
└── agentgateway (child process, or your own via --gateway-url)
        └── MCP servers and wrapped REST APIs
```

## Parts

- **Backend** (`src/server`, TypeScript on Bun, Hono). Compiled with `bun build --compile` into one `facetta` program that also embeds the built UI. It starts agentgateway, filters tools to read-only, caps page size, and stores data in SQLite in `~/Library/Application Support/facetta`.
- **Web UI** (`src/ui`, React, Tailwind, shadcn/ui). Renders canvases from OpenUI Lang programs using the primitives in `canvas-library.tsx`: Stack, DataTable (TanStack Table), LineChart, Metric, Select, Button.
- **Contract** (`src/shared/api.ts`). Types and routes shared by backend and UI.
- **Gateway** (agentgateway v1.8.0, Apache 2.0, in `vendor/`, checksum-pinned in `scripts/vendor.sh`). One MCP endpoint for all servers. Tool names are always prefixed with the server name so adding a server never renames tools.
- **Desktop** (`desktop/`, Electrobun). A window around the local page.

## Ideas

- The agent designs, Facetta runs. A canvas is a program that includes its own queries and refresh intervals. Only the chat route calls the model.
- Editing sends only changed statements; the server merges them into the saved program so the rest stays byte-identical. Each save is a new version; undo creates a new version from an old one.
- Refresh is polling per query, paused while the canvas is closed.
- Version 1 is view-only; confirmation for changing tools is designed for later.

See `PRODUCT.md` for decisions and milestones.
