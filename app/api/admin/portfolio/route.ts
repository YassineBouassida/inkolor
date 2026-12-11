import { desc } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { db } from "@/db";
import { portfolioItems } from "@/db/schema";
import { logAction } from "@/lib/admin/audit";
import { currentUser } from "@/lib/admin/guard";
import {
  maxPortfolioBytes,
  portfolioStorageKey,
  preparePortfolioPhoto,
} from "@/lib/admin/portfolio-files";
import { getSetting } from "@/lib/admin/settings";
import { canUseBackOffice } from "@/lib/roles";
import { writeBytes } from "@/lib/storage";

// Réalisations → "Ajouter des photos": one photo per request, resized, kept in private storage
// and added unapproved (the client hasn't agreed yet), last in the order.

function error(code: string, status: number) {
  return Response.json({ error: code }, { status });
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user || !canUseBackOffice(user)) return error("not_allowed", 403);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return error("no_file", 400);
  if (file.size > maxPortfolioBytes) return error("file_too_large", 413);

  let photo: Awaited<ReturnType<typeof preparePortfolioPhoto>>;
  try {
    photo = await preparePortfolioPhoto(new Uint8Array(await file.arrayBuffer()));
  } catch {
    return error("not_an_image", 415);
  }

  const name = `${crypto.randomUUID()}.jpg`;
  await writeBytes(portfolioStorageKey(name), photo.bytes);
  const categories = (await getSetting<{ slug: string }[]>("portfolio.categories")) ?? [];
  const [last] = await db
    .select({ sortOrder: portfolioItems.sortOrder })
    .from(portfolioItems)
    .orderBy(desc(portfolioItems.sortOrder))
    .limit(1);
  const title = file.name.replace(/\.[^.]+$/, "").slice(0, 150) || "Photo";
  const [{ id }] = await db
    .insert(portfolioItems)
    .values({
      file: `/media/portfolio/${name}`,
      category: categories[0]?.slug ?? "impression",
      title: { fr: title },
      alt: { fr: title },
      width: photo.width,
      height: photo.height,
      sortOrder: (last?.sortOrder ?? 0) + 1,
      clientApproved: false,
      textsEditedAt: new Date(),
    })
    .$returningId();
  await logAction({ userId: user.id, action: "created", entityType: "portfolio", entityId: id });
  // New photos start unapproved: refreshing in the background is enough.
  revalidateTag("portfolio", "max");
  return Response.json({ id }, { status: 201 });
}
