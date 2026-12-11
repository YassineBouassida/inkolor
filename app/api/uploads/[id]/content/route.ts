import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { uploads } from "@/db/schema";
import { analyseArtwork } from "@/lib/artwork/analyse";
import {
  deleteFile,
  fileExtension,
  FileTooLargeError,
  readFileBytes,
  writeFile,
} from "@/lib/storage";
import { verifySignature } from "@/lib/storage/signing";

// Step 2 of an upload: the browser PUTs the file body to the signed URL from POST /api/uploads.
// This is the local-disk stand-in for an R2 presigned PUT.

// Refusals can come before the body is read; closing the connection stops clients from reusing a
// socket that still has the unread body on it.
function error(code: string, status: number) {
  return Response.json({ error: code }, { status, headers: { Connection: "close" } });
}

export async function PUT(request: Request, { params }: RouteContext<"/api/uploads/[id]/content">) {
  const { id } = await params;
  if (!verifySignature("upload", id, new URL(request.url).searchParams)) {
    return error("invalid_signature", 403);
  }

  const [upload] = await db.select().from(uploads).where(eq(uploads.id, id));
  if (!upload) return error("not_found", 404);
  if (upload.status !== "pending") return error("already_uploaded", 409);
  if (!request.body) return error("empty_body", 400);
  if (Number(request.headers.get("content-length") ?? 0) > upload.sizeBytes) {
    return error("file_too_large", 413);
  }

  let written: number;
  try {
    written = await writeFile(upload.storageKey, request.body, upload.sizeBytes);
  } catch (e) {
    if (e instanceof FileTooLargeError) return error("file_too_large", 413);
    throw e;
  }
  if (written !== upload.sizeBytes) {
    await deleteFile(upload.storageKey);
    return error("size_mismatch", 400);
  }

  // Artwork: read its facts now, for the badges (lib/artwork). With R2 this moves to a call the
  // browser makes once its direct upload is done.
  const facts =
    upload.purpose === "artwork"
      ? await analyseArtwork(
          fileExtension(upload.originalName) ?? "",
          await readFileBytes(upload.storageKey),
        )
      : null;
  await db
    .update(uploads)
    .set({ status: "uploaded", ...(facts ? { checks: facts } : {}) })
    .where(and(eq(uploads.id, id), eq(uploads.status, "pending")));
  return facts ? Response.json({ facts }) : new Response(null, { status: 204 });
}
