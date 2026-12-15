import * as z from "zod";
import { db } from "@/db";
import { uploads } from "@/db/schema";
import { auth } from "@/lib/auth";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { canUseBackOffice } from "@/lib/roles";
import {
  cleanFileName,
  contentTypeFor,
  maxUploadBytes,
  signedUploadUrl,
  storageKeyFor,
} from "@/lib/storage";

// Step 1 of an upload, open to visitors (quote forms don't need an account): record the file and
// return a signed URL to PUT it to. The returned id is what a form sends back to attach the file.

const createUpload = z.object({
  name: z.string().min(1).max(500),
  size: z.number().int().positive(),
  // Files the server makes itself (dieline, quote PDF) never come through here; a BAT does, from
  // the back office only.
  purpose: z.enum(["artwork", "photo", "snapshot", "payment_proof", "bat"]),
  face: z.string().max(30).optional(),
});

const limiter = createRateLimiter({ limit: 30, windowMs: 10 * 60 * 1000 });

function error(code: string, status: number) {
  return Response.json({ error: code }, { status });
}

export async function POST(request: Request) {
  if (!limiter.take(clientIp(request.headers))) return error("rate_limited", 429);

  const parsed = createUpload.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("invalid_request", 400);
  const { size, purpose, face } = parsed.data;
  if (size > maxUploadBytes) return error("file_too_large", 413);
  const name = cleanFileName(parsed.data.name);
  const mimeType = contentTypeFor(name);
  if (!mimeType) return error("unsupported_type", 415);

  const session = await auth.api.getSession({ headers: request.headers });
  if (purpose === "bat" && !(session && canUseBackOffice(session.user))) {
    return error("forbidden", 403);
  }
  const id = crypto.randomUUID();
  await db.insert(uploads).values({
    id,
    storageKey: storageKeyFor(id, name),
    originalName: name,
    mimeType,
    sizeBytes: size,
    purpose,
    face: face ?? null,
    ownerId: session?.user.id ?? null,
  });

  return Response.json(
    { id, upload: { method: "PUT", url: signedUploadUrl(id) } },
    { status: 201 },
  );
}
