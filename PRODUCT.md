# Facetta

Status: draft 6, 25 December 2026

Labels: **[decided]** you said it. **[proposed]** suggested, not yet confirmed. **[open]** needs an answer.

## Vision

Applications shouldn't have fixed UIs. You describe the screen you want, an agent builds it from your own tools and data, and it stays there, live, until you change it.

Facetta is a local app with a chat and a set of saved canvases. The agent designs each canvas. Facetta then runs it without the agent.

## Terms

- **Canvas:** a saved screen, such as a table with filters or a set of charts.
- **Primitive:** a component Facetta provides, such as a table. The agent can only use primitives.
- **Program:** the OpenUI Lang text that describes a canvas, including its queries.
- **Gateway:** the single MCP endpoint through which Facetta reaches all tools and APIs.

## User

- One person per installation, running Facetta on their own Mac. **[decided]**
- Facetta will be public, so setup must work for people who have never met its makers. **[decided]**
- Comfortable with Homebrew, MCP servers and API keys. **[proposed]**
- The first real tasks to design for. Examples will follow. **[open]**

## Core journey

1. Install and start Facetta. Its own window opens.
2. Add a Claude or OpenRouter API key, and check that the gateway's tools are listed.
3. Type: "Show a table of current registrations with pagination and a status filter."
4. The canvas appears while the agent is still writing it.
5. Type: "Add a chart of registrations per day." Only that part changes.
6. Close Facetta. Reopen it later: the canvas is back, with fresh data and no model call.

## Principles

1. **The agent designs, Facetta runs.** Opening, refreshing, paging and filtering never call the model.
2. **Dynamic by default.** A tool added to the gateway is usable without changing Facetta.
3. **Primitives, not generated code.** The agent never writes code that runs in the browser.
4. **Failures stay local.** One broken tool shows an error in its own part of the canvas.
5. **Changes need a person.** No tool that changes data runs without explicit confirmation.

## Version one

### Included

| Area | Requirement |
|---|---|
| Chat | Create and edit a canvas; edits keep the unaffected parts |
| Canvases | Save, list, open, rename, delete, and undo to an earlier version |
| Primitives | Stack, Heading, DataTable, LineChart, Metric, Select, Button. Built on shadcn/ui, each with an OpenUI definition; DataTable is our own, using shadcn's table with TanStack Table |
| DataTable | Loads one page at a time from the source; default 50 rows, maximum 100 |
| Live data | Refresh interval per query, paused while the canvas is closed |
| Models | Claude through Anthropic's API, or any suitable model through OpenRouter; one active at a time |
| Tools | Discovered from the gateway; read-only tools only |
| Window | Facetta runs in its own desktop window, not a browser tab |
| Install | One Homebrew cask (the type used for desktop apps) from your own tap; Macs with Apple silicon only |

### Not included

- Changing data. Version one is view-only, with confirmation designed in for later. **[decided]**
- Multiple users, login, sharing or hosting
- Bring-your-own agent through ACP
- Intel Macs, Linux and Windows
- Push streaming; refresh uses polling
- Custom primitives added by the user

### Done when

Each check must be shown to pass, not just reported as done.

1. On a clean Mac with Apple silicon, `brew install --cask` gives an app that opens in its own window without a security warning.
2. A prompt produces a canvas from a read-only tool that Facetta's code doesn't mention.
3. An edit by chat changes the requested part, and the other parts of the program stay identical.
4. Paging, filtering and refreshing cause zero model calls, as shown in the log.
5. After a restart with the model key removed, a saved canvas opens with fresh data.
6. A new MCP server added to the gateway is usable in a canvas without a new Facetta build.
7. With one MCP server stopped, its part shows an error and the rest keeps working.
8. A tool not marked read-only is never offered to the agent, and a direct call to it is refused.
9. A table over 100,000 test rows never requests more than 100 rows at once.
10. Checks 2 and 3 pass with a Claude key and with an OpenRouter key.

## Architecture

```
Facetta.app (one download)
├── Desktop window: Electrobun, using the web view built into macOS
├── Web UI: chat and canvases
├── Backend: model calls, tool calls, limits
├── SQLite: canvases and versions
└── agentgateway (child process, or your own via --gateway-url)
        └── MCP servers and wrapped REST APIs
```

## Decisions

| Decision | Why | Status |
|---|---|---|
| Name: Facetta | Many sides of the same data. Replaces the working name Ultron, which has a Marvel link and is used by several AI assistants. Kept in one constant so it can change | decided |
| Runs locally, one user | Removes login, permissions and hosting from version one | decided |
| View-only first | Smaller and safer first release | decided |
| Claude and OpenRouter | Two providers behind one small interface | decided |
| Apple silicon only | One build to make and test | decided |
| MIT licence | Anyone may use, change and sell it, as long as the licence text stays with it | decided |
| Public release | Adds a licence, notices, documentation and security reporting | decided |
| All tools behind an MCP gateway | One connection; credentials stay out of the app | decided |
| One deployable through a Homebrew tap | Easy to install and update | decided |
| OpenUI Lang for canvases | A saved program includes its own queries and refresh. With A2UI we'd build that ourselves | decided |
| shadcn/ui for all components | One look for app and canvases, and we own the code. Replaces OpenUI's standard components | decided |
| agentgateway | Connects MCP servers and turns OpenAPI specs into tools | decided |
| TypeScript and Bun | OpenUI's tooling is TypeScript; compiles to one executable | decided |
| Desktop window | You want an app window, not a browser tab | decided |
| Electrobun for the window | TypeScript, can run on Bun, and ships no extra browser. Not yet tested | proposed |
| Direct model call first, ACP later | Fewer moving parts for version one | proposed |

## Security and privacy

- Listen on `127.0.0.1` only, for both Facetta and the gateway, and reject requests from other websites.
- Keep the model key in the macOS Keychain. Service credentials stay with the gateway. Neither reaches the browser or a saved canvas.
- Treat tool results as untrusted: text in the data must never trigger a tool call.
- Tools with no read-only label are blocked until you allow them.
- **What leaves the machine:** your prompts, tool descriptions and one small sample result per tool go to the model provider. With OpenRouter, that means OpenRouter and the provider it selects. Canvas data does not leave. Facetta shows each sample and asks before first sending it.
- Facetta collects no usage data. **[proposed]**

## Why not an existing tool?

- **OpenDashboards:** closest for dashboards, but it needs Node, Docker and a Thesys key, passes data through their cloud, and documents no way to change data.
- **moi:** closest overall. It's local and uses your own agent, but the agent writes code instead of using fixed primitives. Not yet tried.
- **Paneloom** (github.com/sotream/paneloom): the closest design. A model builds dashboards from a fixed set of components, edited by chat, with undo, and it only reads data. It uses databases and CSV files rather than MCP, and is delivered as a container. Apache 2.0. Not yet tried.
- **Panesmith** (astaldo.dev): a desktop app for Mac and Linux in which your own agent builds tools and data views that you keep. It's aimed at developers working beside a terminal. Not yet tried.

What still looks different about Facetta: any MCP tool as a source, one desktop app without a database or container, and later, actions as well as viewing.

Facetta is only worth building if local data, fixed primitives, simple installation or later actions matter enough. If moi turns out to be good enough, stop here.

## What we're assuming

| Assumption | Cheapest test |
|---|---|
| **Riskiest: people will keep using screens they described, once the novelty wears off** | Use moi for a week on real tasks. Count the canvases you reopen |
| Different models write valid OpenUI Lang reliably | Run the same 10 prompts on Claude and two OpenRouter models |
| Seven primitives cover most requests | Write down 10 screens you want and mark which ones fit |
| MCP tools return data structured enough to use | Call your five most-used tools and inspect the results |
| Your tools support paging and filtering | Check their inputs; wrap or extend those that don't |
| Electrobun can host Facetta and be signed for release | Milestone 1: open the existing page in a window on a Mac |

## Milestones

0. **Technical proof (passes on Linux, Mac check pending):** a compiled `facetta` opens a page, reads SQLite and calls one tool through agentgateway.
1. **Desktop window:** the same page in its own window on a Mac, started and stopped as one app. The hand-written, saved table planned here already works in milestone 0.
2. **Chat:** create and edit canvases by prompt, with undo.
3. **Any tool:** tool discovery, sample results, read-only filter and local errors.
4. **Public release:** Homebrew cask, Apple signing and notarization (paid developer account), automated builds, licence and third-party notices, setup guide, name clearance. All "done when" checks pass.
5. **Later:** changing data with confirmation, then ACP.

## Learned from the technical proof

- agentgateway listens on every network interface unless `bindAddress` is set. Facetta sets it to `127.0.0.1` and creates a new access key at each start.
- Tool names always include the server's name. Otherwise, adding a second server would rename tools and break saved canvases.
- **To fix in milestone 3:** when a query fails, the whole canvas is hidden, which breaks principle 4.
- **To fix in milestone 2:** changing a filter keeps the page number instead of returning to page 1.

## Open questions

1. Which real screens should Facetta handle first? Examples to follow. They decide which primitives we build.
2. Name clearance before release: trademark registers (EU, Benelux, US), domains and the GitHub account name. Free on npm and Homebrew on 25 December 2026. Known conflicts: Facette (facette.io) is open-source software for time series graphs, one letter away and in the same field; github.com/facetta is taken but was last updated in 2020; a small Go library is also called facetta.
