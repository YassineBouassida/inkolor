import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/admin/print-button";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt, formatDate, formatDateTime } from "@/lib/admin/i18n";
import { getOrder } from "@/lib/admin/orders";
import { formatPhone } from "@/lib/shop";

// The order sheet (fiche de fabrication, docs/BACK-OFFICE.md, PLAN.md P3.5), printed for the
// workshop: what to make, with which files, for whom and how it leaves. No prices: they're in the
// back office. A checklist to tick by hand as the job moves.

const steps = ["files", "proof", "print", "finish", "pack", "handover"] as const;

export default async function OrderSheetPage({
  params,
}: PageProps<"/[locale]/admin/commandes/[id]/fiche">) {
  const { id: raw } = await params;
  await requireBackOffice(`/admin/commandes/${raw}/fiche`);
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) notFound();
  const order = await getOrder(id);
  if (!order) notFound();

  const files = order.files.filter((file) => file.purpose === "artwork" && !file.replacedAt);
  const approved = order.proofs.find((proof) => proof.status === "approved");
  const reorderOf = order.items.find((item) => typeof item.config?.reorderOf === "string")?.config
    ?.reorderOf as string | undefined;
  const section = "border-t border-ink/20 pt-3 print:break-inside-avoid";

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/admin/commandes/${order.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {bt("orders.sheet.back", { reference: order.reference })}
        </Link>
        <PrintButton label={bt("orders.sheet.print")} />
      </div>

      <article className="mx-auto max-w-3xl space-y-4 rounded-xl border bg-white p-6 text-[15px] text-ink print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-heading text-lg font-bold text-brand-purple">INK&apos;OLORS</p>
            <h1 className="text-2xl font-bold">{bt("orders.sheet.title")}</h1>
          </div>
          <div className="text-end">
            <p className="font-heading text-2xl font-bold">{order.reference}</p>
            <p className="text-sm">
              {bt("orders.sheet.placed", { date: formatDate(order.createdAt) })}
            </p>
            <p className="text-sm">{bt(`orders.status.${order.status}`)}</p>
          </div>
        </header>

        <section className={section}>
          <h2 className="mb-1 font-semibold">{bt("orders.customer")}</h2>
          <p>
            {order.name}
            {order.company && ` · ${order.company}`}
            {" · "}
            <span dir="ltr">{formatPhone(order.phone)}</span>
          </p>
          <p className="mt-1">
            <span className="font-semibold">{bt(`orders.fulfilment.${order.fulfilment}`)}</span>
            {order.fulfilment === "delivery" && ` : ${order.address}, ${order.city}`}
          </p>
        </section>

        <section className={section}>
          <h2 className="mb-2 font-semibold">{bt("orders.sheet.make")}</h2>
          <ol className="space-y-3">
            {order.items.map((item, index) => (
              <li key={item.id} className="print:break-inside-avoid">
                <p className="font-semibold">
                  {index + 1}. {item.designation} ·{" "}
                  {bt("orders.quantity", { count: item.quantity })}
                </p>
                {item.summary.fr.length > 0 && (
                  <table className="mt-1 text-sm">
                    <tbody>
                      {item.summary.fr.map((row) => (
                        <tr key={row.label}>
                          <td className="py-0.5 pe-4 align-top text-ink-soft">{row.label}</td>
                          <td className="py-0.5 font-medium">{row.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section className={section}>
          <h2 className="mb-1 font-semibold">{bt("orders.files")}</h2>
          {files.length === 0 && !reorderOf ? (
            <p>{bt("orders.noFiles")}</p>
          ) : (
            <ul className="list-disc ps-5">
              {files.map((file) => (
                <li key={file.id} className="break-all">
                  {file.name}
                </li>
              ))}
              {reorderOf && <li>{bt("orders.reorderOf", { reference: reorderOf })}</li>}
            </ul>
          )}
          <p className="mt-2">
            {approved
              ? bt("orders.sheet.proofApproved", {
                  version: approved.version,
                  date: formatDateTime(approved.decidedAt ?? approved.createdAt),
                })
              : bt("orders.sheet.proofNotApproved")}
          </p>
        </section>

        {(order.message || order.internalNotes) && (
          <section className={section}>
            {order.message && (
              <>
                <h2 className="mb-1 font-semibold">{bt("orders.message")}</h2>
                <p className="whitespace-pre-line">{order.message}</p>
              </>
            )}
            {order.internalNotes && (
              <>
                <h2 className="mt-2 mb-1 font-semibold">{bt("orders.follow.notes")}</h2>
                <p className="whitespace-pre-line">{order.internalNotes}</p>
              </>
            )}
          </section>
        )}

        <section className={section}>
          <h2 className="mb-2 font-semibold">{bt("orders.sheet.checklist")}</h2>
          <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 print:grid-cols-2">
            {steps.map((step) => (
              <li key={step} className="flex items-end gap-2">
                <span aria-hidden className="inline-block size-4 shrink-0 border border-ink" />
                <span>{bt(`orders.sheet.steps.${step}`)}</span>
                <span aria-hidden className="mb-1 flex-1 border-b border-dotted border-ink/50" />
              </li>
            ))}
          </ul>
        </section>
      </article>
    </>
  );
}
