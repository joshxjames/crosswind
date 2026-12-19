import { Builder, USHORT } from "./glb.ts";

// Procedural model sources are lists of coloured boxes in game space:
// metres, +Y up, +Z forward, +X to the right, left-handed. glTF is
// right-handed, so files store X mirrored and the loader mirrors it back.
export type Vec3 = [number, number, number];
export type Part = {
  at: Vec3;
  size: Vec3;
  colour: string;
  // Radians about the X axis, as the game's box renderer applies it.
  pitch?: number;
  // Radians about the Y axis, applied after the pitch.
  yaw?: number;
  // A box, or an upright cylinder whose size is its diameter across X, its
  // height and its diameter across Z. A taper scales the top end, making a
  // cone or a frustum.
  shape?: "box" | "cylinder";
  segments?: number;
  taper?: number;
  // Flat-shaded sides: each side face keeps its own normal, for crisp
  // edges such as a blade's bevels. Smooth by default.
  facets?: boolean;
};
export type Source = {
  id: string;
  category: "weapons" | "props" | "characters";
  description: string;
  parts: Part[];
  // Named attachment points in model space.
  sockets?: { [name: string]: Vec3 };
  // The gameplay collision box this model dresses, as width, height, depth.
  collision?: Vec3;
  traversal?: string[];
};
const faces: Vec3[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const pitched = (v: Vec3, angle: number): Vec3 => {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
};
const yawed = (v: Vec3, angle: number): Vec3 => {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
};
// A local offset turned as the part is: pitch first, then yaw.
const turn = (p: Part, v: Vec3) => yawed(pitched(v, p.pitch ?? 0), p.yaw ?? 0);
const mirror = (v: Vec3): Vec3 => [-v[0] + 0, v[1], v[2]];
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};
// Vertices and outward normals of a cylinder in its own frame, and its
// triangles, counter-clockwise about the normals.
function cylinder(p: Part) {
  const n = p.segments ?? 12,
    taper = p.taper ?? 1;
  const [rx, h, rz] = [p.size[0] / 2, p.size[1], p.size[2] / 2];
  const at: Vec3[] = [],
    normals: Vec3[] = [],
    tris: number[][] = [];
  const ring = (k: number, top: boolean): Vec3 => {
    const a = (2 * Math.PI * k) / n,
      r = top ? taper : 1;
    return [
      Math.round(Math.cos(a) * rx * r * 1e9) / 1e9,
      top ? h / 2 : -h / 2,
      Math.round(Math.sin(a) * rz * r * 1e9) / 1e9,
    ];
  };
  // Faceted sides: four corners per face, all with the face's normal.
  if (p.facets) {
    for (let k = 0; k < n; k++) {
      const b0 = ring(k, false),
        t0 = ring(k, true),
        b1 = ring((k + 1) % n, false),
        t1 = ring((k + 1) % n, true);
      const up: Vec3 = [t0[0] - b0[0], t0[1] - b0[1], t0[2] - b0[2]],
        across: Vec3 = [b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]];
      const normal = unit(cross(up, across)),
        start = at.length;
      at.push(b0, t0, b1, t1);
      normals.push(normal, normal, normal, normal);
      if (taper) tris.push([start, start + 1, start + 3]);
      tris.push([start, start + 3, start + 2]);
    }
  }
  // Sides: smooth normals that lean with the taper.
  for (let k = 0; k < n && !p.facets; k++) {
    const a = (2 * Math.PI * k) / n;
    const normal = unit([
      (Math.cos(a) * h) / Math.max(rx, 1e-6),
      1 - taper,
      (Math.sin(a) * h) / Math.max(rz, 1e-6),
    ]);
    at.push(ring(k, false), ring(k, true));
    normals.push(normal, normal);
  }
  for (let k = 0; k < n && !p.facets; k++) {
    const b0 = 2 * k,
      t0 = 2 * k + 1,
      b1 = (2 * k + 2) % (2 * n),
      t1 = (2 * k + 3) % (2 * n);
    // A cone's apex leaves one triangle per segment.
    if (taper) tris.push([b0, t0, t1]);
    tris.push([b0, t1, b1]);
  }
  // Flat caps, fanned from the first vertex of each.
  for (const top of [true, false]) {
    if (top && taper === 0) continue;
    const start = at.length;
    for (let k = 0; k < n; k++) {
      at.push(ring(k, top));
      normals.push([0, top ? 1 : -1, 0]);
    }
    for (let k = 1; k < n - 1; k++)
      tris.push(
        top
          ? [start, start + k + 1, start + k]
          : [start, start + k, start + k + 1],
      );
  }
  return { at, normals, tris };
}
const isCylinder = (p: Part) => p.shape === "cylinder";
export type Surface = {
  positions: number[];
  normals: number[];
  indices: number[];
};
// Corner positions of a part in game space.
export function corners(p: Part): Vec3[] {
  const local: Vec3[] = [];
  if (isCylinder(p)) local.push(...cylinder(p).at);
  else
    for (const x of [-0.5, 0.5])
      for (const y of [-0.5, 0.5])
        for (const z of [-0.5, 0.5])
          local.push([x * p.size[0], y * p.size[1], z * p.size[2]]);
  return local.map((l) => {
    const v = turn(p, l);
    return [p.at[0] + v[0], p.at[1] + v[1], p.at[2] + v[2]] as Vec3;
  });
}
export function bounds(parts: Part[]) {
  const min: Vec3 = [Infinity, Infinity, Infinity],
    max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const c of parts.flatMap(corners))
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], c[i]);
      max[i] = Math.max(max[i], c[i]);
    }
  return { min, max };
}
const round = (n: number) => Math.round(n * 1e4) / 1e4;
export const dimensions = (parts: Part[]): Vec3 => {
  const b = bounds(parts);
  return [0, 1, 2].map((i) => round(b.max[i] - b.min[i])) as Vec3;
};
// One surface per colour, in glTF space with counter-clockwise triangles.
export function surfaces(parts: Part[]) {
  const byColour = new Map<string, Surface>();
  for (const p of parts) {
    let s = byColour.get(p.colour);
    if (!s)
      byColour.set(p.colour, (s = { positions: [], normals: [], indices: [] }));
    if (isCylinder(p)) {
      const c = cylinder(p),
        start = s.positions.length / 3;
      c.at.forEach((l, i) => {
        const v = turn(p, l);
        s.positions.push(
          ...mirror([p.at[0] + v[0], p.at[1] + v[1], p.at[2] + v[2]]),
        );
        s.normals.push(...mirror(unit(turn(p, c.normals[i]))));
      });
      // Mirroring reverses the winding, so each triangle is reversed back.
      for (const [a, b, d] of c.tris)
        s.indices.push(start + a, start + d, start + b);
      continue;
    }
    for (const n of faces) {
      // Two edge directions with u x v = n.
      const u: Vec3 = n[0] ? [0, 1, 0] : n[1] ? [0, 0, 1] : [1, 0, 0];
      const v = cross(n, u);
      const start = s.positions.length / 3;
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const local = [0, 1, 2].map(
          (i) => ((n[i] + u[i] * a + v[i] * b) * p.size[i]) / 2,
        ) as Vec3;
        const at = turn(p, local);
        s.positions.push(
          ...mirror([p.at[0] + at[0], p.at[1] + at[1], p.at[2] + at[2]]),
        );
        s.normals.push(...mirror(turn(p, n)));
      }
      // Mirroring reverses the winding, so the order is reversed back.
      s.indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
    }
  }
  return byColour;
}
const linear = (hex: string) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return round(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  });
export const material = (hex: string) => ({
  name: hex,
  pbrMetallicRoughness: {
    baseColorFactor: [...linear(hex), 1],
    metallicFactor: 0,
    roughnessFactor: 0.9,
  },
  // The game matches models to its own palette by this value.
  extras: { colour: hex },
});
export function modelGlb(source: Source, parts = source.parts) {
  const b = new Builder();
  const primitives = [...surfaces(parts)].map(([colour, s]) => {
    b.json.materials.push(material(colour));
    return {
      attributes: {
        POSITION: b.accessor(s.positions, "VEC3", undefined, 34962),
        NORMAL: b.accessor(s.normals, "VEC3", undefined, 34962),
      },
      indices: b.accessor(s.indices, "SCALAR", USHORT, 34963),
      material: b.json.materials.length - 1,
    };
  });
  b.json.meshes.push({ name: source.id, primitives });
  const root = b.node({ name: source.id, mesh: 0 });
  for (const [name, at] of Object.entries(source.sockets ?? {}))
    b.node({ name: "socket:" + name, translation: mirror(at) }, root);
  return b.finish();
}
// A coarser stand-in for distance: parts much smaller than the largest are
// dropped. Returns nothing when that would change nothing.
export function simplify(parts: Part[]) {
  const volume = (p: Part) => p.size[0] * p.size[1] * p.size[2];
  const largest = Math.max(...parts.map(volume));
  const kept = parts.filter((p) => volume(p) >= largest * 0.04);
  return kept.length < parts.length ? kept : undefined;
}
