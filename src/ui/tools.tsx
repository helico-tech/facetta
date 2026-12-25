import * as React from "react";
import { api, type ToolsResponse } from "./api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

type ToolInfoT = ToolsResponse["tools"][number];

function Tool({ tool, provider, reload }: { tool: ToolInfoT; provider: string; reload: () => void }) {
  const [sample, setSample] = React.useState<unknown>();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true); setError(undefined);
    try { await f(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return (
    <li className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <code className="text-sm font-medium">{tool.name}</code>
        <span className="text-xs text-muted-foreground">{tool.sample === "approved" ? "Sample approved" : tool.sample === "pending" ? "Tool changed: approve its sample again" : "Description and schema only"}</span>
      </div>
      {tool.description && <p className="text-sm text-muted-foreground">{tool.description}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => run(async () => setSample((await api.sample(tool.name)).sample))}>Show sample</Button>
        {tool.sample !== "none" && <Button size="sm" variant="outline" disabled={busy} onClick={() => run(async () => { await api.revoke(tool.name); setSample(undefined); reload(); })}>Revoke</Button>}
      </div>
      {sample !== undefined && (
        <div className="space-y-2">
          <pre className="max-h-48 overflow-auto rounded-md bg-muted p-2 text-xs">{JSON.stringify(sample, null, 2)}</pre>
          {tool.sample !== "approved" && (
            <div className="flex items-center gap-3">
              <p className="text-sm">Sent to {provider}: exactly this sample, saved now and sent with every request, so the agent can see the shape of the data.</p>
              <Button size="sm" disabled={busy} onClick={() => run(async () => { await api.approve(tool.name, sample); reload(); })}>Approve</Button>
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </li>
  );
}

export function ToolsDialog({ open, onClose, providerName }: { open: boolean; onClose: () => void; providerName: string }) {
  const [data, setData] = React.useState<ToolsResponse>();
  const [error, setError] = React.useState<string>();
  const load = React.useCallback(() => api.tools().then(setData, e => setError(e.message)), []);
  React.useEffect(() => { if (open) { setError(undefined); load(); } }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title="Tools">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!data && !error && <p className="text-sm text-muted-foreground">Loading tools…</p>}
      {data && (
        <>
          <section aria-label="Servers" className="space-y-1">
            <h3 className="text-sm font-medium">Servers</h3>
            {data.servers.length === 0 && <p className="text-sm text-muted-foreground">No servers found.</p>}
            <ul className="text-sm">
              {data.servers.map(s => (
                <li key={s.name}><span className="font-medium">{s.name}</span>{" "}
                  <span className={s.ok ? "text-muted-foreground" : "text-destructive"}>{s.ok ? "running" : `not running${s.error ? `: ${s.error}` : ""}`}</span></li>
              ))}
            </ul>
          </section>
          <section aria-label="Read-only tools" className="space-y-2">
            <h3 className="text-sm font-medium">Read-only tools the agent can use</h3>
            <p className="text-xs text-muted-foreground">Prompts and tool descriptions go to {providerName}. A sample result is only sent after you approve it.</p>
            {data.tools.length === 0 && <p className="text-sm text-muted-foreground">No read-only tools yet.</p>}
            <ul className="space-y-2">{data.tools.map(t => <Tool key={t.name} tool={t} provider={providerName} reload={load} />)}</ul>
          </section>
          {data.blocked.length > 0 && (
            <section aria-label="Blocked tools" className="space-y-1">
              <h3 className="text-sm font-medium">Blocked: not marked read-only</h3>
              <ul className="space-y-1 text-sm">
                {data.blocked.map(b => <li key={b.name}><code>{b.name}</code> <span className="text-muted-foreground">{b.reason}</span></li>)}
              </ul>
            </section>
          )}
        </>
      )}
    </Dialog>
  );
}
