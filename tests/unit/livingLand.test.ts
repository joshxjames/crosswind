import {
  DirectionalLight,
  FreeCamera,
  NullEngine,
  Scene,
  Vector3,
} from "@babylonjs/core";
import { afterAll, beforeAll, expect, it } from "vitest";
import { birdCountry } from "../../src/birdCountry";
import { chores } from "../../src/chores";
import { createBirds } from "../../src/birdVisuals";
import { createCountry } from "../../src/countryVisuals";
import { installCity } from "../../src/district";
import { createMeadow } from "../../src/meadowVisuals";
import { createNature, shared } from "../../src/natureVisuals";
import { presets } from "../../src/quality";

// All of the land put up in a scene without a screen: that it is made, that
// it follows the eye, and what it asks of the renderer.
let engine: NullEngine, scene: Scene, camera: FreeCamera;
beforeAll(() => {
  installCity();
  engine = new NullEngine();
  scene = new Scene(engine);
  camera = new FreeCamera("eye", new Vector3(60, 8, 334), scene);
  new DirectionalLight("sun", new Vector3(0.3, -1, 0.4), scene);
});
afterAll(() => engine.dispose());

it("puts up the land, plants it round the eye and moves it on", () => {
  const nature = createNature(scene),
    country = createCountry(scene),
    meadow = createMeadow(scene),
    birds = createBirds(scene, () => birdCountry(country.perches));
  for (const p of [nature, country, meadow, birds]) p.quality(presets.medium);
  const at = (x: number, z: number) => {
    camera.position.set(x, 8, z);
    shared.eye.set(x, 8, z, 0);
    country.begin(x, z);
    meadow.begin(x, z);
  };
  at(60, 334);
  // The trees are grown behind the menu, and stand as soon as they are.
  const woods = () =>
    scene.meshes.filter((m) => /^nature\.(oak|pine|far)/.test(m.name) && m.isEnabled());
  expect(woods()).toHaveLength(0);
  chores.finish();
  expect(woods().length).toBeGreaterThan(4);
  scene.render();
  const grass = () =>
    scene.meshes.filter((m) => m.name === "meadow.grass" && m.isEnabled());
  expect(grass().length).toBeGreaterThan(20);
  const made = scene.meshes.length;
  // Walking on reuses the tiles left behind.
  for (let i = 0; i < 400; i++) {
    camera.position.z += 0.2;
    birds.update(
      1 / 60,
      { x: 60, y: 8, z: camera.position.z },
      [],
      { night: 0, rain: 0, dusk: 0 },
    );
    scene.render();
  }
  expect(scene.meshes.length).toBeLessThan(made + 45);
  expect(birds.flocks.length).toBe(4);
  // In view at once, and at most: blades by their corners.
  let corners = 0;
  for (const m of grass())
    corners += m.getTotalVertices() * (m as { thinInstanceCount?: number }).thinInstanceCount!;
  expect(corners).toBeLessThan(2_200_000);
  // None on Low, and none left over.
  meadow.quality(presets.low);
  expect(grass()).toHaveLength(0);
  expect(shared.meadow).toBe(0);
  console.log("corners round the eye", corners, "tiles", made);
});
it("writes out every plugin's code for the material it is on", () => {
  const wrong: string[] = [];
  for (const m of scene.materials)
    for (const name of ["Plant", "Bird"]) {
      const plugin = m.pluginManager?.getPlugin(name);
      if (!plugin) continue;
      for (const type of ["vertex", "fragment"]) {
        const code = JSON.stringify(plugin.getCustomCode(type as never) ?? {});
        if (/NaN|undefined|\[object/.test(code)) wrong.push(m.name + " " + type);
      }
    }
  expect(wrong).toEqual([]);
});
