import * as React from "react";
import { ArrowUp, KeyRound, Square, Undo2 } from "lucide-react";
import { chat, type Canvas } from "./api";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Spinner } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";

// version: the version of the canvas this message made. retry: the request to send again after a failure.
type Msg = { role: "user" | "agent" | "error"; text: string; version?: number; retry?: string };

// The only part of the UI that calls the model. Streams the program to the canvas while the agent writes it.
export function Chat({ hidden, canvas, noKey, onSettings, onWriting, onDone, onRestore }: {
  hidden: boolean; canvas: Canvas; noKey: boolean; onSettings: () => void;
  onWriting: (id: string, program: string | null, busy: boolean) => void; onDone: (c: Canvas) => void; onRestore: (id: string, version: number) => Promise<Canvas>;
}) {
  const [history, setHistory] = React.useState<Record<string, Msg[]>>({});
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState<{ id: string; abort: AbortController }>();
  const log = React.useRef<HTMLDivElement>(null);
  const messages = history[canvas.id] ?? [];
  React.useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [canvas.id, messages.length, messages.at(-1)?.text, busy, hidden]);

  const edit = (id: string, f: (list: Msg[]) => Msg[]) => setHistory(h => ({ ...h, [id]: f(h[id] ?? []) }));
  const add = (id: string, m: Msg) => edit(id, l => [...l, m]);
  // Extends the agent's message of this turn, or starts it.
  const agent = (id: string, f: (m: Msg) => Msg) => edit(id, l => l.at(-1)?.role === "agent" ? [...l.slice(0, -1), f(l.at(-1)!)] : [...l, f({ role: "agent", text: "" })]);

  async function send(message: string) {
    if (!message || busy || noKey) return;
    const id = canvas.id, abort = new AbortController();
    setBusy({ id, abort }); onWriting(id, null, true); add(id, { role: "user", text: message });
    try {
      for await (const ev of chat(id, message, abort.signal)) {
        if (ev.type === "program") onWriting(id, ev.program, true);
        else if (ev.type === "text") agent(id, m => ({ ...m, text: m.text + ev.delta }));
        else if (ev.type === "done") { agent(id, m => ({ ...m, text: m.text || "Done.", version: ev.canvas.version })); onDone(ev.canvas); }
        else if (ev.type === "error") add(id, { role: "error", text: ev.error, retry: message });
      }
    } catch (err) { add(id, abort.signal.aborted ? { role: "agent", text: "Stopped." } : { role: "error", text: (err as Error).message, retry: message }); }
    onWriting(id, null, false); setBusy(undefined);
  }
  const submit = () => { const message = text.trim(); if (message && !busy) { setText(""); send(message); } };
  const goBack = async (version: number) => {
    const id = canvas.id;
    try { const c = await onRestore(id, version); add(id, { role: "user", text: `Went back to version ${version}.`, version: c.version }); }
    catch (e) { add(id, { role: "error", text: (e as Error).message }); }
  };

  return (
    <aside aria-label="Conversation" hidden={hidden} className={cn("w-80 shrink-0 flex-col border-l bg-sidebar", !hidden && "flex")}>
      <h2 className="flex h-13 shrink-0 items-center border-b px-5 font-semibold">Conversation</h2>
      <div ref={log} role="log" aria-live="polite" className="flex-1 space-y-5 overflow-y-auto p-5">
        {messages.length === 0 && !busy && <p className="text-muted-foreground">Describe the screen you want, or what to change. Only the parts you ask about change.</p>}
        {messages.map((m, i) => m.role === "error" ? (
          <Alert key={i} title="Not changed">
            <p>{m.text}</p>
            {m.retry && <Button size="sm" variant="outline" disabled={!!busy || noKey} onClick={() => send(m.retry!)}>Try again</Button>}
          </Alert>
        ) : (
          <div key={i}>
            <p className={cn("text-xs font-semibold", m.role === "agent" ? "text-agent" : "text-muted-foreground")}>{m.role === "agent" ? "Agent" : "You"}</p>
            <p className="break-words whitespace-pre-wrap">{m.text}</p>
            {m.version === canvas.version && <Badge className="mt-2">Version {m.version}, showing now</Badge>}
            {m.version !== undefined && m.version !== canvas.version && (
              <Button size="sm" variant="outline" className="mt-2" disabled={!!busy} onClick={() => goBack(m.version!)}><Undo2 /> Go back to version {m.version}</Button>
            )}
          </div>
        ))}
      </div>
      <div className="px-3 pb-3">
        {noKey ? (
          <div className="space-y-2.5 rounded-md border bg-card p-3">
            <p>Your canvases work without a model key. Changing them needs one.</p>
            <Button size="sm" onClick={onSettings}><KeyRound /> Add a key</Button>
          </div>
        ) : busy ? (
          <div className="rounded-md border border-input bg-card p-2 shadow-xs">
            <p role="status" className="flex min-h-10 items-center gap-2.5 px-1 text-agent"><Spinner />{busy.id === canvas.id ? "Writing…" : "Writing another canvas…"}</p>
            <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => busy.abort.abort()}><Square /> Stop</Button></div>
          </div>
        ) : (
          <form onSubmit={e => { e.preventDefault(); submit(); }}
            className="rounded-md border border-input bg-card p-2 shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
            <textarea aria-label="Message" rows={2} value={text} onChange={e => setText(e.target.value)} placeholder="What should change?"
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
              className="block w-full resize-none bg-transparent px-1 pt-1 outline-none placeholder:text-muted-foreground" />
            <div className="flex justify-end"><Button type="submit" size="icon" aria-label="Send" disabled={!text.trim()}><ArrowUp /></Button></div>
          </form>
        )}
      </div>
    </aside>
  );
}
