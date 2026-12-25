import "./zod-config";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { Renderer, useRendererQuery } from "@openuidev/react-lang";
import { History, PanelLeft, PanelRight, Plus } from "lucide-react";
import { canvasLibrary } from "./canvas-library";
import { api, toolProvider, type Canvas, type CanvasSummary, type Settings, type Stats } from "./api";
import { Chat } from "./chat";
import { HistoryDialog } from "./history";
import { SettingsDialog } from "./settings";
import { Sidebar } from "./sidebar";
import { ToolsDialog } from "./tools";
import { Button } from "@/components/ui/button";
import { Alert, Empty } from "@/components/ui/feedback";
import "./app.css";

const LAST = "facetta.canvas";

type Status = { failed: number; at: Date };

// Queries refresh on their own timers, which the runtime never pauses. While the window is hidden the tool
// provider answers from its last result; when it is shown again, refresh everything once.
// Also tells the toolbar when the data last came in, and how many queries failed.
function QueryWatch({ onStatus }: { onStatus: (s: Status) => void }) {
  const { refresh, isLoading, errors } = useRendererQuery();
  const failed = errors.filter(e => e.source === "query").length;
  React.useEffect(() => {
    const show = () => { if (!document.hidden) refresh?.(); };
    document.addEventListener("visibilitychange", show);
    return () => document.removeEventListener("visibilitychange", show);
  }, [refresh]);
  React.useEffect(() => { if (refresh && !isLoading) onStatus({ failed, at: new Date() }); }, [!refresh, isLoading, failed]);
  return null;
}

// A panel that stays open or closed between visits.
function usePanel(name: string) {
  const key = `facetta.${name}`;
  const [open, setOpen] = React.useState(() => localStorage.getItem(key) !== "closed");
  return [open, (v: boolean) => { localStorage.setItem(key, v ? "open" : "closed"); setOpen(v); }] as const;
}

function App() {
  const [canvases, setCanvases] = React.useState<CanvasSummary[]>([]);
  const [canvas, setCanvas] = React.useState<Canvas>();
  const [writing, setWriting] = React.useState<{ id: string; program: string | null }>(); // the canvas the agent is writing, and its partial program
  const [status, setStatus] = React.useState<Status>();
  const [serversDown, setServersDown] = React.useState(0);
  const [listOpen, setListOpen] = usePanel("list");
  const [chatOpen, setChatOpen] = usePanel("chat");
  const [settings, setSettings] = React.useState<Settings>();
  const [stats, setStats] = React.useState<Stats>();
  const [dialog, setDialog] = React.useState<"settings" | "tools" | "history">();
  const [error, setError] = React.useState<string>();
  const fail = (e: Error) => setError(e.message);

  const refreshList = () => api.canvases().then(setCanvases, fail);
  const open = async (id: string) => {
    try {
      setCanvas(await api.canvas(id)); setStatus(undefined); setError(undefined);
      localStorage.setItem(LAST, id);
    } catch (e) { fail(e as Error); }
  };

  React.useEffect(() => {
    (async () => {
      try {
        const [list, s] = await Promise.all([api.canvases(), api.settings()]);
        setCanvases(list); setSettings(s);
        if (!s.hasKey.anthropic && !s.hasKey.openrouter) setDialog("settings"); // first run: explain and ask for a key
        const last = localStorage.getItem(LAST);
        const id = list.find(c => c.id === last)?.id ?? list[0]?.id;
        if (id) open(id);
      } catch (e) { fail(e as Error); }
    })();
  }, []);

  // Model and tool call counts, so you can see that paging and filtering cause no model calls.
  React.useEffect(() => {
    const tick = () => { if (!document.hidden) api.stats().then(setStats, () => {}); };
    tick();
    const t = setInterval(tick, 3000);
    return () => clearInterval(t);
  }, []);

  // Look for stopped servers at the start, when a query starts or stops failing, and after the tools dialog.
  const failing = !!status?.failed;
  React.useEffect(() => { if (!dialog) api.tools().then(t => setServersDown(t.servers.filter(s => !s.ok).length), () => {}); }, [failing, dialog]);

  const create = async () => { try { const c = await api.create(); await refreshList(); await open(c.id); setChatOpen(true); } catch (e) { fail(e as Error); } };
  const remove = async (id: string) => {
    await api.remove(id);
    const list = await api.canvases();
    setCanvases(list);
    if (canvas?.id === id) { localStorage.removeItem(LAST); list[0] ? await open(list[0].id) : setCanvas(undefined); }
  };
  const restore = async (id: string, version: number) => { const c = await api.restore(id, version); done(c); return c; };
  const rename = async (id: string, title: string) => {
    await api.rename(id, title);
    setCanvas(c => c && c.id === id ? { ...c, title } : c);
    await refreshList();
  };
  const done = (c: Canvas) => { setCanvas(open => open?.id === c.id ? c : open); refreshList(); }; // another canvas may be open by now

  const noKey = !!settings && !settings.hasKey[settings.provider];
  const partial = canvas && writing?.id === canvas.id ? writing.program : null;
  const program = partial ?? canvas?.program ?? "";

  return (
    <div className="flex h-screen">
      <Sidebar hidden={!listOpen} canvases={canvases} activeId={canvas?.id} writingId={writing?.id} failing={failing} serversDown={serversDown} stats={stats}
        onOpen={open} onCreate={create} onRename={rename} onDelete={remove} onSettings={() => setDialog("settings")} onTools={() => setDialog("tools")}
        onHistory={async id => { if (id !== canvas?.id) await open(id); setDialog("history"); }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div role="toolbar" aria-label="Canvas" className="flex h-13 shrink-0 items-center gap-1 border-b px-3">
          <Button variant="ghost" size="icon" aria-label="Canvas list" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}><PanelLeft /></Button>
          <p className="ml-auto truncate pr-2 text-xs text-muted-foreground">
            {writing && writing.id === canvas?.id ? "Being written" : status && (status.failed ? `${status.failed} ${status.failed === 1 ? "source" : "sources"} couldn’t refresh` : `Refreshed at ${status.at.toLocaleTimeString()}`)}
          </p>
          {canvas && <Button variant="ghost" size="sm" onClick={() => setDialog("history")}><History /> History</Button>}
          {canvas && <Button variant="ghost" size="icon" aria-label="Conversation" aria-expanded={chatOpen} onClick={() => setChatOpen(!chatOpen)}><PanelRight /></Button>}
        </div>
        <main className="flex-1 overflow-y-auto" aria-label={canvas?.title ?? "Canvas"}>
          <div className="mx-auto max-w-6xl p-6">
            {error && <Alert title="That didn’t work" className="mb-4">{error}</Alert>}
            {canvas && !program && (writing?.id === canvas.id
              ? <Empty title="Writing…" className="min-h-[60vh]">The first parts appear here as soon as they are ready.</Empty>
              : <Empty title="This canvas is empty" className="min-h-[60vh]">Describe what you want in the conversation.</Empty>)}
            {canvas && program && (
              <Renderer.Root key={canvas.id} response={program} library={canvasLibrary} toolProvider={toolProvider} isStreaming={partial !== null} queryLoader={<></>}
                onError={errors => { if (errors.length) console.error("canvas errors", JSON.stringify(errors)); }}>
                <QueryWatch onStatus={setStatus} />
                {/* Not Renderer.Content: that hides the whole canvas when one query fails. The runtime also fades everything
                    during each refresh; the primitives show their own loading and errors, so undo that. */}
                <div className="[&>div>div]:opacity-100!"><Renderer.DefaultContent /></div>
              </Renderer.Root>
            )}
            {!canvas && !error && <Empty title="No canvas open" className="min-h-[60vh]"><p>Create one, then describe the screen you want.</p><Button onClick={create}><Plus /> New canvas</Button></Empty>}
          </div>
        </main>
      </div>
      {canvas && <Chat hidden={!chatOpen} canvas={canvas} noKey={noKey} onSettings={() => setDialog("settings")} onDone={done} onRestore={restore}
        onWriting={(id, program, busy) => setWriting(busy ? { id, program } : undefined)} />}
      <HistoryDialog canvas={canvas} open={dialog === "history"} onClose={() => setDialog(undefined)} onRestore={async v => { await restore(canvas!.id, v); }} />
      <SettingsDialog open={dialog === "settings"} onClose={() => setDialog(undefined)} settings={settings} onChange={setSettings}
        firstRun={!!settings && !settings.hasKey.anthropic && !settings.hasKey.openrouter} />
      <ToolsDialog open={dialog === "tools"} onClose={() => setDialog(undefined)} providerName={settings?.provider === "openrouter" ? "OpenRouter" : "Anthropic"} />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
