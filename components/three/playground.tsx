"use client";

import { useMemo, useRef, useState } from "react";
import { CameraControls, ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Canvas, type RootState } from "@react-three/fiber";
import * as THREE from "three";
import { Button } from "@/components/ui/button";
import { foldAngle, mm } from "@/lib/three/fold";

// /dev/3d (docs/PLAN.md P2.1): one cardboard base, one flap on a hinge, a printed face, camera
// presets and a PNG snapshot. Dev only, so the labels are written here. What each part teaches
// is in docs/NOTES-3D.md.

const thickness = 3; // mm, single-wall board
const base = { w: 200, d: 150 }; // mm
const flap = { w: 200, h: 80 }; // mm, hinged on the base's front edge
const kraft = "#c9a272";
const kraftEdge = "#a5794a";

/** The printed side of the flap: kraft with the logo, drawn on a canvas (no image file). */
function usePrintTexture() {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    // Same proportions as the face (200 × 80 mm), so nothing is stretched.
    canvas.width = 1000;
    canvas.height = 400;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = kraft;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#6c1878";
      context.font = "bold 150px Arial, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText("INK'OLORS", canvas.width / 2, canvas.height / 2 - 20);
      context.font = "40px Arial, sans-serif";
      context.fillText("face avant", canvas.width / 2, canvas.height / 2 + 100);
    }
    const texture = new THREE.CanvasTexture(canvas);
    // Colours drawn in sRGB: tell three.js, or they come out washed out.
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, []);
}

function Board({ fold }: { fold: number }) {
  const print = usePrintTexture();
  const plain = useMemo(() => new THREE.MeshStandardMaterial({ color: kraft, roughness: 0.9 }), []);
  const edge = useMemo(
    () => new THREE.MeshStandardMaterial({ color: kraftEdge, roughness: 1 }),
    [],
  );
  const printed = useMemo(
    () => new THREE.MeshStandardMaterial({ map: print, roughness: 0.85 }),
    [print],
  );
  // A box has 6 faces, one material each, in this order: +x, -x, +y, -y, +z, -z.
  // Flat, the flap's underside (-y) is the side that ends up outside once folded up: it's printed.
  const flapMaterials = [edge, edge, plain, printed, edge, edge];
  const baseMaterials = [edge, edge, plain, plain, edge, edge];

  return (
    // Everything in metres (mm() divides by 1000); y is up.
    <group position={[0, mm(thickness) / 2, 0]}>
      <mesh material={baseMaterials} castShadow receiveShadow>
        <boxGeometry args={[mm(base.w), mm(thickness), mm(base.d)]} />
      </mesh>
      {/* The hinge: a group placed on the base's front edge. Rotating the group turns the flap
          around that edge, because the flap mesh is offset to start exactly at the group's origin. */}
      <group position={[0, 0, mm(base.d) / 2]} rotation={[-foldAngle(fold, 90), 0, 0]}>
        <mesh material={flapMaterials} position={[0, 0, mm(flap.h) / 2]} castShadow>
          <boxGeometry args={[mm(flap.w), mm(thickness), mm(flap.h)]} />
        </mesh>
      </group>
    </group>
  );
}

// Camera positions (metres) and the point they look at: the centre of the board.
const target: [number, number, number] = [0, 0.03, 0.03];
const presets = {
  "Vue 3/4": [0.32, 0.26, 0.42],
  Dessus: [0, 0.5, 0.031],
  Face: [0, 0.06, 0.5],
  Côté: [0.5, 0.1, 0.03],
} satisfies Record<string, [number, number, number]>;

export function Playground() {
  const [fold, setFold] = useState(0);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const controls = useRef<CameraControls>(null);
  const state = useRef<RootState | null>(null);

  function takeSnapshot() {
    const current = state.current;
    if (!current) return;
    // Draw a fresh frame first ("demand" mode only renders after changes), then read the pixels.
    current.gl.render(current.scene, current.camera);
    setSnapshot(current.gl.domElement.toDataURL("image/png"));
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="aspect-[4/3] overflow-hidden rounded-2xl border bg-white">
        <Canvas
          data-testid="three-canvas"
          // Render only when something changes (slider, camera): no constant 60 fps on phones.
          frameloop="demand"
          dpr={[1, 2]}
          shadows
          // Keeps the last frame readable for the PNG snapshot.
          gl={{ preserveDrawingBuffer: true, antialias: true }}
          camera={{ position: presets["Vue 3/4"], fov: 35, near: 0.01, far: 10 }}
          onCreated={(created) => {
            state.current = created;
          }}
        >
          <color attach="background" args={["#faf7f4"]} />
          <ambientLight intensity={0.4} />
          {/* The shadow camera is fitted to the board (±30 cm): the default covers metres, which
              makes a coarse shadow map and stripes ("shadow acne"). The bias removes the rest. */}
          <directionalLight
            position={[0.4, 0.8, 0.5]}
            intensity={1.2}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-camera-left={-0.3}
            shadow-camera-right={0.3}
            shadow-camera-top={0.3}
            shadow-camera-bottom={-0.3}
            shadow-camera-near={0.1}
            shadow-camera-far={2}
            shadow-bias={-0.0005}
            shadow-normalBias={0.002}
          />
          {/* Soft studio light built here (no HDR file to download). */}
          <Environment resolution={128}>
            <Lightformer intensity={2} position={[0, 2, 2]} scale={[4, 1, 1]} />
            <Lightformer intensity={1} position={[-2, 1, -1]} scale={[2, 2, 1]} />
          </Environment>
          <Board fold={fold} />
          <ContactShadows position={[0, 0, 0]} opacity={0.35} scale={0.8} blur={2.5} far={0.4} />
          <CameraControls
            ref={controls}
            minDistance={0.2}
            maxDistance={1.5}
            onStart={() => setSnapshot(null)}
          />
        </Canvas>
      </div>

      <div className="space-y-5">
        <label className="block space-y-2">
          <span className="text-sm font-semibold">Pliage : {Math.round(fold * 90)}°</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={fold}
            onChange={(event) => setFold(Number(event.target.value))}
            className="w-full accent-brand-purple"
          />
          <span className="flex justify-between text-xs text-ink-muted">
            <span>À plat</span>
            <span>Fermé</span>
          </span>
        </label>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Caméra</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(presets).map(([name, position]) => (
              <Button
                key={name}
                type="button"
                variant="outline"
                className="h-9 px-3 text-sm"
                onClick={() => controls.current?.setLookAt(...position, ...target, true)}
              >
                {name}
              </Button>
            ))}
          </div>
        </fieldset>

        <div className="space-y-2">
          <Button type="button" className="h-10 px-4" onClick={takeSnapshot}>
            Capture PNG
          </Button>
          {snapshot && (
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL */}
              <img src={snapshot} alt="Capture de la vue" className="w-full rounded-lg border" />
              <a
                href={snapshot}
                download="inkolors-3d.png"
                className="text-sm font-semibold text-brand-purple underline"
              >
                Télécharger la capture
              </a>
            </div>
          )}
        </div>
        <p className="text-xs text-ink-muted">Glissez pour tourner · molette pour zoomer</p>
      </div>
    </div>
  );
}
