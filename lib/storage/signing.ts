import { createHmac, timingSafeEqual } from "node:crypto";

// Signed, expiring URLs for private files: like an S3/R2 presigned URL, but checked by our own
// routes. Only the server can sign (the key derives from BETTER_AUTH_SECRET).

/**
 * "quote": the customer's link to see and accept a quote (lib/quotes/accept.ts); "order": their
 * link to an order, its files and its BAT (lib/account/access.ts).
 */
export type SignedAction = "upload" | "read" | "quote" | "order";

function signingKey() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set: file URLs can't be signed.");
  return createHmac("sha256", secret).update("inkolors-storage-v1").digest();
}

function sign(action: SignedAction, id: string, expires: number) {
  return createHmac("sha256", signingKey())
    .update(`${action}:${id}:${expires}`)
    .digest("base64url");
}

export function signedQuery(
  action: SignedAction,
  id: string,
  ttlSeconds: number,
  now = Date.now(),
) {
  const expires = Math.floor(now / 1000) + ttlSeconds;
  return new URLSearchParams({ expires: String(expires), signature: sign(action, id, expires) });
}

export function verifySignature(
  action: SignedAction,
  id: string,
  params: URLSearchParams,
  now = Date.now(),
) {
  const expires = Number(params.get("expires"));
  if (!Number.isInteger(expires) || expires * 1000 < now) return false;
  const expected = Buffer.from(sign(action, id, expires));
  const actual = Buffer.from(params.get("signature") ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
