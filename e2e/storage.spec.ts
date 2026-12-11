import { expect, test, type APIRequestContext } from "@playwright/test";
import { inArray } from "drizzle-orm";
// The pool is shared by every spec in a worker: don't close it here.
import { db } from "../db/index.ts";
import { uploads } from "../db/schema.ts";
import { deleteFile } from "../lib/storage/local.ts";
import { signedQuery } from "../lib/storage/signing.ts";

// Upload → signed read, through the real routes. The test signs read URLs itself with the same
// secret as the server (BETTER_AUTH_SECRET from .env.local or CI).

const created: string[] = [];
const pdf = Buffer.from("%PDF-1.4\n% Ink'olors e2e\n%%EOF\n");

test.afterAll(async () => {
  if (created.length) {
    const rows = await db.select().from(uploads).where(inArray(uploads.id, created));
    for (const row of rows) await deleteFile(row.storageKey);
    await db.delete(uploads).where(inArray(uploads.id, created));
  }
});

async function createUpload(request: APIRequestContext, name: string, size: number) {
  const response = await request.post("/api/uploads", {
    data: { name, size, purpose: "artwork" },
  });
  const body = await response.json();
  if (body.id) created.push(body.id);
  return { response, body: body as { id: string; upload: { method: string; url: string } } };
}

function readUrl(id: string) {
  return `/api/files/${id}?${signedQuery("read", id, 60)}`;
}

test("a file goes up with a signed PUT and comes back only through a signed URL", async ({
  request,
}) => {
  const { response, body } = await createUpload(request, "Carte de visite زيت.pdf", pdf.length);
  expect(response.status()).toBe(201);
  expect(body.upload.method).toBe("PUT");

  // Not readable before the upload is finished.
  expect((await request.get(readUrl(body.id))).status()).toBe(404);

  // Artwork: the answer carries what the server read from the file, for the badges. This one
  // starts like a PDF but has no pages: the shop checks it by hand.
  const put = await request.put(body.upload.url, { data: pdf });
  expect(put.status()).toBe(200);
  expect((await put.json()).facts).toMatchObject({
    format: "pdf",
    contentMatches: true,
    readable: false,
  });
  // The same URL can't overwrite the file.
  expect((await request.put(body.upload.url, { data: pdf })).status()).toBe(409);

  const file = await request.get(readUrl(body.id));
  expect(file.status()).toBe(200);
  expect(Buffer.from(await file.body())).toEqual(pdf);
  expect(file.headers()["content-type"]).toBe("application/pdf");
  expect(file.headers()["content-disposition"]).toContain("attachment;");
  expect(file.headers()["content-disposition"]).toContain("%D8%B2%D9%8A%D8%AA.pdf");
  expect(file.headers()["cache-control"]).toBe("private, no-store");

  // No signature, a forged one, or a signature for another file: refused.
  expect((await request.get(`/api/files/${body.id}`)).status()).toBe(403);
  const forged = new URL(readUrl(body.id), "http://x").searchParams;
  forged.set("signature", "x".repeat(43));
  expect((await request.get(`/api/files/${body.id}?${forged}`)).status()).toBe(403);
  const other = signedQuery("read", crypto.randomUUID(), 60);
  expect((await request.get(`/api/files/${body.id}?${other}`)).status()).toBe(403);
});

test("the storage folder itself is not served", async ({ request }) => {
  const { body } = await createUpload(request, "secret.pdf", pdf.length);
  await request.put(body.upload.url, { data: pdf });
  const [row] = await db
    .select()
    .from(uploads)
    .where(inArray(uploads.id, [body.id]));
  for (const path of [`/storage/${row.storageKey}`, `/${row.storageKey}`]) {
    const response = await request.get(path);
    expect(Buffer.from(await response.body()).equals(pdf)).toBe(false);
  }
});

test("size and type rules are enforced", async ({ request }) => {
  const tooBig = await createUpload(request, "bache.pdf", 200 * 1024 * 1024 + 1);
  expect(tooBig.response.status()).toBe(413);

  const exe = await createUpload(request, "setup.exe", 10);
  expect(exe.response.status()).toBe(415);

  // Declares 10 bytes, sends more.
  const { body } = await createUpload(request, "flyer.pdf", 10);
  expect((await request.put(body.upload.url, { data: pdf })).status()).toBe(413);
  expect((await request.get(readUrl(body.id))).status()).toBe(404);

  // A signed upload URL for one file doesn't work for another.
  const second = await createUpload(request, "flyer2.pdf", pdf.length);
  const wrongUrl = body.upload.url.replace(body.id, second.body.id);
  expect((await request.put(wrongUrl, { data: pdf })).status()).toBe(403);
});
