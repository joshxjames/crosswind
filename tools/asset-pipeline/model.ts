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
const mirror = (v: Vec3): Vec3 => [-v[0] + 0, v[1], v[2]];
export type Surface = {
  positions: number[];
  normals: number[];
  indices: number[];
};
// Corner positions of a part in game space.
export function corners(p: Part): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [-0.5, 0.5])
    for (const y of [-0.5, 0.5])
      for (const z of [-0.5, 0.5]) {
        const v = pitched(
          [x * p.size[0], y * p.size[1], z * p.size[2]],
          p.pitch ?? 0,
        );
        out.push([p.at[0] + v[0], p.at[1] + v[1], p.at[2] + v[2]]);
      }
  return out;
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
        const at = pitched(local, p.pitch ?? 0);
        s.positions.push(
          ...mirror([p.at[0] + at[0], p.at[1] + at[1], p.at[2] + at[2]]),
        );
        s.normals.push(...mirror(pitched(n, p.pitch ?? 0)));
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
