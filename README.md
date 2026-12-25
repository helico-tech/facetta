# Facetta

Describe the screen you want. An agent builds it from your own tools and data, and it stays there, live, until you change it.

Facetta is a local Mac app with a chat and a set of saved canvases (a table with filters, a set of charts). The agent designs each canvas once. After that Facetta runs it without the agent: opening, refreshing, paging and filtering never call the model.

> **Status: early development, not released.** Facetta is being built toward a first public release (version 1). This README describes version 1; parts of it may not be in the build you have. See `PRODUCT.md` for the plan and what is and isn't done. The Homebrew tap is **not published yet**.

## What it does (version 1)

- Chat to create and edit a canvas. Edits keep the parts you did not ask to change.
- Save, list, open, rename, delete, and undo to an earlier version.
- Pieces the agent can use: Stack, DataTable, LineChart, Metric, Select, Button. The agent never writes code that runs in your browser.
- Data comes from MCP tools behind one gateway (agentgateway). Add a tool to the gateway and it can be used without a new Facetta build.
- Claude (Anthropic API) or any suitable model through OpenRouter, one at a time.
- **View only.** Only tools marked read-only are offered, and a direct call to any other tool is refused.

## Install

Planned: one Homebrew cask from our own tap, Apple silicon only.

```
brew install --cask <tap>/facetta
```

`<tap>` is a placeholder. The tap does not exist yet, so this command will not work today. Until it is published, build from source (below). Releases will be signed and notarized once an Apple developer account is in place; a release that is not signed says so in its release notes.

## Build and run from source

You need an Apple silicon Mac and Bun 1.4 or newer (`brew install bun`).

```
bun install
bun run vendor       # downloads agentgateway v1.8.0 and verifies its checksum
bun run build        # makes dist/facetta-darwin-arm64
./dist/facetta-darwin-arm64/facetta
```

Facetta serves http://127.0.0.1:4747 (change with `--port`). Stop it with Ctrl+C. A build made on your own Mac is unsigned; macOS may ask you to allow it the first time.

Other commands: `bun run check` (typecheck), `bun test`, `bun run start` (build the UI and run from source).

## First run

1. Start Facetta. It opens in a window (or at http://127.0.0.1:4747 in the source build).
2. Add an API key under settings: Claude or OpenRouter.
3. Check that your gateway's tools are listed.
4. Type what you want, for example: "Show a table of current registrations with pagination and a status filter."

The full step by step guide is in [docs/setup.md](docs/setup.md).

## Setup in short

**API key.** Paste it in settings. It is stored in the macOS Keychain, never in a canvas and never sent to the browser page. To remove it, use the remove-key button in settings, or delete the "facetta" item in Keychain Access. Without a key, saved canvases still open and refresh; only chat needs the model.

**MCP servers.** Facetta starts agentgateway for you. Stop Facetta, edit `~/Library/Application Support/facetta/targets.json`, start Facetta:

```json
[
  { "name": "files", "stdio": { "cmd": "npx", "args": ["-y", "@modelcontextprotocol/server-everything"] } },
  { "name": "remote", "mcp": { "host": "https://example.com/mcp" } }
]
```

A new install starts with an empty list. To try Facetta without any server, start it once with `facetta --demo`: it adds a demo server with 100,000 invented registrations (`demo_list_registrations`) and, on a new database, a demo canvas.

Tool names start with the server's name, such as `files_read_file`. Service credentials belong to the gateway and its servers, not to Facetta.

**Your own gateway.** `facetta --gateway-url http://127.0.0.1:3000/mcp`

**Read-only.** A tool is offered only if its MCP annotations mark it read-only. Tools without that label are listed as blocked and never reach the agent.

## What leaves your machine

- Your chat prompts, the descriptions of the tools, and, if you approve it, one small sample result per tool go to your model provider. With OpenRouter that means OpenRouter and the provider it picks for your model.
- Facetta shows each sample and asks before sending it the first time.
- Canvas data (what the tables and charts show) is fetched from your tools and does not go to the model.
- Facetta collects no usage data.

More in [docs/security.md](docs/security.md).

## Limits of version 1

- View only: no changing data.
- Apple silicon Macs only (no Intel, Linux or Windows).
- One person, one Mac: no login, sharing or hosting.
- Refresh is by polling, not push.
- Only the six built-in pieces; no custom ones.
- Facetta is as good as the model and tools you give it; models can write programs that need a retry.

## Troubleshooting

- **"agentgateway not found":** run `bun run vendor` before `bun run build`, or pass `--gateway-bin <path>`.
- **Port in use:** `facetta --port 4800`.
- **No tools listed:** check `targets.json` is valid JSON and the server command works in a terminal. The gateway log is `gateway.log` in the data folder (`~/Library/Application Support/facetta`).
- **One part of a canvas shows an error:** its tool or server failed; the rest still works. Check that server.
- **macOS blocks the app:** unsigned local builds need to be allowed in System Settings, Privacy & Security.
- **Start over:** stop Facetta and move the data folder away. This deletes your canvases.

## Documentation

[docs/setup.md](docs/setup.md), [docs/security.md](docs/security.md), [docs/architecture.md](docs/architecture.md), [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md), [NOTICES.md](NOTICES.md)

## Licence

MIT, see [LICENSE](LICENSE). Third-party software is listed in [NOTICES.md](NOTICES.md): shadcn/ui (MIT), Electrobun (MIT), agentgateway (Apache 2.0) and the npm packages Facetta uses.
