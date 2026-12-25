// Based on shadcn/ui (MIT).
import * as React from "react";
import { cn } from "@/lib/utils";

export const Card = ({ className, ...p }: React.ComponentProps<"div">) => <div className={cn("rounded-lg border bg-card p-4", className)} {...p} />;
