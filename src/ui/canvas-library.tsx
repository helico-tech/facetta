// The primitives an agent may use. Prop order is the argument order in OpenUI Lang:
// only ever add optional props at the end, or saved canvases break.
import * as React from "react";
import {
  action, createLibrary, defineComponent, isReactiveAssign, reactive, useDataSources, useRendererQuery, useStateField, useTriggerAction,
  type BindSource,
} from "@openuidev/react-lang";
import { rowPaginationFeature, tableFeatures, useTable, type ColumnDef } from "@tanstack/react-table";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { CartesianGrid, Line, LineChart as RLineChart, XAxis, YAxis } from "recharts";
import { z } from "zod/v4";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

type Row = Record<string, unknown>;
const number = new Intl.NumberFormat("en");
const features = tableFeatures({ rowPaginationFeature });

// Principle 4: a failing query is shown by the primitive that reads it; the rest of the canvas keeps working.
// The component's id (its statement) comes from bindSource; the program's data sources say which queries it reads.
function useOwnErrors(bindSource?: BindSource<any>) {
  const sources = useDataSources();
  const { errors, retry, isRetrying } = useRendererQuery();
  const id = bindSource?.()["data-openui-source"];
  const props = (id && sources?.components[id]?.props) || {};
  const mine = new Set(Object.values(props).flatMap(p => p.queries));
  return { own: errors.filter(e => e.source === "query" && e.statementId && mine.has(e.statementId)), retry, isRetrying };
}

function Guard({ bindSource, children }: { bindSource?: BindSource<any>; children: React.ReactNode }) {
  const { own, retry, isRetrying } = useOwnErrors(bindSource);
  if (!own.length) return <>{children}</>;
  return (
    <Card role="alert" className="flex items-start gap-3 border-destructive/40 text-sm">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium">Couldn’t load this data</p>
        {own.map((e, i) => <p key={i} className="break-words text-muted-foreground">{e.toolName ? `${e.toolName}: ` : ""}{e.message}</p>)}
      </div>
      <Button variant="outline" size="sm" disabled={isRetrying} onClick={retry}>Retry</Button>
    </Card>
  );
}

function DataTableView(p: { columns: { key: string; label: string }[]; rows: Row[]; total: number; page: number; pageSize: number; onPage: (n: number) => void }) {
  const pages = Math.max(1, Math.ceil(p.total / p.pageSize));
  const columns = React.useMemo<ColumnDef<typeof features, Row>[]>(
    () => p.columns.map(c => ({ id: c.key, header: c.label, accessorFn: (r: Row) => r[c.key] })), [JSON.stringify(p.columns)]);
  const table = useTable({
    features, columns, data: p.rows,
    manualPagination: true, // the source does the paging
    rowCount: p.total,
    state: { pagination: { pageIndex: p.page - 1, pageSize: p.pageSize } },
  });
  // A filter can leave fewer pages than the one being shown.
  React.useEffect(() => { if (p.total > 0 && p.page > pages) p.onPage(pages); }, [p.total, p.page, pages]);

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map(g => (
              <TableRow key={g.id}>{g.headers.map(h => <TableHead key={h.id}>{String(h.column.columnDef.header)}</TableHead>)}</TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map(r => (
              <TableRow key={r.id}>{r.getAllCells().map(c => <TableCell key={c.id}>{String(c.getValue() ?? "")}</TableCell>)}</TableRow>
            ))}
            {p.rows.length === 0 && <TableRow><TableCell colSpan={p.columns.length} className="h-24 text-center text-muted-foreground">No rows</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span data-testid="total">{number.format(p.total)} rows</span>
        <div className="flex items-center gap-2">
          <span data-testid="page" aria-live="polite">Page {number.format(p.page)} of {number.format(pages)}</span>
          <Button variant="outline" size="icon" aria-label="Previous page" disabled={p.page <= 1} onClick={() => p.onPage(p.page - 1)}><ChevronLeft /></Button>
          <Button variant="outline" size="icon" aria-label="Next page" disabled={p.page >= pages} onClick={() => p.onPage(p.page + 1)}><ChevronRight /></Button>
        </div>
      </div>
    </div>
  );
}

const Heading = defineComponent({
  name: "Heading",
  description: "Title of a canvas or section, with an optional line of explanation.",
  props: z.object({ title: z.string(), description: z.string().optional() }),
  component: ({ props }) => (
    <header className="space-y-1">
      <h1 className="text-xl font-semibold tracking-tight">{props.title}</h1>
      {props.description && <p className="text-sm text-muted-foreground">{props.description}</p>}
    </header>
  ),
});

const Metric = defineComponent({
  name: "Metric",
  description: "One headline number with a label, e.g. Metric(\"Open\", stats.open). hint is a short note under it.",
  props: z.object({ label: z.string(), value: z.union([z.string(), z.number()]), hint: z.string().optional() }),
  component: ({ props, bindSource }) => (
    <Guard bindSource={bindSource}>
      <Card className="min-w-40 space-y-1">
        <p className="text-sm text-muted-foreground">{props.label}</p>
        <p className="text-2xl font-semibold tabular-nums">{typeof props.value === "number" ? number.format(props.value) : props.value}</p>
        {props.hint && <p className="text-xs text-muted-foreground">{props.hint}</p>}
      </Card>
    </Guard>
  ),
});

const Select = defineComponent({
  name: "Select",
  description: "Dropdown filter. Bind value to a $variable that a Query uses; the query reloads when it changes and tables go back to page 1.",
  props: z.object({
    name: z.string(), label: z.string(),
    options: z.array(z.object({ value: z.string(), label: z.string() })),
    value: reactive(z.string()),
  }),
  component: ({ props }) => {
    const field = useStateField(props.name, props.value);
    return (
      <label className="flex w-fit items-center gap-2 text-sm font-medium">
        {props.label}
        <select className="h-9 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={String(field.value ?? "")} onChange={e => field.setValue(e.target.value)}>
          {props.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
    );
  },
});

// Only these steps may run from a button: set a $variable, or re-fetch a query. Never a tool call, never a mutation.
const safeSteps = (plan: any) => plan && Array.isArray(plan.steps)
  ? { steps: plan.steps.filter((s: any) => s.type === "set" || s.type === "reset" || (s.type === "run" && s.refType === "query")) }
  : undefined;

const ButtonPrimitive = defineComponent({
  name: "Button",
  description: "Button that sets a $variable or re-fetches queries: Button(\"Refresh\", Action([@Run(q)])) or Button(\"All\", Action([@Set($status, \"all\")])). It cannot call tools.",
  props: z.object({ label: z.string(), action: action().optional() }),
  component: ({ props }) => {
    const trigger = useTriggerAction();
    const plan = safeSteps(props.action);
    return <Button variant="outline" disabled={!plan?.steps.length} onClick={() => trigger(props.label, undefined, plan)}>{props.label}</Button>;
  },
});

const LineChart = defineComponent({
  name: "LineChart",
  description: "Line chart. rows come from a Query; xKey is the column for the x axis, yKeys the numeric columns to draw (one line each).",
  props: z.object({ rows: z.array(z.record(z.string(), z.any())), xKey: z.string(), yKeys: z.array(z.string()), title: z.string().optional() }),
  component: ({ props, bindSource }) => {
    const keys = props.yKeys ?? [];
    const config: ChartConfig = Object.fromEntries(keys.map((k, i) => [k, { label: k, color: `var(--chart-${(i % 5) + 1})` }]));
    return (
      <Guard bindSource={bindSource}>
        <Card className="space-y-3">
          {props.title && <h2 className="text-sm font-medium">{props.title}</h2>}
          <ChartContainer config={config}>
            <RLineChart data={props.rows ?? []} margin={{ left: 4, right: 12, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey={props.xKey} tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis tickLine={false} axisLine={false} width={40} />
              <ChartTooltip config={config} />
              {keys.map(k => <Line key={k} dataKey={k} type="monotone" stroke={`var(--color-${k})`} strokeWidth={2} dot={false} isAnimationActive={false} />)}
            </RLineChart>
          </ChartContainer>
        </Card>
      </Guard>
    );
  },
});

const DataTable = defineComponent({
  name: "DataTable",
  description: "Table for a list of records, loaded one page at a time. Bind page to the $variable the Query uses as its page; pageSize (default 50, max 100) must equal the Query's pageSize; total is the row count at the source.",
  props: z.object({
    columns: z.array(z.object({ key: z.string(), label: z.string() })),
    rows: z.array(z.record(z.string(), z.any())),
    total: z.number(),
    page: reactive(z.number()),
    pageSize: z.number().optional(),
  }),
  component: ({ props, bindSource }) => {
    const page = useStateField("page", props.page);
    const sources = useDataSources();
    const pageVar = isReactiveAssign(props.page) ? props.page.target.replace(/^\$/, "") : "";
    // Changing any other $variable (a filter) sends the table back to page 1.
    const others = JSON.stringify(Object.entries(sources?.state ?? {}).filter(([k]) => k.replace(/^\$/, "") !== pageVar));
    const seen = React.useRef(others);
    React.useEffect(() => {
      if (seen.current === others) return;
      seen.current = others;
      if (Number(page.value) !== 1) page.setValue(1);
    }, [others]);
    const pageSize = Math.min(100, Math.max(1, Math.floor(props.pageSize ?? 50)));
    return (
      <Guard bindSource={bindSource}>
        <DataTableView columns={props.columns ?? []} rows={(props.rows ?? []).slice(0, 100)} total={props.total ?? 0} pageSize={pageSize}
          page={Number(page.value ?? 1)} onPage={n => page.setValue(n)} />
      </Guard>
    );
  },
});

const Stack: any = defineComponent({
  name: "Stack",
  description: "Lays out its children in a column (default) or row; use as the root of a canvas. Stacks can be nested, e.g. a row inside a column. gap is 0 to 8.",
  props: z.object({
    get children(): z.ZodArray<z.ZodType> { return z.array(z.union([Heading.ref, Metric.ref, Select.ref, ButtonPrimitive.ref, LineChart.ref, DataTable.ref, Stack.ref])); }, // a Stack can hold Stacks
    direction: z.enum(["column", "row"]).optional(),
    gap: z.number().optional(),
  }),
  component: ({ props, renderNode }) => (
    <div className={cn("flex flex-wrap", props.direction === "row" ? "flex-row items-start" : "flex-col")}
      style={{ gap: `${Math.min(8, Math.max(0, props.gap ?? 5)) * 4}px` }}>{renderNode(props.children)}</div>
  ),
});

export const canvasLibrary = createLibrary({ root: "Stack", components: [Stack, Heading, Metric, Select, ButtonPrimitive, LineChart, DataTable] });
