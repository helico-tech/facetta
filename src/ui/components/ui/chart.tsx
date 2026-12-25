// Based on shadcn/ui chart (MIT): a colour config, a container and a tooltip, on top of recharts.
import * as React from "react";
import { ResponsiveContainer, Tooltip } from "recharts";
import { cn } from "@/lib/utils";

export type ChartConfig = Record<string, { label: string; color: string }>;

export function ChartContainer({ config, className, children }: { config: ChartConfig; className?: string; children: React.ReactElement }) {
  const style = Object.fromEntries(Object.entries(config).map(([k, v]) => [`--color-${k}`, v.color])) as React.CSSProperties;
  return (
    <div style={style} className={cn("h-60 w-full text-xs [&_.recharts-cartesian-grid_line]:stroke-border [&_.recharts-text]:fill-muted-foreground", className)}>
      <ResponsiveContainer>{children}</ResponsiveContainer>
    </div>
  );
}

export function ChartTooltip({ config }: { config: ChartConfig }) {
  return (
    <Tooltip content={({ active, payload, label }) => !active || !payload?.length ? null : (
      <div className="rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
        <div className="mb-1 font-medium">{String(label)}</div>
        {payload.map(p => (
          <div key={String(p.dataKey)} className="flex items-center gap-2">
            <span className="size-2 rounded-sm" style={{ background: p.color }} />
            <span className="text-muted-foreground">{config[String(p.dataKey)]?.label ?? p.name}</span>
            <span className="ml-auto font-medium">{String(p.value)}</span>
          </div>
        ))}
      </div>
    )} />
  );
}
