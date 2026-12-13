import { placedRect, type Placement } from "@/lib/box/artwork";
import type { FaceView } from "@/lib/box/fold3d";

/** What painting needs of a face: its size as seen and its quarter turns on the texture. */
export type PaintedFace = Pick<FaceView, "w" | "h" | "turns">;

// Browser only: one printed face of the box painted on a canvas, used as its CanvasTexture
// (docs/PLAN.md P2.4). The canvas covers the panel as the texture sees it; the picture is drawn
// in the face's upright frame, turned by the view's quarter turns (lib/box/fold3d.ts faceViews).

/** A picture chosen for a face, as shown: a local image and where it sits. */
export type FaceArtwork = {
  url: string;
  width: number;
  height: number;
  placement: Placement;
};

/** Texture pixels per millimetre, capped so a large face stays under 1024 px. */
export function canvasSize(view: PaintedFace) {
  const panel = view.turns % 2 ? { w: view.h, h: view.w } : { w: view.w, h: view.h };
  const scale = Math.min(4, 1024 / Math.max(panel.w, panel.h));
  return {
    width: Math.max(1, Math.round(panel.w * scale)),
    height: Math.max(1, Math.round(panel.h * scale)),
    scale,
  };
}

const images = new Map<string, Promise<HTMLImageElement | null>>();

/** The picture as an image element, loaded once per URL. */
export function loadImage(url: string) {
  let known = images.get(url);
  if (!known) {
    known = new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = url;
    });
    images.set(url, known);
  }
  return known;
}

/** A picture removed or replaced: its URL is revoked, drop its image. */
export function forgetImage(url: string) {
  images.delete(url);
}

export function paintFace(
  canvas: HTMLCanvasElement,
  view: PaintedFace,
  options: {
    color: string;
    /** The paper grain (box-mesh.tsx), repeated 4 × 4 like the plain board. */
    grain: CanvasImageSource | null;
    artwork: { image: HTMLImageElement; placement: Placement } | null;
    highlighted: boolean;
  },
) {
  const { width, height, scale } = canvasSize(view);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return;

  context.save();
  context.globalCompositeOperation = "source-over";
  context.fillStyle = options.color;
  context.fillRect(0, 0, width, height);
  if (options.grain) {
    const pattern = context.createPattern(options.grain, "repeat");
    const tile = options.grain as { width: number; height: number };
    if (pattern) {
      pattern.setTransform(new DOMMatrix().scale(width / 4 / tile.width, height / 4 / tile.height));
      context.globalCompositeOperation = "multiply";
      context.fillStyle = pattern;
      context.fillRect(0, 0, width, height);
      context.globalCompositeOperation = "source-over";
    }
  }

  // The face's upright frame: origin at its top-left corner, in millimetres.
  context.translate(width / 2, height / 2);
  context.rotate((view.turns * Math.PI) / 2);
  context.scale(scale, scale);
  context.translate(-view.w / 2, -view.h / 2);
  context.beginPath();
  context.rect(0, 0, view.w, view.h);
  context.clip();

  if (options.artwork) {
    const { image, placement } = options.artwork;
    const rect = placedRect(view, { w: image.naturalWidth, h: image.naturalHeight }, placement);
    context.save();
    context.translate(rect.cx, rect.cy);
    context.rotate((rect.rotation * Math.PI) / 180);
    context.drawImage(image, -rect.w / 2, -rect.h / 2, rect.w, rect.h);
    context.restore();
  }

  if (options.highlighted) {
    // The print zone: a light tint and a dashed outline in the brand purple.
    context.fillStyle = "rgba(108, 24, 120, 0.12)";
    context.fillRect(0, 0, view.w, view.h);
    const line = Math.max(1, Math.min(view.w, view.h) * 0.012);
    context.strokeStyle = "#6c1878";
    context.lineWidth = line;
    context.setLineDash([line * 4, line * 2.5]);
    context.strokeRect(line * 1.5, line * 1.5, view.w - line * 3, view.h - line * 3);
  }
  context.restore();
}
