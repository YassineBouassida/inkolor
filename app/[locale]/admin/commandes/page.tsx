import { Store, Truck } from "lucide-react";
import { cn } from "cn";
import { Card, PageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { orderStatuses } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt, formatDate } from "@/lib/admin/i18n";
import {
  listOrders,
  parseOrderFilters,
  type OrderFilters,
  type OrderStatus,
} from "@/lib/admin/orders";
import { formatDinars } from "@/lib/money";
import { formatPhone } from "@/lib/shop";

// Commandes (docs/BACK-OFFICE.md, PLAN.md P3.5): the production board, one column per stage,
// or the list with its filters. Moving an order is done on its page ("Suivi"): by tap and form,
// so it works on the workshop's phone too. Cancelled and archived orders are in the list only.

const selectClass =
  "h-10 w-full rounded-lg border border-line-strong bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const columns: { key: string; statuses: OrderStatus[] }[] = [
  { key: "new", statuses: ["new"] },
  { key: "file_check", statuses: ["file_check"] },
  { key: "proof_sent", statuses: ["proof_sent"] },
  { key: "proof_approved", statuses: ["proof_approved"] },
  { key: "production", statuses: ["production"] },
  { key: "ready", statuses: ["ready", "shipped"] },
  { key: "delivered", statuses: ["delivered"] },
];
/** Delivered orders pile up: the board shows the latest. */
const deliveredShown = 15;

const paymentStyles = {
  pending: "bg-amber-50 text-amber-800",
  proof_received: "bg-sky-50 text-sky-800",
  deposit_paid: "bg-purple-tint text-brand-purple",
  paid: "bg-emerald-50 text-emerald-800",
} as const;

function href(filters: OrderFilters & { view?: string }) {
  const query = new URLSearchParams();
  if (filters.view) query.set("vue", filters.view);
  if (filters.q) query.set("q", filters.q);
  if (filters.status) query.set("statut", filters.status);
  if (filters.archived) query.set("archives", "1");
  const text = query.toString();
  return text ? `/admin/commandes?${text}` : "/admin/commandes";
}

type Row = Awaited<ReturnType<typeof listOrders>>[number];

function OrderCard({ row }: { row: Row }) {
  const Icon = row.fulfilment === "delivery" ? Truck : Store;
  return (
    <Link
      href={`/admin/commandes/${row.id}`}
      className="block rounded-lg border bg-white p-3 text-sm hover:border-brand-purple hover:shadow-sm"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-semibold text-brand-purple">{row.reference}</span>
        <Icon
          className="size-4 shrink-0 text-ink-muted"
          aria-label={bt(`orders.fulfilment.${row.fulfilment}`)}
        />
      </span>
      <span className="mt-0.5 block font-medium">{row.company ?? row.name}</span>
      <span className="mt-1 flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-ink-muted">{formatDate(row.createdAt)}</span>
        <span className="font-semibold">{formatDinars(row.totalTtcMillimes)}</span>
      </span>
      <span
        className={cn(
          "mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold",
          paymentStyles[row.paymentStatus],
        )}
      >
        {bt(`orders.payment.${row.paymentMethod}`)} ·{" "}
        {bt(`orders.paymentStatus.${row.paymentStatus}`)}
      </span>
    </Link>
  );
}

export default async function OrdersPage({ searchParams }: PageProps<"/[locale]/admin/commandes">) {
  await requireBackOffice("/admin/commandes");
  const params = await searchParams;
  const filters = parseOrderFilters(params);
  // The board unless the list is asked for, or a filter only the list has.
  const list = params.vue === "liste" || !!filters.status || filters.archived;
  const rows = await listOrders(filters);
  const tab =
    "inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium aria-[current=page]:border-brand-purple aria-[current=page]:bg-purple-tint aria-[current=page]:text-brand-purple";

  return (
    <>
      <PageHeader title={bt("orders.title")}>
        <Link
          href={href({ q: filters.q })}
          aria-current={list ? undefined : "page"}
          className={tab}
        >
          {bt("orders.views.board")}
        </Link>
        <Link
          href={href({ ...filters, view: "liste" })}
          aria-current={list ? "page" : undefined}
          className={tab}
        >
          {bt("orders.views.list")}
        </Link>
      </PageHeader>

      <Card className="mb-4">
        <form
          method="get"
          action="/admin/commandes"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_auto_auto] lg:items-end"
        >
          {list && <input type="hidden" name="vue" value="liste" />}
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
            <Label htmlFor="orders-q">{bt("orders.search")}</Label>
            <Input
              id="orders-q"
              name="q"
              type="search"
              defaultValue={filters.q}
              placeholder={bt("orders.searchPlaceholder")}
              className="h-10"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="orders-status">{bt("orders.filterStatus")}</Label>
            <select
              id="orders-status"
              name="statut"
              defaultValue={filters.status ?? ""}
              className={selectClass}
            >
              <option value="">{bt("orders.allStatuses")}</option>
              {orderStatuses.map((status) => (
                <option key={status} value={status}>
                  {bt(`orders.status.${status}`)}
                </option>
              ))}
            </select>
          </div>
          <label className="flex h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="archives"
              value="1"
              defaultChecked={filters.archived}
              className="size-4 accent-brand-purple"
            />
            {bt("orders.showArchived")}
          </label>
          <Button type="submit" className="h-10 px-5">
            {bt("orders.filter")}
          </Button>
        </form>
      </Card>

      {list ? (
        <Card>
          <p className="mb-2 text-sm text-ink-muted">
            {bt("orders.count", { count: rows.length })}
          </p>
          {rows.length === 0 ? (
            <p className="text-sm text-ink-muted">{bt("orders.empty")}</p>
          ) : (
            <ul className="divide-y">
              {rows.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/admin/commandes/${row.id}`}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:bg-paper"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold text-brand-purple">{row.reference}</span>
                      <span className="block text-sm">
                        {row.name}
                        {row.company && ` · ${row.company}`}
                        <span className="text-ink-muted" dir="ltr">
                          {" "}
                          · {formatPhone(row.phone)}
                        </span>
                      </span>
                      <span className="block text-xs text-ink-muted">
                        {formatDate(row.createdAt)} · {bt(`orders.fulfilment.${row.fulfilment}`)} ·{" "}
                        {bt(`orders.payment.${row.paymentMethod}`)} ·{" "}
                        {bt(`orders.paymentStatus.${row.paymentStatus}`)}
                      </span>
                    </span>
                    <span className="text-end">
                      <span className="block font-semibold">
                        {formatDinars(row.totalTtcMillimes)}
                      </span>
                      <span className="block text-xs text-ink-muted">
                        {bt(`orders.status.${row.status}`)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : (
        // A column per stage; on a phone the columns scroll sideways inside the board.
        <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
          <ol className="flex snap-x gap-3">
            {columns.map((column) => {
              const all = rows.filter((row) => column.statuses.includes(row.status));
              const shown = column.key === "delivered" ? all.slice(0, deliveredShown) : all;
              return (
                <li key={column.key} className="w-64 shrink-0 snap-start">
                  <section
                    aria-labelledby={`column-${column.key}`}
                    className="h-full rounded-xl bg-white/60 p-2 ring-1 ring-line"
                  >
                    <h2 className="flex items-center justify-between px-1 pb-2 text-sm font-semibold">
                      <span id={`column-${column.key}`}>
                        {bt(`orders.columns.${column.key as "new"}`)}
                      </span>
                      <span className="rounded-full bg-paper px-2 text-xs text-ink-muted">
                        {all.length}
                      </span>
                    </h2>
                    {shown.length === 0 ? (
                      <p className="px-1 pb-2 text-xs text-ink-muted">{bt("orders.columnEmpty")}</p>
                    ) : (
                      <ul className="space-y-2">
                        {shown.map((row) => (
                          <li key={row.id}>
                            <OrderCard row={row} />
                          </li>
                        ))}
                      </ul>
                    )}
                    {all.length > shown.length && (
                      <Link
                        href={href({ view: "liste", status: "delivered" })}
                        className="mt-2 block px-1 text-xs font-medium text-brand-purple underline"
                      >
                        {bt("orders.allDelivered", { count: all.length })}
                      </Link>
                    )}
                  </section>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </>
  );
}
