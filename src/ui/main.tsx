import "./zod-config";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { Renderer, useRendererQuery } from "@openuidev/react-lang";
import { canvasLibrary } from "./canvas-library";
import { api, toolProvider, type Canvas, type CanvasSummary, type Settings, type Stats } from "./api";
import { Chat } from "./chat";
import { SettingsDialog } from "./settings";
import { Sidebar } from "./sidebar";
import { ToolsDialog } from "./tools";
import "./app.css";

const LAST = "facetta.canvas";

// Queries refresh on their own timers, which the runtime never pauses. While the window is hidden the tool
// provider answers from its last result; when it is shown again, refresh everything once.
function RefreshOnShow() {
  const { refresh } = useRendererQuery();
  React.useEffect(() => {
    const show = () => { if (!document.hidden) refresh?.(); };
    document.addEventListener("visibilitychange", show);
    return () => document.removeEventListener("visibilitychange", show);
  }, [refresh]);
  return null;
}

function App() {
  const [canvases, setCanvases] = React.useState<CanvasSummary[]>([]);
  const [canvas, setCanvas] = React.useState<Canvas>();
  const [streaming, setStreaming] = React.useState<string | null>(null); // partial program while the agent writes
  const [settings, setSettings] = React.useState<Settings>();
  const [stats, setStats] = React.useState<Stats>();
  const [dialog, setDialog] = React.useState<"settings" | "tools">();
  const [error, setError] = React.useState<string>();
  const fail = (e: Error) => setError(e.message);

  const refreshList = () => api.canvases().then(setCanvases, fail);
  const open = async (id: string) => {
    try {
      setCanvas(await api.canvas(id)); setStreaming(null); setError(undefined);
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

  const create = async () => { try { const c = await api.create(); await refreshList(); await open(c.id); } catch (e) { fail(e as Error); } };
  const remove = async (id: string) => {
    await api.remove(id);
    const list = await api.canvases();
    setCanvases(list);
    if (canvas?.id === id) { localStorage.removeItem(LAST); list[0] ? await open(list[0].id) : setCanvas(undefined); }
  };
  const restore = async (id: string, version: number) => { const c = await api.restore(id, version); setCanvas(c); await refreshList(); };
  const rename = async (id: string, title: string) => {
    await api.rename(id, title);
    setCanvas(c => c && c.id === id ? { ...c, title } : c);
    await refreshList();
  };
  const done = (c: Canvas) => { setCanvas(c); refreshList(); };

  const noKey = !!settings && !settings.hasKey[settings.provider];
  const program = streaming ?? canvas?.program ?? "";

  return (
    <div className="flex h-screen">
      <Sidebar canvases={canvases} activeId={canvas?.id} onOpen={open} onCreate={create} onRename={rename} onDelete={remove} onRestore={restore}
        onSettings={() => setDialog("settings")} onTools={() => setDialog("tools")} />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex-1 overflow-y-auto p-6" aria-label={canvas?.title ?? "Canvas"}>
          {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
          {canvas && !document.hidden && !program && <p className="text-muted-foreground">This canvas is empty. Describe what you want in the chat.</p>}
          {canvas && program && (
            <Renderer.Root key={canvas.id} response={program} library={canvasLibrary} toolProvider={toolProvider} isStreaming={streaming !== null}
              onError={errors => { if (errors.length) console.error("canvas errors", JSON.stringify(errors)); }}>
              <RefreshOnShow />
              <Renderer.Content />
            </Renderer.Root>
          )}
          {!canvas && !error && <p className="text-muted-foreground">Create a canvas to begin.</p>}
        </main>
        <footer className="border-t px-6 py-2 text-xs text-muted-foreground" data-testid="stats">
          {stats ? `Model calls ${stats.modelCalls}, tool calls ${stats.toolCalls} since start` : "\u00a0"}
          {canvas && ` · ${canvas.title}, opened ${canvas.opened} ${canvas.opened === 1 ? "time" : "times"}`}
        </footer>
      </div>
      {canvas && <Chat canvasId={canvas.id} noKey={noKey} onSettings={() => setDialog("settings")} onProgram={setStreaming} onDone={done} />}
      <SettingsDialog open={dialog === "settings"} onClose={() => setDialog(undefined)} settings={settings} onChange={setSettings}
        firstRun={!!settings && !settings.hasKey.anthropic && !settings.hasKey.openrouter} />
      <ToolsDialog open={dialog === "tools"} onClose={() => setDialog(undefined)} providerName={settings?.provider === "openrouter" ? "OpenRouter" : "Anthropic"} />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
