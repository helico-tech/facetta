// The primitives an agent may use. Prop order is the argument order in OpenUI Lang:
// only ever add optional props at the end, or saved canvases break.
import * as React from "react";
import {
  action, createLibrary, defineComponent, isReactiveAssign, reactive, useDataSources, useIsStreaming, useRendererQuery, useStateField, useTriggerAction,
  type BindSource,
} from "@openuidev/react-lang";
import { rowPaginationFeature, tableFeatures, useTable, type ColumnDef } from "@tanstack/react-table";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { CartesianGrid, Line, LineChart as RLineChart, XAxis, YAxis } from "recharts";
import { z } from "zod/v4";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Alert, Empty, Skeleton } from "@/components/ui/feedback";
import { NativeSelect } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

type Row = Record<string, unknown>;
const number = new Intl.NumberFormat("en");
const features = tableFeatures({ rowPaginationFeature });

// Principle 4: a failing query is shown by the primitive that reads it; the rest of the canvas keeps working.
// The component's id (its statement) comes from bindSource; the program's data sources say which queries it reads.
function useOwnQueries(bindSource?: BindSource<any>) {
  const sources = useDataSources();
  const { errors, retry, isRetrying } = useRendererQuery();
  const id = bindSource?.()["data-openui-source"];
  const props = (id && sources?.components[id]?.props) || {};
  const mine = new Set(Object.values(props).flatMap(p => p.queries));
  const queries = [...mine].flatMap(q => sources?.queries[q] ?? []);
  const loading = queries.some(q => q.loading || !q.toolName); // no tool name: it has not run yet
  // Loading other data (first load, a new page, a filter) shows placeholders; refreshing the same data does not.
  const call = JSON.stringify(queries.map(q => q.args));
  const loaded = React.useRef<string>(undefined);
  React.useEffect(() => { if (!loading) loaded.current = call; });
  return { errors: errors.filter(e => e.source === "query" && e.statementId && mine.has(e.statementId)), retry, isRetrying, pending: loading && loaded.current !== call };
}
type Own = ReturnType<typeof useOwnQueries>;

const Retry = ({ own }: { own: Own }) => <Button variant="outline" size="sm" disabled={own.isRetrying} onClick={own.retry}><RefreshCw /> Retry</Button>;

// The runtime repeats the tool's name, and a stopped server gives a transport error with raw JSON: say what to do instead.
const reason = (message: string) => /Streamable HTTP error|failed to send message|ECONNREFUSED/i.test(message)
  ? "The source didn’t answer. Open Tools to see if its server is running." : message.replace(/^Query "[^"]*" failed: (Error: )?/, "");

// Shown in place of the data; the title stays, so you can see what is missing.
const Failed = ({ own, title }: { own: Own; title?: string }) => (
  <Card data-size="wide">
    {title && <CardTitle>{title}</CardTitle>}
    <Alert title="Couldn’t load this data">
      {own.errors.map((e, i) => <p key={i}>{e.toolName && <code className="text-[.9em]">{e.toolName}</code>}{e.toolName && ": "}{reason(e.message)}</p>)}
      <Retry own={own} />
    </Alert>
  </Card>
);

function DataTableView(p: { columns: { key: string; label: string }[]; rows: Row[]; total: number; page: number; pageSize: number; pending: boolean; onPage: (n: number) => void }) {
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
    <Card data-size="wide" className="gap-0 overflow-hidden p-0" aria-busy={p.pending}>
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b py-2 pr-3 pl-5">
        <span data-testid="total" className="font-semibold">{number.format(p.total)} rows</span>
        <div className="flex items-center gap-2">
          <span data-testid="page" aria-live="polite" className="text-muted-foreground">{p.pending ? `Loading page ${number.format(p.page)}` : `Page ${number.format(p.page)} of ${number.format(pages)}`}</span>
          <Button variant="outline" size="icon" aria-label="Previous page" disabled={p.page <= 1} onClick={() => p.onPage(p.page - 1)}><ChevronLeft /></Button>
          <Button variant="outline" size="icon" aria-label="Next page" disabled={p.page >= pages} onClick={() => p.onPage(p.page + 1)}><ChevronRight /></Button>
        </div>
      </div>
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map(g => (
            <TableRow key={g.id}>{g.headers.map(h => <TableHead key={h.id}>{String(h.column.columnDef.header)}</TableHead>)}</TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {p.pending ? Array.from({ length: p.rows.length || 8 }, (_, i) => ( // as many as before, so the height stays
            <TableRow key={i}>{p.columns.map(c => <TableCell key={c.key}><div className="flex h-5 items-center"><Skeleton className="h-3 w-24" /></div></TableCell>)}</TableRow>
          )) : table.getRowModel().rows.map(r => (
            <TableRow key={r.id}>{r.getAllCells().map(c => <TableCell key={c.id}>{String(c.getValue() ?? "")}</TableCell>)}</TableRow>
          ))}
          {!p.pending && p.rows.length === 0 && (
            <TableRow className="hover:bg-transparent"><TableCell colSpan={p.columns.length} className="whitespace-normal"><Empty title="No rows" className="py-10">The source answered, but nothing matches.</Empty></TableCell></TableRow>
          )}
        </TableBody>
      </Table>
    </Card>
  );
}

const Heading = defineComponent({
  name: "Heading",
  description: "Title of a canvas or section, with an optional line of explanation.",
  props: z.object({ title: z.string(), description: z.string().optional() }),
  component: ({ props }) => (
    <header className="space-y-1">
      <h1 className="text-[1.75rem]/8.5 font-semibold tracking-tight">{props.title}</h1>
      {props.description && <p className="text-muted-foreground">{props.description}</p>}
    </header>
  ),
});

const Metric = defineComponent({
  name: "Metric",
  description: "One headline number with a label, e.g. Metric(\"Open\", stats.open). hint is a short note under it.",
  props: z.object({ label: z.string(), value: z.union([z.string(), z.number()]), hint: z.string().optional() }),
  component: ({ props, bindSource }) => {
    const own = useOwnQueries(bindSource), failed = own.errors.length > 0;
    return (
      <Card data-size="small" className={cn("min-w-40 gap-1", failed && "border-destructive")} role={failed ? "alert" : undefined}>
        <CardDescription>{props.label}</CardDescription>
        {failed ? <><p className="text-destructive" title={own.errors.map(e => reason(e.message)).join("\n")}>Couldn’t load</p><div><Retry own={own} /></div></>
          : own.pending ? <Skeleton className="my-0.5 h-7 w-18" />
          : <p className="text-2xl font-semibold">{typeof props.value === "number" ? number.format(props.value) : props.value ?? "–"}</p>}
        {!failed && props.hint && <CardDescription>{props.hint}</CardDescription>}
      </Card>
    );
  },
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
    const writing = useIsStreaming();
    return (
      <label className="flex w-fit items-center gap-2 font-medium">
        {props.label}
        <NativeSelect value={String(field.value ?? "")} disabled={writing} onChange={e => field.setValue(e.target.value)}>
          {props.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </NativeSelect>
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
    return <Button variant="outline" disabled={!plan?.steps.length} onClick={() => trigger(props.label, undefined, plan)}>{plan?.steps.some((s: any) => s.type === "run") && <RefreshCw />}{props.label}</Button>;
  },
});

const LineChart = defineComponent({
  name: "LineChart",
  description: "Line chart. rows come from a Query; xKey is the column for the x axis, yKeys the numeric columns to draw (one line each).",
  props: z.object({ rows: z.array(z.record(z.string(), z.any())), xKey: z.string(), yKeys: z.array(z.string()), title: z.string().optional() }),
  component: ({ props, bindSource }) => {
    const keys = props.yKeys ?? [];
    const config: ChartConfig = Object.fromEntries(keys.map((k, i) => [k, { label: k, color: `var(--chart-${(i % 5) + 1})` }]));
    const own = useOwnQueries(bindSource);
    if (own.errors.length) return <Failed own={own} title={props.title} />;
    return (
      <Card data-size="wide" aria-busy={own.pending}>
        {props.title && <CardTitle>{props.title}</CardTitle>}
        {own.pending ? <Skeleton className="h-60" /> : !props.rows?.length ? <Empty title="Nothing to plot" className="h-60">The source answered, but nothing matches.</Empty> : (
          <ChartContainer config={config}>
            <RLineChart data={props.rows} margin={{ left: 0, right: 12, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey={props.xKey} tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis tickLine={false} axisLine={false} width={40} />
              <ChartTooltip config={config} />
              {keys.map(k => <Line key={k} dataKey={k} type="linear" stroke={`var(--color-${k})`} strokeWidth={2} dot={false} isAnimationActive={false} />)}
            </RLineChart>
          </ChartContainer>
        )}
      </Card>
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
    const own = useOwnQueries(bindSource);
    if (own.errors.length) return <Failed own={own} />;
    return <DataTableView columns={props.columns ?? []} rows={(props.rows ?? []).slice(0, 100)} total={props.total ?? 0} pageSize={pageSize}
      page={Number(page.value ?? 1)} pending={own.pending} onPage={n => page.setValue(n)} />;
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
    // In a row, cards share the width (charts and tables take more) and controls line up with the bottom of a heading.
    <div className={cn("flex min-w-0", props.direction === "row"
      ? "flex-row flex-wrap *:data-[size=small]:flex-[1_1_10rem] *:data-[size=wide]:flex-[3_1_24rem] [&>[data-stack]]:flex-[1_1_15rem] [&>button]:self-end [&>header]:flex-1 [&>label]:self-end" : "flex-col [&>button]:self-start")}
      data-stack style={{ gap: `${Math.min(8, Math.max(0, props.gap ?? 4)) * 4}px` }}>{renderNode(props.children)}</div>
  ),
});

export const canvasLibrary = createLibrary({ root: "Stack", components: [Stack, Heading, Metric, Select, ButtonPrimitive, LineChart, DataTable] });
