import { Link } from "@/i18n/navigation";
import type { listQuotes } from "@/lib/admin/quotes";
import { bt, formatDate } from "@/lib/admin/i18n";
import { formatDinars } from "@/lib/money";
import { formatPhone } from "@/lib/shop";
import { StatusBadge } from "./ui";

// The requests list: a table from md up, cards on phones (one tap opens the request).

type Row = Awaited<ReturnType<typeof listQuotes>>["rows"][number];

const price = (row: Row) =>
  row.indicativeTotalMillimes === null
    ? bt("quotes.onQuote")
    : formatDinars(row.indicativeTotalMillimes);

export function QuoteTable({ rows }: { rows: Row[] }) {
  return (
    <>
      <table className="hidden w-full text-sm md:table">
        <thead>
          <tr className="border-b text-start text-ink-muted">
            <th className="py-2 pe-3 text-start font-medium">{bt("quotes.columns.reference")}</th>
            <th className="py-2 pe-3 text-start font-medium">{bt("quotes.columns.date")}</th>
            <th className="py-2 pe-3 text-start font-medium">{bt("quotes.columns.customer")}</th>
            <th className="py-2 pe-3 text-start font-medium">{bt("quotes.columns.source")}</th>
            <th className="py-2 pe-3 text-start font-medium">{bt("quotes.columns.subject")}</th>
            <th className="py-2 pe-3 text-end font-medium">{bt("quotes.columns.quantity")}</th>
            <th className="py-2 pe-3 text-end font-medium">{bt("quotes.columns.price")}</th>
            <th className="py-2 pe-3 text-start font-medium">{bt("quotes.columns.status")}</th>
            <th className="py-2 text-start font-medium">{bt("quotes.columns.assignee")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b last:border-0 hover:bg-paper">
              <td className="py-2.5 pe-3 font-semibold">
                <Link href={`/admin/devis/${row.id}`} className="text-brand-purple hover:underline">
                  {row.reference}
                </Link>
              </td>
              <td className="py-2.5 pe-3 whitespace-nowrap">{formatDate(row.createdAt)}</td>
              <td className="py-2.5 pe-3">
                <span className="block font-medium">{row.name}</span>
                <span className="text-ink-muted" dir="ltr">
                  {formatPhone(row.phone)}
                </span>
              </td>
              <td className="py-2.5 pe-3">{bt(`source.${row.source}`)}</td>
              <td className="py-2.5 pe-3">{row.subject ?? "—"}</td>
              <td className="py-2.5 pe-3 text-end">{row.quantity ?? "—"}</td>
              <td className="py-2.5 pe-3 text-end whitespace-nowrap">{price(row)}</td>
              <td className="py-2.5 pe-3">
                <StatusBadge status={row.status} />
              </td>
              <td className="py-2.5">{row.assigneeName ?? bt("quotes.unassigned")}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="space-y-2 md:hidden">
        {rows.map((row) => (
          <li key={row.id}>
            <Link
              href={`/admin/devis/${row.id}`}
              className="block rounded-lg border bg-white p-3 hover:bg-paper"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold text-brand-purple">{row.reference}</span>
                <StatusBadge status={row.status} />
              </span>
              <span className="mt-1 block font-medium">{row.name}</span>
              <span className="block text-sm text-ink-muted">
                {formatDate(row.createdAt)} · {bt(`source.${row.source}`)}
                {row.subject && ` · ${row.subject}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
