// A small MCP server with invented data. Facetta starts it through the gateway on first run.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const TOTAL = 100_000;
const STATUSES = ["active", "pending", "cancelled"] as const;
const COURSES = ["Pottery", "Sailing", "Photography", "Italian", "Woodwork"];
const row = (i: number) => ({
  id: i,
  name: `Participant ${String(i).padStart(6, "0")}`,
  course: COURSES[(i * 7) % COURSES.length],
  status: STATUSES[(i * i) % 3 === 0 ? 0 : i % 3],
  registered_on: new Date(Date.UTC(2026, 11, 1) - i * 300_000).toISOString().slice(0, 10),
});
const ALL = Array.from({ length: TOTAL }, (_, i) => row(i + 1));

export async function runDemoMcp() {
  const server = new McpServer({ name: "demo", version: "1.0.0" });
  server.registerTool("list_registrations", {
    description: "List registrations, newest first, one page at a time.",
    inputSchema: {
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).default(25),
      status: z.enum(["all", ...STATUSES]).default("all"),
    },
    outputSchema: { rows: z.array(z.record(z.string(), z.any())), total: z.number(), served_at: z.string() },
    annotations: { readOnlyHint: true },
  }, async ({ page, pageSize, status }) => {
    const all = status === "all" ? ALL : ALL.filter(r => r.status === status);
    const out = { rows: all.slice((page - 1) * pageSize, page * pageSize), total: all.length, served_at: new Date().toISOString() };
    return { structuredContent: out, content: [{ type: "text", text: JSON.stringify(out) }] };
  });
  // Exists to prove that Facetta refuses tools that are not marked read-only.
  server.registerTool("cancel_registration", {
    description: "Cancel a registration.",
    inputSchema: { id: z.number().int() },
    annotations: { readOnlyHint: false, destructiveHint: true },
  }, async ({ id }) => ({ content: [{ type: "text", text: `cancelled ${id}` }] }));
  await server.connect(new StdioServerTransport());
}
