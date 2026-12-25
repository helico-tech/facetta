// Builds the UI, then one folder per platform: facetta + agentgateway.
import { $ } from "bun";
import { APP_NAME } from "../src/server/config.ts";
const targets = Bun.argv.slice(2).length ? Bun.argv.slice(2) : [`${process.platform}-${process.arch}`];
await $`bunx vite build`.quiet();
for (const t of targets) {
  const out = `dist/${APP_NAME}-${t}`;
  await $`rm -rf ${out}`; await $`mkdir -p ${out}`;
  await $`bun build --compile --minify --bytecode --sourcemap=none --target=bun-${t} src/server/main.ts --outfile ${out}/${APP_NAME}`;
  await $`cp vendor/${t}/agentgateway ${out}/`;
  await $`tar -czf ${out}.tar.gz -C dist ${APP_NAME}-${t}`;
}
