import * as React from "react";
import { Send } from "lucide-react";
import { chat, type Canvas } from "./api";
import { Button } from "@/components/ui/button";

type Msg = { role: "user" | "agent" | "error"; text: string };

// The only part of the UI that calls the model. Streams the program to the canvas while the agent writes it.
export function Chat({ canvasId, noKey, onSettings, onProgram, onDone }: {
  canvasId: string; noKey: boolean; onSettings: () => void; onProgram: (program: string | null) => void; onDone: (c: Canvas) => void;
}) {
  const [history, setHistory] = React.useState<Record<string, Msg[]>>({});
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const end = React.useRef<HTMLDivElement>(null);
  const messages = history[canvasId] ?? [];
  React.useEffect(() => end.current?.scrollIntoView({ block: "end" }), [messages.length, messages.at(-1)?.text]);

  const add = (id: string, m: Msg) => setHistory(h => ({ ...h, [id]: [...(h[id] ?? []), m] }));
  const grow = (id: string, delta: string) => setHistory(h => {
    const list = [...(h[id] ?? [])];
    const l = list.at(-1);
    if (l?.role === "agent") list[list.length - 1] = { ...l, text: l.text + delta }; else list.push({ role: "agent", text: delta });
    return { ...h, [id]: list };
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    const id = canvasId;
    setText(""); setBusy(true); add(id, { role: "user", text: message });
    try {
      for await (const ev of chat(id, message)) {
        if (ev.type === "program") onProgram(ev.program);
        else if (ev.type === "text") grow(id, ev.delta);
        else if (ev.type === "done") onDone(ev.canvas);
        else if (ev.type === "error") add(id, { role: "error", text: ev.error });
      }
    } catch (err) { add(id, { role: "error", text: (err as Error).message }); }
    onProgram(null); setBusy(false);
  }

  return (
    <aside aria-label="Chat" className="flex w-80 shrink-0 flex-col border-l">
      <div role="log" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-3 text-sm">
        {messages.length === 0 && <p className="text-muted-foreground">Describe the screen you want, or what to change. Only the parts you ask about change.</p>}
        {messages.map((m, i) => (
          <p key={i} className={m.role === "user" ? "ml-6 rounded-lg bg-muted p-2" : m.role === "error" ? "text-destructive" : ""} role={m.role === "error" ? "alert" : undefined}>{m.text}</p>
        ))}
        {busy && <p className="text-muted-foreground">Writing…</p>}
        <div ref={end} />
      </div>
      {noKey && (
        <p className="border-t p-3 text-sm">Add a model key to chat. <button type="button" className="underline" onClick={onSettings}>Open settings</button></p>
      )}
      <form onSubmit={submit} className="flex items-end gap-2 border-t p-3">
        <textarea aria-label="Message" rows={2} value={text} disabled={noKey} onChange={e => setText(e.target.value)} placeholder="Show a table of registrations with a status filter"
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
          className="min-h-9 flex-1 resize-none rounded-md border bg-background p-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50" />
        <Button type="submit" size="icon" aria-label="Send" disabled={busy || noKey || !text.trim()}><Send /></Button>
      </form>
    </aside>
  );
}
