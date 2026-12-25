import * as React from "react";
import { History, Pencil, Plus, Settings as SettingsIcon, Trash2, Wrench } from "lucide-react";
import { api, type CanvasSummary, type CanvasVersion } from "./api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = {
  canvases: CanvasSummary[]; activeId?: string; onOpen: (id: string) => void; onCreate: () => void;
  onRename: (id: string, title: string) => void; onDelete: (id: string) => void; onRestore: (id: string, version: number) => void;
  onSettings: () => void; onTools: () => void;
};

export function Sidebar(p: Props) {
  const [dialog, setDialog] = React.useState<"rename" | "delete" | "history">();
  const [title, setTitle] = React.useState("");
  const [versions, setVersions] = React.useState<CanvasVersion[]>();
  const [error, setError] = React.useState<string>();
  const active = p.canvases.find(c => c.id === p.activeId);
  const close = () => { setDialog(undefined); setError(undefined); };
  const act = async (f: () => void | Promise<void>) => { try { await f(); close(); } catch (e) { setError((e as Error).message); } };

  return (
    <nav aria-label="Canvases" className="flex w-60 shrink-0 flex-col border-r">
      <div className="flex items-center justify-between p-3">
        <h1 className="font-semibold">Facetta</h1>
        <Button size="sm" onClick={p.onCreate}><Plus /> New</Button>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2">
        {p.canvases.map(c => (
          <li key={c.id}>
            <button type="button" onClick={() => p.onOpen(c.id)} aria-current={c.id === p.activeId ? "page" : undefined}
              className={cn("w-full truncate rounded-md px-3 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", c.id === p.activeId && "bg-accent font-medium")}>
              {c.title}
            </button>
          </li>
        ))}
        {p.canvases.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No canvases yet.</li>}
      </ul>
      {active && (
        <div className="flex gap-1 border-t p-2" role="group" aria-label={`Actions for ${active.title}`}>
          <Button variant="ghost" size="icon" aria-label="Rename canvas" onClick={() => { setTitle(active.title); setDialog("rename"); }}><Pencil /></Button>
          <Button variant="ghost" size="icon" aria-label="Version history" onClick={() => { setVersions(undefined); setDialog("history"); api.versions(active.id).then(setVersions, e => setError(e.message)); }}><History /></Button>
          <Button variant="ghost" size="icon" aria-label="Delete canvas" onClick={() => setDialog("delete")}><Trash2 /></Button>
        </div>
      )}
      <div className="flex gap-1 border-t p-2">
        <Button variant="ghost" size="sm" onClick={p.onTools}><Wrench /> Tools</Button>
        <Button variant="ghost" size="sm" onClick={p.onSettings}><SettingsIcon /> Settings</Button>
      </div>

      <Dialog open={dialog === "rename"} onClose={close} title="Rename canvas">
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); act(() => p.onRename(active!.id, title.trim())); }}>
          <Input aria-label="Title" value={title} onChange={e => setTitle(e.target.value)} autoFocus />
          <Button type="submit" disabled={!title.trim()}>Rename</Button>
        </form>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </Dialog>
      <Dialog open={dialog === "delete"} onClose={close} title="Delete canvas">
        <p className="text-sm">Delete “{active?.title}” and all its versions? This cannot be undone.</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button variant="destructive" onClick={() => act(() => p.onDelete(active!.id))}>Delete</Button>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </Dialog>
      <Dialog open={dialog === "history"} onClose={close} title={`History of ${active?.title ?? ""}`}>
        {!versions && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <ol className="space-y-2">
          {versions?.map((v, i) => (
            <li key={v.version} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium">Version {v.version}{i === 0 && " (current)"} <span className="font-normal text-muted-foreground">{v.source}, {new Date(v.created_at).toLocaleString()}</span></p>
                {v.prompt && <p className="truncate text-muted-foreground">{v.prompt}</p>}
              </div>
              {i > 0 && <Button size="sm" variant="outline" onClick={() => act(() => p.onRestore(active!.id, v.version))}>Undo to this</Button>}
            </li>
          ))}
        </ol>
      </Dialog>
    </nav>
  );
}
