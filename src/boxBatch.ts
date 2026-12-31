import {
  Color3,
  CreateBoxVertexData,
  Mesh,
  Scene,
  Vector4,
  VertexData,
  type Material,
} from "@babylonjs/core";
import type { Box } from "./world";
import { faceUVs, finishOf, shade, type Finish } from "./materials";

// Many boxes as few meshes: every box that shares a material within one 32
// metre cell goes into one, written straight into its arrays. A chunk of the
// city is some hundreds of boxes and is put up while the game runs, so they
// are never meshes of their own first.

// A box's 24 corners: its finish's texture coordinates (src/materials.ts) and
// the vertex shade of the stones and of the grime at the foot of walls, times
// the colour's own tint where boxes of several colours share a material.
export function boxCorners(b: Box, finish: Finish, tint?: Color3) {
  const v = CreateBoxVertexData({
      width: b.w,
      height: b.h,
      depth: b.d,
      faceUV: faceUVs(b, finish).map(([a, c, d, e]) => new Vector4(a, c, d, e)),
      wrap: true,
    }),
    positions = v.positions as number[],
    count = positions.length / 3,
    colours = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const c = shade(b, b.y + positions[i * 3 + 1]),
      o = i * 4;
    colours[o] = c[0] * (tint?.r ?? 1);
    colours[o + 1] = c[1] * (tint?.g ?? 1);
    colours[o + 2] = c[2] * (tint?.b ?? 1);
    colours[o + 3] = 1;
  }
  return {
    positions,
    normals: v.normals as number[],
    uvs: v.uvs as number[],
    indices: v.indices as number[],
    colours,
  };
}
// The ground and boundary walls are too large to share a cell.
export const wide = (b: Box) => Math.max(b.w, b.d) >= 100;

export function boxBatch(
  scene: Scene,
  boxes: Iterable<Box>,
  blend: (colour: string, finish: Finish) => { material: Material; tint: Color3 },
) {
  type Group = {
    material: Material;
    wide: boolean;
    parts: { b: Box; v: ReturnType<typeof boxCorners> }[];
    corners: number;
    indices: number;
  };
  const groups = new Map<string, Group>();
  let apart = 0;
  for (const b of boxes) {
    const finish = finishOf(b),
      { material, tint } = blend(b.colour, finish),
      v = boxCorners(b, finish, tint),
      key = wide(b)
        ? "wide" + apart++
        : Math.floor(b.x / 32) +
          "," +
          Math.floor(b.z / 32) +
          "," +
          material.uniqueId;
    let g = groups.get(key);
    if (!g)
      groups.set(
        key,
        (g = { material, wide: wide(b), parts: [], corners: 0, indices: 0 }),
      );
    g.parts.push({ b, v });
    g.corners += v.positions.length / 3;
    g.indices += v.indices.length;
  }
  return [...groups.values()].map((g) => {
    const positions = new Float32Array(g.corners * 3),
      normals = new Float32Array(g.corners * 3),
      uvs = new Float32Array(g.corners * 2),
      colours = new Float32Array(g.corners * 4),
      indices = new Uint32Array(g.indices);
    let at = 0,
      index = 0;
    for (const { b, v } of g.parts) {
      const cos = Math.cos(b.angle),
        sin = Math.sin(b.angle);
      // Tilted about its width, then turned a quarter where it lies across.
      const put = (
        from: number[],
        to: Float32Array,
        i: number,
        x0: number,
        y0: number,
        z0: number,
      ) => {
        const x = from[i],
          y = from[i + 1] * cos - from[i + 2] * sin,
          z = from[i + 1] * sin + from[i + 2] * cos,
          o = at * 3 + i;
        to[o] = x0 + (b.cross ? z : x);
        to[o + 1] = y0 + y;
        to[o + 2] = z0 + (b.cross ? -x : z);
      };
      for (let i = 0; i < v.positions.length; i += 3) {
        put(v.positions, positions, i, b.x, b.y, b.z);
        put(v.normals, normals, i, 0, 0, 0);
      }
      uvs.set(v.uvs, at * 2);
      colours.set(v.colours, at * 4);
      for (const i of v.indices) indices[index++] = at + i;
      at += v.positions.length / 3;
    }
    const mesh = new Mesh("blocks", scene);
    Object.assign(new VertexData(), {
      positions,
      normals,
      uvs,
      colors: colours,
      indices,
    }).applyToMesh(mesh);
    mesh.material = g.material;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    return { mesh, wide: g.wide };
  });
}
