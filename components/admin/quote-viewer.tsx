"use client";

import { useEffect, useMemo, useState } from "react";
import { boards } from "@/components/box/box-mesh";
import { BoxViewerLoader } from "@/components/box/box-viewer-loader";
import type { FaceArtwork } from "@/components/box/face-texture";
import { DisplayViewerLoader } from "@/components/display/display-viewer-loader";
import { thumbnails } from "@/lib/artwork/thumbnails";
import type { BoxConfig } from "@/lib/box-config/config";
import type { Placement } from "@/lib/box/artwork";
import { boxModels } from "@/lib/box/models";
import type { Face } from "@/lib/box/types";
import type { DisplayConfig, DisplayFace } from "@/lib/display/config";

// The customer's box or display in 3D, read only (docs/PLAN.md P2.8): rebuilt from the
// configuration stored with the request, each picture where they placed it. Pictures come from
// their signed links; a PDF is drawn with pdf.js, as on the site.

export type QuotePicture = { face: string; url: string; extension: string; placement: Placement };

/** The pictures as the 3D needs them: an image URL and its size, per face. */
function usePictures(pictures: QuotePicture[]) {
  const [loaded, setLoaded] = useState<Record<string, FaceArtwork>>({});
  useEffect(() => {
    let cancelled = false;
    const made: string[] = [];
    void Promise.all(
      pictures.map(async (picture) => {
        const blob = await (await fetch(picture.url)).blob();
        const file = new File([blob], `face.${picture.extension}`, { type: blob.type });
        const [page] = await thumbnails(file, picture.extension, 1, 2000);
        if (!page) return null;
        made.push(page.url);
        return [
          picture.face,
          { url: page.url, width: page.width, height: page.height, placement: picture.placement },
        ] as const;
      }),
    ).then((entries) => {
      if (!cancelled) setLoaded(Object.fromEntries(entries.filter((entry) => entry !== null)));
    });
    return () => {
      cancelled = true;
      made.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [pictures]);
  return loaded;
}

export function BoxQuoteViewer({
  config,
  thickness,
  title,
  pictures,
}: {
  config: BoxConfig;
  thickness: number;
  title: string;
  pictures: QuotePicture[];
}) {
  const loaded = usePictures(pictures);
  const geometry = boxModels[config.model];
  const dims = useMemo(() => ({ ...config.size, t: thickness }), [config.size, thickness]);
  if (!geometry) return null;
  return (
    <BoxViewerLoader
      model={geometry}
      dims={dims}
      colors={boards[config.board]}
      title={title}
      artworks={loaded as Partial<Record<Face, FaceArtwork>>}
      highlighted={config.zones}
    />
  );
}

export function DisplayQuoteViewer({
  config,
  title,
  pictures,
}: {
  config: DisplayConfig;
  title: string;
  pictures: QuotePicture[];
}) {
  const loaded = usePictures(pictures);
  return (
    <DisplayViewerLoader
      config={config}
      title={title}
      artworks={loaded as Partial<Record<DisplayFace, FaceArtwork>>}
    />
  );
}
