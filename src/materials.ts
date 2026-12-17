import {
  Color3,
  PBRMaterial,
  RawTexture,
  StandardMaterial,
  Texture,
  type Scene,
} from "@babylonjs/core";
import { facade, normalMap, surfaceMap, type Pixels } from "./textures";

// Shared materials, one per palette colour and finish. Detail comes from
// generated textures: a normal map, a packed occlusion and roughness map,
// and a window pattern for building faces.
export type Finish = "detail" | "smooth" | "facade";
// Metres of surface covered by one repeat of each texture.
export const tile = { detail: 3, facadeWidth: 8, facadeHeight: 9 };
export function createMaterials(scene: Scene) {
  const texture = (p: Pixels, colour = false) => {
    const t = RawTexture.CreateRGBATexture(
      p.data,
      p.size,
      p.size,
      scene,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
    // Only colour images are gamma encoded.
    t.gammaSpace = colour;
    t.anisotropicFilteringLevel = 4;
    return t;
  };
  const bump = texture(normalMap(128, 11, 1.1)),
    surface = texture(surfaceMap(128, 23)),
    windows = facade(256, 5),
    wall = texture(windows.colour, true),
    lights = texture(windows.glow, true);
  const made = new Map<string, PBRMaterial>(),
    unlit = new Map<string, StandardMaterial>(),
    faces: PBRMaterial[] = [],
    rough: PBRMaterial[] = [];
  let wet = 0;
  return {
    bump,
    paint(colour: string, finish: Finish = "detail") {
      const key = colour + finish;
      let m = made.get(key);
      if (m) return m;
      m = new PBRMaterial(key, scene);
      m.albedoColor = Color3.FromHexString(colour).toLinearSpace();
      m.metallic = 0;
      m.roughness = finish === "smooth" ? 0.7 : 1;
      // Direct light only: there is no environment map to reflect.
      m.environmentIntensity = 0.6;
      if (finish !== "smooth") {
        m.bumpTexture = bump;
        m.metallicTexture = surface;
        m.useRoughnessFromMetallicTextureGreen = true;
        m.useAmbientOcclusionFromMetallicTextureRed = true;
        m.useMetallnessFromMetallicTextureBlue = true;
        rough.push(m);
      }
      if (finish === "facade") {
        m.albedoTexture = wall;
        m.emissiveTexture = lights;
        m.emissiveColor = Color3.Black();
        m.bumpTexture = null;
        faces.push(m);
      }
      made.set(key, m);
      return m;
    },
    // Unlit colour for markers, tracers and bars that must read in the dark.
    glow(colour: string) {
      let m = unlit.get(colour);
      if (!m) {
        m = new StandardMaterial("glow" + colour, scene);
        m.disableLighting = true;
        m.emissiveColor = Color3.FromHexString(colour);
        unlit.set(colour, m);
      }
      return m;
    },
    // Windows light up after dark, and rain leaves surfaces glossier.
    update(night: number, rain: number) {
      const level = Math.max(0, night - 0.25) * 1.6;
      for (const m of faces) m.emissiveColor.set(level, level, level);
      if (Math.abs(rain - wet) > 0.02) {
        wet = rain;
        for (const m of rough) m.roughness = 1 - 0.45 * rain;
      }
    },
  };
}
export type Materials = ReturnType<typeof createMaterials>;
