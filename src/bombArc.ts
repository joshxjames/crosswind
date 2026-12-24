import {
  Color3,
  Matrix,
  MeshBuilder,
  Quaternion,
  StandardMaterial,
  Vector3,
  type Scene,
} from "@babylonjs/core";
import type { Point } from "./controller";
import type { Impact } from "./bombThrow";

// The arc a bomb held drawn back would take, shown while winding up: a
// dotted line of the predicted flight (src/bombThrow.ts predictArc),
// fading as it goes and on past the first bounce, and a ring where it
// first lands. One thin-instanced mesh for the dots and one ring: two
// draws, and nothing at all when no bomb is held.
const most = 72,
  // A dot every this many ticks of flight.
  every = 2;
export function bombArc(scene: Scene) {
  const glow = (name: string) => {
    const m = new StandardMaterial(name, scene);
    m.disableLighting = true;
    m.emissiveColor = new Color3(1, 0.82, 0.5);
    m.alpha = 0.9;
    m.backFaceCulling = false;
    return m;
  };
  const dots = MeshBuilder.CreateSphere(
    "bombArc",
    { diameter: 1, segments: 3 },
    scene,
  );
  dots.material = glow("bombArc");
  dots.isPickable = false;
  dots.hasVertexAlpha = true;
  // Spread along the whole arc, the source's bounds mean nothing.
  dots.alwaysSelectAsActiveMesh = true;
  const matrices = new Float32Array(16 * most),
    colours = new Float32Array(4 * most);
  dots.thinInstanceSetBuffer("matrix", matrices, 16, false);
  dots.thinInstanceSetBuffer("color", colours, 4, false);
  dots.thinInstanceCount = 0;
  dots.setEnabled(false);
  const ring = MeshBuilder.CreateTorus(
    "bombArcRing",
    { diameter: 0.55, thickness: 0.035, tessellation: 28 },
    scene,
  );
  ring.material = glow("bombArcRing");
  ring.isPickable = false;
  ring.rotationQuaternion = new Quaternion();
  ring.setEnabled(false);
  const m = new Matrix(),
    scale = new Vector3(),
    turn = Quaternion.Identity(),
    at = new Vector3(),
    up = new Vector3(0, 1, 0),
    normal = new Vector3();
  return (points: Point[], landing?: Impact) => {
    if (!points.length) {
      dots.setEnabled(false);
      ring.setEnabled(false);
      return;
    }
    // The dots run from the hand to a little past the first landing. They
    // shrink and fade towards the end, faster once past the landing.
    const hit = landing
        ? points.findIndex(
            (q) =>
              Math.hypot(
                q.x - landing.point.x,
                q.y - landing.point.y,
                q.z - landing.point.z,
              ) < 0.4,
          )
        : -1,
      end = points.length;
    let n = 0;
    for (let i = 1; i < end && n < most; i += every) {
      const q = points[i],
        along = i / end,
        past = hit >= 0 && i > hit;
      const size = past ? 0.03 : 0.055 - 0.02 * along,
        alpha = past
          ? 0.35 * (1 - (i - hit) / (end - hit))
          : 0.9 - 0.45 * along;
      scale.setAll(size);
      at.set(q.x, q.y, q.z);
      Matrix.ComposeToRef(scale, turn, at, m);
      m.copyToArray(matrices, n * 16);
      colours.set([1, 0.82, 0.5, Math.max(0.05, alpha)], n * 4);
      n++;
    }
    dots.setEnabled(n > 0);
    dots.thinInstanceCount = n;
    dots.thinInstanceBufferUpdated("matrix");
    dots.thinInstanceBufferUpdated("color");
    ring.setEnabled(!!landing);
    if (landing) {
      const { point: p, normal: d } = landing;
      // Lying on the face it lands on, just off it.
      ring.position.set(p.x + d.x * 0.02, p.y + d.y * 0.02, p.z + d.z * 0.02);
      normal.set(d.x, d.y, d.z);
      Quaternion.FromUnitVectorsToRef(up, normal, ring.rotationQuaternion!);
    }
  };
}
