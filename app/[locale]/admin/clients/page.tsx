import { Download } from "lucide-react";
import { Card, PageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { allCustomers, searchCustomers } from "@/lib/admin/customers";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt, formatDate } from "@/lib/admin/i18n";
import { formatPhone } from "@/lib/shop";

// Clients (docs/BACK-OFFICE.md): from the requests, deduplicated by phone; search and CSV export.

export default async function CustomersPage({
  searchParams,
}: PageProps<"/[locale]/admin/clients">) {
  await requireBackOffice("/admin/clients");
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.slice(0, 100);
  const customers = searchCustomers(await allCustomers(), query);

  return (
    <>
      <PageHeader title={bt("customers.title")}>
        <Button asChild variant="outline" className="h-10 px-4">
          <a href="/api/admin/clients" download>
            <Download className="size-4" aria-hidden />
            {bt("customers.export")}
          </a>
        </Button>
      </PageHeader>
      <p className="mb-4 text-sm text-ink-muted">{bt("customers.hint")}</p>
      <Card className="mb-4">
        <form method="get" action="/admin/clients" className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 space-y-1.5 text-sm font-medium">
            {bt("customers.search")}
            <Input
              name="q"
              type="search"
              defaultValue={query}
              placeholder={bt("customers.searchPlaceholder")}
              className="h-10 font-normal"
            />
          </label>
          <Button type="submit" className="h-10 px-4">
            {bt("quotes.apply")}
          </Button>
        </form>
      </Card>
      <p className="mb-3 text-sm text-ink-muted" role="status">
        {bt("customers.count", { count: customers.length })}
      </p>
      <Card>
        {customers.length === 0 ? (
          <p className="text-ink-muted">{bt("customers.empty")}</p>
        ) : (
          <ul className="divide-y">
            {customers.map((customer) => (
              <li key={customer.phone}>
                <Link
                  href={`/admin/clients/${customer.phone.slice(1)}`}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:bg-paper"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-brand-purple">
                      {customer.name}
                      {customer.company && (
                        <span className="font-normal text-ink-muted"> · {customer.company}</span>
                      )}
                    </span>
                    <span className="block text-sm text-ink-muted">
                      <span dir="ltr">{formatPhone(customer.phone)}</span>
                      {customer.emails[0] && ` · ${customer.emails[0]}`}
                    </span>
                  </span>
                  <span className="text-sm text-ink-soft">
                    {bt("quotes.count", { count: customer.requests })} ·{" "}
                    {formatDate(customer.lastRequestAt)}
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
