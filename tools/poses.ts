// Development pose gallery: every clip at three moments, side by side.
// Not part of the production build.
import {
  Camera,
  Color4,
  Engine,
  FreeCamera,
  HemisphericLight,
  Scene,
  Vector3,
} from "@babylonjs/core";
import { MeshBuilder } from "@babylonjs/core";
import { createCharacter } from "../src/character";
import { outfits } from "../src/figure";
import { clips } from "../src/clips";
import { sample } from "../src/animator";
import { makeRig, restPose } from "../src/skeleton";
import {
  createModelCharacter,
  loadCharacterModel,
} from "../src/characterModel";
import { modelRig } from "../src/characterRig";

const query = new URLSearchParams(location.search);
// ?model=ranger shows an imported character model instead of the figure.
const modelName = query.get("model");
const page = Number(query.get("page") ?? 0),
  turn = Number(query.get("turn") ?? 135);
const perRow = 2,
  rows = 3,
  phases = [0, 0.4, 0.8];
const names = Object.keys(clips);
const shown = names.slice(page * perRow * rows, (page + 1) * perRow * rows);

const canvas = document.querySelector("canvas")!;
const engine = new Engine(canvas, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0.81, 0.89, 0.94, 1);
new HemisphericLight("sky", new Vector3(0.4, 1, -0.5), scene);
const camera = new FreeCamera("view", new Vector3(0, 0, -20), scene);
camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
const spacing = 1.45,
  rowHeight = 2.5,
  columns = perRow * phases.length;
const width = columns * spacing + 0.6,
  height = rows * rowHeight;
const fit = () => {
  engine.resize();
  const aspect = canvas.clientWidth / canvas.clientHeight;
  const half = Math.max(width / 2, (height / 2) * aspect);
  camera.orthoLeft = -half;
  camera.orthoRight = half;
  camera.orthoTop = half / aspect;
  camera.orthoBottom = -half / aspect;
  return half;
};
const loaded = modelName ? await loadCharacterModel(scene, modelName) : null;
const rig = loaded ? modelRig(loaded.model) : makeRig();
const grip = Number(query.get("grip") ?? 0.2);
shown.forEach((name, n) => {
  const row = Math.floor(n / perRow),
    slot = n % perRow;
  phases.forEach((phase, i) => {
    const figure = loaded
      ? createModelCharacter(scene, rig, loaded, {
          wear: (query.get("wear") ?? "hood").split(","),
        })
      : createCharacter(scene, rig, outfits.hero);
    if ("grip" in figure)
      (figure.grip as (l: number, r: number) => void)(grip, grip);
    const pose = restPose();
    sample(clips[name], phase, rig, pose);
    figure.apply(pose);
    figure.root.position.set(
      (slot * phases.length + i - (columns - 1) / 2) * spacing,
      (rows / 2 - row - 1) * rowHeight + 0.3,
      0,
    );
    figure.root.rotation.y = (turn * Math.PI) / 180;
  });
  // Ground line for the row.
  const ground = MeshBuilder.CreateBox(
    "ground",
    { width: 4.4, height: 0.02, depth: 0.02 },
    scene,
  );
  ground.position.set(
    (slot * phases.length + 1 - (columns - 1) / 2) * spacing,
    (rows / 2 - row - 1) * rowHeight + 0.29,
    0,
  );
  const label = document.createElement("span");
  label.textContent = name;
  label.style.left = 2 + slot * 50 + "%";
  label.style.top = (row / rows) * 100 + 1 + "%";
  document.body.append(label);
});
const nav = document.querySelector("nav")!;
for (const [text, to] of [
  ["prev", page - 1],
  ["next", page + 1],
] as const) {
  const link = document.createElement("a");
  link.textContent = text;
  link.href =
    `?page=${Math.max(0, to)}&turn=${turn}` +
    (modelName ? "&model=" + modelName : "");
  nav.append(link, " ");
}
fit();
addEventListener("resize", fit);
engine.runRenderLoop(() => scene.render());
