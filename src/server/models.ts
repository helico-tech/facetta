// Two providers behind one small interface. Plain fetch, streaming. The model gets no tools.
import type { ProviderId } from "../shared/api.ts";
import { stats } from "./config.ts";

export type Message = { role: "user" | "assistant"; content: string };
export type ModelRequest = { system: string; messages: Message[]; signal?: AbortSignal };
export type Provider = { defaultModel: string; stream(key: string, model: string, req: ModelRequest): AsyncGenerator<string> };

/** The `data:` payloads of a server-sent-events response. */
async function* sse(res: Response): AsyncGenerator<string> {
  if (!res.ok) throw new Error(`The model API answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of res.body!) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop()!;
    for (const line of lines) if (line.startsWith("data:")) yield line.slice(5).trim();
  }
}

const anthropic: Provider = {
  defaultModel: "claude-opus-5-5",
  async *stream(key, model, { system, messages, signal }) {
    const res = await fetch(`${process.env.FACETTA_ANTHROPIC_URL ?? "https://api.anthropic.com"}/v1/messages`, {
      method: "POST", signal,
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2026-10-21" },
      body: JSON.stringify({ model, max_tokens: 32000, stream: true, system, messages }),
    });
    for await (const data of sse(res)) {
      const e = JSON.parse(data);
      if (e.type === "error") throw new Error(`The model API failed: ${e.error?.message ?? "unknown error"}`);
      if (e.type === "content_block_delta" && e.delta?.type === "text_delta") yield e.delta.text;
    }
  },
};

const openrouter: Provider = {
  defaultModel: "anthropic/claude-sonnet-4.6",
  async *stream(key, model, { system, messages, signal }) {
    const res = await fetch(`${process.env.FACETTA_OPENROUTER_URL ?? "https://openrouter.ai/api/v1"}/chat/completions`, {
      method: "POST", signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, stream: true, messages: [{ role: "system", content: system }, ...messages] }),
    });
    for await (const data of sse(res)) {
      if (data === "[DONE]") return;
      const e = JSON.parse(data);
      if (e.error) throw new Error(`The model API failed: ${e.error.message ?? "unknown error"}`);
      const text = e.choices?.[0]?.delta?.content;
      if (text) yield text;
    }
  },
};

export const providers: Record<ProviderId, Provider> = { anthropic, openrouter };
export const defaultModels = { anthropic: anthropic.defaultModel, openrouter: openrouter.defaultModel };

/** The only place a model is called, so every call is logged and counted. */
export function callModel(provider: ProviderId, model: string, key: string, req: ModelRequest) {
  stats.modelCalls++;
  console.log(`model call ${provider} ${model}`);
  return providers[provider].stream(key, model, req);
}
