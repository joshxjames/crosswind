import {
  Color3,
  CreateBoxVertexData,
  Mesh,
  Scene,
  Vector4,
  type Material,
} from "@babylonjs/core";
import type { Box } from "./world";
import { finish } from "./chores";
import { applyPacked } from "./packed";
import { faceUVs, finishOf, shade, type Finish } from "./materials";

// Many boxes as few meshes: every box that shares a material within one 32
// metre cell goes into one, written straight into its arrays. A chunk of the
// city is some hundreds of boxes and is put up while the game runs, so they
// are never meshes of their own first, and can be written a few at a time.

// A box a metre each way as the engine makes one, and which side and which of
// its bounds each corner takes its texture coordinates from.
const unit = CreateBoxVertexData({
    size: 1,
    faceUV: Array.from(
      { length: 6 },
      (_, f) => new Vector4(f * 4, f * 4 + 1, f * 4 + 2, f * 4 + 3),
    ),
    wrap: true,
  }),
  P = unit.positions as number[],
  N = unit.normals as number[],
  I = unit.indices as number[],
  from = (unit.uvs as number[]).map((v) => Math.round(v)),
  corners = P.length / 3;
// The ground and boundary walls are too large to share a cell.
export const wide = (b: Box) => Math.max(b.w, b.d) >= 100;

type Blend = (
  colour: string,
  finish: Finish,
) => { material: Material; tint: Color3 };
export type Batched = { mesh: Mesh; wide: boolean };
// The same in steps of a few boxes, the meshes shown together at the end.
export function* boxBatches(
  scene: Scene,
  boxes: Iterable<Box>,
  blend: Blend,
): Generator<void, Batched[]> {
  type Group = {
    material: Material;
    wide: boolean;
    parts: { b: Box; finish: Finish; tint: Color3 }[];
  };
  const groups = new Map<string, Group>();
  let apart = 0;
  for (const b of boxes) {
    const finish = finishOf(b),
      { material, tint } = blend(b.colour, finish),
      key = wide(b)
        ? "wide" + apart++
        : Math.floor(b.x / 32) +
          "," +
          Math.floor(b.z / 32) +
          "," +
          material.uniqueId;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { material, wide: wide(b), parts: [] }));
    g.parts.push({ b, finish, tint });
  }
  yield;
  const out: Batched[] = [];
  let written = 0;
  for (const g of groups.values()) {
    const n = g.parts.length * corners,
      positions = new Float32Array(n * 3),
      normals = new Float32Array(n * 3),
      uvs = new Float32Array(n * 2),
      colours = new Float32Array(n * 4),
      indices = new Uint32Array(g.parts.length * I.length);
    for (const [k, { b, finish, tint }] of g.parts.entries()) {
      const at = k * corners,
        cos = Math.cos(b.angle),
        sin = Math.sin(b.angle),
        faces = faceUVs(b, finish);
      for (let i = 0; i < corners; i++) {
        const x = P[i * 3] * b.w,
          up = P[i * 3 + 1] * b.h,
          out = P[i * 3 + 2] * b.d,
          // Tilted about its width, then turned a quarter where it lies
          // across.
          y = up * cos - out * sin,
          z = up * sin + out * cos,
          nx = N[i * 3],
          ny = N[i * 3 + 1] * cos - N[i * 3 + 2] * sin,
          nz = N[i * 3 + 1] * sin + N[i * 3 + 2] * cos,
          o = at + i;
        positions[o * 3] = b.x + (b.cross ? z : x);
        positions[o * 3 + 1] = b.y + y;
        positions[o * 3 + 2] = b.z + (b.cross ? -x : z);
        normals[o * 3] = b.cross ? nz : nx;
        normals[o * 3 + 1] = ny;
        normals[o * 3 + 2] = b.cross ? -nx : nz;
        // Its finish's texture coordinates (src/materials.ts).
        const u = from[i * 2],
          v = from[i * 2 + 1];
        uvs[o * 2] = faces[u >> 2][u & 3];
        uvs[o * 2 + 1] = faces[v >> 2][v & 3];
        // The vertex shade of the stones and of the grime at the foot of
        // walls, times the colour's own tint where boxes of several colours
        // share a material.
        const c = shade(b, b.y + up);
        colours[o * 4] = c[0] * tint.r;
        colours[o * 4 + 1] = c[1] * tint.g;
        colours[o * 4 + 2] = c[2] * tint.b;
        colours[o * 4 + 3] = 1;
      }
      for (let i = 0; i < I.length; i++)
        indices[k * I.length + i] = at + I[i];
      if (++written % 24 === 0) yield;
    }
    const mesh = new Mesh("blocks", scene);
    applyPacked(mesh, { positions, normals, uvs, colours, indices });
    mesh.material = g.material;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    mesh.setEnabled(false);
    out.push({ mesh, wide: g.wide });
    yield;
  }
  for (const { mesh } of out) mesh.setEnabled(true);
  return out;
}
export const boxBatch = (scene: Scene, boxes: Iterable<Box>, blend: Blend) =>
  finish(boxBatches(scene, boxes, blend));
