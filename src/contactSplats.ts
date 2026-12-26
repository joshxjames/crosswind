import {
  Color3,
  Constants,
  ImageProcessingConfiguration,
  Mesh,
  StandardMaterial,
  VertexData,
  type Scene,
} from "@babylonjs/core";
import type { Box } from "./world";

// Contact occlusion for the boxes the baked field leaves out
// (src/weathering.ts): pieces the player builds and props that move or
// break (crates, barrels). Each gets a soft dark rim on the floor it
// stands on, the size of its footprint plus a margin that grows with its
// height, and fading as it stands clear of that floor. All of them are one
// mesh of vertex-coloured quads multiplied onto the ground, rebuilt only
// when a box is placed, moved or taken away, and only the changed box
// looks for its floor again.

// A box's footprint on the ground, axis aligned: centre, half extents,
// its lowest point and how tall it stands.
export type Footprint = {
  x: number;
  z: number;
  hw: number;
  hd: number;
  foot: number;
  h: number;
};
export function footprint(b: Box): Footprint {
  // A tilted box (a ramp) runs along its depth.
  const c = Math.cos(b.angle || 0),
    s = Math.abs(Math.sin(b.angle || 0));
  const run = b.d * c + b.h * s,
    tall = b.d * s + b.h * c;
  const w = b.cross ? run : b.w,
    d = b.cross ? b.w : run;
  return {
    x: b.x,
    z: b.z,
    hw: w / 2,
    hd: d / 2,
    foot: b.y - tall / 2,
    h: tall,
  };
}
// What the box stands on: the highest level top under its centre that is
// no higher than its feet (a hand's breadth of slack), itself left out.
export function supportOf(
  f: Footprint,
  solids: readonly Box[],
  self?: Box,
): Box | undefined {
  let best: Box | undefined,
    top = -Infinity;
  for (const s of solids) {
    if (s === self || s.angle) continue;
    const w = s.cross ? s.d : s.w,
      d = s.cross ? s.w : s.d;
    if (Math.abs(f.x - s.x) > w / 2 || Math.abs(f.z - s.z) > d / 2) continue;
    const t = s.y + s.h / 2;
    if (t <= f.foot + 0.1 && t > top) {
      top = t;
      best = s;
    }
  }
  return best;
}
export const splat = {
  // Margin beyond the footprint: a short box's crease is narrow, a tall
  // one's wider, and it spreads as the box stands clear of the floor.
  margin: (h: number, gap: number) =>
    Math.min(0.9, Math.max(0.3, 0.3 + 0.3 * h)) + 0.4 * gap,
  // Darkness at the footprint's edge, rising with the box's height as a
  // wall's loss of sky does (sin² of the angle up to its top), times the
  // fade. Multiplied in linear light, so it is gentler than it reads.
  strength: (h: number) => (0.5 * h * h) / (h * h + 0.16),
  // Gone once the box stands this far clear of its floor.
  clear: 0.9,
  // The grid's rings, as fractions of the margin out from the footprint:
  // close together where the falloff is steep.
  rings: [0, 0.12, 0.4, 1],
};
export type Splat = {
  // The floor's height, the footprint and the margin.
  y: number;
  x: number;
  z: number;
  hw: number;
  hd: number;
  margin: number;
  strength: number;
  // The floor's top, which the splat is cut to so it never hangs in air.
  clip: [number, number, number, number];
};
// The splat for a box standing on `support`, or none when it stands too
// far clear of it or the floor is too weak a mark to draw.
export function splatFor(f: Footprint, support: Box): Splat | undefined {
  const top = support.y + support.h / 2,
    gap = Math.max(0, f.foot - top),
    fade = 1 - gap / splat.clear,
    strength = splat.strength(f.h) * fade;
  if (fade <= 0 || strength < 0.02) return;
  const w = support.cross ? support.d : support.w,
    d = support.cross ? support.w : support.d;
  return {
    y: top,
    x: f.x,
    z: f.z,
    hw: f.hw,
    hd: f.hd,
    margin: splat.margin(f.h, gap),
    strength,
    clip: [
      support.x - w / 2,
      support.x + w / 2,
      support.z - d / 2,
      support.z + d / 2,
    ],
  };
}
// How much of the darkness reaches t of the way out across the margin:
// steep near the box, as the sky a box hides falls away with distance,
// and gone at the rim.
export const falloff = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return ((1 - u) * (1 - u)) / (1 + 6 * u);
};
// The splat's shade at a point: 1 leaves the floor as it is, lower
// darkens it. Separable, so the vertex grid interpolates it closely.
export function shadeAt(s: Splat, x: number, z: number) {
  const ax = falloff((Math.abs(x - s.x) - s.hw) / s.margin),
    az = falloff((Math.abs(z - s.z) - s.hd) / s.margin);
  return 1 - s.strength * ax * az;
}
// One splat as a grid of vertices: the footprint's edge and the rings out
// to the margin's rim on each side, cut to the floor's top.
// Positions and colours are appended; the indices skip the footprint's
// middle, which the box hides.
export function splatGrid(
  s: Splat,
  lift: number,
  positions: number[],
  colors: number[],
  indices: number[],
) {
  const out = splat.rings.map((r) => r * s.margin),
    n = out.length * 2,
    middle = out.length - 1;
  const along = (c: number, h: number, lo: number, hi: number) =>
    [...out.map((o) => c - h - o).reverse(), ...out.map((o) => c + h + o)].map(
      (v) => Math.min(hi, Math.max(lo, v)),
    );
  const xs = along(s.x, s.hw, s.clip[0], s.clip[1]),
    zs = along(s.z, s.hd, s.clip[2], s.clip[3]);
  if (xs[n - 1] - xs[0] < 1e-3 || zs[n - 1] - zs[0] < 1e-3) return;
  const first = positions.length / 3;
  for (const z of zs)
    for (const x of xs) {
      positions.push(x, s.y + lift, z);
      const v = shadeAt(s, x, z);
      colors.push(v, v, v, 1);
    }
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      if (i === middle && j === middle) continue;
      const a = first + j * n + i;
      indices.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
}
// A cheap fingerprint of where a box is and how big.
const sig = (b: Box) =>
  `${b.x.toFixed(3)},${b.y.toFixed(3)},${b.z.toFixed(3)},${b.w},${b.h},${b.d},${b.angle},${b.cross ? 1 : 0}`;

export function createContactSplats(scene: Scene) {
  const mat = new StandardMaterial("contact splat", scene);
  // Unlit, multiplied onto what is beneath, as the blob shadows are.
  mat.disableLighting = true;
  mat.diffuseColor = Color3.Black();
  mat.emissiveColor = Color3.White();
  mat.specularColor = Color3.Black();
  mat.fogEnabled = false;
  mat.backFaceCulling = false;
  mat.alpha = 0.999;
  mat.alphaMode = Constants.ALPHA_MULTIPLY;
  mat.disableDepthWrite = true;
  mat.zOffset = -2;
  mat.zOffsetUnits = -4;
  // A multiply must leave white as white: no exposure, tone mapping or
  // grading of its own (the scene's would turn white to about 0.8 and
  // darken the whole quad).
  mat.imageProcessingConfiguration = new ImageProcessingConfiguration();
  mat.imageProcessingConfiguration.isEnabled = false;
  const mesh = new Mesh("contact splats", scene);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.setEnabled(false);
  const known = new Map<Box, { sig: string; splat?: Splat }>();
  let on = false,
    scale = 1,
    dirty = true;
  function rebuild() {
    dirty = false;
    const positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    for (const { splat: s } of known.values())
      if (s)
        splatGrid(
          { ...s, strength: s.strength * scale },
          0.06,
          positions,
          colors,
          indices,
        );
    if (!indices.length) {
      mesh.setEnabled(false);
      return;
    }
    const vd = new VertexData();
    vd.positions = positions;
    vd.colors = colors;
    vd.indices = indices;
    vd.applyToMesh(mesh, true);
    mesh.refreshBoundingInfo();
    mesh.setEnabled(on);
  }
  return {
    // On with the weathering; lighter where SSAO darkens the same creases.
    quality(level: number, ssao: boolean) {
      const next = ssao ? 0.6 : 1;
      on = level > 0;
      if (next !== scale) {
        scale = next;
        dirty = true;
      }
      mesh.setEnabled(on && mesh.getTotalIndices() > 0);
    },
    // The boxes to mark this frame, and the solids they may stand on.
    // Cheap when nothing moved: one fingerprint per box.
    update(boxes: readonly Box[], solids: readonly Box[]) {
      if (!on) return;
      const seen = new Set<Box>();
      for (const b of boxes) {
        seen.add(b);
        const id = sig(b),
          had = known.get(b);
        if (had?.sig === id) continue;
        const f = footprint(b),
          under = supportOf(f, solids, b);
        known.set(b, { sig: id, splat: under && splatFor(f, under) });
        dirty = true;
      }
      for (const b of known.keys())
        if (!seen.has(b)) {
          known.delete(b);
          dirty = true;
        }
      if (dirty) rebuild();
    },
  };
}
