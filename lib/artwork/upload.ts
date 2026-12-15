import type { ArtworkFacts } from "./facts";

// Browser only: a customer file to private storage, the two steps of app/api/uploads (record,
// then PUT to the signed URL). Shared by the product forms and the box faces.

/** PUT with progress (fetch can't report it), for files up to 200 MB. */
function put(url: string, file: File, onProgress: (percent: number) => void) {
  return new Promise<{ facts?: ArtworkFacts }>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.floor((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(String(request.status)));
        return;
      }
      try {
        resolve(request.responseText ? JSON.parse(request.responseText) : {});
      } catch {
        resolve({});
      }
    };
    request.onerror = () => reject(new Error("network"));
    request.send(file);
  });
}

/** The upload's id (what a form sends back to attach it) and the server's facts about it. */
export function uploadArtwork(file: File, onProgress: (percent: number) => void, face?: string) {
  return uploadFile(file, { purpose: "artwork", face }, onProgress);
}

/** Any file a visitor sends: artwork, the configurators' 3D snapshot, a payment proof. */
export async function uploadFile(
  file: File,
  { purpose, face }: { purpose: "artwork" | "snapshot" | "payment_proof" | "bat"; face?: string },
  onProgress: (percent: number) => void = () => {},
): Promise<{ id: string; facts?: ArtworkFacts }> {
  const created = await fetch("/api/uploads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: file.name, size: file.size, purpose, face }),
  });
  if (!created.ok) throw new Error(String(created.status));
  const { id, upload } = (await created.json()) as { id: string; upload: { url: string } };
  const { facts } = await put(upload.url, file, onProgress);
  return { id, facts };
}
