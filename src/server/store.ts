import { Database } from "bun:sqlite";
import { join } from "node:path";

const DEMO_PROGRAM = `$status = "all"
$page = 1
regs = Query("demo_list_registrations", {page: $page, pageSize: 25, status: $status}, {rows: [], total: 0})
title = Heading("Registrations", "Demo data, loaded one page at a time through the gateway")
filter = SelectField("status", "Status", [{value: "all", label: "All"}, {value: "active", label: "Active"}, {value: "pending", label: "Pending"}, {value: "cancelled", label: "Cancelled"}], $status)
table = DataTable([{key: "id", label: "ID"}, {key: "name", label: "Name"}, {key: "course", label: "Course"}, {key: "status", label: "Status"}, {key: "registered_on", label: "Registered"}], regs.rows, regs.total, $page, 25)
root = Stack([title, filter, table])`;

export type Canvas = { id: string; title: string; program: string; opened: number };

export function openStore(dataDir: string) {
  const db = new Database(join(dataDir, "canvases.sqlite"), { create: true, strict: true });
  db.run("PRAGMA journal_mode = WAL");
  db.run(`CREATE TABLE IF NOT EXISTS canvases (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, program TEXT NOT NULL,
    opened INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  db.query("INSERT OR IGNORE INTO canvases (id, title, program) VALUES ('demo', 'Registrations', $p)").run({ p: DEMO_PROGRAM });
  return {
    open: (id: string) =>
      db.query("UPDATE canvases SET opened = opened + 1 WHERE id = $id RETURNING id, title, program, opened").get({ id }) as Canvas | null,
    close: () => db.close(),
  };
}
