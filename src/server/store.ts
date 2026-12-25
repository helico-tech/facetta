import { Database } from "bun:sqlite";
import { join } from "node:path";
import type { Canvas, CanvasSummary, CanvasVersion, ProviderId } from "../shared/api.ts";

const DEMO_PROGRAM = `$status = "all"
$page = 1
regs = Query("demo_list_registrations", {page: $page, pageSize: 25, status: $status}, {rows: [], total: 0})
title = Heading("Registrations", "Demo data, loaded one page at a time through the gateway")
count = Metric("Registrations", regs.total, "matching the filter")
filter = Select("status", "Status", [{value: "all", label: "All"}, {value: "active", label: "Active"}, {value: "pending", label: "Pending"}, {value: "cancelled", label: "Cancelled"}], $status)
table = DataTable([{key: "id", label: "ID"}, {key: "name", label: "Name"}, {key: "course", label: "Course"}, {key: "status", label: "Status"}, {key: "registered_on", label: "Registered"}], regs.rows, regs.total, $page, 25)
root = Stack([title, count, filter, table])`;

export const NEW_TITLE = "Untitled canvas";
export type Store = ReturnType<typeof openStore>;

export function openStore(dataDir: string, opts: { demo?: boolean } = {}) {
  const db = new Database(join(dataDir, "canvases.sqlite"), { create: true, strict: true });
  db.run("PRAGMA journal_mode = WAL");
  db.run("PRAGMA foreign_keys = ON");
  const hadCanvases = !!db.query("SELECT 1 FROM sqlite_master WHERE name = 'canvases'").get();
  db.run(`CREATE TABLE IF NOT EXISTS canvases (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, opened INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  db.run(`CREATE TABLE IF NOT EXISTS canvas_versions (
    canvas_id TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE, version INTEGER NOT NULL,
    program TEXT NOT NULL, source TEXT NOT NULL, prompt TEXT, created_at TEXT NOT NULL,
    PRIMARY KEY (canvas_id, version))`);
  // An approval covers the exact sample text the person saw, for one version of the tool's description and schema.
  if (!(db.query("PRAGMA table_info(tool_sample_approvals)").all() as { name: string }[]).some(c => c.name === "sample")) db.run("DROP TABLE IF EXISTS tool_sample_approvals");
  db.run("CREATE TABLE IF NOT EXISTS tool_sample_approvals (tool TEXT PRIMARY KEY, hash TEXT NOT NULL, sample TEXT NOT NULL)");
  db.run("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");

  // Milestone 0 kept the program in the canvases table. It becomes version 1.
  const cols = (db.query("PRAGMA table_info(canvases)").all() as { name: string }[]).map(c => c.name);
  if (cols.includes("program")) {
    db.transaction(() => {
      if (!cols.includes("updated_at")) { db.run("ALTER TABLE canvases ADD COLUMN updated_at TEXT"); db.run("UPDATE canvases SET updated_at = created_at"); }
      const now = new Date().toISOString();
      for (const c of db.query("SELECT id, program FROM canvases").all() as { id: string; program: string }[])
        db.query("INSERT OR IGNORE INTO canvas_versions VALUES ($id, 1, $p, 'create', NULL, $now)")
          .run({ id: c.id, p: c.program.replaceAll("SelectField(", "Select("), now });
      db.run("ALTER TABLE canvases DROP COLUMN program");
    })();
  }

  const now = () => new Date().toISOString();
  const SELECT = `SELECT c.id, c.title, c.opened, c.updated_at, v.version, v.program FROM canvases c
    JOIN canvas_versions v ON v.canvas_id = c.id AND v.version = (SELECT MAX(version) FROM canvas_versions WHERE canvas_id = c.id)`;
  const get = (id: string) => db.query(`${SELECT} WHERE c.id = $id`).get({ id }) as Canvas | null;

  function addVersion(id: string, program: string, source: CanvasVersion["source"], prompt: string | null) {
    const t = now();
    db.transaction(() => {
      const { n } = db.query("SELECT COALESCE(MAX(version), 0) + 1 AS n FROM canvas_versions WHERE canvas_id = $id").get({ id }) as { n: number };
      db.query("INSERT INTO canvas_versions VALUES ($id, $n, $program, $source, $prompt, $t)").run({ id, n, program, source, prompt, t });
      db.query("UPDATE canvases SET updated_at = $t WHERE id = $id").run({ id, t });
    })();
    return get(id)!;
  }
  function create(title: string, program = "", id: string = crypto.randomUUID()) {
    db.query("INSERT INTO canvases (id, title, updated_at) VALUES ($id, $title, $t)").run({ id, title, t: now() });
    return addVersion(id, program, "create", null);
  }
  if (opts.demo && !hadCanvases) create("Registrations", DEMO_PROGRAM, "demo"); // only with --demo, on a brand-new database

  const setting = (key: string) => (db.query("SELECT value FROM settings WHERE key = $key").get({ key }) as { value: string } | null)?.value;
  const put = (key: string, value: string) => db.query("INSERT OR REPLACE INTO settings VALUES ($key, $value)").run({ key, value });

  return {
    list: () => db.query("SELECT id, title, updated_at, (SELECT MAX(version) FROM canvas_versions WHERE canvas_id = id) AS version FROM canvases ORDER BY updated_at DESC, rowid DESC").all() as CanvasSummary[],
    create, get, addVersion,
    open(id: string) { db.query("UPDATE canvases SET opened = opened + 1 WHERE id = $id").run({ id }); return get(id); },
    rename(id: string, title: string) { db.query("UPDATE canvases SET title = $title, updated_at = $t WHERE id = $id").run({ id, title, t: now() }); return get(id); },
    remove: (id: string) => db.query("DELETE FROM canvases WHERE id = $id").run({ id }).changes > 0,
    versions: (id: string) => db.query("SELECT version, created_at, source, prompt FROM canvas_versions WHERE canvas_id = $id ORDER BY version DESC").all({ id }) as CanvasVersion[],
    restore(id: string, version: number) {
      const old = db.query("SELECT program FROM canvas_versions WHERE canvas_id = $id AND version = $version").get({ id, version }) as { program: string } | null;
      return old ? addVersion(id, old.program, "restore", null) : null;
    },
    approval: (tool: string) => db.query("SELECT hash, sample FROM tool_sample_approvals WHERE tool = $tool").get({ tool }) as { hash: string; sample: string } | null,
    approve: (tool: string, hash: string, sample: string) => db.query("INSERT OR REPLACE INTO tool_sample_approvals VALUES ($tool, $hash, $sample)").run({ tool, hash, sample }),
    revoke: (tool: string) => db.query("DELETE FROM tool_sample_approvals WHERE tool = $tool").run({ tool }),
    setting, put,
    provider: () => (setting("provider") as ProviderId | undefined) ?? "anthropic",
    close: () => db.close(),
  };
}
