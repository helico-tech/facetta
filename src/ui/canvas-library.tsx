// The primitives an agent may use. Prop order is the argument order in OpenUI Lang:
// only ever add optional props at the end, or saved canvases break.
import * as React from "react";
import { createLibrary, defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import { rowPaginationFeature, tableFeatures, useTable, type ColumnDef } from "@tanstack/react-table";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { z } from "zod/v4";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Row = Record<string, unknown>;
const number = new Intl.NumberFormat("en");
const features = tableFeatures({ rowPaginationFeature });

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
          <span data-testid="page">Page {number.format(p.page)} of {number.format(pages)}</span>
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

const SelectField = defineComponent({
  name: "SelectField",
  description: "Dropdown for filters. Bind value to a $variable used in a Query, and the query reloads when it changes.",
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

const DataTable = defineComponent({
  name: "DataTable",
  description: "Table for any list of records, loaded one page at a time. Bind page to a $variable that the Query also uses, and give the total number of rows at the source.",
  props: z.object({
    columns: z.array(z.object({ key: z.string(), label: z.string() })),
    rows: z.array(z.record(z.string(), z.any())),
    total: z.number(),
    page: reactive(z.number()),
    pageSize: z.number(),
  }),
  component: ({ props }) => {
    const page = useStateField("page", props.page);
    return <DataTableView columns={props.columns} rows={props.rows ?? []} total={props.total ?? 0} pageSize={props.pageSize}
      page={Number(page.value ?? 1)} onPage={n => page.setValue(n)} />;
  },
});

const Stack = defineComponent({
  name: "Stack",
  description: "Places its children below each other. Use as the root of a canvas.",
  props: z.object({ children: z.array(z.union([Heading.ref, SelectField.ref, DataTable.ref])) }),
  component: ({ props, renderNode }) => <div className="space-y-5">{renderNode(props.children)}</div>,
});

export const canvasLibrary = createLibrary({ root: "Stack", components: [Stack, Heading, SelectField, DataTable] });
