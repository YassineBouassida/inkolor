import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

// The guide's screenshots and videos (/guide-224456688). Open to whoever has the guide's link,
// like the page: the number in the path is what keeps them out of sight, so nothing on the site
// links here and nothing is indexed. Kept in content/guide, outside public/ (which anyone could
// list by name). Videos are read in ranges, so they can be scrubbed. Made by e2e/guide.spec.ts.

const folder = path.join(process.cwd(), "content", "guide");
const types: Record<string, string> = { png: "image/png", webm: "video/webm" };

function error(code: string, status: number) {
  return Response.json({ error: code }, { status });
}

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/guide-224456688/[file]">,
) {
  const { file } = await params;
  // Plain names only: nothing outside the folder can be asked for.
  const match = /^[a-z0-9-]+\.(png|webm)$/.exec(file);
  if (!match) return error("not_found", 404);
  const filePath = path.join(folder, file);
  const size = await stat(filePath).then(
    (info) => (info.isFile() ? info.size : null),
    () => null,
  );
  if (size === null) return error("not_found", 404);

  const headers = {
    "Content-Type": types[match[1]],
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (!range) {
    return new Response(Readable.toWeb(createReadStream(filePath)) as ReadableStream<Uint8Array>, {
      headers: { ...headers, "Content-Length": String(size) },
    });
  }
  // "bytes=start-end", "bytes=start-" or "bytes=-suffix".
  let start = range[1] ? Number(range[1]) : size - Number(range[2]);
  let end = range[1] && range[2] ? Number(range[2]) : size - 1;
  start = Math.max(0, start);
  end = Math.min(end, size - 1);
  if (!Number.isFinite(start) || start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  return new Response(
    Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream<Uint8Array>,
    {
      status: 206,
      headers: {
        ...headers,
        "Content-Length": String(end - start + 1),
        "Content-Range": `bytes ${start}-${end}/${size}`,
      },
    },
  );
}
