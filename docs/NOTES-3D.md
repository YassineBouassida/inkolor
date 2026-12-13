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

## Artwork on the faces (P2.4)

- Placement is pure (`lib/box/artwork.ts`): centre in % of the face, width in % of the face's
  width, quarter turns. The 2D editor (`components/box/box-artwork.tsx`) and the texture
  (`components/box/face-texture.ts`) draw from the same numbers.
- On `BoxGeometry` the texture's up is the panel's +y on both sides; its right is −x seen from
  the outside (−z, index 5) and +x from the inside (+z, index 4). Nothing is mirrored as long as
  the canvas is painted for that side.
- A panel is not upright on the box (the RSC's walls lie sideways before the tube is stood up).
  `faceViews()` measures, closed, which of the texture's four directions points up (walls: up;
  top: towards the back, so it reads with the front at its foot; bottom: towards the front) and
  the canvas is turned by that many quarter turns. `fold3d.test.ts` checks each face's outward
  direction and size.
- The canvas is sized **before** the `CanvasTexture` is made: WebGL keeps the size of the first
  upload. Then each face is repainted only when its picture, placement, board or highlight
  changes, with `needsUpdate` and `invalidate()`.
- Panels that go under another once closed (glue flaps, dust flaps, tucks, a caisse's short
  flaps) fold to `tucked` (93°), not 90°: at exactly 90° they lie in the covering panel's plane
  and show through the print (z-fighting). A tuck that goes inside a double wall also `sink`s by
  that wall's thickness, or it hangs in front of the printed wall. The test "has nothing in the
  plane of a printed face" catches both.
- The flat layout is seen from the inside of the board (z up while folding). Walls named in a row
  "front, right, …" seen that way are mirrored on the box: the RSC had left and right swapped.
  The dieline SVG/PDF is mirrored to be drawn from the printed side ("Vu côté impression").

## Floor display (P2.6)

- `lib/display/geometry.ts` describes each part as a flat outline in its own plane (printed side
  towards its +z) with two matrices: assembled, and laid flat in a kit on the floor. Tested like
  the box: outer size once assembled, faces turned outwards, the kit flat with nothing on top of
  anything, tilted shelves turning around their front edge.
- In 3D a part is an `ExtrudeGeometry` of its outline (the board) plus, when printed, a
  `ShapeGeometry` on top with the face's canvas texture. Both lie at the same depth: the printed
  one has `polygonOffset` (factor −1, units −4) so it always wins. Shape UVs come in millimetres:
  divide them by the part's size (face) or by 30 cm (paper grain), or the texture tiles per mm.
- "À plat ↔ Monté" blends the two matrices: positions lerped, rotations slerped (decompose /
  compose), eased, and lifted in the middle by a third of the height so parts don't cross.
- Both viewers share `components/three/stage.tsx` (canvas, lights, shadows, controls, framing).
  The shadow camera and the light scale with the object (a 2 m display needs more than ±1 m).
- The camera controls mount inside the canvas after the viewer's first effects: the first
  "Vue 3/4" goes through `withControls`, which waits for them, or the page opens on the default
  camera.
- Once assembled the display is exactly its height × width × depth: the framing comes from those
  three numbers, so changing a shelf or a colour doesn't move the camera.
