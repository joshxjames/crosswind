import {
  Matrix,
  Mesh,
  MeshBuilder,
  NullEngine,
  Scene,
  StandardMaterial,
  type AbstractMesh,
} from "@babylonjs/core";
import { expect, test } from "vitest";
import { Foresight } from "../../src/foresight";

function world() {
  const scene = new Scene(new NullEngine()),
    material = new StandardMaterial("m", scene),
    asked: { name: string; copies: number }[] = [];
  const watch = <T extends AbstractMesh>(m: T) => {
    m.material = material;
    const own = m.isReady.bind(m);
    m.isReady = (...a: Parameters<typeof own>) => {
      asked.push({
        name: m.name,
        copies: (m as unknown as Mesh).thinInstanceCount,
      });
      return own(...a);
    };
    return m;
  };
  return { scene, asked, watch };
}
test("everything is asked once, hidden or not, however long it takes", () => {
  const { scene, asked, watch } = world();
  let now = 0;
  // Every look at the clock takes a millisecond.
  const f = new Foresight(scene, () => now++);
  for (let i = 0; i < 5; i++) watch(MeshBuilder.CreateBox("b" + i, {}, scene));
  scene.meshes[3].setEnabled(false);
  f.step(1);
  expect(asked.length).toBe(1);
  for (let i = 0; i < 10; i++) f.step(1);
  expect(asked.map((a) => a.name).sort()).toEqual(["b0", "b1", "b2", "b3", "b4"]);
  f.reset();
  for (let i = 0; i < 10; i++) f.step(1);
  expect(asked.length).toBe(10);
});
test("copies that are all put away are asked about as copies", () => {
  const { scene, asked, watch } = world(),
    m = watch(MeshBuilder.CreateBox("trees", {}, scene));
  m.thinInstanceSetBuffer(
    "matrix",
    new Float32Array(Matrix.Identity().asArray()),
    16,
  );
  m.thinInstanceCount = 0;
  new Foresight(scene).step(5);
  expect(asked).toEqual([{ name: "trees", copies: 1 }]);
  expect(m.thinInstanceCount).toBe(0);
});
