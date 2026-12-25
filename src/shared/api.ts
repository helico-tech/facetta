// The contract between Facetta's backend (src/server) and web UI (src/ui).
// Both sides import types from here. Change it only together, and keep it small.
// All routes live under /api, answer JSON, and report errors as { error: string } with a 4xx/5xx status.

export type ProviderId = "anthropic" | "openrouter";

export type CanvasSummary = {
  id: string;
  title: string;
  version: number;      // latest version number, starting at 1
  updated_at: string;   // ISO 8601
};

export type Canvas = CanvasSummary & {
  program: string;      // OpenUI Lang text of the latest version
  opened: number;
};

export type CanvasVersion = {
  version: number;
  created_at: string;
  source: "chat" | "restore" | "create";
  prompt: string | null; // the chat message that made this version
};

export type Settings = {
  provider: ProviderId;
  model: string;                      // model id for the active provider
  hasKey: Record<ProviderId, boolean>; // never the key itself
  defaultModels: Record<ProviderId, string>;
};

export type ToolInfo = {
  name: string;                 // always "<server>_<tool>"
  description?: string;
  inputSchema: unknown;
  outputSchema?: unknown;
  sample: "none" | "pending" | "approved"; // see Sample consent below
};

export type BlockedTool = { name: string; reason: string };

export type ToolsResponse = {
  tools: ToolInfo[];       // read-only tools only
  blocked: BlockedTool[];  // not marked read-only; shown to the person, never offered to the agent
  servers: { name: string; ok: boolean; error?: string }[]; // best effort
};

export type Stats = { modelCalls: number; toolCalls: number }; // since the app started

/*
Routes

GET    /api/canvases                       -> CanvasSummary[]            (newest updated first)
POST   /api/canvases        {title?}       -> Canvas                     (empty program)
GET    /api/canvases/:id                   -> Canvas                     (counts as an open)
PATCH  /api/canvases/:id    {title}        -> CanvasSummary
DELETE /api/canvases/:id                   -> {}
GET    /api/canvases/:id/versions          -> CanvasVersion[]            (newest first)
POST   /api/canvases/:id/restore {version} -> Canvas                     (undo: copies that version's program into a NEW latest version)

POST   /api/canvases/:id/chat {message}    -> text/event-stream (SSE), the only route that calls the model
   event: program   data: {"program": string}   full merged program so far; may be partial while streaming
   event: text      data: {"delta": string}     the agent's short explanation to the person
   event: done      data: {"canvas": Canvas}    saved as a new version
   event: error     data: {"error": string}     nothing is saved
   Editing: the model returns only changed or new statements; the server merges them into the existing
   program (mergeStatements from @openuidev/lang-core) so untouched statements stay byte-identical.

GET    /api/settings                       -> Settings
PUT    /api/settings {provider?, model?}   -> Settings
PUT    /api/settings/key {provider, key}   -> Settings                   (stored in the macOS Keychain)
DELETE /api/settings/key/:provider         -> Settings

GET    /api/tools                          -> ToolsResponse
POST   /api/tools/call {name, arguments}   -> MCP CallToolResult         (refused with 403 unless read-only; pageSize capped at 100)

Sample consent (what leaves the machine): the agent is only given a tool's sample result after the person
has seen it and approved it.
GET    /api/tools/:name/sample             -> { sample: unknown }        (calls the tool once with defaults; for display only; nothing is sent to a model)
POST   /api/tools/:name/sample/approve     body { sample } (the sample as shown) -> {}   (that exact text is remembered in SQLite and is what the agent gets; a changed tool description or schema makes the tool "pending" again)
POST   /api/tools/:name/sample/revoke      -> {}
Tools without an approved sample are given to the agent with description and schema only.

GET    /api/stats                          -> Stats
*/
