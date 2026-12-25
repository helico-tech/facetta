import "./zod-config";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { Renderer } from "@openuidev/react-lang";
import { canvasLibrary } from "./canvas-library";
import { buttonVariants } from "@/components/ui/button";
import "./app.css";

type Canvas = { id: string; title: string; program: string; opened: number };

async function json(res: Response) {
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? res.statusText);
  return body;
}

// Tool calls go to Facetta's backend, which checks them and uses the gateway.
const tools = {
  callTool: ({ name, arguments: args }: { name: string; arguments?: Record<string, unknown> }) =>
    fetch("/api/tools/call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, arguments: args }) }).then(json),
};

function App() {
  const [canvas, setCanvas] = React.useState<Canvas>();
  const [error, setError] = React.useState<string>();
  const loaded = React.useRef(false);
  React.useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    fetch("/api/canvases/demo").then(json).then(setCanvas, e => setError(e.message));
  }, []);

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-8">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {canvas && (
        <Renderer.Root response={canvas.program} library={canvasLibrary} toolProvider={tools}
          onError={errors => { if (errors.length) console.error("canvas errors", JSON.stringify(errors)); }}>
          <Renderer.Content />
          <Renderer.QueryError>
            <div role="alert" className="flex items-center justify-between rounded-lg border border-destructive/40 p-4 text-sm">
              <span>Couldn’t load the data. Check that the tool is running, then try again.</span>
              <Renderer.Retry className={buttonVariants({ variant: "outline", size: "sm" })}>Try again</Renderer.Retry>
            </div>
          </Renderer.QueryError>
        </Renderer.Root>
      )}
      {canvas && <footer className="border-t pt-4 text-xs text-muted-foreground" data-testid="opened">Saved canvas, opened {canvas.opened} {canvas.opened === 1 ? "time" : "times"}</footer>}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
