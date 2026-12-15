import { ArrowLeft, Download, MessageCircle, Phone, Printer } from "lucide-react";
import { notFound } from "next/navigation";
import { OrderFollowUp } from "@/components/admin/order-follow-up";
import { OrderProofForm } from "@/components/admin/order-proof-form";
import { Card } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { entityHistory } from "@/lib/admin/audit";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt, formatDateTime } from "@/lib/admin/i18n";
import { getOrder } from "@/lib/admin/orders";
import { actionText } from "@/lib/admin/timeline";
import { formatDinars } from "@/lib/money";
import { orderTotals } from "@/lib/orders/checkout";
import { formatPhone, telHref, whatsappHref } from "@/lib/shop";
import { signedFileUrl } from "@/lib/storage";

// One order (docs/PLAN.md P3.3): customer, pickup or delivery, payment, the lines with their
// options as ordered, the print files (replaced ones kept) and the payment proof, totals, the BATs
// sent and the customer's answers (P3.4), timeline. Statuses and payment follow-up come with the
// production board (P3.5).

function megabytes(bytes: number) {
  return `${(bytes / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

export default async function OrderPage({ params }: PageProps<"/[locale]/admin/commandes/[id]">) {
  const { id: raw } = await params;
  await requireBackOffice(`/admin/commandes/${raw}`);
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) notFound();
  const [order, history] = await Promise.all([getOrder(id), entityHistory("order", id)]);
  if (!order) notFound();

  // Cart lines carry their VAT; a quote's lines are HT, as on the quote.
  const fromQuote = order.items.some((item) => typeof item.config?.quote === "string");
  const lineTotal = (totalHt: number) =>
    fromQuote ? totalHt : orderTotals([{ totalHt }], order.vatBasisPoints, "lines").ttc;
  const files = order.files.filter((file) => file.purpose === "artwork");
  const proofFile = (uploadId: string) => order.files.find((file) => file.id === uploadId);
  const proofs = order.files.filter((file) => file.purpose === "payment_proof");

  return (
    <>
      <p className="mb-3">
        <Link
          href="/admin/commandes"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {bt("orders.back")}
        </Link>
      </p>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{order.reference}</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {formatDateTime(order.createdAt)} · {bt(`orders.status.${order.status}`)}
            {order.quoteReference && order.quoteRequestId && (
              <>
                {" · "}
                <Link
                  href={`/admin/devis/${order.quoteRequestId}`}
                  className="text-brand-purple hover:underline"
                >
                  {bt("orders.fromQuote", { reference: order.quoteReference })}
                </Link>
              </>
            )}
            {order.archived && ` · ${bt("orders.archived")}`}
          </p>
        </div>
        <Button asChild variant="outline" className="h-10 px-4">
          <Link href={`/admin/commandes/${order.id}/fiche`}>
            <Printer className="size-4" aria-hidden />
            {bt("orders.sheet.open")}
          </Link>
        </Button>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card title={bt("orders.items")}>
            <ul className="divide-y">
              {order.items.map((item) => (
                <li key={item.id} className="py-3 first:pt-0">
                  <div className="flex flex-wrap justify-between gap-3">
                    <span className="font-semibold">{item.designation}</span>
                    <span className="font-semibold whitespace-nowrap">
                      {formatDinars(lineTotal(item.totalHtMillimes))}
                    </span>
                  </div>
                  <p className="text-sm text-ink-muted">
                    {bt("orders.quantity", { count: item.quantity })}
                  </p>
                  {typeof item.config?.reorderOf === "string" && (
                    <p className="mt-1 text-sm font-medium text-amber-800">
                      {bt("orders.reorderOf", { reference: item.config.reorderOf })}
                    </p>
                  )}
                  {item.summary.fr.length > 0 && (
                    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
                      {item.summary.fr.map((row) => (
                        <div key={row.label} className="contents">
                          <dt className="text-ink-muted">{row.label}</dt>
                          <dd className="font-medium">{row.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-muted">
              {fromQuote ? bt("orders.linesHt") : bt("orders.linesTtc")}
            </p>
            <dl className="ms-auto mt-3 grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-[15px]">
              <dt className="text-ink-muted">{bt("orders.totalHt")}</dt>
              <dd className="text-end">{formatDinars(order.totalHtMillimes)}</dd>
              <dt className="text-ink-muted">
                {bt("orders.vat", { rate: order.vatBasisPoints / 100 })}
              </dt>
              <dd className="text-end">{formatDinars(order.vatMillimes)}</dd>
              <dt className="font-semibold">{bt("orders.totalTtc")}</dt>
              <dd className="text-end font-bold text-brand-purple">
                {formatDinars(order.totalTtcMillimes)}
              </dd>
              {order.depositMillimes !== null && order.depositBasisPoints !== null && (
                <>
                  <dt className="text-ink-muted">
                    {bt("orders.deposit", { rate: order.depositBasisPoints / 100 })}
                  </dt>
                  <dd className="text-end font-semibold">{formatDinars(order.depositMillimes)}</dd>
                </>
              )}
            </dl>
          </Card>
          <Card title={bt("orders.files")}>
            {files.length === 0 ? (
              <p className="text-sm text-ink-muted">{bt("orders.noFiles")}</p>
            ) : (
              <ul className="space-y-2">
                {files.map((file) => (
                  <li key={file.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 text-sm break-all">
                      {file.name}{" "}
                      <span className="text-ink-muted">
                        · {megabytes(file.sizeBytes)} · {formatDateTime(file.createdAt)}
                      </span>
                      {file.replacedAt && (
                        <span className="ms-2 rounded-full bg-paper px-2 py-0.5 text-xs font-semibold text-ink-muted">
                          {bt("orders.replaced")}
                        </span>
                      )}
                    </span>
                    <Button asChild variant="outline" className="h-9 px-3">
                      <a href={signedFileUrl(file.id)}>
                        <Download className="size-4" aria-hidden />
                        {bt("orders.download")}
                      </a>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={bt("orders.proofs.title")}>
            {order.proofs.length > 0 && (
              <ol className="mb-4 space-y-3">
                {order.proofs.map((proof) => {
                  const file = proofFile(proof.uploadId);
                  return (
                    <li key={proof.id} className="rounded-lg border p-3 text-sm">
                      <p className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">
                          {bt("orders.proofs.version", { version: proof.version })} ·{" "}
                          {formatDateTime(proof.createdAt)}
                        </span>
                        <span className="rounded-full bg-purple-tint px-2.5 py-0.5 text-xs font-semibold text-brand-purple">
                          {bt(`orders.proofs.status.${proof.status}`)}
                        </span>
                      </p>
                      {file && (
                        <a
                          href={signedFileUrl(file.id, { inline: true })}
                          className="mt-1 inline-block text-brand-purple underline"
                        >
                          {file.name}
                        </a>
                      )}
                      {proof.note && <p className="mt-1 text-ink-soft">{proof.note}</p>}
                      {proof.comment && (
                        <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-amber-900">
                          {bt("orders.proofs.comment", { comment: proof.comment })}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            <OrderProofForm orderId={order.id} />
          </Card>
          {order.message && (
            <Card title={bt("orders.message")}>
              <p className="text-sm whitespace-pre-line">{order.message}</p>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card title={bt("orders.follow.title")}>
            <OrderFollowUp
              id={order.id}
              status={order.status}
              paymentStatus={order.paymentStatus}
              internalNotes={order.internalNotes}
              archived={order.archived}
            />
          </Card>
          <Card title={bt("orders.customer")}>
            <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-2 text-[15px]">
              <dt className="text-ink-muted">{bt("orders.name")}</dt>
              <dd className="font-semibold">{order.name}</dd>
              {order.company && (
                <>
                  <dt className="text-ink-muted">{bt("orders.company")}</dt>
                  <dd>{order.company}</dd>
                </>
              )}
              {order.taxId && (
                <>
                  <dt className="text-ink-muted">{bt("orders.taxId")}</dt>
                  <dd dir="ltr" className="text-start">
                    {order.taxId}
                  </dd>
                </>
              )}
              <dt className="text-ink-muted">{bt("orders.phone")}</dt>
              <dd dir="ltr" className="text-start">
                {formatPhone(order.phone)}
              </dd>
              <dt className="text-ink-muted">{bt("orders.email")}</dt>
              <dd className="break-all">
                <a href={`mailto:${order.email}`} className="text-brand-purple underline">
                  {order.email}
                </a>
              </dd>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild className="h-10 px-4">
                <a href={telHref(order.phone)}>
                  <Phone className="size-4" aria-hidden />
                  {bt("orders.call")}
                </a>
              </Button>
              <Button asChild variant="outline" className="h-10 px-4">
                <a
                  href={whatsappHref(
                    order.phone,
                    bt("orders.whatsappText", { name: order.name, reference: order.reference }),
                  )}
                >
                  <MessageCircle className="size-4" aria-hidden />
                  {bt("orders.whatsapp")}
                </a>
              </Button>
            </div>
          </Card>
          <Card title={bt("orders.fulfilmentTitle")}>
            <p className="font-medium">{bt(`orders.fulfilment.${order.fulfilment}`)}</p>
            {order.fulfilment === "delivery" && (
              <p className="mt-1 text-sm whitespace-pre-line">
                {order.address}
                {"\n"}
                {order.city}
              </p>
            )}
            {order.fulfilment === "delivery" && (
              <p className="mt-2 text-xs text-ink-muted">{bt("orders.deliveryFee")}</p>
            )}
          </Card>
          <Card title={bt("orders.paymentTitle")}>
            <p className="font-medium">
              {bt(`orders.payment.${order.paymentMethod}`)} ·{" "}
              {bt(`orders.paymentStatus.${order.paymentStatus}`)}
            </p>
            {proofs.map((file) => (
              <p key={file.id} className="mt-2">
                <a
                  href={signedFileUrl(file.id, { inline: true })}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple underline"
                >
                  <Download className="size-4" aria-hidden />
                  {bt("orders.proof", { name: file.name })}
                </a>
              </p>
            ))}
          </Card>
          <Card title={bt("orders.timeline")}>
            <ol className="space-y-2 text-sm">
              {history.map((entry) => (
                <li key={entry.id}>
                  <span className="text-ink-muted">{formatDateTime(entry.createdAt)}</span>
                  {" · "}
                  {actionText("order", entry.action, entry.data)}
                  {entry.userName && <span className="text-ink-muted"> · {entry.userName}</span>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
