import {
  Color4,
  Constants,
  Mesh,
  MeshBuilder,
  Quaternion,
  RawTexture,
  Sprite,
  SpriteManager,
  Texture,
  Vector3,
  type Material,
  type Scene,
} from "@babylonjs/core";
import type { Player, Point } from "./controller";
import { anchors } from "./rides";
import { glint, hookPoint, starTexture } from "./grapple";

// The grapple drawn: the hook and its rope from the hand while it is
// whirled, thrown and reeled in, a spark where it catches, and the glint
// that now and then runs up every anchor's hook so they can be picked out
// across the town. The glints are one sprite each in a shared manager, one
// draw for them all.
type Burst = (kind: "sparks", at: Point, count: number) => void;
export function createGrappleVisuals(
  scene: Scene,
  paint: (colour: string) => Material,
  burst: Burst,
) {
  // An iron hook: a shank with an eye, and three tines curling back.
  const parts = [
    MeshBuilder.CreateBox(
      "hook",
      { width: 0.03, height: 0.22, depth: 0.03 },
      scene,
    ),
    MeshBuilder.CreateTorus(
      "hook eye",
      { diameter: 0.06, thickness: 0.015, tessellation: 10 },
      scene,
    ),
  ];
  parts[1].position.y = -0.12;
  parts[1].rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const tine = MeshBuilder.CreateBox(
      "tine",
      { width: 0.022, height: 0.11, depth: 0.022 },
      scene,
    );
    const a = (i * 2 * Math.PI) / 3;
    tine.position.set(Math.sin(a) * 0.04, 0.08, Math.cos(a) * 0.04);
    tine.rotation.set(Math.cos(a) * -0.9, 0, Math.sin(a) * 0.9);
    parts.push(tine);
  }
  const hook = Mesh.MergeMeshes(parts, true)!;
  hook.material = paint("#3d3b38");
  hook.isPickable = false;
  hook.rotationQuaternion = new Quaternion();
  hook.setEnabled(false);
  const rope = MeshBuilder.CreateBox(
    "grapple rope",
    { width: 0.022, height: 1, depth: 0.022 },
    scene,
  );
  rope.material = paint("#a88a5c");
  rope.isPickable = false;
  rope.rotationQuaternion = new Quaternion();
  rope.setEnabled(false);
  const up = Vector3.Up(),
    dir = new Vector3();
  // Stretch a unit-tall mesh from a to b.
  function span(m: Mesh, a: Point, b: Point) {
    dir.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const length = dir.length();
    if (length < 1e-4) return;
    dir.scaleInPlace(1 / length);
    Quaternion.FromUnitVectorsToRef(up, dir, m.rotationQuaternion!);
    m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    m.scaling.y = length;
  }
  // The glints: a star on a shared sheet, added light, drawn over the
  // hook's own depth but hidden behind walls.
  const size = 64;
  const manager = new SpriteManager(
    "anchor glints",
    "",
    anchors.length,
    size,
    scene,
  );
  const star = RawTexture.CreateRGBATexture(
    starTexture(size),
    size,
    size,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  star.hasAlpha = true;
  manager.texture = star;
  manager.blendMode = Constants.ALPHA_ADD;
  manager.disableDepthWrite = true;
  manager.fogEnabled = false;
  manager.isPickable = false;
  const sprites = anchors.map((a, i) => {
    const s = new Sprite("glint" + i, manager);
    s.position.set(a.x, a.y, a.z);
    s.isVisible = false;
    return s;
  });
  let clock = 0,
    phase = "";
  return {
    // `hand` is the right hand as drawn, `eye` the camera and `look` its
    // forward direction.
    update(p: Player, hand: Point, eye: Point, look: Point, seconds: number) {
      clock += seconds;
      const r = p.tr.ride,
        h = r?.kind === "grapple" ? r.hook : undefined;
      hook.setEnabled(!!h);
      rope.setEnabled(!!h);
      if (h) {
        const at = hookPoint(h, hand, p.facing);
        span(rope, hand, at);
        // The shank points along the rope, away from the hand.
        span(hook, hand, at);
        hook.scaling.y = 1;
        hook.position.set(at.x, at.y, at.z);
        if (
          (h.phase === "swing" || h.phase === "pull") &&
          (phase === "cast" || phase === "wind")
        )
          burst("sparks", h.anchor, 12);
      }
      phase = h?.phase ?? "";
      // Each anchor's glint, brighter when it is in grapple range and in
      // view. Light over 1 blooms where the frame is HDR.
      sprites.forEach((s, i) => {
        const a = anchors[i];
        const dx = a.x - eye.x,
          dy = a.y - eye.y,
          dz = a.z - eye.z,
          distance = Math.hypot(dx, dy, dz),
          flat = Math.hypot(a.x - p.x, a.z - p.z),
          seen = (dx * look.x + dy * look.y + dz * look.z) / distance;
        const near = flat > 4 && flat < 18 && p.y < a.land.y - 1 && seen > 0.85;
        const g = glint(i, clock, distance, near);
        s.isVisible = g.strength > 0.01;
        if (!s.isVisible) return;
        const hot = near ? 2.6 : 1.4;
        s.color = new Color4(hot, hot * 0.95, hot * 0.85, g.strength);
        s.width = s.height = g.size;
        s.angle = g.along * 0.8;
        s.position.set(a.x, a.y - 0.14 + 0.28 * g.along, a.z);
      });
    },
  };
}
