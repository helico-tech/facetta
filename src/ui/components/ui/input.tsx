// Based on shadcn/ui (MIT).
import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const field = "h-9 w-full min-w-0 rounded-md border border-input text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30";

export const Input = ({ className, ...p }: React.ComponentProps<"input">) => <input className={cn(field, "bg-card px-3", className)} {...p} />;

export const NativeSelect = ({ className, ...p }: React.ComponentProps<"select">) => (
  <span className="relative">
    <select className={cn(field, "appearance-none bg-card pr-9 pl-3", className)} {...p} />
    <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
  </span>
);
