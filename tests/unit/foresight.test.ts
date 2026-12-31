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
    asked: { name: string; copies: number }[] = [];
  const watch = <T extends AbstractMesh>(m: T) => {
    m.material ??= new StandardMaterial(m.name, scene);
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
  expect(f.step(1)).toBe(false);
  expect(asked.length).toBe(1);
  for (let i = 0; i < 10; i++) f.step(1);
  expect(f.step(1)).toBe(true);
  expect(asked.map((a) => a.name).sort()).toEqual(["b0", "b1", "b2", "b3", "b4"]);
  f.reset();
  for (let i = 0; i < 10; i++) f.step(1);
  expect(asked.length).toBe(10);
});
test("of meshes alike in all a shader depends on, one is asked", () => {
  const { scene, asked, watch } = world(),
    shared = new StandardMaterial("shared", scene),
    make = (name: string) => {
      const m = MeshBuilder.CreateBox(name, {}, scene);
      m.material = shared;
      return watch(m);
    };
  make("a");
  make("b");
  make("lit").receiveShadows = true;
  expect(new Foresight(scene).step(Infinity)).toBe(true);
  expect(asked.length).toBe(2);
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
