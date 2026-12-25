// A small menu on the native popover: Escape, outside clicks and focus return come with it.
import * as React from "react";
import { Ellipsis } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Menu({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const id = React.useId();
  // Placed on click, before the browser opens it. Kept inside the window when the button is near the bottom.
  const place = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), s = ref.current!.style;
    s.left = `${r.left}px`;
    s.top = r.bottom + 160 > innerHeight ? "auto" : `${r.bottom + 4}px`;
    s.bottom = r.bottom + 160 > innerHeight ? `${innerHeight - r.top + 4}px` : "auto";
  };
  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label={label} popoverTarget={id} onClick={place} className={className}><Ellipsis /></Button>
      <div ref={ref} id={id} popover="auto" onClick={() => ref.current?.hidePopover()}
        className="fixed right-auto w-44 rounded-md border bg-popover p-1 text-popover-foreground shadow-md">{children}</div>
    </>
  );
}

export const MenuItem = ({ className, ...p }: React.ComponentProps<"button">) => (
  <button type="button" className={cn("flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:bg-accent [&_svg]:size-4", className)} {...p} />
);
