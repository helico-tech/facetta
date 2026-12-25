// Tool discovery, the read-only rule, the page-size limit and sample results.
import type { BlockedTool, ToolInfo, ToolsResponse } from "../shared/api.ts";
import { MAX_PAGE_SIZE, stats } from "./config.ts";
import type { GatewayLike } from "./gateway.ts";
import type { Store } from "./store.ts";

export class ToolRefused extends Error {}

const DEFAULT_PAGE_SIZE = 50;
const SIZE_ARGS = new Set(["pageSize", "page_size", "limit", "per_page", "perPage", "count", "size", "take", "top", "max_results", "maxResults"]);

// Names that could also mean something else (a row count): capped when given, defaulted only when the tool requires them.
const AMBIGUOUS = new Set(["count", "size", "top"]);

/** Caps every page-size argument to 1..100 (numeric strings too), and fills in 50 when the tool has one and the caller left it out. */
export function limitArgs(inputSchema: unknown, args: Record<string, unknown> = {}) {
  const schema = (inputSchema ?? {}) as { properties?: Record<string, any>; required?: string[] };
  const out = { ...args };
  for (const [key, value] of Object.entries(out)) {
    const n = typeof value === "string" && value.trim() ? Number(value) : value;
    if (SIZE_ARGS.has(key) && typeof n === "number" && !Number.isNaN(n)) out[key] = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(n)));
  }
  for (const [key, p] of Object.entries(schema.properties ?? {}))
    if (SIZE_ARGS.has(key) && (p?.type === "integer" || p?.type === "number") && out[key] === undefined && (!AMBIGUOUS.has(key) || schema.required?.includes(key)))
      out[key] = Math.min(DEFAULT_PAGE_SIZE, p.maximum ?? DEFAULT_PAGE_SIZE);
  return out;
}

/** A small, safe-to-send version of a sample: few rows, short strings, and "<" escaped so data cannot close the prompt's data fence. */
export const shrink = (v: unknown): unknown =>
  Array.isArray(v) ? v.slice(0, 3).map(shrink)
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).slice(0, 20).map(([k, x]) => [k.slice(0, 200), shrink(x)]))
    : typeof v === "string" ? v.slice(0, 200) : v;
/** What the prompt contains for an approved sample. */
export const sampleText = (sample: unknown) => JSON.stringify(shrink(sample)).replaceAll("<", "\\u003c");

/** Identifies the description and schema a sample was approved for. */
export const toolHash = (t: { description?: string; inputSchema?: unknown; outputSchema?: unknown }) =>
  new Bun.CryptoHasher("sha256").update(JSON.stringify([t.description, t.inputSchema, t.outputSchema])).digest("hex");

/** "pending" when the approval no longer fits the tool: its description or schema changed. */
export function sampleState(store: Store, t: { name: string; description?: string; inputSchema?: unknown; outputSchema?: unknown }): ToolInfo["sample"] {
  const a = store.approval(t.name);
  return !a ? "none" : a.hash === toolHash(t) ? "approved" : "pending";
}

export async function discover(gateway: GatewayLike, store: Store): Promise<ToolsResponse> {
  const tools: ToolInfo[] = [];
  const blocked: BlockedTool[] = [];
  let error: string | undefined;
  const all = await gateway.listTools().catch(e => { error = (e as Error).message; return []; });
  for (const t of all) {
    if (t.annotations?.readOnlyHint === true)
      tools.push({ name: t.name, description: t.description, inputSchema: t.inputSchema, outputSchema: t.outputSchema, sample: sampleState(store, t) });
    else blocked.push({ name: t.name, reason: "not marked read-only" });
  }
  // Tool names start with the server's name. A configured server with no tools is probably stopped.
  const names = new Set([...gateway.targets, ...all.map(t => t.name.split("_")[0]!)]);
  const servers = [...names].map(name => {
    const ok = all.some(t => t.name.startsWith(`${name}_`));
    return { name, ok, ...(ok ? {} : { error: error ?? "no tools; the server may be stopped" }) };
  });
  return { tools, blocked, servers };
}

// Listing tools is a round trip; paging and refreshes call tools often, so the list is reused for a few seconds.
const listed = new WeakMap<object, { at: number; tools: Promise<Awaited<ReturnType<GatewayLike["listTools"]>>> }>();
function cachedTools(gateway: GatewayLike) {
  const hit = listed.get(gateway);
  if (hit && Date.now() - hit.at < 5000) return hit.tools;
  const tools = gateway.listTools();
  listed.set(gateway, { at: Date.now(), tools });
  tools.catch(() => listed.delete(gateway));
  return tools;
}

/** Calls a read-only tool. Anything else is refused. */
export async function callTool(gateway: GatewayLike, name: string, args?: Record<string, unknown>) {
  let tool = (await cachedTools(gateway)).find(t => t.name === name);
  if (!tool) { listed.delete(gateway); tool = (await cachedTools(gateway)).find(t => t.name === name); } // a server may have been added since
  if (!tool && gateway.targets.some(t => name.startsWith(`${t}_`))) throw new Error(`the "${name.split("_")[0]}" server is not responding`);
  if (!tool || tool.annotations?.readOnlyHint !== true) throw new ToolRefused(`"${name}" is not an available read-only tool`);
  stats.toolCalls++;
  const limited = limitArgs(tool.inputSchema, args);
  console.log(`tool call ${name} ${JSON.stringify(limited)}`);
  const result = await gateway.callTool(name, limited);
  if (result.isError) throw new Error(JSON.stringify(result.content).slice(0, 500));
  return result;
}

/** The result as plain data: structured content when there is any, else the text. */
export const resultData = (r: any) =>
  r.structuredContent ?? (Array.isArray(r.content) ? r.content.map((c: any) => c.text).join("\n") : r.content);
