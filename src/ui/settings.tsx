import * as React from "react";
import { Check } from "lucide-react";
import { api, type ProviderId, type Settings } from "./api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const names: Record<ProviderId, string> = { anthropic: "Claude (Anthropic)", openrouter: "OpenRouter" };

export function SettingsDialog({ open, onClose, settings, onChange, firstRun }: {
  open: boolean; onClose: () => void; settings?: Settings; onChange: (s: Settings) => void; firstRun: boolean;
}) {
  const [key, setKey] = React.useState("");
  const [model, setModel] = React.useState("");
  const [error, setError] = React.useState<string>();
  React.useEffect(() => { if (settings) setModel(settings.model); }, [settings?.model, open]);
  if (!settings) return null;
  const p = settings.provider;
  const run = async (f: () => Promise<Settings>) => {
    setError(undefined);
    try { onChange(await f()); } catch (e) { setError((e as Error).message); }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Settings">
      {firstRun && (
        <p className="rounded-md border bg-muted p-3 text-sm">
          Facetta needs a model key to build and edit canvases. Your saved canvases open and refresh without one.
          The key is kept in the macOS Keychain and never reaches the browser.
        </p>
      )}
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Model provider</legend>
        <div className="flex gap-4">
          {(Object.keys(names) as ProviderId[]).map(id => (
            <label key={id} className="flex items-center gap-2 text-sm">
              <input type="radio" name="provider" checked={p === id} onChange={() => run(() => api.setSettings({ provider: id }))} />
              {names[id]} {settings.hasKey[id] && <Check className="size-4 text-muted-foreground" aria-label="key saved" />}
            </label>
          ))}
        </div>
      </fieldset>
      <form className="space-y-1" onSubmit={e => { e.preventDefault(); run(() => api.setSettings({ model })); }}>
        <label className="text-sm font-medium" htmlFor="model">Model id</label>
        <div className="flex gap-2">
          <Input id="model" value={model} onChange={e => setModel(e.target.value)} placeholder={settings.defaultModels[p]} spellCheck={false} />
          <Button type="submit" variant="outline" disabled={!model || model === settings.model}>Save</Button>
        </div>
        <p className="text-xs text-muted-foreground">Default for {names[p]}: {settings.defaultModels[p]}</p>
      </form>
      <form className="space-y-1" onSubmit={e => { e.preventDefault(); run(async () => { const s = await api.setKey(p, key); setKey(""); return s; }); }}>
        <label className="text-sm font-medium" htmlFor="key">{names[p]} API key</label>
        <div className="flex gap-2">
          <Input id="key" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)}
            placeholder={settings.hasKey[p] ? "A key is saved. Enter a new one to replace it" : "Paste your key"} />
          <Button type="submit" disabled={!key}>Save key</Button>
          {settings.hasKey[p] && <Button type="button" variant="outline" onClick={() => run(() => api.removeKey(p))}>Remove</Button>}
        </div>
        <p className="text-xs text-muted-foreground" aria-live="polite">{settings.hasKey[p] ? "Key saved." : "No key saved."}</p>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </Dialog>
  );
}
