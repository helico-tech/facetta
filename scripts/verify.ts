// Proves the "Done when" checks in PRODUCT.md that can be shown without a real model or a notarized app.
// Run: bun run build && bun scripts/verify.ts   (starts the built binary, a mock model and a second MCP server)
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";

const SCRIPT = resolve(import.meta.path);
const SECOND_TAG = "verify-second-mcp"; // lets us find and stop that server's process

// Mode 2: this file is the second MCP server (a target the gateway starts).
if (Bun.argv[2] === SECOND_TAG) {
  const server = new McpServer({ name: "second", version: "1.0.0" });
  server.registerTool("list_items", {
    description: "List invented inventory items.",
    inputSchema: { limit: z.number().int().min(1).default(10) },
    outputSchema: { items: z.array(z.record(z.string(), z.any())) },
    annotations: { readOnlyHint: true },
  }, async ({ limit }) => {
    const out = { items: Array.from({ length: Math.min(limit, 100) }, (_, i) => ({ sku: `SKU-${i + 1}`, stock: (i * 37) % 90 })) };
    return { structuredContent: out, content: [{ type: "text", text: JSON.stringify(out) }] };
  });
  await server.connect(new StdioServerTransport());
  await new Promise(() => {});
}

const BIN = resolve(import.meta.dir, "../dist/facetta-darwin-arm64/facetta");
const KEY = "test-key-" + crypto.randomUUID();
const dataDir = mkdtempSync(join(tmpdir(), "facetta-verify-"));
const results: [string, "PASS" | "FAIL" | "NOT RUN", string][] = [];
const check = (id: string, ok: boolean, evidence: string) => {
  results.push([id, ok ? "PASS" : "FAIL", evidence]);
  console.log(`${ok ? "PASS" : "FAIL"}  ${id}\n      ${evidence.replace(/\n/g, "\n      ")}`);
};

// A mock Anthropic API. Records every request; answers with the next scripted reply as server-sent events.
const replies: string[] = [];
const modelRequests: { key: string | null; system: string; messages: { content: string }[] }[] = [];
const mock = Bun.serve({
  port: 0,
  async fetch(req) {
    const body = (await req.json()) as any;
    modelRequests.push({ key: req.headers.get("x-api-key"), system: body.system, messages: body.messages });
    const text = replies.shift() ?? "```openui\nroot = Heading(\"no reply scripted\")\n```";
    const events = (text.match(/[\s\S]{1,40}/g) ?? []).map(p => `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: p } })}\n\n`);
    return new Response(events.join("") + `event: message_stop\ndata: {"type":"message_stop"}\n\n`, { headers: { "content-type": "text/event-stream" } });
  },
});

let child: Bun.Subprocess | undefined;
let logFile = "";
let base = "";
const logText = () => readFileSync(logFile, "utf8");
const countLines = (re: RegExp, from = 0) => logText().split("\n").slice(from).filter(l => re.test(l)).length;
const lineCount = () => logText().split("\n").length;

async function start(env: Record<string, string>) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  base = `http://127.0.0.1:${port}`;
  logFile = join(dataDir, `facetta-${Date.now()}.log`);
  child = Bun.spawn([BIN, "serve", "--port", String(port), "--data-dir", dataDir, "--demo"], {
    env: { ...process.env, FACETTA_NO_OPEN: "1", FACETTA_ANTHROPIC_URL: `http://127.0.0.1:${mock.port}`, FACETTA_ANTHROPIC_KEY: "", ...env },
    stdout: Bun.file(logFile), stderr: Bun.file(logFile),
  });
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch {}
    await Bun.sleep(100);
  }
  throw new Error("facetta did not start:\n" + logText());
}
async function stop() {
  child?.kill("SIGTERM");
  await child?.exited;
  await Bun.sleep(500);
}
const api = async (path: string, method = "GET", body?: unknown) => {
  const res = await fetch(base + path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as any };
};
const call = (name: string, args?: Record<string, unknown>) => api("/api/tools/call", "POST", { name, arguments: args });
async function chat(id: string, message: string) {
  const res = await fetch(`${base}/api/canvases/${id}/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message }) });
  return (await res.text()).split("\n\n").filter(Boolean).map(b => ({ event: /^event: (.*)$/m.exec(b)![1]!, data: JSON.parse(/^data: (.*)$/m.exec(b)![1]!) }));
}
const stats = async () => (await api("/api/stats")).json as { modelCalls: number; toolCalls: number };
const orphans = async () => (await Bun.$`pgrep -fl agentgateway`.nothrow().text()).split("\n").filter(l => l.includes(dataDir));

try {
  // ---- Run 1: demo server only, with a model key (from the environment) ----
  await start({ FACETTA_ANTHROPIC_KEY: KEY });
  const s0 = await api("/api/settings");
  const before = (await api("/api/tools")).json;
  const hasSecond = before.tools.some((t: any) => t.name.startsWith("second_"));

  // Check 8: not read-only tools are never offered, and a direct call is refused.
  const refused = await call("demo_cancel_registration", { id: 1 });
  check("8  not-read-only tool refused", before.blocked.some((b: any) => b.name === "demo_cancel_registration")
    && !before.tools.some((t: any) => t.name === "demo_cancel_registration") && refused.status === 403,
    `blocked: ${JSON.stringify(before.blocked)}; direct call -> HTTP ${refused.status} ${JSON.stringify(refused.json)}`);

  // Checks 6 (first half): the second server is not there yet.
  const startedWithoutSecond = !hasSecond;

  // Chat: create a canvas from a tool Facetta's code does not mention (check 2, mock model).
  const created = (await api("/api/canvases", "POST", { title: "Inventory" })).json;
  const CREATE = `Here is the demo table.\n\`\`\`openui\nroot = Stack([title, table])\ntitle = Heading("Registrations")\n$page = 1\nregs = Query("demo_list_registrations", {page: $page, pageSize: 50}, {rows: [], total: 0})\ntable = DataTable([{key: "id", label: "ID"}, {key: "name", label: "Name"}], regs.rows, regs.total, $page, 50)\n\`\`\``;
  replies.push(CREATE);
  const m0 = (await stats()).modelCalls;
  const ev1 = await chat(created.id, "Show the registrations in a table");
  const c1 = (await api(`/api/canvases/${created.id}`)).json;
  const req1 = modelRequests[0];
  check("2  prompt -> canvas from a tool Facetta does not mention (mock model; real model NOT RUN)",
    ev1.at(-1)?.event === "done" && c1.program.includes("demo_list_registrations") && !!req1?.system.includes("demo_list_registrations") && !req1.system.includes("cancel_registration") && req1.key === KEY,
    `events: ${ev1.map(e => e.event).join(",")}; the system prompt sent to the model lists demo_list_registrations (discovered at run time, ${req1?.system.length} chars) and not cancel_registration; key header matched; saved version ${c1.version}`);
  check("8b not-read-only tool not in the prompt sent to the model", !!req1 && !/cancel_registration/.test(req1.system), `searched ${req1?.system.length} chars of system prompt`);

  // Check 3: edit by chat changes only the requested part.
  const EDIT = `\`\`\`openui\nroot = Stack([title, count, table])\ncount = Metric("Total", regs.total)\n\`\`\`\nAdded a total.`;
  replies.push(EDIT);
  const ev2 = await chat(created.id, "Add a total above the table");
  const c2 = (await api(`/api/canvases/${created.id}`)).json;
  const stmts = (p: string) => Object.fromEntries(p.split("\n").filter(l => /^\$?\w+ = /.test(l)).map(l => [l.split(" = ")[0], l]));
  const a = stmts(c1.program), b = stmts(c2.program);
  const same = ["title", "$page", "regs", "table"].every(k => a[k] === b[k]);
  const changed = Object.keys(b).filter(k => a[k] !== b[k]);
  check("3  edit by chat changes only the requested part (mock model; real model NOT RUN)",
    ev2.at(-1)?.event === "done" && same && changed.join() === "root,count" && c2.version === c1.version + 1,
    `changed statements: ${changed.join(", ")}; title, $page, regs, table are byte-identical; versions ${c1.version} -> ${c2.version}`);

  // Check 4: paging, filtering and refreshing cause no model calls.
  const mBefore = (await stats()).modelCalls, logFrom = lineCount();
  for (const status of ["all", "active", "pending", "cancelled"]) for (const page of [1, 2, 3]) await call("demo_list_registrations", { page, pageSize: 25, status });
  for (let i = 0; i < 5; i++) await call("demo_list_registrations", { page: 1, pageSize: 25, status: "all" }); // refresh
  await api(`/api/canvases/${created.id}`); await api("/api/tools");
  const mAfter = (await stats()).modelCalls;
  check("4  paging, filtering and refreshing cause zero model calls",
    mAfter === mBefore && countLines(/^model call/, logFrom) === 0 && mAfter === m0 + 2,
    `modelCalls ${mBefore} -> ${mAfter} after 17 tool calls; "model call" lines since: ${countLines(/^model call/, logFrom)}; total in this run: ${countLines(/^model call/)} (the two chat messages)`);

  // Check 9: never more than 100 rows at once.
  const big = await call("demo_list_registrations", { page: 1, pageSize: 100_000 });
  const none = await call("demo_list_registrations", { page: 2 });
  await Bun.sleep(300);
  const pageSizes = logText().split("\n").filter(l => l.startsWith("tool call demo_list_registrations")).map(l => JSON.parse(l.split(" ").slice(3).join(" ")).pageSize);
  const rows = [big, none].map(r => r.json.structuredContent?.rows?.length);
  check("9  table over 100,000 rows never requests more than 100 at once",
    big.json.structuredContent?.total === 100000 && rows.every(n => n <= 100) && pageSizes.includes(100) && pageSizes.every(n => n <= 100),
    `total ${big.json.structuredContent?.total}; asked 100000 -> got ${rows[0]} rows; asked nothing -> got ${rows[1]} rows; pageSize values in the tool-call log (${pageSizes.length} calls, this run): max ${Math.max(...pageSizes)}`);
  await stop();

  // ---- Run 2: add a second MCP server to targets.json, no new build ----
  const targetsFile = join(dataDir, "targets.json");
  const targets = JSON.parse(readFileSync(targetsFile, "utf8"));
  targets.push({ name: "second", stdio: { cmd: process.execPath, args: [SCRIPT, SECOND_TAG] } });
  writeFileSync(targetsFile, JSON.stringify(targets, null, 2));
  await start({ FACETTA_ANTHROPIC_KEY: KEY });
  const after = (await api("/api/tools")).json;
  const secondTool = after.tools.find((t: any) => t.name === "second_list_items");
  const r = await call("second_list_items", { limit: 3 });
  const canvas2 = (await api("/api/canvases", "POST", { title: "Second" })).json;
  replies.push(`\`\`\`openui\nroot = Stack([t])\nitems = Query("second_list_items", {limit: 5}, {items: []})\nt = DataTable([{key: "sku", label: "SKU"}, {key: "stock", label: "Stock"}], items.items, 5, 1, 50)\n\`\`\``);
  const evS = await chat(canvas2.id, "Show the inventory");
  const reqS = modelRequests.at(-1)!;
  check("6  new MCP server in targets.json usable in a canvas without a new build",
    startedWithoutSecond && !!secondTool && r.json.structuredContent?.items?.length === 3 && evS.at(-1)?.event === "done" && reqS.system.includes("second_list_items"),
    `before: no second_* tools; after restart: second_list_items listed, call returned ${r.json.structuredContent?.items?.length} items; model prompt includes it; canvas saved with a Query on it (same binary, ${BIN.split("/").slice(-2).join("/")})`);

  // Check 7: stop one server; the other keeps working and the failing one errors on its own.
  await Bun.$`pkill -f ${SECOND_TAG}`.nothrow().quiet();
  await Bun.sleep(1000);
  const t7 = (await api("/api/tools")).json;
  const demoOk = await call("demo_list_registrations", { page: 1, pageSize: 5 });
  const secondFail = await call("second_list_items", { limit: 3 });
  check("7  one MCP server stopped: it errors, the rest keeps working",
    demoOk.status === 200 && demoOk.json.structuredContent?.rows?.length === 5 && secondFail.status >= 400 && !!secondFail.json.error,
    `servers: ${JSON.stringify(t7.servers)}; demo call -> HTTP ${demoOk.status} (${demoOk.json.structuredContent?.rows?.length} rows); second call -> HTTP ${secondFail.status} ${JSON.stringify(secondFail.json).slice(0, 160)}`);
  await stop();

  // ---- Run 3: restart with the key removed ----
  await start({ FACETTA_ANTHROPIC_KEY: "" });
  const s3 = (await api("/api/settings")).json;
  const reopened = (await api(`/api/canvases/${created.id}`)).json;
  const fresh = await call("demo_list_registrations", { page: 1, pageSize: 5 });
  const servedAt = Date.parse(fresh.json.structuredContent?.served_at);
  const st = await stats();
  check("5  restart with the model key removed: saved canvas opens with fresh data",
    !s3.hasKey.anthropic && reopened.program === c2.program && Math.abs(Date.now() - servedAt) < 5000 && st.modelCalls === 0 && countLines(/^model call/) === 0,
    `hasKey.anthropic=${s3.hasKey.anthropic}; canvas version ${reopened.version} program identical to before; tool served_at ${fresh.json.structuredContent?.served_at} (${Math.round((Date.now() - servedAt) / 1000)}s old); modelCalls=${st.modelCalls}`);
  void s0;
  await stop();
  const left = await orphans();
  check("   no agentgateway left running after stopping", left.length === 0, left.length ? left.join("\n") : "pgrep found none for this data dir");
} catch (e) {
  console.error("verify crashed:", e);
  results.push(["crash", "FAIL", String(e)]);
} finally {
  await Bun.$`pkill -f ${SECOND_TAG}`.nothrow().quiet();
  child?.kill(); mock.stop(true);
}

console.log("\nNOT RUN  1  Homebrew install / no security warning: needs a clean Mac and a notarized app (Apple developer account)");
console.log("NOT RUN  10 real Claude and OpenRouter keys: no keys on this machine; 2 and 3 above use a mock model only");
const failed = results.filter(r => r[1] === "FAIL").length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
