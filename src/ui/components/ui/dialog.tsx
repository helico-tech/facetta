// A modal on the native <dialog> element: focus trap, Escape and aria-modal come with it.
import * as React from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }} aria-labelledby="dialog-title"
      className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-xl border bg-background p-0 text-foreground shadow-lg backdrop:bg-black/50">
      {open && (
        <div className="max-h-[85vh] space-y-4 overflow-y-auto p-5">
          <div className="flex items-center justify-between">
            <h2 id="dialog-title" className="text-lg font-semibold">{title}</h2>
            <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}><X /></Button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
