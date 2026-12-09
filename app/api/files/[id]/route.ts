import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { uploads } from "@/db/schema";
import { canServeInline, contentDisposition, fileSize, readFile } from "@/lib/storage";
import { verifySignature } from "@/lib/storage/signing";

// Private file reads. Only signed URLs work; they are made by signedFileUrl() after the page or
// action has checked canReadUpload().

export async function GET(request: Request, { params }: RouteContext<"/api/files/[id]">) {
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  if (!verifySignature("read", id, query)) {
    return Response.json({ error: "invalid_signature" }, { status: 403 });
  }

  const [upload] = await db
    .select()
    .from(uploads)
    .where(and(eq(uploads.id, id), eq(uploads.status, "uploaded")));
  const size = upload && (await fileSize(upload.storageKey));
  if (!upload || size === null) return Response.json({ error: "not_found" }, { status: 404 });

  const inline = query.get("inline") === "1" && canServeInline(upload.originalName);
  return new Response(readFile(upload.storageKey), {
    headers: {
      "Content-Type": upload.mimeType,
      "Content-Length": String(size),
      "Content-Disposition": contentDisposition(upload.originalName, inline),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // Even if a file is opened in the browser, it can't run scripts or reach the site.
      "Content-Security-Policy": "sandbox",
      "Referrer-Policy": "no-referrer",
    },
  });
}
