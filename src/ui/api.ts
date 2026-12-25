// Thin client for the routes in src/shared/api.ts.
import type { Canvas, CanvasSummary, CanvasVersion, ProviderId, Settings, Stats, ToolsResponse } from "../shared/api";

export type { Canvas, CanvasSummary, CanvasVersion, ProviderId, Settings, Stats, ToolsResponse };

async function json(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? res.statusText);
  return body;
}

const send = (method: string, url: string, body?: unknown) =>
  fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }).then(json);

export const api = {
  canvases: (): Promise<CanvasSummary[]> => send("GET", "/api/canvases"),
  canvas: (id: string): Promise<Canvas> => send("GET", `/api/canvases/${id}`),
  create: (title?: string): Promise<Canvas> => send("POST", "/api/canvases", { title }),
  rename: (id: string, title: string): Promise<CanvasSummary> => send("PATCH", `/api/canvases/${id}`, { title }),
  remove: (id: string) => send("DELETE", `/api/canvases/${id}`),
  versions: (id: string): Promise<CanvasVersion[]> => send("GET", `/api/canvases/${id}/versions`),
  restore: (id: string, version: number): Promise<Canvas> => send("POST", `/api/canvases/${id}/restore`, { version }),
  settings: (): Promise<Settings> => send("GET", "/api/settings"),
  setSettings: (s: { provider?: ProviderId; model?: string }): Promise<Settings> => send("PUT", "/api/settings", s),
  setKey: (provider: ProviderId, key: string): Promise<Settings> => send("PUT", "/api/settings/key", { provider, key }),
  removeKey: (provider: ProviderId): Promise<Settings> => send("DELETE", `/api/settings/key/${provider}`),
  tools: (): Promise<ToolsResponse> => send("GET", "/api/tools"),
  sample: (name: string): Promise<{ sample: unknown }> => send("GET", `/api/tools/${encodeURIComponent(name)}/sample`),
  approve: (name: string, sample: unknown) => send("POST", `/api/tools/${encodeURIComponent(name)}/sample/approve`, { sample }),
  revoke: (name: string) => send("POST", `/api/tools/${encodeURIComponent(name)}/sample/revoke`),
  stats: (): Promise<Stats> => send("GET", "/api/stats"),
};

// Canvas queries call tools through Facetta's backend, which checks them. While the window is hidden there are no
// network calls at all (the runtime's timers keep ticking): a call seen before gets its last result, a new one fails
// until the window is shown, when main.tsx refreshes every query.
const last = new Map<string, unknown>();
export const toolProvider = {
  async callTool({ name, arguments: args }: { name: string; arguments?: Record<string, unknown> }) {
    const key = JSON.stringify([name, args]);
    if (document.hidden) {
      if (last.has(key)) return last.get(key);
      throw new Error("Paused while the window is hidden");
    }
    const result = await send("POST", "/api/tools/call", { name, arguments: args });
    last.set(key, result);
    return result;
  },
};

type ChatEvent =
  | { type: "program"; program: string }
  | { type: "text"; delta: string }
  | { type: "done"; canvas: Canvas }
  | { type: "error"; error: string };

// POST the message and read the server-sent events as they arrive.
export async function* chat(id: string, message: string, signal?: AbortSignal): AsyncGenerator<ChatEvent> {
  const res = await fetch(`/api/canvases/${id}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }), signal });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buf += value.replace(/\r\n/g, "\n");
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const event = /^event: *(.+)$/m.exec(block)?.[1];
      const data = block.split("\n").filter(l => l.startsWith("data:")).map(l => l.slice(5).replace(/^ /, "")).join("\n");
      if (event && data) yield { type: event, ...JSON.parse(data) } as ChatEvent;
    }
  }
}
