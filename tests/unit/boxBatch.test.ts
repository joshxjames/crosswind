import {
  Color3,
  Mesh,
  MeshBuilder,
  NullEngine,
  Scene,
  StandardMaterial,
  Vector4,
  VertexBuffer,
} from "@babylonjs/core";
import { expect, test } from "vitest";
import { box, type Box } from "../../src/world";
import { boxBatch } from "../../src/boxBatch";
import { faceUVs, finishOf, shade } from "../../src/materials";
import { city, installCity } from "../../src/district";

// The way blocks used to be made: a mesh each, merged.
function merged(scene: Scene, boxes: Box[]) {
  const meshes = boxes.map((b) => {
    const m = MeshBuilder.CreateBox(
      "block",
      {
        width: b.w,
        height: b.h,
        depth: b.d,
        faceUV: faceUVs(b, finishOf(b)).map(
          ([a, c, d, e]) => new Vector4(a, c, d, e),
        ),
        wrap: true,
      },
      scene,
    );
    const at = m.getVerticesData(VertexBuffer.PositionKind)!,
      colours = new Float32Array((at.length / 3) * 4);
    for (let i = 0; i < at.length / 3; i++)
      colours.set([...shade(b, b.y + at[i * 3 + 1]), 1], i * 4);
    m.setVerticesData(VertexBuffer.ColorKind, colours);
    m.position.set(b.x, b.y, b.z);
    m.rotation.x = b.angle;
    if (b.cross) m.rotation.y = Math.PI / 2;
    return m;
  });
  return Mesh.MergeMeshes(meshes, true, true)!;
}
const kinds = [
  VertexBuffer.PositionKind,
  VertexBuffer.NormalKind,
  VertexBuffer.UVKind,
  VertexBuffer.ColorKind,
];
test("boxes written straight into a batch are the boxes merged", () => {
  const scene = new Scene(new NullEngine()),
    material = new StandardMaterial("m", scene),
    blend = () => ({ material, tint: Color3.White() });
  installCity();
  const some = [...city.values()]
    .flatMap((c) => c.solid)
    .filter((b) => Math.max(b.w, b.d) < 100);
  const tilted = { ...box(3, 5, 4, 6, 0.4, 3, "#8f4b38"), angle: 0.6 },
    across = { ...tilted, cross: true };
  const cell = some.filter((b) => b.x >= 32 && b.x < 64 && b.z >= 0 && b.z < 32);
  expect(cell.length).toBeGreaterThan(5);
  for (const boxes of [[tilted], [across], cell]) {
    const got = boxBatch(scene, boxes, blend);
    expect(got.length).toBe(1);
    const want = merged(scene, boxes);
    want.bakeCurrentTransformIntoVertices();
    for (const k of kinds) {
      const a = got[0].mesh.getVerticesData(k)!,
        b = want.getVerticesData(k)!;
      expect(a.length).toBe(b.length);
      let worst = 0;
      for (let i = 0; i < a.length; i++)
        worst = Math.max(worst, Math.abs(a[i] - b[i]));
      // Normals are kept in bytes (src/packed.ts).
      expect(worst, k).toBeLessThan(k === VertexBuffer.NormalKind ? 0.005 : 1e-4);
    }
    expect([...got[0].mesh.getIndices()!]).toEqual([...want.getIndices()!]);
  }
});
test("cells, materials and the ground keep their own meshes", () => {
  const scene = new Scene(new NullEngine()),
    byColour = new Map<string, StandardMaterial>(),
    blend = (colour: string) => {
      let material = byColour.get(colour);
      if (!material)
        byColour.set(colour, (material = new StandardMaterial(colour, scene)));
      return { material, tint: Color3.White() };
    };
  const got = boxBatch(
    scene,
    [
      box(4, 1, 4, 2, 2, 2, "#8a8a80"),
      box(8, 1, 4, 2, 2, 2, "#8a8a80"),
      box(40, 1, 4, 2, 2, 2, "#8a8a80"),
      box(4, 1, 8, 2, 2, 2, "#5a3f28"),
      box(0, -1, 0, 256, 2, 256, "#8a8a80"),
      box(0, -1, 300, 256, 2, 256, "#8a8a80"),
    ],
    blend,
  );
  expect(got.length).toBe(5);
  expect(got.filter((g) => g.wide).length).toBe(2);
});
