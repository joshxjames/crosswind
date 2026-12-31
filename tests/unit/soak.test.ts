import {
  MeshBuilder,
  NullEngine,
  PBRMaterial,
  Scene,
} from "@babylonjs/core";
import { expect, test, vi } from "vitest";
import { createWater } from "../../src/waterVisuals";

test("a material given the light under water late is built again for loaded models too", () => {
  const scene = new Scene(new NullEngine()),
    material = new PBRMaterial("atlas", scene),
    chest = MeshBuilder.CreateBox("chest", {}, scene);
  chest.material = material;
  // A loaded model's original is kept out of the scene, its copies in it.
  scene.removeMesh(chest);
  chest.createInstance("chest in the market");
  const reset = vi.spyOn(chest, "resetDrawCache"),
    water = createWater(scene, []);
  water.soak([material]);
  expect(material.pluginManager?.getPlugin("Caustics")).toBeTruthy();
  expect(reset).toHaveBeenCalled();
  // Once is enough.
  reset.mockClear();
  water.soak([material]);
  expect(reset).not.toHaveBeenCalled();
});
