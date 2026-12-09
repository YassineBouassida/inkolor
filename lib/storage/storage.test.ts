import { mkdtemp, readFile as readFromDisk, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  canReadUpload,
  canServeInline,
  cleanFileName,
  contentDisposition,
  contentTypeFor,
  FileTooLargeError,
  pathForKey,
  readFile,
  storageKeyFor,
  writeFile,
} from "./index";
import { signedQuery, verifySignature } from "./signing";

vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-unit-tests-only-0123456789");

function stream(...chunks: string[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    },
  });
}

describe("signed URLs", () => {
  const now = Date.UTC(2026, 11, 9, 12, 0, 0);

  it("accepts its own signature until it expires", () => {
    const query = signedQuery("read", "abc", 600, now);
    expect(verifySignature("read", "abc", query, now + 599_000)).toBe(true);
    expect(verifySignature("read", "abc", query, now + 601_000)).toBe(false);
  });

  it("is bound to one file and one action", () => {
    const query = signedQuery("read", "abc", 600, now);
    expect(verifySignature("read", "abd", query, now)).toBe(false);
    expect(verifySignature("upload", "abc", query, now)).toBe(false);
  });

  it("rejects a changed expiry or signature", () => {
    const query = signedQuery("read", "abc", 600, now);
    const later = new URLSearchParams(query);
    later.set("expires", String(Number(query.get("expires")) + 3600));
    expect(verifySignature("read", "abc", later, now)).toBe(false);
    expect(verifySignature("read", "abc", new URLSearchParams(), now)).toBe(false);
  });
});

describe("file rules", () => {
  it("decides the type from the extension and refuses unknown ones", () => {
    expect(contentTypeFor("Logo FINAL.AI")).toBe("application/postscript");
    expect(contentTypeFor("photo.jpeg")).toBe("image/jpeg");
    for (const name of ["virus.exe", "page.html", "noextension", "archive.zip"]) {
      expect(contentTypeFor(name)).toBeNull();
    }
  });

  it("never shows SVG or PostScript in the browser", () => {
    expect(canServeInline("a.pdf")).toBe(true);
    expect(canServeInline("a.png")).toBe(true);
    expect(canServeInline("a.svg")).toBe(false);
    expect(canServeInline("a.eps")).toBe(false);
  });

  it("cleans file names", () => {
    expect(cleanFileName("C:\\Users\\me\\carte visite.pdf")).toBe("carte visite.pdf");
    expect(cleanFileName("../../etc/passwd")).toBe("passwd");
    expect(cleanFileName("a\u0000b.pdf")).toBe("ab.pdf");
    expect(cleanFileName("..")).toBe("fichier");
    expect(cleanFileName(`${"x".repeat(300)}.pdf`)).toMatch(/^x{190}\.pdf$/);
  });

  it("stores under a key made from the id, not the customer's name", () => {
    const key = storageKeyFor("1234", "../../evil.pdf", new Date(Date.UTC(2026, 0, 5)));
    expect(key).toBe("uploads/2026/01/1234.pdf");
  });

  it("keeps Arabic and accented names in downloads", () => {
    expect(contentDisposition("étiquette زيت.pdf", false)).toBe(
      "attachment; filename=\"_tiquette ___.pdf\"; filename*=UTF-8''%C3%A9tiquette%20%D8%B2%D9%8A%D8%AA.pdf",
    );
  });
});

describe("canReadUpload", () => {
  const upload = { ownerId: "customer-1" };

  it("lets the team and the owner read, nobody else", () => {
    expect(canReadUpload({ id: "x", role: "staff", active: true }, upload)).toBe(true);
    expect(canReadUpload({ id: "customer-1", role: "customer", active: true }, upload)).toBe(true);
    expect(canReadUpload({ id: "customer-2", role: "customer", active: true }, upload)).toBe(false);
    expect(canReadUpload(null, upload)).toBe(false);
    expect(canReadUpload({ id: "x", role: "customer" }, { ownerId: null })).toBe(false);
  });
});

describe("local storage", () => {
  let root: string;

  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), "inkolors-storage-"));
    vi.stubEnv("STORAGE_DIR", root);
  });
  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("writes a file and reads it back", async () => {
    expect(await writeFile("uploads/a.pdf", stream("hello ", "world"), 100)).toBe(11);
    const text = await new Response(readFile("uploads/a.pdf")).text();
    expect(text).toBe("hello world");
  });

  it("stops at the size limit and leaves nothing behind", async () => {
    await expect(writeFile("uploads/big.pdf", stream("12345", "67890"), 8)).rejects.toThrow(
      FileTooLargeError,
    );
    expect(await readdir(path.join(root, "uploads"))).toEqual(["a.pdf"]);
  });

  it("refuses keys that leave the storage folder", () => {
    expect(() => pathForKey("../outside.pdf")).toThrow();
    expect(() => pathForKey("/etc/passwd")).toThrow();
    expect(pathForKey("uploads/a.pdf")).toBe(path.join(root, "uploads", "a.pdf"));
  });

  it("keeps the bytes exactly", async () => {
    const bytes = new Uint8Array([0, 255, 37, 80, 68, 70]);
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes);
        c.close();
      },
    });
    await writeFile("uploads/bin.pdf", body, 10);
    expect(new Uint8Array(await readFromDisk(path.join(root, "uploads", "bin.pdf")))).toEqual(
      bytes,
    );
  });
});
