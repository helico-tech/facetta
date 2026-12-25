// Based on shadcn/ui (MIT).
import * as React from "react";
import { cn } from "@/lib/utils";

export const Table = ({ className, ...p }: React.ComponentProps<"table">) => (
  <div className="relative w-full overflow-x-auto"><table className={cn("w-full caption-bottom text-sm", className)} {...p} /></div>
);
export const TableHeader = ({ className, ...p }: React.ComponentProps<"thead">) => <thead className={cn("[&_tr]:border-b [&_tr]:hover:bg-transparent", className)} {...p} />;
export const TableBody = ({ className, ...p }: React.ComponentProps<"tbody">) => <tbody className={cn("[&_tr:last-child]:border-0", className)} {...p} />;
export const TableRow = ({ className, ...p }: React.ComponentProps<"tr">) => <tr className={cn("border-b transition-colors hover:bg-muted/50", className)} {...p} />;
export const TableHead = ({ className, ...p }: React.ComponentProps<"th">) => <th className={cn("h-10 px-3 text-left first:pl-5 last:pr-5 align-middle font-medium whitespace-nowrap", className)} {...p} />;
export const TableCell = ({ className, ...p }: React.ComponentProps<"td">) => <td className={cn("px-3 py-2 align-middle first:pl-5 last:pr-5 whitespace-nowrap", className)} {...p} />;
