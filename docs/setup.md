# Setup guide

For people who have never used Facetta. You should be comfortable with Homebrew, MCP servers and API keys.

## 1. Install

You need a Mac with Apple silicon. The Homebrew tap is not published yet, so build from source:

```
brew install bun
git clone <this repository>
cd facetta
bun install
bun run vendor
bun run build
./dist/facetta-darwin-arm64/facetta
```

When the tap exists the install will be `brew install --cask <tap>/facetta`.

## 2. Add a model key

Get a key from Anthropic (Claude) or OpenRouter. Open settings in Facetta, choose the provider, paste the key. It goes into the macOS Keychain. Choose a model; one provider is active at a time.

To remove a key: the remove button in settings, or delete the item in Keychain Access. Saved canvases keep working without a key.

## 3. Connect your tools

Facetta reaches all tools through one MCP gateway, agentgateway.

Bundled gateway: stop Facetta, edit `~/Library/Application Support/facetta/targets.json`, start Facetta. Each entry has a `name` and one of `stdio` (a local command), `mcp` (a remote MCP server) or `openapi` (a REST API described by an OpenAPI spec; see the agentgateway documentation for the exact fields). Example:

```json
[
  { "name": "files", "stdio": { "cmd": "npx", "args": ["-y", "@modelcontextprotocol/server-everything"] } }
]
```

Your own gateway: `facetta --gateway-url http://127.0.0.1:3000/mcp`.

Give credentials for your services to the gateway or MCP server (environment variables, its own config), not to Facetta.

Then open the tools list in Facetta. You should see your tools named `<server>_<tool>`. Tools without a read-only label appear as blocked. Facetta cannot use them in version 1.

## 4. Approve samples

For each tool, Facetta can show one sample result. Read it. If you are happy for it to go to your model provider, approve it; the agent then knows what the data looks like. Without approval the agent only sees the tool's description and input schema. You can revoke an approval at any time.

## 5. Make a canvas

Type what you want, for example "Show a table of current registrations with pagination and a status filter", then "Add a chart of registrations per day". Only the new part changes. Use the version history to go back.

Close and reopen Facetta: the canvas returns with fresh data and no model call.

## Troubleshooting

See the README. Logs: `~/Library/Application Support/facetta/gateway.log`.
