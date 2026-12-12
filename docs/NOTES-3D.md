# Notes 3D

What the `/dev/3d` playground (`components/three/playground.tsx`, PLAN.md P2.1) showed, written
for someone new to Three.js. Read it before the box and display configurators (P2.4 to P2.6).

## Setup

- Packages: `three`, `@react-three/fiber` (React renderer for Three.js, "R3F"),
  `@react-three/drei` (ready-made pieces: camera controls, environment, shadows).
- WebGL only exists in the browser. Load 3D with `next/dynamic(..., { ssr: false })` from a client
  component (`components/three/playground-loader.tsx`): no Three.js code on other pages, and no
  "window is not defined" on the server.
- `<Canvas>` creates the renderer, scene and camera. Everything inside it is 3D (meshes, lights);
  normal HTML (sliders, buttons) goes outside it and talks to it through React state or refs.

## Units and axes

- **One scene unit = one metre.** Box sizes are in millimetres everywhere else, so convert once
  with `mm()` (`lib/three/fold.ts`). Lights, shadows and camera distances behave as expected at
  real scale.
- **y is up.** The board lies on the floor (y = 0); x goes right, z comes towards the viewer.
- A `boxGeometry` is centred on its position: to sit a 3 mm board on the floor, lift it by half
  its thickness.

## Hinges (pivots)

- An object rotates around **its own origin**. A flap must rotate around its folded edge, not its
  centre, so:
  1. a `<group>` is placed **on the hinge line** (the base's front edge),
  2. the flap mesh, inside it, is **offset by half its length** so that its edge sits at the
     group's origin,
  3. the fold rotates **the group**.
- Rotation direction follows the right-hand rule: around x, a positive angle turns +y towards +z.
  To lift a flap lying towards +z up to +y, the angle is **negative**: `rotation={[-angle, 0, 0]}`.
- `foldAngle(fold, closedDeg, openDeg)` turns the slider (0 flat → 1 closed → 2 open) into that
  angle; it is tested in `lib/three/fold.test.ts`.
- A real box is a tree of these: each panel's group sits inside its parent panel's group, so
  folding the bottom carries everything attached to it (docs/SUR-MESURE.md §3).

## Faces, materials and the printed side

- A box mesh can take **six materials, one per face, in this order: +x, −x, +y, −y, +z, −z**.
- Which face is printed: when a flap lying flat folds **up**, its **underside (−y)** becomes the
  outside. That's also how a dieline works: the printed side faces the table while folding.
  Checked in the "Face" view: the logo reads the right way round, not mirrored.
- Edges get a darker kraft so the board thickness shows.

## Textures

- A printed face is a `CanvasTexture`: draw on a `<canvas>` (colour, logo, the customer's
  artwork later), then use it as the material's `map`. No image file needed.
- Draw the canvas **with the face's proportions** (200 × 80 mm → 1000 × 400 px), or the print
  stretches. Keep it ≤ 2048 px for phones.
- Set `texture.colorSpace = THREE.SRGBColorSpace`, or the colours look washed out.
- When the artwork changes, redraw that canvas and set `texture.needsUpdate = true`; don't make a
  new texture each time (and dispose of the old ones you drop).

## Rendering on demand

- `frameloop="demand"` draws a frame only when something changes (a prop, the camera). The scene
  costs nothing while the visitor reads, which matters on phones.
- R3F redraws by itself when React props change; code that changes the scene outside React must
  call `invalidate()`.
- `dpr={[1, 2]}`: sharp on retina screens, never more than twice the pixels.

## Lights and shadows

- An `Environment` gives soft studio light. drei's `preset="studio"` **downloads an HDR file from a
  CDN**; the playground builds its own instead with a few `Lightformer`s, so nothing is fetched.
- `ContactShadows` draws the soft shadow on the floor under the object (cheap, looks good).
- A `directionalLight` with `castShadow` gives the board's own shadows. Its shadow camera covers
  metres by default: on a 20 cm object that gives **diagonal stripes ("shadow acne")**. Fit the
  shadow camera to the object (`shadow-camera-left/right/top/bottom` ±0.3 m) and add a small bias
  (`shadow-bias=-0.0005`, `shadow-normalBias=0.002`).

## Camera presets

- drei's `CameraControls` handles drag to rotate, wheel or pinch to zoom.
- A preset is `controls.setLookAt(x, y, z, targetX, targetY, targetZ, true)`: camera position,
  the point it looks at, and `true` to animate. Positions are in metres.
- Limit `minDistance` / `maxDistance` so nobody zooms inside the box or loses it.

## Snapshot (PNG for the quote)

- The canvas needs `gl={{ preserveDrawingBuffer: true }}`, or its pixels are already cleared when
  you read them.
- With `frameloop="demand"`, render one frame first (`gl.render(scene, camera)`), then
  `gl.domElement.toDataURL("image/png")`. The playground keeps the R3F state from `onCreated`.
- For the quote (P2.5), upload it like any file (purpose `snapshot`).

## Testing

- Headless Chromium only draws WebGL in software when launched with
  `--use-angle=swiftshader --enable-unsafe-swiftshader` (`e2e/three.spec.ts`).
- Look at every camera preset and fold state before calling 3D work done: a wrong angle sign or a
  mirrored texture only shows on screen.

## Folding a whole box (P2.3)

- `lib/box/fold3d.ts` computes every panel's matrix without React, so the folding is tested
  (`fold3d.test.ts`: flat = one board thick, closed = the box's outer size, the lid rises when
  open). `components/box/box-mesh.tsx` only places meshes with those matrices
  (`matrixAutoUpdate={false}`).
- The blank folds in its own plane ("flat space": x, y on the board, z out of it; the board fills
  z ∈ [−t, 0], so the printed outside is the −z face, material index 5). One matrix per panel:
  parent · move to the hinge · turn · move the child's hinge to its origin.
- Which way is "up" for each hinge: `top` turns around +x, `bottom` around −x, `left` around +y,
  `right` around −y; a positive fold angle always lifts the panel towards +z.
- A tube of walls (RSC, étui) closes lying on one wall: `uprightRotation` stands it up and turns
  its front towards the viewer once closed.
- Framing: compute the distance from the bounding sphere and the field of view
  (`r / sin(fov / 2)`), then `setTarget` + `dollyTo`. Don't use camera-controls' `fitToBox` to
  re-frame: it also snaps the angle to the nearest side (a flat blank ends up seen edge-on).
- Check every model at fold 0, 0.5, 1 (and 2 with a lid) and every preset in screenshots: a
  wrong axis sign looks fine in tests that only measure sizes.
