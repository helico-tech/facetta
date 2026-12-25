import * as React from "react";
import { api, type Canvas, type CanvasVersion } from "./api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert, Badge } from "@/components/ui/feedback";

const names = { chat: "Changed in the conversation", restore: "Went back to an earlier version", create: "Created empty" };

export function HistoryDialog({ canvas, open, onClose, onRestore }: { canvas?: Canvas; open: boolean; onClose: () => void; onRestore: (version: number) => Promise<void> }) {
  const [versions, setVersions] = React.useState<CanvasVersion[]>();
  const [error, setError] = React.useState<string>();
  React.useEffect(() => {
    if (!open || !canvas) return;
    setVersions(undefined); setError(undefined);
    api.versions(canvas.id).then(setVersions, e => setError(e.message));
  }, [open, canvas?.id]);
  const restore = async (version: number) => { try { await onRestore(version); onClose(); } catch (e) { setError((e as Error).message); } };

  return (
    <Dialog open={open && !!canvas} onClose={onClose} title={`History of ${canvas?.title ?? ""}`}>
      <p className="text-muted-foreground">Going back adds a new version, so nothing is lost. Opened {canvas?.opened} {canvas?.opened === 1 ? "time" : "times"}.</p>
      {!versions && !error && <p className="text-muted-foreground">Loading…</p>}
      {error && <Alert title="That didn’t work">{error}</Alert>}
      {versions && (
        <ol className="divide-y overflow-hidden rounded-xl border bg-card">
          {versions.map((v, i) => (
            <li key={v.version} className="flex items-center gap-4 px-4 py-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-sm border bg-muted font-semibold">{v.version}</span>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 font-medium">{v.prompt ?? names[v.source]}</p>
                <p className="text-muted-foreground">{new Date(v.created_at).toLocaleString()}</p>
              </div>
              {i === 0 ? <Badge>Showing now</Badge> : <Button size="sm" variant="outline" aria-label={`Go back to version ${v.version}`} onClick={() => restore(v.version)}>Go back to this</Button>}
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  );
}
