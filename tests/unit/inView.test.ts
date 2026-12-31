import {
  FreeCamera,
  Matrix,
  MeshBuilder,
  NullEngine,
  Scene,
  Vector3,
} from "@babylonjs/core";
import { expect, test } from "vitest";
import { InView } from "../../src/inView";
import { sight } from "../../src/sight";

test("only the copies in view are drawn, whichever way the camera turns", () => {
  const scene = new Scene(new NullEngine()),
    camera = new FreeCamera("c", new Vector3(0, 2, 0), scene);
  camera.maxZ = 1600;
  camera.fov = 1.12;
  const tree = MeshBuilder.CreateBox("tree", { size: 1 }, scene),
    // A ring of forty round the camera, each its own shade.
    n = 40,
    matrices = new Float32Array(n * 16),
    colours = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    Matrix.Translation(Math.sin(a) * 60, 0, Math.cos(a) * 60).copyToArray(
      matrices,
      i * 16,
    );
    colours.set([i / n, 1, 1, 1], i * 4);
  }
  const forest = new InView();
  forest.set(tree, matrices, colours, 8, 3);
  let least = n;
  for (let turn = 0; turn < 12; turn++) {
    camera.rotation.y = (turn / 12) * Math.PI * 2;
    sight.update(camera);
    forest.update();
    const shown = tree.thinInstanceCount;
    least = Math.min(least, shown);
    // Every one that can be seen is there, in its own place and colour.
    const at = new Map<number, number>();
    const shades = (
      tree as unknown as {
        _userThinInstanceBuffersStorage: {
          data: { instanceColor: Float32Array };
        };
      }
    )._userThinInstanceBuffersStorage.data.instanceColor;
    const m = (
      tree as unknown as {
        _thinInstanceDataStorage: { matrixData: Float32Array };
      }
    )._thinInstanceDataStorage.matrixData;
    for (let k = 0; k < shown; k++) {
      const i = Math.round(shades[k * 4] * n);
      at.set(i, k);
      expect(m[k * 16 + 12]).toBeCloseTo(matrices[i * 16 + 12], 3);
      expect(m[k * 16 + 14]).toBeCloseTo(matrices[i * 16 + 14], 3);
    }
    for (let i = 0; i < n; i++)
      if (sight.sees(matrices[i * 16 + 12], 4, matrices[i * 16 + 14], 3))
        expect(at.has(i)).toBe(true);
  }
  expect(least).toBeLessThan(n / 2);
  forest.set(tree, new Float32Array(0), new Float32Array(0), 8, 3);
  expect(tree.isEnabled()).toBe(false);
});
