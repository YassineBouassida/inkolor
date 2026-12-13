"use client";

import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { assemblyMatrix, faceViews, foldPanels, foldedBounds } from "@/lib/box/fold3d";
import type { BoxDims, BoxModel, Face } from "@/lib/box/types";
import { canvasSize, loadImage, paintFace, type FaceArtwork } from "./face-texture";

// The folded box (docs/SUR-MESURE.md §3, docs/NOTES-3D.md): one thin board per panel, placed by
// the matrices of lib/box/fold3d.ts. Millimetres scaled to metres; centred on the floor.

export type BoardColors = { outside: string; inside: string; edge: string };

const noArtworks: Partial<Record<Face, FaceArtwork>> = {};
const noFaces: Face[] = [];

export const boards = {
  brun: { outside: "#c49a6c", inside: "#c9a272", edge: "#a5794a" },
  blanc: { outside: "#f3f0ea", inside: "#c9a272", edge: "#d9cbb5" },
} satisfies Record<string, BoardColors>;

/** A faint paper grain, shared by every material (made once). */
export function useGrain() {
  const texture = useMemo(() => {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    if (context) {
      const image = context.createImageData(size, size);
      // A small fixed-seed generator: the same grain on every render.
      let seed = 1;
      const random = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      for (let i = 0; i < image.data.length; i += 4) {
        const value = 236 + Math.floor(random() * 20);
        image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
        image.data[i + 3] = 255;
      }
      context.putImageData(image, 0, 0);
    }
    const grain = new THREE.CanvasTexture(canvas);
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.repeat.set(4, 4);
    grain.colorSpace = THREE.SRGBColorSpace;
    return grain;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/**
 * One canvas texture per printable face (docs/PLAN.md P2.4), repainted when its picture, its
 * placement, the board or the highlight changes. Keyed by panel: which material slot it takes.
 */
function useFaceMaterials(
  model: BoxModel,
  dims: BoxDims,
  colors: BoardColors,
  grain: THREE.Texture,
  artworks: Partial<Record<Face, FaceArtwork>>,
  highlighted: Face[],
) {
  const invalidate = useThree((state) => state.invalidate);
  const faces = useMemo(
    () =>
      faceViews(model, dims).map((view) => {
        const canvas = document.createElement("canvas");
        // Sized before the texture exists: WebGL keeps the size of its first upload.
        const { width, height } = canvasSize(view);
        canvas.width = width;
        canvas.height = height;
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        const material = new THREE.MeshStandardMaterial({
          map: texture,
          roughness: view.side === "outside" ? 0.85 : 0.9,
        });
        return { view, canvas, texture, material, painted: "" };
      }),
    [model, dims],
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
      faces.map(async (face) => {
        const artwork = artworks[face.view.face];
        return { face, artwork, image: artwork ? await loadImage(artwork.url) : null };
      }),
    ).then((painted) => {
      if (cancelled) return;
      for (const { face, artwork, image } of painted) {
        const color = face.view.side === "outside" ? colors.outside : colors.inside;
        const lit = highlighted.includes(face.view.face);
        const signature = JSON.stringify([color, lit, image && artwork]);
        if (signature === face.painted) continue;
        face.painted = signature;
        paintFace(face.canvas, face.view, {
          color,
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
  }, [faces, artworks, highlighted, colors, grain, invalidate]);

  return faces;
}

export function BoxMesh({
  model,
  dims,
  fold,
  colors,
  artworks = noArtworks,
  highlighted = noFaces,
}: {
  model: BoxModel;
  dims: BoxDims;
  fold: number;
  colors: BoardColors;
  artworks?: Partial<Record<Face, FaceArtwork>>;
  /** The print zones chosen: tinted and outlined. */
  highlighted?: Face[];
}) {
  const grain = useGrain();
  const materials = useMemo(() => {
    const make = (color: string, roughness: number) =>
      new THREE.MeshStandardMaterial({ color, roughness, map: grain });
    const outside = make(colors.outside, 0.85);
    const inside = make(colors.inside, 0.9);
    const edge = make(colors.edge, 1);
    // Box faces: +x, −x, +y, −y, +z (inside, faces up while folding), −z (printed outside).
    return [edge, edge, edge, edge, inside, outside];
  }, [colors, grain]);
  useEffect(() => () => materials.forEach((material) => material.dispose()), [materials]);

  const faces = useFaceMaterials(model, dims, colors, grain, artworks, highlighted);
  // A printed panel takes its face's material on that side.
  const panelMaterials = useMemo(() => {
    const byPanel = new Map<string, THREE.Material[]>();
    for (const face of faces) {
      const list = byPanel.get(face.view.panelId) ?? [...materials];
      list[face.view.side === "outside" ? 5 : 4] = face.material;
      byPanel.set(face.view.panelId, list);
    }
    return byPanel;
  }, [faces, materials]);

  const panels = useMemo(() => foldPanels(model, dims, fold), [model, dims, fold]);
  // Turned upright, then moved so the box stands centred on the floor, in metres.
  const placement = useMemo(() => {
    const bounds = foldedBounds(model, dims, fold);
    const centre = bounds.getCenter(new THREE.Vector3());
    return new THREE.Matrix4()
      .makeScale(0.001, 0.001, 0.001)
      .multiply(new THREE.Matrix4().makeTranslation(-centre.x, -bounds.min.y, -centre.z))
      .multiply(assemblyMatrix(model.id, fold));
  }, [model, dims, fold]);

  return (
    <group matrix={placement} matrixAutoUpdate={false}>
      {panels.map((panel) => (
        <group key={panel.id} matrix={panel.matrix} matrixAutoUpdate={false}>
          <mesh
            material={panelMaterials.get(panel.id) ?? materials}
            position={[panel.rect.w / 2, panel.rect.h / 2, -dims.t / 2]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[panel.rect.w, panel.rect.h, dims.t]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
