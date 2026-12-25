# Facetta: technical proof (milestone 0)

Proves that one compiled program can show an OpenUI canvas built from shadcn-style components, keep it in SQLite, and load its data through a bundled agentgateway. There is no AI in it yet.

## Run on an Apple silicon Mac

You need Bun 1.4 or newer.

```
bun install
bun run vendor       # downloads agentgateway and checks it
bun run build        # makes dist/facetta-darwin-arm64
./dist/facetta-darwin-arm64/facetta
```

It opens http://127.0.0.1:4747 with a table of 100,000 invented registrations. Press Ctrl+C to stop.

## Use your own MCP servers

Stop Facetta and edit `~/Library/Application Support/facetta/targets.json`. Entries use agentgateway's target format:

```json
[
  { "name": "demo", "builtin": "demo-mcp" },
  { "name": "files", "stdio": { "cmd": "npx", "args": ["-y", "@modelcontextprotocol/server-everything"] } },
  { "name": "remote", "mcp": { "host": "https://example.com/mcp" } }
]
```

Then start Facetta and open http://127.0.0.1:4747/api/tools. Only tools marked read-only are listed; others are refused. Tool names start with the server's name, such as `demo_list_registrations`.

To use a gateway you run yourself: `facetta --gateway-url http://127.0.0.1:3000/mcp`

## Where things are

- `src/ui/canvas-library.tsx`: the components an agent will be allowed to use
- `src/server/gateway.ts`: starts agentgateway, filters tools, limits page size
- `src/server/store.ts`: SQLite, and the hand-written demo canvas
- `src/server/demo-mcp.ts`: the demo data

Facetta is released under the MIT licence. Button and table are based on shadcn/ui (MIT). agentgateway is Apache 2.0.
