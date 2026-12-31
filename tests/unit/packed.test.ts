import { Mesh, NullEngine, Scene, VertexBuffer } from "@babylonjs/core";
import { expect, test } from "vitest";
import { applyPacked, packColours } from "../../src/packed";

test("packed geometry reads back as it was put away", () => {
  const scene = new Scene(new NullEngine()),
    mesh = new Mesh("m", scene),
    k = Math.SQRT1_2,
    g = {
      positions: [0, 0, 0, 1, 0, 0, 0, 2, 0, 5, 5, 5],
      normals: [0, 1, 0, k, 0, -k, 0, -1, 0, 0, 0, 1],
      uvs: [0, 0, 1, 0, 0, 1, 3.5, -2],
      colours: [0.021, 0.013, 0.006, 1, 1, 1, 1, 1, 0.5, 0, 0, 1, 0, 0, 0, 1],
      indices: [0, 1, 2, 1, 2, 3],
    };
  applyPacked(mesh, g);
  const close = (kind: string, want: number[], within: number) => {
    const got = mesh.getVerticesData(kind)!;
    expect(got.length).toBe(want.length);
    want.forEach((w, i) => expect(Math.abs(got[i] - w)).toBeLessThan(within));
  };
  close(VertexBuffer.PositionKind, g.positions, 1e-6);
  close(VertexBuffer.NormalKind, g.normals, 0.005);
  close(VertexBuffer.UVKind, g.uvs, 1e-6);
  close(VertexBuffer.ColorKind, g.colours, 1e-4);
  expect([...mesh.getIndices()!]).toEqual(g.indices);
  expect(mesh.subMeshes.length).toBe(1);
  expect(mesh.getBoundingInfo().boundingBox.maximumWorld.x).toBe(5);
});
test("colours over white are not squeezed into what cannot hold them", () => {
  expect(packColours([1.15, 1, 1, 1])).toBeUndefined();
});
