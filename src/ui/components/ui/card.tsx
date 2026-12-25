// Based on shadcn/ui (MIT).
import * as React from "react";
import { cn } from "@/lib/utils";

export const Card = ({ className, ...p }: React.ComponentProps<"div">) => (
  <div className={cn("flex min-w-0 flex-col gap-3 rounded-xl border bg-card px-5 py-4 text-card-foreground shadow-sm", className)} {...p} />
);
export const CardTitle = ({ className, ...p }: React.ComponentProps<"h2">) => <h2 className={cn("font-semibold", className)} {...p} />;
export const CardDescription = ({ className, ...p }: React.ComponentProps<"p">) => <p className={cn("text-muted-foreground", className)} {...p} />;
