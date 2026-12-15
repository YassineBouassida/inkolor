import { Card, PageHeader } from "@/components/admin/ui";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt, formatDate } from "@/lib/admin/i18n";
import { listOrders } from "@/lib/admin/orders";
import { formatDinars } from "@/lib/money";
import { formatPhone } from "@/lib/shop";

// Commandes (docs/PLAN.md P3.3): the orders placed on the site, newest first. The production
// board (statuses, BAT, payment) comes with P3.5.

export default async function OrdersPage() {
  await requireBackOffice("/admin/commandes");
  const rows = await listOrders();

  return (
    <>
      <PageHeader title={bt("orders.title")} />
      <p className="mb-4 max-w-3xl text-sm text-ink-muted">{bt("orders.hint")}</p>
      <Card>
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
    </>
  );
}
