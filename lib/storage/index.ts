import { canUseBackOffice } from "@/lib/roles";
import { signedQuery } from "./signing";

export * from "./files";
export * from "./local";

// Long enough for 200 MB on a slow connection; the expiry is only checked when the upload starts.
const uploadUrlSeconds = 30 * 60;
const readUrlSeconds = 10 * 60;

export function signedUploadUrl(uploadId: string) {
  return `/api/uploads/${uploadId}/content?${signedQuery("upload", uploadId, uploadUrlSeconds)}`;
}

/**
 * Temporary link to a private file. Call it only after checking `canReadUpload`.
 * `inline` shows PDFs and photos in the browser instead of downloading them.
 */
export function signedFileUrl(uploadId: string, { inline = false, seconds = readUrlSeconds } = {}) {
  const query = signedQuery("read", uploadId, seconds);
  if (inline) query.set("inline", "1");
  return `/api/files/${uploadId}?${query}`;
}

/** The shop's team, or the customer who uploaded the file. */
export function canReadUpload(
  user: { id: string; role?: string | null; active?: boolean | null } | null | undefined,
  upload: { ownerId: string | null },
) {
  if (!user) return false;
  return canUseBackOffice(user) || (upload.ownerId !== null && upload.ownerId === user.id);
}
