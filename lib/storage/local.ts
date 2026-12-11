import { createReadStream, createWriteStream } from "node:fs";
import {
  mkdir,
  readFile as readFromDisk,
  rename,
  rm,
  stat,
  writeFile as writeToDisk,
} from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";

// Files on the server's disk, in a private folder (STORAGE_DIR, default ./storage) that is never
// served directly: reads go through /api/files with a signed URL. Can be swapped for R2 later.

export class FileTooLargeError extends Error {}

export function storageRoot() {
  return path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || "storage");
}

export function pathForKey(key: string) {
  const root = storageRoot();
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error(`Storage key leaves the folder: ${key}`);
  return full;
}

/** Saves a stream under `key`, refusing more than `maxBytes`. Returns the size written. */
export async function writeFile(key: string, body: ReadableStream<Uint8Array>, maxBytes: number) {
  const target = pathForKey(key);
  // `turbopackIgnore`: these paths are runtime data, not files the build should bundle.
  await mkdir(/*turbopackIgnore: true*/ path.dirname(target), { recursive: true });
  // Written next to the target first, so a broken upload never leaves a half file under `key`.
  const partial = `${target}.${crypto.randomUUID()}.part`;
  let bytes = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      bytes += chunk.length;
      if (bytes > maxBytes) callback(new FileTooLargeError());
      else callback(null, chunk);
    },
  });
  try {
    await pipeline(
      Readable.fromWeb(body as NodeReadableStream<Uint8Array>),
      limit,
      createWriteStream(/*turbopackIgnore: true*/ partial, { flags: "wx" }),
    );
    await rename(/*turbopackIgnore: true*/ partial, target);
    return bytes;
  } catch (error) {
    await rm(/*turbopackIgnore: true*/ partial, { force: true });
    throw error;
  }
}

export async function fileSize(key: string) {
  try {
    return (await stat(/*turbopackIgnore: true*/ pathForKey(key))).size;
  } catch {
    return null;
  }
}

export function readFile(key: string) {
  const stream = createReadStream(/*turbopackIgnore: true*/ pathForKey(key));
  return Readable.toWeb(stream) as ReadableStream<Uint8Array>;
}

/** Saves a file the server made itself (quote PDF…). */
export async function writeBytes(key: string, bytes: Uint8Array) {
  const target = pathForKey(key);
  await mkdir(/*turbopackIgnore: true*/ path.dirname(target), { recursive: true });
  await writeToDisk(/*turbopackIgnore: true*/ target, bytes, { flag: "wx" });
}

/** The whole file in memory, for the artwork checks (pdf-lib needs all of it). */
export async function readFileBytes(key: string) {
  return new Uint8Array(await readFromDisk(/*turbopackIgnore: true*/ pathForKey(key)));
}

export async function deleteFile(key: string) {
  await rm(/*turbopackIgnore: true*/ pathForKey(key), { force: true });
}
