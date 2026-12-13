"use client";

import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { boards, useGrain } from "@/components/box/box-mesh";
import { canvasSize, loadImage, paintFace, type FaceArtwork } from "@/components/box/face-texture";
import type { DisplayConfig, DisplayFace } from "@/lib/display/config";
import { boardMm, displayParts, partMatrix, type Part } from "@/lib/display/geometry";

// The floor display in 3D (docs/SUR-MESURE.md §4): each part an extruded board of its outline
// (lib/display/geometry.ts), placed between "à plat" and "monté" by the assembly slider.
// Printed parts carry a thin face on top with their canvas texture (components/box/
// face-texture.ts); every shelf lip shares the "rebords" one. Millimetres scaled to metres.

const noArtworks: Partial<Record<DisplayFace, FaceArtwork>> = {};
const noFaces: DisplayFace[] = [];

/** Shape UVs are in millimetres: spread them over the part (face) or every 30 cm (grain). */
function scaleUvs(geometry: THREE.BufferGeometry, sx: number, sy: number) {
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / sx, uv.getY(i) / sy);
  uv.needsUpdate = true;
}

function useGeometries(parts: Part[]) {
  const geometries = useMemo(
    () =>
      parts.map((part) => {
        const shape = new THREE.Shape(part.outline.map((p) => new THREE.Vector2(p.x, p.y)));
        const board = new THREE.ExtrudeGeometry(shape, {
          depth: boardMm,
          bevelEnabled: false,
          curveSegments: 4,
        });
        board.translate(0, 0, -boardMm);
        scaleUvs(board, 300, 300);
        const face = part.face ? new THREE.ShapeGeometry(shape) : null;
        if (face) scaleUvs(face, part.w, part.h);
        return { board, face };
      }),
    [parts],
  );
  useEffect(
    () => () =>
      geometries.forEach(({ board, face }) => {
        board.dispose();
        face?.dispose();
      }),
    [geometries],
  );
  return geometries;
}

export function DisplayMesh({
  config,
  assembly,
  artworks = noArtworks,
  highlighted = noFaces,
}: {
  config: DisplayConfig;
  /** 0 = à plat (the kit on the floor), 1 = monté. */
  assembly: number;
  artworks?: Partial<Record<DisplayFace, FaceArtwork>>;
  highlighted?: DisplayFace[];
}) {
  const invalidate = useThree((state) => state.invalidate);
  const grain = useGrain();
  const parts = useMemo(() => displayParts(config), [config]);
  const geometries = useGeometries(parts);
  // Full-colour print is on white board.
  const color = boards[config.color === "brun" ? "brun" : "blanc"];

  const board = useMemo(
    () => new THREE.MeshStandardMaterial({ color: color.outside, roughness: 0.9, map: grain }),
    [color, grain],
  );
  useEffect(() => () => board.dispose(), [board]);

  // One canvas per printed face, sized from its part (every lip has the same size).
  const sizes = useMemo(() => {
    const seen = new Map<DisplayFace, { w: number; h: number }>();
    for (const part of parts) if (part.face && !seen.has(part.face)) seen.set(part.face, part);
    return [...seen].map(([face, { w, h }]) => ({ face, w, h }));
  }, [parts]);
  // Keyed by the sizes' text, not the array: a change elsewhere (shelf count, tilt) keeps the
  // canvases and their painting.
  const sizeKey = JSON.stringify(sizes);
  const faces = useMemo(
    () =>
      new Map(
        (JSON.parse(sizeKey) as typeof sizes).map(({ face, w, h }) => {
          const view = { w, h, turns: 0 as const };
          const canvas = document.createElement("canvas");
          // Sized before the texture exists: WebGL keeps the size of its first upload.
          const size = canvasSize(view);
          canvas.width = size.width;
          canvas.height = size.height;
          const texture = new THREE.CanvasTexture(canvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = 4;
          const material = new THREE.MeshStandardMaterial({
            map: texture,
            roughness: 0.85,
            // Drawn over the board's own face, at the same depth.
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -4,
          });
          return [face, { view, canvas, texture, material, painted: "" }];
        }),
      ),
    [sizeKey],
  );
  useEffect(
    () => () =>
      faces.forEach((face) => {
        face.texture.dispose();
        face.material.dispose();
      }),
    [faces],
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      [...faces].map(async ([name, face]) => {
        const artwork = artworks[name];
        return { name, face, artwork, image: artwork ? await loadImage(artwork.url) : null };
      }),
    ).then((painted) => {
      if (cancelled) return;
      for (const { name, face, artwork, image } of painted) {
        const lit = highlighted.includes(name);
        const signature = JSON.stringify([color.outside, lit, image && artwork]);
        if (signature === face.painted) continue;
        face.painted = signature;
        paintFace(face.canvas, face.view, {
          color: color.outside,
          grain: grain.image as HTMLCanvasElement,
          artwork: image && artwork ? { image, placement: artwork.placement } : null,
          highlighted: lit,
        });
        face.texture.needsUpdate = true;
      }
      invalidate();
    });
    return () => {
      cancelled = true;
    };
  }, [faces, artworks, highlighted, color, grain, invalidate]);

  // Lifted while assembling, by a third of the height, so parts don't pass through each other.
  const lift = config.height * 10 * 0.3;

  return (
    <group scale={0.001}>
      {parts.map((part, index) => (
        <group key={part.id} matrix={partMatrix(part, assembly, lift)} matrixAutoUpdate={false}>
          <mesh geometry={geometries[index].board} material={board} castShadow receiveShadow />
          {part.face && geometries[index].face && (
            <mesh
              geometry={geometries[index].face}
              material={faces.get(part.face)?.material}
              receiveShadow
            />
          )}
        </group>
      ))}
    </group>
  );
}
