import { ArrowRight } from "lucide-react";
import { QuoteTable } from "@/components/admin/quote-table";
import { Card, PageHeader } from "@/components/admin/ui";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import { orderCounts, type OrderStatus } from "@/lib/admin/orders";
import { listQuotes, quoteCounts, type QuoteStatus } from "@/lib/admin/quotes";

// Tableau de bord (docs/BACK-OFFICE.md): counters for orders and quote requests, the latest
// requests, nothing else.

const counters: { key: "new" | "quoteSent" | "proof" | "production"; status: QuoteStatus }[] = [
  { key: "new", status: "new" },
  { key: "quoteSent", status: "quote_sent" },
  { key: "proof", status: "proof" },
  { key: "production", status: "production" },
];

// Orders: what needs the shop (new or files to check), BATs waiting for the customer, in the
// workshop (BAT approved or in production), ready to hand over.
const orderCounters: { key: string; statuses: OrderStatus[] }[] = [
  { key: "toHandle", statuses: ["new", "file_check"] },
  { key: "proofSent", statuses: ["proof_sent"] },
  { key: "inWorkshop", statuses: ["proof_approved", "production"] },
  { key: "ready", statuses: ["ready"] },
];

export default async function DashboardPage() {
  await requireBackOffice("/admin");
  const [countOf, latest, ordersOf] = await Promise.all([
    quoteCounts(),
    listQuotes({ page: 1 }),
    orderCounts(),
  ]);

  return (
    <>
      <PageHeader title={bt("dashboard.title")} />
      <h2 className="mb-2 text-sm font-semibold text-ink-soft">{bt("dashboard.ordersTitle")}</h2>
      <ul className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {orderCounters.map(({ key, statuses }) => (
          <li key={key}>
            <Link
              href="/admin/commandes"
              className="flex h-full flex-col justify-between gap-2 rounded-xl border bg-white p-4 hover:shadow-md"
            >
              <span className="text-sm text-ink-soft">
                {bt(`dashboard.orderCounters.${key as "toHandle"}`)}
              </span>
              <span className="font-heading text-3xl font-bold text-brand-purple">
                {ordersOf(...statuses)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <h2 className="mb-2 text-sm font-semibold text-ink-soft">{bt("dashboard.quotesTitle")}</h2>
      <ul className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {counters.map(({ key, status }) => (
          <li key={key}>
            <Link
              href={`/admin/devis?statut=${status}`}
              className="flex h-full flex-col justify-between gap-2 rounded-xl border bg-white p-4 hover:shadow-md"
            >
              <span className="text-sm text-ink-soft">{bt(`dashboard.counters.${key}`)}</span>
              <span className="font-heading text-3xl font-bold text-brand-purple">
                {countOf(status)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Card title={bt("dashboard.latest")}>
        {latest.rows.length === 0 ? (
          <p className="text-ink-muted">{bt("dashboard.empty")}</p>
        ) : (
          <QuoteTable rows={latest.rows.slice(0, 10)} />
        )}
        <p className="mt-4">
          <Link
            href="/admin/devis"
            className="inline-flex items-center gap-1.5 font-semibold text-brand-purple"
          >
            {bt("dashboard.all")}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </p>
      </Card>
    </>
  );
}
