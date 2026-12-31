import { FreeCamera, NullEngine, Scene, Vector3 } from "@babylonjs/core";
import { expect, test } from "vitest";
import { Sight } from "../../src/sight";

function looking(yaw: number) {
  const scene = new Scene(new NullEngine()),
    camera = new FreeCamera("c", new Vector3(0, 2, 0), scene);
  camera.minZ = 0.08;
  camera.maxZ = 1600;
  camera.fov = 1.12;
  camera.rotation.set(0, yaw, 0);
  return camera;
}
test("sight takes in what is ahead and leaves out what is behind", () => {
  const s = new Sight();
  // Nothing is left out before the camera is known.
  expect(s.sees(0, 1, -50, 1)).toBe(true);
  s.update(looking(0));
  expect(s.sees(0, 1, 20, 1)).toBe(true);
  expect(s.sees(0, 1, -20, 1)).toBe(false);
  expect(s.sees(60, 1, 5, 1)).toBe(false);
  // The very frame the camera turns round.
  s.update(looking(Math.PI));
  expect(s.sees(0, 1, 20, 1)).toBe(false);
  expect(s.sees(0, 1, -20, 1)).toBe(true);
});
test("everything is seen while shaders build", () => {
  const s = new Sight();
  s.update(looking(0));
  s.all = true;
  expect(s.sees(0, 1, -20, 1)).toBe(true);
  s.all = false;
  expect(s.sees(0, 1, -20, 1)).toBe(false);
});
test("someone behind the camera is seen while their shadow falls ahead", () => {
  const s = new Sight(),
    low = new Vector3(0, -0.2, 1);
  s.update(looking(0), low);
  expect(s.sees(0, 1, -5, 1.2, 1)).toBe(true);
  // Not with the sun ahead, nor where there are no shadows.
  s.update(looking(0), new Vector3(0, -0.2, -1));
  expect(s.sees(0, 1, -5, 1.2, 1)).toBe(false);
  s.update(looking(0));
  expect(s.sees(0, 1, -5, 1.2, 1)).toBe(false);
});
test("someone's image in the water keeps them in the scene", () => {
  const s = new Sight(),
    camera = looking(0);
  // Looking down at the water before them, someone on the far quay is over
  // the top of the view and their reflection in it.
  camera.rotation.x = 0.75;
  s.update(camera);
  expect(s.sees(0, 1, 18, 0.5)).toBe(false);
  expect(s.shows({ x: 0, y: 0, z: 18 }, 2, 0.5)).toBe(true);
  expect(s.shows({ x: 0, y: 0, z: -12 }, 2, 0.5)).toBe(false);
});
