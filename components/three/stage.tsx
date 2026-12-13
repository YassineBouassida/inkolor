"use client";

import type { ReactNode, RefObject } from "react";
import { CameraControls, ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Canvas, type RootState } from "@react-three/fiber";
import * as THREE from "three";
import { cn } from "cn";

// The studio both configurators show their object in (docs/NOTES-3D.md): soft local lights (no
// HDR download), a contact shadow, drag/zoom camera controls, rendered on demand, and the
// framing maths for the camera presets.

export const fov = 35;

export type Frame = { distance: number; height: number };

/**
 * Where to aim and how far to stand to see an object of this size (metres): the distance at
 * which its bounding sphere fills the view, with a margin. The object stands on the floor.
 */
export function framing(size: THREE.Vector3): Frame {
  const radius = size.length() / 2;
  return { distance: (radius / Math.sin(((fov / 2) * Math.PI) / 180)) * 1.1, height: size.y / 2 };
}

export function moveCamera(
  controls: CameraControls | null,
  frame: Frame,
  direction: [number, number, number],
  animate: boolean,
) {
  const [x, y, z] = new THREE.Vector3(...direction)
    .normalize()
    .multiplyScalar(frame.distance)
    .toArray();
  void controls?.setLookAt(x, y + frame.height, z, 0, frame.height, 0, animate);
}

/**
 * Runs `move` once the camera controls exist: they mount inside the canvas after the viewer's
 * first effects, which would otherwise find none and leave the default view. Returns a cancel.
 */
export function withControls(
  controls: RefObject<CameraControls | null>,
  move: (controls: CameraControls) => void,
) {
  let frame = 0;
  let tries = 0;
  const attempt = () => {
    if (controls.current) move(controls.current);
    else if (tries++ < 60) frame = requestAnimationFrame(attempt);
  };
  attempt();
  return () => cancelAnimationFrame(frame);
}

export function Stage({
  controls,
  onCreated,
  frame,
  compact,
  shadowExtent = 1,
  onStart,
  children,
}: {
  controls: RefObject<CameraControls | null>;
  onCreated: (state: RootState) => void;
  /** Limits the zoom around the framing distance. */
  frame: Frame;
  compact: boolean;
  /** Half the size of the shadow camera (metres): fitted to the object (no shadow acne). */
  shadowExtent?: number;
  /** The camera starts moving (e.g. to drop a snapshot that no longer matches). */
  onStart?: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border bg-white",
        compact ? "h-[26vh] min-h-40 lg:aspect-4/3 lg:h-auto" : "aspect-4/3",
      )}
    >
      <Canvas
        data-testid="box-canvas"
        frameloop="demand"
        dpr={[1, 2]}
        shadows
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        camera={{ position: [0.5, 0.4, 0.6], fov, near: 0.01, far: 30 }}
        onCreated={onCreated}
      >
        <color attach="background" args={["#faf7f4"]} />
        <ambientLight intensity={0.45} />
        <directionalLight
          position={[shadowExtent, 2 * shadowExtent, 1.4 * shadowExtent]}
          intensity={1.1}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-shadowExtent}
          shadow-camera-right={shadowExtent}
          shadow-camera-top={shadowExtent}
          shadow-camera-bottom={-shadowExtent}
          shadow-camera-far={shadowExtent * 6}
          shadow-bias={-0.0005}
          shadow-normalBias={0.002}
        />
        <Environment resolution={128}>
          <Lightformer intensity={2} position={[0, 3, 3]} scale={[6, 2, 1]} />
          <Lightformer intensity={1} position={[-3, 2, -2]} scale={[3, 3, 1]} />
        </Environment>
        {children}
        <ContactShadows
          position={[0, 0, 0]}
          opacity={0.35}
          scale={3 * shadowExtent}
          blur={2.5}
          far={1.5 * shadowExtent}
        />
        <CameraControls
          ref={controls}
          minDistance={frame.distance * 0.3}
          maxDistance={frame.distance * 3}
          onStart={onStart}
        />
      </Canvas>
    </div>
  );
}
