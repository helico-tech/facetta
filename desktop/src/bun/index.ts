// Starts the bundled facetta server, shows it in a window, and makes sure it dies with the app.
import { BrowserWindow, app } from "electrobun/main";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { APP_NAME } from "../../../src/server/config.ts";

const dataDir = join(homedir(), "Library/Application Support", APP_NAME);
mkdirSync(dataDir, { recursive: true, mode: 0o700 });

// One app at a time: LaunchServices already focuses a running app on `open`; this covers direct launches.
const lock = join(dataDir, "desktop.pid");
if (existsSync(lock)) {
	const pid = Number(readFileSync(lock, "utf8"));
	try { process.kill(pid, 0); console.log(`already running (pid ${pid})`); process.exit(0); } catch {}
}
writeFileSync(lock, String(process.pid));

const bin = findBin();
const port = await freePort();
const server = Bun.spawn([join(bin, APP_NAME), "serve", "--port", String(port), "--data-dir", dataDir, "--gateway-bin", join(bin, "agentgateway")], {
	env: { ...process.env, FACETTA_GATEWAY_BIN: join(bin, "agentgateway") }, stdout: "inherit", stderr: "inherit",
});

// If this app is force-quit, nothing runs here any more, so a tiny shell loop outside it stops the server (and its gateway child).
Bun.spawn(["/bin/sh", "-c", `S=${server.pid}
while kill -0 ${process.pid} 2>/dev/null; do k=$(pgrep -P $S) && kids="$k $(pgrep -P $(echo $k))"; sleep 0.5; done
kill -TERM $S 2>/dev/null; sleep 2
kill -KILL $S $kids 2>/dev/null; rm -f '${lock}'`],
	{ stdin: "ignore", stdout: "ignore", stderr: "ignore" }).unref();

const stop = () => { server.kill("SIGTERM"); rmSync(lock, { force: true }); };
process.on("exit", stop);
for (const s of ["SIGTERM", "SIGINT", "SIGHUP"] as const) process.on(s, () => { stop(); process.exit(0); });
app.on("before-quit", stop);

const url = `http://127.0.0.1:${port}`;
if (!(await ready(url))) { stop(); console.error("facetta did not start"); process.exit(1); }
new BrowserWindow({ title: "Facetta", url, frame: { width: 1280, height: 860, x: 120, y: 80 } });

function findBin() {
	// Packaged: Contents/Resources/app/bin. Walk up from this file to find it.
	for (let d = import.meta.dir, i = 0; i < 6; i++, d = dirname(d))
		if (existsSync(join(d, "bin", APP_NAME))) return join(d, "bin");
	throw new Error("bundled facetta not found");
}

function freePort() {
	return new Promise<number>((ok, fail) => {
		const s = createServer().once("error", fail).listen(0, "127.0.0.1", () => {
			const { port } = s.address() as { port: number };
			s.close(() => ok(port));
		});
	});
}

async function ready(base: string) {
	for (let i = 0; i < 100 && server.exitCode === null; i++) {
		for (const path of ["/api/health", "/"]) {
			try { if ((await fetch(base + path)).ok) return true; } catch {}
		}
		await Bun.sleep(100);
	}
	return false;
}
