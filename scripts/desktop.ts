// Builds dist/Facetta.app (Apple silicon): web UI + facetta + agentgateway, then the Electrobun window around them.
// Signing and notarizing happen only when APPLE_SIGNING_IDENTITY, APPLE_ID, APPLE_TEAM_ID and APPLE_APP_PASSWORD are all set.
import { $ } from "bun";
import { APP_NAME } from "../src/server/config.ts";

const target = "darwin-arm64";
const appName = APP_NAME[0]!.toUpperCase() + APP_NAME.slice(1);
const env = process.env;
const sign = ["APPLE_SIGNING_IDENTITY", "APPLE_ID", "APPLE_TEAM_ID", "APPLE_APP_PASSWORD"].every(k => env[k]);

if (!(await Bun.file(`vendor/${target}/agentgateway`).exists())) await $`sh scripts/vendor.sh`;
await $`bun scripts/build.ts ${target}`; // UI, compiled facetta, agentgateway in dist/facetta-darwin-arm64

await $`rm -rf desktop/stage && mkdir -p desktop/stage`;
await $`cp dist/${APP_NAME}-${target}/${APP_NAME} dist/${APP_NAME}-${target}/agentgateway desktop/stage/`;
await $`cd desktop && bunx electrobun@2.0.8 build --env=stable`.env({
	...env, FACETTA_SIGN: sign ? "1" : "0",
	ELECTROBUN_DEVELOPER_ID: env["APPLE_SIGNING_IDENTITY"] ?? "", ELECTROBUN_APPLEID: env["APPLE_ID"] ?? "",
	ELECTROBUN_TEAMID: env["APPLE_TEAM_ID"] ?? "", ELECTROBUN_APPLEIDPASS: env["APPLE_APP_PASSWORD"] ?? "",
});
console.log(sign ? "signed and notarized" : "unsigned build: set APPLE_SIGNING_IDENTITY, APPLE_ID, APPLE_TEAM_ID, APPLE_APP_PASSWORD to sign and notarize");

const built = (await $`find desktop/build -maxdepth 2 -name '*.app'`.text()).trim().split("\n")[0];
if (!built) throw new Error("Electrobun produced no .app (see desktop/build)");
await $`rm -rf dist/${appName}.app && cp -R ${built} dist/${appName}.app`;
console.log(`dist/${appName}.app`);
