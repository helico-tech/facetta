// Model keys live in the macOS Keychain. Elsewhere (tests, Linux) only the env vars are read.
// An env var also wins on macOS, which is handy for development. Keys are never logged or returned.
import type { ProviderId } from "../shared/api.ts";
import { APP_NAME } from "./config.ts";

const ENV: Record<ProviderId, string> = { anthropic: "FACETTA_ANTHROPIC_KEY", openrouter: "FACETTA_OPENROUTER_KEY" };
const mac = process.platform === "darwin";
const id = (p: ProviderId) => ({ service: APP_NAME, name: `${p}-key` });

export async function getKey(p: ProviderId): Promise<string | null> {
  return process.env[ENV[p]] || (mac ? await Bun.secrets.get(id(p)) : null) || null;
}
export async function setKey(p: ProviderId, key: string) {
  if (!mac) throw new Error(`The Keychain is only available on macOS. Set ${ENV[p]} instead.`);
  await Bun.secrets.set({ ...id(p), value: key });
}
export async function deleteKey(p: ProviderId) {
  if (mac) await Bun.secrets.delete(id(p));
}
