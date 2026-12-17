// Development asset viewer: every pipeline model, loaded through the same
// glTF loader the game uses. Not part of the production build.
import {
  Camera,
  Color4,
  Engine,
  FreeCamera,
  HemisphericLight,
  LoadAssetContainerAsync,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Color3,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF/2.0";
import manifest from "../assets/manifest.json";

const urls = import.meta.glob<string>("../assets/models/**/*.glb", {
  query: "?url",
  import: "default",
  eager: true,
});
const query = new URLSearchParams(location.search);
const turn = Number(query.get("turn") ?? 35),
  clip = query.get("clip") ?? "run",
  coarse = query.get("lod") === "1";
const canvas = document.querySelector("canvas")!;
const engine = new Engine(canvas, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0.81, 0.89, 0.94, 1);
new HemisphericLight("sky", new Vector3(0.4, 1, -0.5), scene);
const camera = new FreeCamera("view", new Vector3(0, 0, -20), scene);
camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
const columns = 5,
  cell = 2.2;
const rows = Math.ceil(manifest.assets.length / columns);
const fit = () => {
  engine.resize();
  const aspect = canvas.clientWidth / canvas.clientHeight;
  const half = Math.max((columns * cell) / 2, ((rows * cell) / 2) * aspect);
  camera.orthoLeft = -half;
  camera.orthoRight = half;
  camera.orthoTop = half / aspect;
  camera.orthoBottom = -half / aspect;
  return { half, aspect };
};
const { half, aspect } = fit();
const loaded: string[] = [];
await Promise.all(
  manifest.assets.map(async (asset, n) => {
    const path = coarse && asset.lods[0] ? asset.lods[0].model : asset.model;
    const container = await LoadAssetContainerAsync(
      urls["../assets/" + path],
      scene,
      { pluginExtension: ".glb" },
    );
    // As in the game: models carry palette colours and are given plain
    // materials, so nothing depends on image-based lighting.
    for (const m of container.meshes) {
      if (!m.material) continue;
      const name = m.material.name;
      const plain = new StandardMaterial(name, scene);
      plain.specularColor = Color3.Black();
      if (name.startsWith("#")) plain.diffuseColor = Color3.FromHexString(name);
      m.material = plain;
    }
    container.addAllToScene();
    const holder = new TransformNode(asset.id, scene);
    const x = ((n % columns) - (columns - 1) / 2) * cell,
      y = (rows / 2 - Math.floor(n / columns) - 1) * cell + 0.35;
    // Stand tall models on the floor line and centre small ones above it.
    const tall = asset.dimensions[1] > 1;
    holder.position.set(x, y + (tall ? 0 : 0.7), 0);
    holder.rotation.y = (turn * Math.PI) / 180;
    container.rootNodes[0].parent = holder;
    const floor = MeshBuilder.CreateBox(
      "floor",
      { width: cell * 0.8, height: 0.015, depth: 0.015 },
      scene,
    );
    floor.position.set(x, y, 0);
    for (const group of container.animationGroups) group.stop();
    container.animationGroups.find((g) => g.name === clip)?.start(true);
    const label = document.createElement("span");
    label.textContent =
      asset.id +
      "  " +
      (coarse && asset.lods[0] ? asset.lods[0].triangles : asset.triangles) +
      " tris" +
      (container.animationGroups.length
        ? "  " + container.animationGroups.length + " clips"
        : "");
    label.style.left = 50 + (x / half) * 50 + "%";
    label.style.top = 50 - ((y - 0.3) / (half / aspect)) * 50 + "%";
    document.body.append(label);
    loaded.push(asset.id);
  }),
);
// Read by checks that drive this page.
document.title = "Crosswind asset viewer: " + loaded.length + " loaded";
// Exposed for inspection from the browser console.
Object.assign(window, { scene });
addEventListener("resize", fit);
engine.runRenderLoop(() => scene.render());
