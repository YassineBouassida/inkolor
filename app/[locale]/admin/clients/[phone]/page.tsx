import { ArrowLeft, MessageCircle, Phone } from "lucide-react";
import { notFound } from "next/navigation";
import { QuoteTable } from "@/components/admin/quote-table";
import { Card, PageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { customerByKey } from "@/lib/admin/customers";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import { listQuotes } from "@/lib/admin/quotes";
import { formatPhone, telHref, whatsappHref } from "@/lib/shop";

// One customer: contact details from their requests and every request they sent, archived
// ones included.

export default async function CustomerPage({
  params,
}: PageProps<"/[locale]/admin/clients/[phone]">) {
  const { phone: key } = await params;
  await requireBackOffice(`/admin/clients/${key}`);
  const customer = await customerByKey(key);
  if (!customer) notFound();
  const [open, archived] = await Promise.all([
    listQuotes({ q: customer.phone }),
    listQuotes({ q: customer.phone, archived: true }),
  ]);
  const requests = [...open.rows, ...archived.rows].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );

  return (
    <>
      <p className="mb-3">
        <Link
          href="/admin/clients"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {bt("customers.back")}
        </Link>
      </p>
      <PageHeader title={customer.name} />
      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
        <Card title={bt("customers.details")}>
          <dl className="space-y-2 text-[15px]">
            {customer.company && (
              <div>
                <dt className="text-sm text-ink-muted">{bt("quote.company")}</dt>
                <dd>{customer.company}</dd>
              </div>
            )}
            <div>
              <dt className="text-sm text-ink-muted">{bt("quote.phone")}</dt>
              <dd dir="ltr" className="text-start">
                {formatPhone(customer.phone)}
              </dd>
            </div>
            {customer.emails.length > 0 && (
              <div>
                <dt className="text-sm text-ink-muted">{bt("customers.emails")}</dt>
                {customer.emails.map((email) => (
                  <dd key={email} className="break-all">
                    <a href={`mailto:${email}`} className="text-brand-purple underline">
                      {email}
                    </a>
                  </dd>
                ))}
              </div>
            )}
            {customer.otherNames.length > 0 && (
              <div>
                <dt className="text-sm text-ink-muted">{bt("customers.otherNames")}</dt>
                <dd>{customer.otherNames.join(", ")}</dd>
              </div>
            )}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild className="h-10 px-4">
              <a href={telHref(customer.phone)}>
                <Phone className="size-4" aria-hidden />
                {bt("quote.call")}
              </a>
            </Button>
            <Button asChild variant="outline" className="h-10 px-4">
              <a href={whatsappHref(customer.phone)}>
                <MessageCircle className="size-4" aria-hidden />
                {bt("quote.whatsapp")}
              </a>
            </Button>
          </div>
        </Card>
        <Card title={bt("customers.history")}>
          <QuoteTable rows={requests} />
        </Card>
      </div>
    </>
  );
}
