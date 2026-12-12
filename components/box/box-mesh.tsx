"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { assemblyMatrix, foldPanels, foldedBounds } from "@/lib/box/fold3d";
import type { BoxDims, BoxModel } from "@/lib/box/types";

// The folded box (docs/SUR-MESURE.md §3, docs/NOTES-3D.md): one thin board per panel, placed by
// the matrices of lib/box/fold3d.ts. Millimetres scaled to metres; centred on the floor.

export type BoardColors = { outside: string; inside: string; edge: string };

export const boards = {
  brun: { outside: "#c49a6c", inside: "#c9a272", edge: "#a5794a" },
  blanc: { outside: "#f3f0ea", inside: "#c9a272", edge: "#d9cbb5" },
} satisfies Record<string, BoardColors>;

/** A faint paper grain, shared by every material (made once). */
function useGrain() {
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

export function BoxMesh({
  model,
  dims,
  fold,
  colors,
}: {
  model: BoxModel;
  dims: BoxDims;
  fold: number;
  colors: BoardColors;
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
            material={materials}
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
