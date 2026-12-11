import { allCustomers, customersCsv } from "@/lib/admin/customers";
import { currentUser } from "@/lib/admin/guard";
import { logAction } from "@/lib/admin/audit";
import { canUseBackOffice } from "@/lib/roles";

// Clients → "Exporter (CSV)". The team only; the export is logged (it holds personal data).

export async function GET() {
  const user = await currentUser();
  if (!user || !canUseBackOffice(user)) return new Response("Not allowed", { status: 403 });
  const customers = await allCustomers();
  await logAction({
    userId: user.id,
    action: "exported",
    entityType: "customers",
    entityId: "csv",
    data: { count: customers.length },
  });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(customersCsv(customers), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clients-inkolors-${day}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
