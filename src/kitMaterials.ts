import {
  Color3,
  PBRMaterial,
  Texture,
  type Material,
  type Scene,
} from "@babylonjs/core";
import { scatter } from "./scatter";
import { weather } from "./weathering";

// Materials for the imported props (tools/asset-pipeline/kits.ts). A model
// material named "<colour>@atlas" or "<colour>@cloth" takes the shared trim
// sheet atlas, "<colour>@vine" the ivy leaves. Vite resolves the files, so
// they follow the base path and are embedded in the single-file edition.
const urls = import.meta.glob<string>(
  "../assets/models/props/textures/*.{jpg,png}",
  { query: "?url", import: "default", eager: true },
);
const url = (name: string) => {
  const found = urls["../assets/models/props/textures/" + name];
  if (!found) throw Error("Texture is not bundled: " + name);
  return found;
};
export type KitLook = "atlas" | "cloth" | "vine";
// The texture a material name asks for, if any.
export const kitLook = (name: string) =>
  (name.includes("@") ? name.split("@")[1] : undefined) as KitLook | undefined;
const made = new WeakMap<Scene, Map<string, PBRMaterial>>();
// One material per look and scene. The props' textures repeat along U,
// as the trim sheets do, and are read as glTF lays them out (V down).
export function kitMaterial(scene: Scene, look: KitLook): PBRMaterial {
  let list = made.get(scene);
  if (!list) made.set(scene, (list = new Map()));
  // Cloth is the atlas too, kept apart so that the town's dressing can
  // dye it; both share the textures.
  const key = look;
  let m = list.get(key);
  if (m) return m;
  if (key === "cloth") {
    m = kitMaterial(scene, "atlas").clone("kit cloth")!;
    weather(m, { macro: 0.6 });
    scatter(m, "surface");
    list.set(key, m);
    return m;
  }
  const texture = (name: string, colour: boolean) => {
    const t = new Texture(url(name), scene, false, false);
    t.gammaSpace = colour;
    t.anisotropicFilteringLevel = 8;
    t.wrapU = Texture.WRAP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    return t;
  };
  m = new PBRMaterial("kit " + key, scene);
  m.albedoColor = Color3.White();
  m.metallic = 0;
  m.roughness = 0.78;
  // As the game's own materials: the sky is most of the light in shade.
  m.environmentIntensity = 0.85;
  if (key === "vine") {
    m.albedoTexture = texture("vine.png", true);
    m.albedoTexture.hasAlpha = true;
    m.useAlphaFromAlbedoTexture = true;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
    m.alphaCutOff = 0.45;
    m.backFaceCulling = false;
    m.twoSidedLighting = true;
    m.roughness = 0.9;
    // The leaves are drawn in grey; the kit colours them in its material.
    m.albedoColor = new Color3(0.2, 0.42, 0.08);
  } else {
    m.albedoTexture = texture("atlas.jpg", true);
    m.bumpTexture = texture("atlas_normal.jpg", false);
    // The sheets' occlusion, roughness and metalness: iron reads as iron.
    m.metallicTexture = texture("atlas_orm.jpg", false);
    m.useAmbientOcclusionFromMetallicTextureRed = true;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = true;
    m.metallic = 1;
    m.roughness = 1;
    // glTF normal maps, in Babylon's left-handed space.
    m.invertNormalMapX = true;
  }
  // Contact occlusion where props stand, and some variation between them.
  weather(m, { macro: 0.6 });
  // The stone, timber and iron of the sheets take the world's fresnel edge.
  if (key !== "vine") scatter(m, "surface");
  list.set(key, m);
  return m;
}
// The material for a model's material name: the kit's for imported
// props, the game's palette colour otherwise.
export const lookFor = (
  scene: Scene,
  name: string,
  paint: (colour: string) => Material,
) => {
  const look = kitLook(name);
  return look ? kitMaterial(scene, look) : paint(name);
};
