import { ArrowLeft, Download, MessageCircle, Phone } from "lucide-react";
import { notFound } from "next/navigation";
import { QuoteFollowUp } from "@/components/admin/quote-follow-up";
import { QuoteLinesEditor } from "@/components/admin/quote-lines-editor";
import { QuoteSend } from "@/components/admin/quote-send";
import {
  BoxQuoteViewer,
  DisplayQuoteViewer,
  type QuotePicture,
} from "@/components/admin/quote-viewer";
import { Card, StatusBadge } from "@/components/admin/ui";
import { CheckBadge } from "@/components/product-form/artwork-field";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { expectedPages, fileChecks, pagesCheck } from "@/lib/artwork/checks";
import type { ArtworkFacts } from "@/lib/artwork/facts";
import { entityHistory } from "@/lib/admin/audit";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt, formatDateTime } from "@/lib/admin/i18n";
import { actionText } from "@/lib/admin/timeline";
import { getQuote, teamMembers } from "@/lib/admin/quotes";
import { vatBasisPoints } from "@/lib/admin/settings";
import { getFormCatalog } from "@/lib/catalog";
import { productSchema } from "@/lib/forms/definition";
import type { FormValues } from "@/lib/forms/engine";
import { previewModel } from "@/lib/forms/preview";
import { configurationSummary } from "@/lib/forms/summary";
import { formatDinars, quoteTotals } from "@/lib/money";
import { quoteLink } from "@/lib/quotes/link";
import { summaryWords } from "@/lib/quotes/words";
import { formatPhone, telHref, whatsappHref } from "@/lib/shop";
import { fileExtension, signedFileUrl } from "@/lib/storage";
import type { BoxConfig } from "@/lib/box-config/config";
import type { Placement } from "@/lib/box/artwork";
import type { DisplayConfig } from "@/lib/display/config";

// One quote request (docs/BACK-OFFICE.md): customer, the request in plain words, files with
// their check badges, price lines, follow-up and timeline. From the 3D configurators: the
// configuration as summarised when it was sent, the customer's 3D view, each picture's face and
// the dieline or plan made by the server (P2.7). The read-only 3D viewer comes with P2.8.

/** A configurator request's summary rows, as stored with it. */
function configuratorLines(config: Record<string, unknown> | null) {
  const lines = config?.lines;
  if (!Array.isArray(lines)) return [];
  return lines.flatMap((line, index) =>
    line && typeof line.label === "string" && typeof line.value === "string"
      ? [{ key: `config-${index}`, label: line.label, value: line.value }]
      : [],
  );
}

function megabytes(bytes: number) {
  return `${(bytes / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

export default async function QuotePage({ params }: PageProps<"/[locale]/admin/devis/[id]">) {
  const { id: raw } = await params;
  await requireBackOffice(`/admin/devis/${raw}`);
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) notFound();
  const [quote, team, history, vat, catalog] = await Promise.all([
    getQuote(id),
    teamMembers(),
    entityHistory("quote", id),
    vatBasisPoints(),
    getFormCatalog(),
  ]);
  if (!quote) notFound();

  // The request in plain words, from the answers it was sent with.
  const parsedProduct = quote.productDefinition
    ? productSchema.safeParse(quote.productDefinition)
    : null;
  const product = parsedProduct?.success ? parsedProduct.data : null;
  const values = (quote.config?.values ?? null) as FormValues | null;
  let summary: { key: string; label: string; value: string }[] = [];
  try {
    if (product && values) {
      summary = configurationSummary(product, catalog, values, "fr", summaryWords("fr"));
    }
  } catch {
    summary = [];
  }
  const configurator = quote.source === "box" || quote.source === "display";
  if (configurator) summary = configuratorLines(quote.config);
  const snapshot = quote.files.find(
    (file) => file.purpose === "snapshot" && file.status === "uploaded",
  );
  const purposeLabel = (purpose: string) =>
    purpose === "dieline" && quote.source === "display"
      ? bt("quote.plan")
      : bt(`quote.purpose.${purpose as "artwork"}`);
  const faceLabel = (face: string) => {
    const key = `quote.faces.${face}` as "quote.faces.front";
    return bt.has(key) ? bt(key) : face;
  };
  // The 3D, read only: the configuration as sent, each picture where the customer placed it.
  const placements = (quote.config?.placements ?? {}) as Record<string, Placement>;
  const pictures: QuotePicture[] = quote.files.flatMap((file) =>
    file.purpose === "artwork" && file.status === "uploaded" && file.face && placements[file.face]
      ? [
          {
            face: file.face,
            url: signedFileUrl(file.id),
            extension: fileExtension(file.name) ?? "",
            placement: placements[file.face],
          },
        ]
      : [],
  );
  const stored = quote.config?.config;
  const sent = configurator && stored && typeof stored === "object" ? stored : null;
  const thickness = (grade: string) =>
    (quote.modelOptions as { thicknessMm?: Record<string, number> } | null)?.thicknessMm?.[grade] ??
    3;
  const changed =
    product && quote.modelVersion !== null && quote.productVersion !== quote.modelVersion;
  const model = product && values ? previewModel(product, values) : null;
  // Quote PDFs go in the Devis card, newest first; the rest are the customer's files.
  const pdfs = quote.files
    .filter((file) => file.purpose === "quote_pdf")
    .reverse()
    .map((file) => ({
      id: file.id,
      label: bt("quote.send.pdfName", { date: formatDateTime(file.createdAt) }),
      href: signedFileUrl(file.id),
    }));
  const customerFiles = quote.files.filter((file) => file.purpose !== "quote_pdf");
  const totals = quoteTotals(quote.lines, vat);
  const sendWhatsapp = whatsappHref(
    quote.phone,
    bt("quote.send.whatsappText", {
      name: quote.name,
      reference: quote.reference,
      total: formatDinars(totals.ttc),
      link: quoteLink(quote.id, quote.locale),
    }),
  );
  const artworkFacts = quote.files.flatMap((file) =>
    file.purpose === "artwork" && file.checks ? [file.checks as unknown as ArtworkFacts] : [],
  );
  const pages =
    product && values
      ? pagesCheck(artworkFacts, expectedPages(product, catalog, values), product)
      : null;

  return (
    <>
      <p className="mb-3">
        <Link
          href="/admin/devis"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {bt("quote.back")}
        </Link>
      </p>
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl">{quote.reference}</h1>
        <StatusBadge status={quote.status} />
        <span className="text-sm text-ink-muted">
          {bt("quote.receivedOn", { date: formatDateTime(quote.createdAt) })} ·{" "}
          {bt(`source.${quote.source}`)}
        </span>
      </header>
      {quote.archived && (
        <p className="mb-4 rounded-lg bg-paper px-4 py-3 text-sm text-ink-soft ring-1 ring-line">
          {bt("quote.follow.archivedNote")}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="space-y-4">
          <Card title={bt("quote.customer")}>
            <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-2 text-[15px]">
              <dt className="text-ink-muted">{bt("quote.customer")}</dt>
              <dd className="font-semibold">{quote.name}</dd>
              {quote.company && (
                <>
                  <dt className="text-ink-muted">{bt("quote.company")}</dt>
                  <dd>{quote.company}</dd>
                </>
              )}
              <dt className="text-ink-muted">{bt("quote.phone")}</dt>
              <dd dir="ltr" className="text-start">
                {formatPhone(quote.phone)}
              </dd>
              {quote.email && (
                <>
                  <dt className="text-ink-muted">{bt("quote.email")}</dt>
                  <dd className="break-all">
                    <a href={`mailto:${quote.email}`} className="text-brand-purple underline">
                      {quote.email}
                    </a>
                  </dd>
                </>
              )}
              {quote.city && (
                <>
                  <dt className="text-ink-muted">{bt("quote.city")}</dt>
                  <dd>{quote.city}</dd>
                </>
              )}
              {quote.address && (
                <>
                  <dt className="text-ink-muted">{bt("quote.address")}</dt>
                  <dd className="whitespace-pre-line">{quote.address}</dd>
                </>
              )}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild className="h-10 px-4">
                <a href={telHref(quote.phone)}>
                  <Phone className="size-4" aria-hidden />
                  {bt("quote.call")}
                </a>
              </Button>
              <Button asChild variant="outline" className="h-10 px-4">
                <a
                  href={whatsappHref(
                    quote.phone,
                    bt("quote.whatsappText", { name: quote.name, reference: quote.reference }),
                  )}
                >
                  <MessageCircle className="size-4" aria-hidden />
                  {bt("quote.whatsapp")}
                </a>
              </Button>
            </div>
          </Card>

          <Card title={bt("quote.request")}>
            <dl className="grid grid-cols-[minmax(110px,auto)_1fr] gap-x-4 gap-y-1.5 text-[15px]">
              <dt className="text-ink-muted">{bt("quote.subject")}</dt>
              <dd className="font-semibold">{quote.subject ?? "—"}</dd>
              {quote.quantity !== null && !summary.some((line) => line.key === "quantity") && (
                <>
                  <dt className="text-ink-muted">{bt("quote.quantity")}</dt>
                  <dd>{quote.quantity}</dd>
                </>
              )}
              <dt className="text-ink-muted">{bt("quote.indicative")}</dt>
              <dd>
                {quote.indicativeTotalMillimes === null
                  ? bt("quotes.onQuote")
                  : formatDinars(quote.indicativeTotalMillimes)}
              </dd>
              {summary.map((line) => (
                <div key={line.key} className="contents">
                  <dt className="text-ink-muted">{line.label}</dt>
                  <dd className="wrap-break-word">{line.value}</dd>
                </div>
              ))}
            </dl>
            {changed && <p className="mt-3 text-xs text-ink-muted">{bt("quote.productChanged")}</p>}
            {snapshot && (
              <figure className="mt-5">
                {/* eslint-disable-next-line @next/next/no-img-element -- a signed private file */}
                <img
                  src={signedFileUrl(snapshot.id)}
                  alt={bt("quote.snapshot")}
                  className="max-h-80 w-full rounded-lg border bg-paper object-contain"
                />
                <figcaption className="mt-1.5 text-xs text-ink-muted">
                  {bt("quote.snapshot")}
                </figcaption>
              </figure>
            )}
            <h3 className="mt-5 mb-1.5 text-sm font-semibold">{bt("quote.message")}</h3>
            <p className="text-[15px] whitespace-pre-line text-ink-soft">
              {quote.message ?? bt("quote.noMessage")}
            </p>
          </Card>

          {sent && (
            <Card title={bt("quote.viewer")}>
              {quote.source === "box" ? (
                <BoxQuoteViewer
                  config={sent as BoxConfig}
                  thickness={thickness((sent as BoxConfig).grade)}
                  title={quote.subject ?? ""}
                  pictures={pictures}
                />
              ) : (
                <DisplayQuoteViewer
                  config={sent as DisplayConfig}
                  title={quote.subject ?? ""}
                  pictures={pictures}
                />
              )}
            </Card>
          )}

          <Card title={bt("quote.files")}>
            {customerFiles.length === 0 ? (
              <p className="text-ink-muted">{bt("quote.noFiles")}</p>
            ) : (
              <ul className="space-y-3">
                {customerFiles.map((file) => {
                  const facts =
                    file.purpose === "artwork" && file.checks
                      ? (file.checks as unknown as ArtworkFacts)
                      : null;
                  return (
                    <li key={file.id} className="rounded-lg border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{file.name}</span>
                          <span className="text-xs text-ink-muted">
                            {purposeLabel(file.purpose)}
                            {file.face && ` · ${bt("quote.face", { face: faceLabel(file.face) })}`}
                            {" · "}
                            {megabytes(file.sizeBytes)}
                            {file.status !== "uploaded" && ` · ${bt("quote.notUploaded")}`}
                          </span>
                        </span>
                        {file.status === "uploaded" && (
                          <Button asChild variant="outline" className="h-9 px-3">
                            <a href={signedFileUrl(file.id)}>
                              <Download className="size-4" aria-hidden />
                              <span className="sr-only">
                                {bt("quote.download", { name: file.name })}
                              </span>
                            </a>
                          </Button>
                        )}
                      </div>
                      {facts && (
                        <ul className="mt-2 flex flex-wrap gap-1.5">
                          {fileChecks(facts, model, product ?? {}).map((check) => (
                            <CheckBadge key={check.code} check={check} />
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {pages && (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                <CheckBadge check={pages} />
              </ul>
            )}
          </Card>

          <Card title={bt("quote.lines.title")}>
            <QuoteLinesEditor id={quote.id} lines={quote.lines} vatBasisPoints={vat} />
          </Card>

          <Card title={bt("quote.send.title")}>
            <QuoteSend
              id={quote.id}
              hasEmail={!!quote.email}
              pdfs={pdfs}
              whatsappUrl={sendWhatsapp}
            />
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6">
          <Card title={bt("quote.follow.title")}>
            <QuoteFollowUp
              id={quote.id}
              status={quote.status}
              assignedTo={quote.assignedTo}
              internalNotes={quote.internalNotes}
              archived={quote.archived}
              team={team}
            />
          </Card>
          <Card title={bt("quote.timeline.title")}>
            {history.length === 0 ? (
              <p className="text-sm text-ink-muted">{bt("quote.timeline.empty")}</p>
            ) : (
              <ol className="space-y-3 text-sm">
                {history.map((entry) => (
                  <li key={entry.id} className="border-s-2 border-purple-tint ps-3">
                    <p>{actionText("quote", entry.action, entry.data)}</p>
                    <p className="text-xs text-ink-muted">
                      {formatDateTime(entry.createdAt)} ·{" "}
                      {entry.userName ?? bt("quote.timeline.system")}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
