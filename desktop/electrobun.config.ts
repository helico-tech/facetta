import type { ElectrobunConfig } from "electrobun";
import { APP_NAME, VERSION } from "../src/server/config.ts";

// Signing is switched on by scripts/desktop.ts, only when the Apple env vars are set.
const sign = process.env["FACETTA_SIGN"] === "1";

export default {
	app: {
		name: APP_NAME[0]!.toUpperCase() + APP_NAME.slice(1), // "Facetta"
		identifier: `dev.${APP_NAME}.app`,
		version: VERSION,
	},
	build: {
		mainProcess: "bun",
		bun: { entrypoint: "src/bun/index.ts" },
		// scripts/desktop.ts fills stage/ with facetta + agentgateway.
		copy: { "stage/*": "bin" },
		mac: { bundleCEF: false, codesign: sign, notarize: sign, createDmg: false, bundleMode: "expanded" },
		linux: { bundleCEF: false },
		win: { bundleCEF: false },
	},
	runtime: { exitOnLastWindowClosed: true },
} satisfies ElectrobunConfig;
