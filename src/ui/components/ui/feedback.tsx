// Based on shadcn/ui (MIT): Badge, Skeleton, Spinner, Alert and Empty.
import * as React from "react";
import { LoaderCircle, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export const Badge = ({ className, variant = "secondary", ...p }: React.ComponentProps<"span"> & { variant?: "secondary" | "destructive" }) => (
  <span className={cn("inline-flex w-fit shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
    variant === "destructive" ? "border-destructive text-destructive" : "border-transparent bg-secondary text-secondary-foreground", className)} {...p} />
);

export const Skeleton = ({ className, ...p }: React.ComponentProps<"div">) => <div className={cn("animate-pulse rounded-md bg-accent motion-reduce:animate-none", className)} {...p} />;

export const Spinner = ({ className }: { className?: string }) => <LoaderCircle className={cn("size-4 shrink-0 animate-spin motion-reduce:animate-none", className)} aria-hidden />;

export const Alert = ({ title, className, children, ...p }: Omit<React.ComponentProps<"div">, "title"> & { title: string }) => (
  <div role="alert" className={cn("grid grid-cols-[1rem_1fr] items-start gap-x-3 gap-y-1 rounded-lg border bg-card px-4 py-3", className)} {...p}>
    <TriangleAlert className="mt-0.5 size-4 text-destructive" aria-hidden />
    <p className="font-medium text-destructive">{title}</p>
    <div className="col-start-2 grid min-w-0 justify-items-start gap-2 break-words text-muted-foreground">{children}</div>
  </div>
);

export const Empty = ({ title, className, children, ...p }: Omit<React.ComponentProps<"div">, "title"> & { title: string }) => (
  <div className={cn("flex flex-col items-center justify-center gap-2 p-6 text-center text-balance", className)} {...p}>
    <p className="text-lg font-medium tracking-tight">{title}</p>
    <div className="flex flex-col items-center gap-4 text-muted-foreground">{children}</div>
  </div>
);
