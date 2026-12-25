import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createServer } from "node:net";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { APP_NAME, VERSION } from "./config.ts";

// A compiled executable runs its code from an embedded file system ("/$bunfs/..."), wherever the executable is placed.
const compiled = /\$bunfs|~BUN/.test(Bun.main);
/** Command that starts this same program again with another subcommand. */
const self = (sub: string) => compiled
  ? { cmd: process.execPath, args: [sub] }
  : { cmd: process.execPath, args: [resolve(import.meta.dir, "main.ts"), sub] };

function findBinary(override = process.env.FACETTA_GATEWAY_BIN) {
  const here = dirname(process.execPath); // inside an .app bundle: Contents/MacOS
  const places = override ? [override] : [
    join(here, "agentgateway"),
    join(here, "../libexec/agentgateway"), // Homebrew layout
    resolve(import.meta.dir, `../../vendor/${process.platform}-${process.arch}/agentgateway`),
  ];
  const found = places.find(p => existsSync(p));
  if (!found) throw new Error(`agentgateway not found. Looked in:\n  ${places.join("\n  ")}`);
  return found;
}

const freePort = () => new Promise<number>((ok, fail) => {
  const s = createServer().once("error", fail).listen(0, "127.0.0.1", () => {
    const { port } = s.address() as { port: number };
    s.close(() => ok(port));
  });
});

export async function startGateway(opts: { dataDir: string; url?: string; binary?: string; demo?: boolean }) {
  let child: Bun.Subprocess | undefined;
  let url = opts.url;
  let targetNames: string[] = [];
  const headers: Record<string, string> = {};

  if (!url) {
    // The user's list of MCP servers and APIs, in agentgateway's own target format.
    const targetsFile = join(opts.dataDir, "targets.json");
    if (!existsSync(targetsFile)) writeFileSync(targetsFile, "[]\n");
    const listed = JSON.parse(readFileSync(targetsFile, "utf8")) as any[];
    if (opts.demo && !listed.some(t => t.name === "demo")) listed.push({ name: "demo", builtin: "demo-mcp" }); // in memory only
    const targets = listed
      .map(({ builtin, ...t }) => builtin ? { ...t, stdio: self(builtin) } : t);

    targetNames = targets.map((t: any) => t.name);
    // agentgateway refuses connections when it has no servers, so with none there is nothing to start.
    if (!targets.length) return {
      url: "", targets: targetNames, listTools: async () => [] as Tool[],
      callTool: async (name: string, _args: Record<string, unknown>): Promise<CallToolResult> => { throw new Error(`unknown tool "${name}"`); },
      async stop() {},
    };
    const port = await freePort();
    const key = crypto.randomUUID() + crypto.randomUUID();
    const configFile = join(opts.dataDir, "gateway.generated.json");
    writeFileSync(configFile, JSON.stringify({
      config: { adminAddr: "off", statsAddr: "off", readinessAddr: "off",
        session: { key: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex") } }, // without a key, the gateway rewrites this file
      gateways: { default: { port, bindAddress: "127.0.0.1" } }, // the default is every network interface
      mcp: {
        gateways: "default",
        prefixMode: "always",      // tool names stay the same when a second server is added
        failureMode: "failOpen",   // one broken server doesn't take down the rest
        dnsRebindingProtection: true,
        policies: { apiKey: { mode: "strict", keys: [{ key }] } },
        targets,
      },
    }, null, 2), { mode: 0o600 });
    chmodSync(configFile, 0o600);

    // A gateway left over from a facetta that was killed would run on forever with the old key: stop it first.
    const pidFile = join(opts.dataDir, "gateway.pid");
    if (existsSync(pidFile)) {
      const old = Number(readFileSync(pidFile, "utf8"));
      const name = old > 1 ? Bun.spawnSync(["ps", "-p", String(old), "-o", "comm="]).stdout.toString() : "";
      if (name.includes("agentgateway")) try { process.kill(old); } catch { /* already gone */ }
    }
    const log = Bun.file(join(opts.dataDir, "gateway.log"));
    child = Bun.spawn([findBinary(opts.binary), "-f", configFile], { stdout: log, stderr: "ignore", stdin: "ignore" });
    writeFileSync(pidFile, String(child.pid));
    url = `http://127.0.0.1:${port}/mcp`;
    headers.Authorization = `Bearer ${key}`;
  }

  let client: Client | undefined;
  async function connect() {
    if (client) return client;
    const c = new Client({ name: APP_NAME, version: VERSION });
    await c.connect(new StreamableHTTPClientTransport(new URL(url!), { requestInit: { headers } }));
    c.onclose = () => { if (client === c) client = undefined; };
    return (client = c);
  }

  let lastError: unknown;
  for (let i = 0; i < 100; i++) {
    if (child && child.exitCode !== null) { lastError = new Error("the gateway stopped; see gateway.log"); break; }
    try { await connect(); lastError = undefined; break; } catch (e) { lastError = e; await Bun.sleep(100); }
  }
  if (lastError) { child?.kill(); throw new Error(`Could not connect to the gateway: ${(lastError as Error).message}`); }

  const listTools = async () => {
    const c = await connect();
    const tools = [];
    let cursor: string | undefined;
    do { const r = await c.listTools({ cursor }); tools.push(...r.tools); cursor = r.nextCursor; } while (cursor);
    return tools;
  };

  return {
    url,
    /** Names of the servers we configured ourselves; empty with --gateway-url. */
    targets: targetNames,
    listTools,
    async callTool(name: string, args: Record<string, unknown>) {
      return (await connect()).callTool({ name, arguments: args }, undefined, { timeout: 30_000 });
    },
    async stop() {
      await client?.close().catch(() => {});
      if (child && child.exitCode === null) { child.kill(); await child.exited; }
    },
  };
}

export type Gateway = Awaited<ReturnType<typeof startGateway>>;
/** What the rest of the backend needs from a gateway (tests can supply a fake). */
export type GatewayLike = Pick<Gateway, "listTools" | "callTool" | "targets">;
