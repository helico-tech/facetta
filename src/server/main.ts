import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { APP_NAME, VERSION } from "./config.ts";
import { runDemoMcp } from "./demo-mcp.ts";
import { createApp } from "./app.ts";
import { startGateway } from "./gateway.ts";
import { openStore } from "./store.ts";
// @ts-ignore embedded in the executable
import html from "../../dist/ui/index.html" with { type: "file" };
// @ts-ignore
import js from "../../dist/ui/app.js" with { type: "file" };
// @ts-ignore
import css from "../../dist/ui/app.css" with { type: "file" };

const HELP = `${APP_NAME} ${VERSION}

  ${APP_NAME}                  start and open the app
  ${APP_NAME} serve            start without opening a browser (also: FACETTA_NO_OPEN=1)

  --port <n>              default 4747
  --data-dir <path>       where canvases and settings are kept
  --gateway-url <url>     use your own MCP gateway instead of the bundled one
  --gateway-bin <path>    use another agentgateway program
  --demo                  add the demo data server, and a demo canvas on a new database`;

const { values: o, positionals } = parseArgs({
  args: Bun.argv.slice(2), allowPositionals: true,
  options: {
    port: { type: "string", default: "4747" }, "data-dir": { type: "string" }, "gateway-url": { type: "string" },
    "gateway-bin": { type: "string" }, demo: { type: "boolean" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" },
  },
});
const command = positionals[0] ?? "open";

// No top-level await: the executable is compiled with bytecode, which needs a plain script.
if (o.help) console.log(HELP);
else if (o.version) console.log(VERSION);
else if (command === "demo-mcp") runDemoMcp();
else if (command === "open" || command === "serve") start().catch(e => { console.error(e.message); process.exit(1); });
else { console.error(HELP); process.exit(2); }

async function start() {
  const dataDir = o["data-dir"] ?? (process.platform === "darwin"
    ? join(homedir(), "Library/Application Support", APP_NAME)
    : join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local/share"), APP_NAME));
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });

  const port = Number(o.port);
  const store = openStore(dataDir, { demo: o.demo });
  // Handlers first, so a signal during startup does not leave the gateway running.
  let gateway: Awaited<ReturnType<typeof startGateway>> | undefined, server: Bun.Server<undefined> | undefined, stopping = false;
  const stop = async () => { if (stopping) return; stopping = true; if (!gateway) return; server?.stop(true); await gateway?.stop(); store.close(); process.exit(0); };
  process.on("SIGINT", stop); process.on("SIGTERM", stop); process.on("SIGHUP", stop);
  gateway = await startGateway({ dataDir, url: o["gateway-url"], binary: o["gateway-bin"], demo: o.demo });
  if (stopping) { await gateway.stop(); store.close(); process.exit(0); }

  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const app = createApp({ store, gateway, hosts, files: {
    "/": [html, "text/html; charset=utf-8"], "/app.js": [js, "text/javascript; charset=utf-8"], "/app.css": [css, "text/css; charset=utf-8"],
  } });

  try { server = Bun.serve({ hostname: "127.0.0.1", port, fetch: app.fetch, idleTimeout: 0 }); }
  catch (e) {
    await gateway.stop();
    console.error((e as any).code === "EADDRINUSE" ? `Port ${port} is in use. Try --port ${port + 1}.` : (e as Error).message);
    process.exit(1);
  }

  const address = `http://127.0.0.1:${port}`;
  console.log(`${APP_NAME} listening on ${address}\ndata: ${dataDir}\ngateway: ${gateway.url}`);
  if (command === "open" && !process.env.FACETTA_NO_OPEN) Bun.spawn([process.platform === "darwin" ? "open" : "xdg-open", address], { stdout: "ignore", stderr: "ignore" });
}
