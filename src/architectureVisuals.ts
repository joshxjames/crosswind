import {
  CreateBoxVertexData,
  Mesh,
  VertexData,
  type Material,
  type Scene,
} from "@babylonjs/core";
import { OAK, STONE } from "./architecture";
import { tile } from "./materials";
import type { Box } from "./world";

// Architectural dressing is many small blocks. Rather than a mesh per
// block, each set is written straight into one vertex buffer per colour
// and 64 metre cell: a handful of draw calls for a whole district. The
// geometry of a set is kept, so a chunk streamed back in costs only the
// upload.
export function architectureVisuals(
  scene: Scene,
  paint: (colour: string) => Material,
  cast: (m: Mesh) => void = () => {},
) {
  const unit = CreateBoxVertexData({ size: 1 }),
    P = unit.positions!,
    N = unit.normals!,
    U = unit.uvs!,
    I = unit.indices!;
  const verts = P.length / 3;
  type Group = { colour: string; data: VertexData };
  const made = new WeakMap<Box[], Group[]>();
  function geometry(boxes: Box[]) {
    const groups = new Map<string, { colour: string; list: Box[] }>();
    for (const b of boxes) {
      const key =
        b.colour + "," + Math.floor(b.x / 64) + "," + Math.floor(b.z / 64);
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { colour: b.colour, list: [] }));
      g.list.push(b);
    }
    const out: Group[] = [];
    for (const { colour, list } of groups.values()) {
      const n = list.length,
        positions = new Float32Array(n * verts * 3),
        normals = new Float32Array(n * verts * 3),
        uvs = new Float32Array(n * verts * 2),
        indices = new Uint32Array(n * I.length);
      for (let k = 0; k < n; k++) {
        const b = list[k],
          c = Math.cos(b.angle),
          s = Math.sin(b.angle);
        for (let v = 0; v < verts; v++) {
          const o = k * verts + v;
          // Scale, pitch about x, then turn a quarter about y if crossed.
          let x = P[v * 3] * b.w,
            y = P[v * 3 + 1] * b.h,
            z = P[v * 3 + 2] * b.d,
            nx = N[v * 3],
            ny = N[v * 3 + 1],
            nz = N[v * 3 + 2];
          [y, z] = [y * c - z * s, y * s + z * c];
          [ny, nz] = [ny * c - nz * s, ny * s + nz * c];
          if (b.cross) {
            [x, z] = [z, -x];
            [nx, nz] = [nz, -nx];
          }
          positions[o * 3] = b.x + x;
          positions[o * 3 + 1] = b.y + y;
          positions[o * 3 + 2] = b.z + z;
          normals[o * 3] = nx;
          normals[o * 3 + 1] = ny;
          normals[o * 3 + 2] = nz;
          // Texture repeats follow real size, as on every other block.
          const ax = Math.abs(N[v * 3]),
            ay = Math.abs(N[v * 3 + 1]),
            su = ax > 0.5 ? b.d : b.w,
            sv = ay > 0.5 ? b.d : b.h;
          uvs[o * 2] = (U[v * 2] * su) / tile.detail;
          uvs[o * 2 + 1] = (U[v * 2 + 1] * sv) / tile.detail;
        }
        for (let i = 0; i < I.length; i++)
          indices[k * I.length + i] = I[i] + k * verts;
      }
      const data = new VertexData();
      data.positions = positions;
      data.normals = normals;
      data.uvs = uvs;
      data.indices = indices;
      out.push({ colour, data });
    }
    return out;
  }
  // Draws a set of pieces; returns the function that removes them.
  return (boxes: Box[]) => {
    let groups = made.get(boxes);
    if (!groups) made.set(boxes, (groups = geometry(boxes)));
    const meshes = groups.map(({ colour, data }) => {
      const m = new Mesh("architecture", scene);
      data.applyToMesh(m, false);
      m.material = paint(colour);
      m.receiveShadows = true;
      m.isPickable = false;
      m.freezeWorldMatrix();
      // Only the beams and stonework stand out far enough to throw a
      // shadow worth its draw call; glass, iron and planks lie flat.
      if (colour === OAK || colour === STONE) cast(m);
      return m;
    });
    return () => {
      for (const m of meshes) m.dispose();
    };
  };
}
