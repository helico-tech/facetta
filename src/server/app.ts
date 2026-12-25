import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { VERSION, stats } from "./config.ts";
import { chat } from "./agent.ts";
import type { GatewayLike } from "./gateway.ts";
import { defaultModels } from "./models.ts";
import { deleteKey, getKey, setKey } from "./secrets.ts";
import { NEW_TITLE, type Store } from "./store.ts";
import { callTool, discover, resultData, sampleText, shrink, toolHash, ToolRefused } from "./tools.ts";
import type { ProviderId, Settings } from "../shared/api.ts";

const PROVIDERS = ["anthropic", "openrouter"] as const;
const isProvider = (p: unknown): p is ProviderId => PROVIDERS.includes(p as ProviderId);

export function createApp(o: { store: Store; gateway: GatewayLike; hosts: Set<string>; files?: Record<string, [path: string, type: string]> }) {
  const { store, gateway } = o;
  const app = new Hono();

  // Only pages served by Facetta itself may talk to it.
  app.use(async (c, next) => {
    const origin = c.req.header("origin");
    if (!o.hosts.has(c.req.header("host") ?? "") || (origin && !o.hosts.has(origin.replace("http://", ""))))
      return c.json({ error: "Forbidden" }, 403);
    const type = c.req.header("content-type");
    if (type && !type.startsWith("application/json"))
      return c.json({ error: "JSON only" }, 415);
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Content-Security-Policy", "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'");
  });
  app.onError((e, c) => c.json({ error: e.message }, e instanceof SyntaxError ? 400 : 500));

  for (const [path, [file, type]] of Object.entries(o.files ?? {}))
    app.get(path, () => new Response(Bun.file(file), { headers: { "Content-Type": type } }));
  app.get("/api/health", c => c.json({ ok: true, version: VERSION }));
  app.get("/api/stats", c => c.json({ ...stats }));

  // Canvases
  const notFound = (c: any) => c.json({ error: "Not found" }, 404);
  app.get("/api/canvases", c => c.json(store.list()));
  app.post("/api/canvases", async c => {
    const body = (await c.req.json().catch(() => ({})) as any);
    return c.json(store.create(typeof body.title === "string" && body.title.trim() ? body.title.trim() : NEW_TITLE));
  });
  app.get("/api/canvases/:id", c => { const x = store.open(c.req.param("id")); return x ? c.json(x) : notFound(c); });
  app.patch("/api/canvases/:id", async c => {
    const { title } = (await c.req.json()) as any;
    if (typeof title !== "string" || !title.trim()) return c.json({ error: "title is required" }, 400);
    const x = store.rename(c.req.param("id"), title.trim());
    return x ? c.json(x) : notFound(c);
  });
  app.delete("/api/canvases/:id", c => store.remove(c.req.param("id")) ? c.json({}) : notFound(c));
  app.get("/api/canvases/:id/versions", c => store.get(c.req.param("id")) ? c.json(store.versions(c.req.param("id"))) : notFound(c));
  app.post("/api/canvases/:id/restore", async c => {
    const { version } = (await c.req.json()) as any;
    const x = store.restore(c.req.param("id"), Number(version));
    return x ? c.json(x) : notFound(c);
  });

  // Chat: the only route that calls the model
  app.post("/api/canvases/:id/chat", async c => {
    const { message } = (await c.req.json()) as any;
    if (typeof message !== "string" || !message.trim()) return c.json({ error: "message is required" }, 400);
    if (!store.get(c.req.param("id"))) return notFound(c);
    return streamSSE(c, async stream => {
      for await (const e of chat({ store, gateway }, c.req.param("id"), message.trim(), c.req.raw.signal))
        await stream.writeSSE({ event: e.event, data: JSON.stringify(e.data) });
    });
  });

  // Settings. Keys go in and never come out.
  const settings = async (): Promise<Settings> => {
    const provider = store.provider();
    return {
      provider, model: store.setting(`model.${provider}`) ?? defaultModels[provider], defaultModels,
      hasKey: { anthropic: !!(await getKey("anthropic")), openrouter: !!(await getKey("openrouter")) },
    };
  };
  app.get("/api/settings", async c => c.json(await settings()));
  app.put("/api/settings", async c => {
    const b = (await c.req.json()) as any;
    if (b.provider !== undefined && !isProvider(b.provider)) return c.json({ error: "unknown provider" }, 400);
    if (b.provider) store.put("provider", b.provider);
    if (typeof b.model === "string" && b.model.trim()) store.put(`model.${store.provider()}`, b.model.trim());
    return c.json(await settings());
  });
  app.put("/api/settings/key", async c => {
    const b = (await c.req.json()) as any;
    if (!isProvider(b.provider) || typeof b.key !== "string" || !b.key.trim()) return c.json({ error: "provider and key are required" }, 400);
    try { await setKey(b.provider, b.key.trim()); } catch (e) { return c.json({ error: (e as Error).message }, 501); }
    return c.json(await settings());
  });
  app.delete("/api/settings/key/:provider", async c => {
    const p = c.req.param("provider");
    if (!isProvider(p)) return c.json({ error: "unknown provider" }, 400);
    await deleteKey(p);
    return c.json(await settings());
  });

  // Tools
  app.get("/api/tools", async c => c.json(await discover(gateway, store)));
  const call = async (c: any, name: string, args?: Record<string, unknown>) => {
    const t = performance.now();
    try {
      const result = await callTool(gateway, name, args);
      console.log(`tool ${name} ${Math.round(performance.now() - t)}ms`);
      return c.json(result);
    } catch (e) {
      console.log(`tool ${name} failed: ${(e as Error).message}`);
      return c.json({ error: (e as Error).message }, e instanceof ToolRefused ? 403 : 502);
    }
  };
  app.post("/api/tools/call", async c => {
    const { name, arguments: args } = (await c.req.json()) as any;
    return call(c, String(name), args);
  });
  app.get("/api/tools/:name/sample", async c => {
    const res = await call(c, c.req.param("name"));
    return res.ok ? c.json({ sample: shrink(resultData(await res.json())) }) : res;
  });
  app.post("/api/tools/:name/sample/approve", async c => {
    const name = c.req.param("name");
    const tool = (await discover(gateway, store)).tools.find(t => t.name === name);
    if (!tool) return notFound(c);
    const { sample } = ((await c.req.json().catch(() => ({}))) as any);
    if (sample === undefined) return c.json({ error: "send the sample the person was shown" }, 400);
    store.approve(name, toolHash(tool), sampleText(sample));
    return c.json({});
  });
  app.post("/api/tools/:name/sample/revoke", c => { store.revoke(c.req.param("name")); return c.json({}); });

  return app;
}
