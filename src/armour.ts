import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  type Scene,
  type TransformNode,
} from "@babylonjs/core";
import { scatter } from "./scatter";

// Rigid armour for the imported figures: helmets worn on the head bone, so
// the watch, the man-at-arms and the elite keep distinct silhouettes over
// the shared outfits. Built once per scene and cloned for every figure.
// Sizes are for the male head of the imported models; the holder is scaled
// with the figure. The head bone's origin is at the base of the skull.
export type Helm = "kettle" | "nasal" | "sallet";
const crown = { y: 0.112, z: 0.012, r: 0.122 };
function metal(scene: Scene, name: string, colour: string, roughness: number) {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.FromHexString(colour).toLinearSpace();
  m.metallic = 0.85;
  m.roughness = roughness;
  m.environmentIntensity = 1;
  // The sharp, steel-tinted edge of the world's metal (src/scatter.ts).
  scatter(m, "surface");
  return m;
}
function build(scene: Scene, kind: Helm) {
  const parts: Mesh[] = [];
  const dome = MeshBuilder.CreateSphere(
    kind + " crown",
    {
      diameter: crown.r * 2,
      segments: 20,
      slice: kind === "nasal" ? 0.56 : 0.6,
    },
    scene,
  );
  dome.position.set(0, crown.y, crown.z);
  if (kind === "nasal") dome.scaling.set(1, 1.28, 1.04);
  if (kind === "sallet") dome.scaling.set(1.02, 1, 1.1);
  parts.push(dome);
  if (kind === "kettle") {
    // A broad brim, tipped down at the sides like a chapel-de-fer.
    const brim = MeshBuilder.CreateCylinder(
      "kettle brim",
      {
        diameterTop: 0.3,
        diameterBottom: 0.42,
        height: 0.035,
        tessellation: 28,
      },
      scene,
    );
    brim.position.set(0, crown.y - 0.03, crown.z);
    parts.push(brim);
  }
  if (kind === "nasal") {
    const band = MeshBuilder.CreateCylinder(
      "nasal band",
      { diameter: crown.r * 2 + 0.012, height: 0.03, tessellation: 24 },
      scene,
    );
    band.position.set(0, crown.y - 0.012, crown.z);
    const bar = MeshBuilder.CreateBox(
      "nasal bar",
      { width: 0.022, height: 0.085, depth: 0.012 },
      scene,
    );
    bar.position.set(0, crown.y - 0.05, crown.z + crown.r + 0.004);
    parts.push(band, bar);
  }
  if (kind === "sallet") {
    // The tail sweeps out over the nape; a visor slit runs across the brow.
    const tail = MeshBuilder.CreateCylinder(
      "sallet tail",
      {
        diameterTop: crown.r * 2,
        diameterBottom: 0.3,
        height: 0.07,
        tessellation: 24,
        arc: 0.5,
      },
      scene,
    );
    tail.rotation.y = Math.PI / 2;
    tail.position.set(0, crown.y - 0.03, crown.z - 0.01);
    const visor = MeshBuilder.CreateCylinder(
      "sallet visor",
      {
        diameter: crown.r * 2 + 0.014,
        height: 0.05,
        tessellation: 24,
        arc: 0.5,
      },
      scene,
    );
    visor.rotation.y = -Math.PI / 2;
    visor.position.set(0, crown.y - 0.005, crown.z);
    parts.push(tail, visor);
  }
  const helm = Mesh.MergeMeshes(parts, true, true)!;
  helm.name = kind + " helm";
  helm.material = metal(
    scene,
    kind + " helm",
    kind === "kettle" ? "#8a8884" : "#b9bbbd",
    kind === "kettle" ? 0.5 : 0.32,
  );
  helm.setEnabled(false);
  // A crest of dyed horsehair on the elite's sallet.
  if (kind === "sallet") {
    const plume = MeshBuilder.CreateBox(
      "sallet crest",
      { width: 0.03, height: 0.06, depth: 0.2 },
      scene,
    );
    plume.position.set(0, crown.y + crown.r + 0.02, crown.z - 0.02);
    const dyed = new PBRMaterial("sallet crest", scene);
    dyed.albedoColor = Color3.FromHexString("#8c2a22").toLinearSpace();
    dyed.metallic = 0;
    dyed.roughness = 0.9;
    plume.material = dyed;
    plume.parent = helm;
  }
  return helm;
}
const made = new WeakMap<Scene, Map<Helm, Mesh>>();
// A helmet on a head socket. Returns the helmet, to dispose.
export function wearHelm(
  scene: Scene,
  kind: Helm,
  head: TransformNode,
  size: number,
) {
  let cache = made.get(scene);
  if (!cache) made.set(scene, (cache = new Map()));
  let template = cache.get(kind);
  if (!template) cache.set(kind, (template = build(scene, kind)));
  // Clones share the template's geometry and material.
  const helm = template.clone(kind + " helm", head)!;
  helm.setEnabled(true);
  helm.position.setAll(0);
  helm.scaling.setAll(size);
  return helm;
}
