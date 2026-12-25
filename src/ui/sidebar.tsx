import * as React from "react";
import { Gem, History, Pencil, Plus, Settings as SettingsIcon, Table2, Trash2, TriangleAlert, Wrench } from "lucide-react";
import type { CanvasSummary, Stats } from "./api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Badge, Spinner } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { Menu, MenuItem } from "@/components/ui/menu";
import { cn } from "@/lib/utils";

type Props = {
  hidden: boolean; canvases: CanvasSummary[]; activeId?: string; writingId?: string; failing: boolean; serversDown: number; stats?: Stats;
  onOpen: (id: string) => void; onCreate: () => void; onRename: (id: string, title: string) => Promise<void>; onDelete: (id: string) => Promise<void>;
  onHistory: (id: string) => void; onSettings: () => void; onTools: () => void;
};

const row = "flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0";

export function Sidebar(p: Props) {
  const [dialog, setDialog] = React.useState<{ kind: "rename" | "delete"; canvas: CanvasSummary }>();
  const [title, setTitle] = React.useState("");
  const [error, setError] = React.useState<string>();
  const close = () => { setDialog(undefined); setError(undefined); };
  const act = async (f: () => Promise<void>) => { try { await f(); close(); } catch (e) { setError((e as Error).message); } };

  return (
    <nav aria-label="Canvases" hidden={p.hidden} className={cn("w-56 shrink-0 flex-col border-r bg-sidebar p-2", !p.hidden && "flex")}>
      <div className="flex h-9 shrink-0 items-center gap-2.5 px-2">
        <Gem className="size-5 text-primary" aria-hidden /><h1 className="font-semibold">Facetta</h1>
      </div>
      <Button size="sm" variant="outline" className="mt-3 mb-2" onClick={p.onCreate}><Plus /> New canvas</Button>
      <h2 className="flex h-8 shrink-0 items-center px-2 text-xs font-medium text-muted-foreground">Canvases</h2>
      <ul className="-mx-1 flex-1 space-y-0.5 overflow-y-auto px-1 py-0.5">
        {p.canvases.map(c => {
          const active = c.id === p.activeId;
          return (
            <li key={c.id} className="group relative">
              <button type="button" onClick={() => p.onOpen(c.id)} aria-current={active ? "page" : undefined} className={cn(row, "pr-8", active && "bg-accent font-medium text-accent-foreground")}>
                {c.id === p.writingId ? <Spinner className="text-agent" /> : <Table2 aria-hidden />}
                <span className="truncate">{c.title}</span>
                {active && p.failing && <TriangleAlert className="ml-auto text-destructive" role="img" aria-label="Some data couldn’t load" />}
              </button>
              <Menu label={`Actions for ${c.title}`} className={cn("absolute top-1 right-1", !active && "opacity-0 group-hover:opacity-100 focus-visible:opacity-100")}>
                <MenuItem onClick={() => { setTitle(c.title); setDialog({ kind: "rename", canvas: c }); }}><Pencil /> Rename</MenuItem>
                <MenuItem onClick={() => p.onHistory(c.id)}><History /> Version history</MenuItem>
                <div className="-mx-1 my-1 h-px bg-border" />
                <MenuItem className="text-destructive" onClick={() => setDialog({ kind: "delete", canvas: c })}><Trash2 /> Delete</MenuItem>
              </Menu>
            </li>
          );
        })}
        {p.canvases.length === 0 && <li className="px-2 py-1 text-muted-foreground">No canvases yet.</li>}
      </ul>
      <div className="space-y-0.5 pt-2">
        <button type="button" className={row} onClick={p.onTools}><Wrench aria-hidden /><span className="flex-1">Tools</span>{p.serversDown > 0 && <Badge variant="destructive">{p.serversDown} not running</Badge>}</button>
        <button type="button" className={row} onClick={p.onSettings}><SettingsIcon aria-hidden />Settings</button>
      </div>
      <p className="px-2 pt-2 pb-1 text-xs text-muted-foreground" data-testid="stats">
        {p.stats ? `Model calls ${p.stats.modelCalls}, tool calls ${p.stats.toolCalls} since start` : "\u00a0"}
      </p>

      <Dialog open={dialog?.kind === "rename"} onClose={close} title="Rename canvas">
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); act(() => p.onRename(dialog!.canvas.id, title.trim())); }}>
          <Input aria-label="Title" value={title} onChange={e => setTitle(e.target.value)} autoFocus />
          <Button type="submit" disabled={!title.trim()}>Rename</Button>
        </form>
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </Dialog>
      <Dialog open={dialog?.kind === "delete"} onClose={close} title="Delete canvas">
        <p>Delete “{dialog?.canvas.title}” and all its versions? This cannot be undone.</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button variant="destructive" onClick={() => act(() => p.onDelete(dialog!.canvas.id))}>Delete</Button>
        </div>
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </Dialog>
    </nav>
  );
}
