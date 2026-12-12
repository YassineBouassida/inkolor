import { eq } from "drizzle-orm";
import { db } from "@/db";
import { portfolioItems } from "@/db/schema";
import { currentUser } from "@/lib/admin/guard";
import { portfolioStorageKey } from "@/lib/admin/portfolio-files";
import { isPublicItem, previewAllPortfolio } from "@/lib/portfolio-rules";
import { canUseBackOffice } from "@/lib/roles";
import { readFileBytes } from "@/lib/storage";

// Portfolio photos uploaded in the back office, kept in private storage: public once the client
// approved them (docs/BRAND.md, Photos); before that, only the team sees them.

export async function GET(_request: Request, { params }: RouteContext<"/media/portfolio/[name]">) {
  const { name } = await params;
  // Seeded photos keep their readable names; uploads are UUIDs.
  if (!/^[a-z0-9-]+\.jpg$/.test(name)) return new Response(null, { status: 404 });
  const [item] = await db
    .select({ clientApproved: portfolioItems.clientApproved, archived: portfolioItems.archived })
    .from(portfolioItems)
    .where(eq(portfolioItems.file, `/media/portfolio/${name}`));
  if (!item) return new Response(null, { status: 404 });

  const visible = isPublicItem(item, previewAllPortfolio(process.env));
  if (!visible) {
    const user = await currentUser();
    if (!user || !canUseBackOffice(user)) return new Response(null, { status: 404 });
  }
  let bytes: Uint8Array;
  try {
    bytes = await readFileBytes(portfolioStorageKey(name));
  } catch {
    return new Response(null, { status: 404 });
  }
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "image/jpeg",
      // Approved photos can be cached; the team's previews can't.
      "Cache-Control": visible ? "public, max-age=86400" : "private, no-store",
    },
  });
}
