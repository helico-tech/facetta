import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mergeStatements } from "@openuidev/lang-core";
import { createApp } from "./app.ts";
import { stats } from "./config.ts";
import type { GatewayLike } from "./gateway.ts";
import { openStore } from "./store.ts";
import { callTool, limitArgs, ToolRefused } from "./tools.ts";

const KEY = "sk-test-secret-key-123";
const sizeSchema = { type: "object", properties: { page: { type: "integer" }, pageSize: { type: "integer" } } };
const calls: { name: string; args: any }[] = [];
const gateway: GatewayLike = {
  targets: ["demo", "stopped"],
  listTools: async () => [
    { name: "demo_list_registrations", description: "List registrations", inputSchema: sizeSchema, annotations: { readOnlyHint: true } },
    { name: "demo_cancel_registration", inputSchema: { type: "object" }, annotations: { readOnlyHint: false } },
    { name: "demo_unlabelled", inputSchema: { type: "object" } },
  ] as any,
  callTool: async (name, args) => { calls.push({ name, args }); return { content: [], structuredContent: { rows: [{ id: 1 }], total: 1 } } as any; },
};

// A mock Anthropic API: answers with the next scripted reply as server-sent events, split in small pieces.
const replies: string[] = [];
const seen: any[] = [];
const mock = Bun.serve({
  port: 0,
  async fetch(req) {
    seen.push({ headers: Object.fromEntries(req.headers), body: await req.json() });
    const text = replies.shift()!;
    const parts = text.match(/[\s\S]{1,25}/g)!;
    const body = parts.map(p => `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: p } })}\n\n`).join("") + `event: message_stop\ndata: {"type":"message_stop"}\n\n`;
    return new Response(body, { headers: { "content-type": "text/event-stream" } });
  },
});
process.env.FACETTA_ANTHROPIC_URL = `http://127.0.0.1:${mock.port}`;
process.env.FACETTA_ANTHROPIC_KEY = KEY;

const store = openStore(mkdtempSync(join(tmpdir(), "facetta-")), { demo: true });
const app = createApp({ store, gateway, hosts: new Set(["127.0.0.1:4747"]) });
const req = (path: string, method = "GET", body?: unknown) =>
  app.request(`http://127.0.0.1:4747${path}`, { method, headers: { host: "127.0.0.1:4747", "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const json = async (path: string, method?: string, body?: unknown) => (await req(path, method, body)).json() as Promise<any>;
afterAll(() => mock.stop(true));

const CREATE = `Here is your table.
\`\`\`openui
root = Stack([title, table])
$page = 1
title = Heading("Registrations")
regs = Query("demo_list_registrations", {page: $page, pageSize: 50}, {rows: [], total: 0})
table = DataTable([{key: "id", label: "ID"}], regs.rows, regs.total, $page, 50)
\`\`\``;
const EDIT = `\`\`\`openui
root = Stack([title, count, table])
count = Metric("Total", regs.total)
\`\`\`
Added a total.`;

async function chat(id: string, message: string) {
  const res = await req(`/api/canvases/${id}/chat`, "POST", { message });
  return (await res.text()).split("\n\n").filter(Boolean).map(b => ({
    event: /^event: (.*)$/m.exec(b)![1]!, data: JSON.parse(/^data: (.*)$/m.exec(b)![1]!),
  }));
}

describe("mergeStatements", () => {
  test("untouched statements stay identical", () => {
    const merged = mergeStatements(`root = Stack([a, b])\na = Heading("A")\nb = Heading("B")`, `a = Heading("A2")`);
    expect(merged).toContain(`b = Heading("B")`);
    expect(merged).toContain(`a = Heading("A2")`);
  });
});

describe("tools", () => {
  test("read-only filter, and a call to a non-read-only tool is refused", async () => {
    const t = await json("/api/tools");
    expect(t.tools.map((x: any) => x.name)).toEqual(["demo_list_registrations"]);
    expect(t.blocked.map((x: any) => x.name).sort()).toEqual(["demo_cancel_registration", "demo_unlabelled"]);
    expect(t.servers).toEqual([{ name: "demo", ok: true }, { name: "stopped", ok: false, error: expect.any(String) }]);
    for (const name of ["demo_cancel_registration", "demo_unlabelled", "nope"]) {
      expect((await req("/api/tools/call", "POST", { name, arguments: {} })).status).toBe(403);
    }
    expect(calls.length).toBe(0);
    await expect(callTool(gateway, "demo_cancel_registration")).rejects.toBeInstanceOf(ToolRefused);
  });

  test("page size is capped at 100 and defaults to 50", async () => {
    expect(limitArgs(sizeSchema, { pageSize: 100000 })).toEqual({ pageSize: 100 });
    expect(limitArgs(sizeSchema, { page: 2 })).toEqual({ page: 2, pageSize: 50 });
    expect(limitArgs({ properties: { limit: { type: "integer" }, per_page: { type: "integer" } } }, { limit: 5000, per_page: 101 })).toEqual({ limit: 100, per_page: 100 });
    expect(limitArgs(undefined, { top: 1e6, name: "x" })).toEqual({ top: 100, name: "x" });
    expect(limitArgs(undefined, { limit: "100000" })).toEqual({ limit: 100 });
    expect(limitArgs(undefined, { limit: 0, size: -5, take: 2.7 })).toEqual({ limit: 1, size: 1, take: 2 });
    expect(limitArgs({ properties: { count: { type: "integer" } } }, {})).toEqual({}); // "count" is not a page size unless required
    await req("/api/tools/call", "POST", { name: "demo_list_registrations", arguments: { pageSize: 100000 } });
    expect(calls.at(-1)!.args.pageSize).toBe(100);
  });

  test("a failing tool gives a clear JSON error", async () => {
    const broken: GatewayLike = { ...gateway, callTool: async () => { throw new Error("server stopped"); } };
    const res = await createApp({ store, gateway: broken, hosts: new Set(["127.0.0.1:4747"]) })
      .request("http://127.0.0.1:4747/api/tools/call", { method: "POST", headers: { host: "127.0.0.1:4747", "content-type": "application/json" }, body: JSON.stringify({ name: "demo_list_registrations" }) });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "server stopped" });
  });
});

describe("settings", () => {
  test("a key never comes back", async () => {
    const text = await (await req("/api/settings")).text();
    expect(text).not.toContain(KEY);
    expect(JSON.parse(text).hasKey).toEqual({ anthropic: true, openrouter: false });
    expect(await (await req("/api/tools")).text()).not.toContain(KEY);
  });
  test("rejects other websites", async () => {
    const res = await app.request("http://127.0.0.1:4747/api/settings", { headers: { host: "127.0.0.1:4747", origin: "http://evil.example" } });
    expect(res.status).toBe(403);
  });
});

describe("canvases and chat", () => {
  test("the demo canvas exists only in a new database", () => {
    expect(store.get("demo")?.program).toContain("Select(");
  });

  test("a milestone 0 database keeps its canvas as version 1", () => {
    const dir = mkdtempSync(join(tmpdir(), "facetta-old-"));
    const old = new Database(join(dir, "canvases.sqlite"));
    old.run("CREATE TABLE canvases (id TEXT PRIMARY KEY, title TEXT NOT NULL, program TEXT NOT NULL, opened INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
    old.run("INSERT INTO canvases (id, title, program) VALUES ('demo', 'Old', 'x = SelectField(1)')");
    old.close();
    const migrated = openStore(dir);
    expect(migrated.get("demo")).toMatchObject({ title: "Old", version: 1, program: "x = Select(1)" });
    expect(migrated.list().length).toBe(1);
    migrated.close();
  });

  test("create, edit, restore; opening and paging never call the model", async () => {
    const before = stats.modelCalls;
    const canvas = await json("/api/canvases", "POST", {});
    replies.push(CREATE, EDIT);

    const first = await chat(canvas.id, "Show registrations");
    expect(first.at(-1)!.event).toBe("done");
    expect(first.some(e => e.event === "program")).toBe(true);
    expect(first.filter(e => e.event === "text").map(e => e.data.delta).join("")).toContain("Here is your table.");
    const v2 = first.at(-1)!.data.canvas;
    expect(v2.title).toBe("Registrations");

    const second = await chat(canvas.id, "Add a total");
    const v3 = second.at(-1)!.data.canvas;
    expect(v3.program).toContain(`count = Metric("Total", regs.total)`);
    for (const line of v2.program.split("\n").filter((l: string) => !l.startsWith("root"))) expect(v3.program).toContain(line);

    expect(stats.modelCalls - before).toBe(2);
    // the model gets the existing program, no tools, and the key only as a header
    expect(seen[1].body.messages[0].content).toContain("Current program:");
    expect(seen[1].body.tools).toBeUndefined();
    expect(JSON.stringify(seen[1].body)).not.toContain(KEY);
    expect(seen[1].headers["x-api-key"]).toBe(KEY);

    expect((await json(`/api/canvases/${canvas.id}/versions`)).map((v: any) => v.source)).toEqual(["chat", "chat", "create"]);
    expect((await json(`/api/canvases/${canvas.id}/restore`, "POST", { version: 2 })).program).toBe(v2.program);
    expect((await json("/api/canvases")).find((c: any) => c.id === canvas.id).version).toBe(4);

    const calling = stats.modelCalls;
    await json(`/api/canvases/${canvas.id}`);
    for (const page of [1, 2, 3]) await req("/api/tools/call", "POST", { name: "demo_list_registrations", arguments: { page, pageSize: 50 } });
    expect(stats.modelCalls).toBe(calling);
    expect((await json("/api/stats")).modelCalls).toBe(calling);
  });

  test("an invalid program is retried once, then nothing is saved", async () => {
    const canvas = await json("/api/canvases", "POST", { title: "Bad" });
    const bad = "```openui\nroot = Stack([t])\nt = Heading(\"x\")\nq = Query(\"made_up_tool\", {}, {})\n```";
    replies.push(bad, bad);
    const events = await chat(canvas.id, "Show something");
    expect(events.at(-1)!.event).toBe("error");
    expect(events.at(-1)!.data.error).toContain("made_up_tool");
    expect((await json(`/api/canvases/${canvas.id}/versions`)).length).toBe(1);
    expect(seen.at(-1).body.messages.at(-1).content).toContain("made_up_tool");
  });

  test("rename and delete", async () => {
    const c = await json("/api/canvases", "POST", { title: "Old" });
    expect((await json(`/api/canvases/${c.id}`, "PATCH", { title: "New" })).title).toBe("New");
    await req(`/api/canvases/${c.id}`, "DELETE");
    expect((await req(`/api/canvases/${c.id}`)).status).toBe(404);
  });
});
