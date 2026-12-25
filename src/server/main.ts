import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Hono } from "hono";
import { APP_NAME, VERSION } from "./config.ts";
import { runDemoMcp } from "./demo-mcp.ts";
import { startGateway, ToolRefused } from "./gateway.ts";
import { openStore } from "./store.ts";
// @ts-ignore embedded in the executable
import html from "../../dist/ui/index.html" with { type: "file" };
// @ts-ignore
import js from "../../dist/ui/app.js" with { type: "file" };
// @ts-ignore
import css from "../../dist/ui/app.css" with { type: "file" };

const HELP = `${APP_NAME} ${VERSION}

  ${APP_NAME}                  start and open the app
  ${APP_NAME} serve            start without opening a browser

  --port <n>              default 4747
  --data-dir <path>       where canvases and settings are kept
  --gateway-url <url>     use your own MCP gateway instead of the bundled one
  --gateway-bin <path>    use another agentgateway program`;

const { values: o, positionals } = parseArgs({
  args: Bun.argv.slice(2), allowPositionals: true,
  options: {
    port: { type: "string", default: "4747" }, "data-dir": { type: "string" }, "gateway-url": { type: "string" },
    "gateway-bin": { type: "string" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" },
  },
});
const command = positionals[0] ?? "open";

if (o.help) console.log(HELP);
else if (o.version) console.log(VERSION);
else if (command === "demo-mcp") await runDemoMcp();
else if (command === "open" || command === "serve") await start();
else { console.error(HELP); process.exit(2); }

async function start() {
  const dataDir = o["data-dir"] ?? (process.platform === "darwin"
    ? join(homedir(), "Library/Application Support", APP_NAME)
    : join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local/share"), APP_NAME));
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });

  const port = Number(o.port);
  const store = openStore(dataDir);
  const gateway = await startGateway({ dataDir, url: o["gateway-url"], binary: o["gateway-bin"] });

  const app = new Hono();
  // Only pages served by Facetta itself may talk to it.
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  app.use(async (c, next) => {
    const origin = c.req.header("origin");
    if (!hosts.has(c.req.header("host") ?? "") || (origin && !hosts.has(origin.replace("http://", ""))))
      return c.json({ error: "Forbidden" }, 403);
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'");
  });

  const file = (path: string, type: string) => () => new Response(Bun.file(path), { headers: { "Content-Type": type } });
  app.get("/", file(html, "text/html; charset=utf-8"));
  app.get("/app.js", file(js, "text/javascript; charset=utf-8"));
  app.get("/app.css", file(css, "text/css; charset=utf-8"));

  app.get("/api/canvases/:id", c => {
    const canvas = store.open(c.req.param("id"));
    return canvas ? c.json(canvas) : c.json({ error: "Not found" }, 404);
  });
  app.get("/api/tools", async c => c.json(await gateway.readOnlyTools()));
  app.post("/api/tools/call", async c => {
    if (!c.req.header("content-type")?.startsWith("application/json")) return c.json({ error: "JSON only" }, 415);
    const { name, arguments: args } = (await c.req.json()) as { name: unknown; arguments?: Record<string, unknown> };
    const t = performance.now();
    try {
      const result = await gateway.call(String(name), args);
      console.log(`tool ${name} ${Math.round(performance.now() - t)}ms`);
      return c.json(result);
    } catch (e) {
      console.log(`tool ${name} failed: ${(e as Error).message}`);
      return c.json({ error: (e as Error).message }, e instanceof ToolRefused ? 403 : 502);
    }
  });

  let server: Bun.Server<undefined>;
  try { server = Bun.serve({ hostname: "127.0.0.1", port, fetch: app.fetch }); }
  catch (e) { await gateway.stop(); console.error(`Port ${port} is in use. Try --port ${port + 1}.`); process.exit(1); }

  const address = `http://127.0.0.1:${port}`;
  console.log(`${APP_NAME} is running at ${address}\ndata: ${dataDir}\ngateway: ${gateway.url}`);
  if (command === "open") Bun.spawn([process.platform === "darwin" ? "open" : "xdg-open", address], { stdout: "ignore", stderr: "ignore" });

  let stopping = false;
  const stop = async () => { if (stopping) return; stopping = true; server.stop(true); await gateway.stop(); store.close(); process.exit(0); };
  process.on("SIGINT", stop); process.on("SIGTERM", stop); process.on("SIGHUP", stop);
}
