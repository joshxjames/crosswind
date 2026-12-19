import {
  Color3,
  MaterialPluginBase,
  PBRMaterial,
  RawTexture,
  StandardMaterial,
  Texture,
  type Material,
  type MaterialDefines,
  type Scene,
} from "@babylonjs/core";
import {
  ashlar,
  canvas,
  cobbles,
  earth,
  flagstones,
  glazing,
  houseFacade,
  iron,
  keepstone,
  leaves,
  limewash,
  normalMap,
  oak,
  painted,
  planks,
  rooftiles,
  rubble,
  turf,
  houseTile,
  type Pixels,
  type Surface,
} from "./textures";
import { facade, storey } from "./holds";
import type { Box } from "./world";
import { damageColour } from "./building";
import { materials as stock } from "./catalog";
import { palette, style } from "./architecture";

// Shared materials, one per palette colour and finish. Every surface is a
// medieval material generated in code: masonry, cobbles, flagstones, oak,
// planks, clay tiles, earth, turf, iron, canvas, leaded glass and lime
// plastered house fronts. The palette colour picks the material and tints
// it, so the gameplay colours still read.
//
// How a box is finished, chosen by the renderer from its shape:
//   detail  any block; the colour alone picks the material
//   smooth  loaded models with no texture coordinates: plain colour
//   facade  a house front: stone ground storey, plaster above
//   keep    a tower front: big dressed blocks
//   paving  thin slabs on the ground: streets, squares, lawns
//   ground  the open ground of the yard
//   timber  posts, rails, beams and ledges
export type Finish =
  "detail" | "smooth" | "facade" | "keep" | "paving" | "ground" | "timber";
export type Kind =
  | "plain"
  | "ashlar"
  | "keep"
  | "rubble"
  | "cobbles"
  | "flags"
  | "planks"
  | "oak"
  | "painted"
  | "tiles"
  | "earth"
  | "turf"
  | "iron"
  | "gilt"
  | "canvas"
  | "leaves"
  | "glass"
  | "house";
// Texture coordinates on every detail block count tile.detail metres to
// the unit, so any caller can lay them out by real size; each material's
// textures scale themselves to their own repeat from that.
export const tile = { detail: 3 };
type Spec = {
  make: (size: number) => Surface;
  // Image width in pixels.
  size: number;
  // Metres of surface one repeat covers.
  metres: number;
  // How far the palette colour moves the material's own hue (0 to 1), or
  // "strong" to colour it outright, for gameplay colours.
  tint: number | "strong";
  // Luminance of a typical palette colour for this material: darker
  // colours darken it, lighter ones lighten it.
  ref: number;
  // Relief for parallax, as a fraction of a repeat.
  parallax?: number;
};
const specs: Record<Exclude<Kind, "plain">, Spec> = {
  ashlar: {
    make: ashlar,
    size: 512,
    metres: 2.4,
    tint: 0.3,
    ref: 0.42,
    parallax: 0.016,
  },
  keep: {
    make: keepstone,
    size: 512,
    metres: 2.7,
    tint: 0.25,
    ref: 0.4,
    parallax: 0.014,
  },
  rubble: {
    make: rubble,
    size: 512,
    metres: 2,
    tint: 0.3,
    ref: 0.22,
    parallax: 0.02,
  },
  cobbles: {
    make: cobbles,
    size: 512,
    metres: 2,
    tint: 0.2,
    ref: 0.26,
    parallax: 0.024,
  },
  flags: {
    make: flagstones,
    size: 512,
    metres: 3,
    tint: 0.35,
    ref: 0.5,
    parallax: 0.008,
  },
  planks: {
    make: planks,
    size: 512,
    metres: 2,
    tint: 0.3,
    ref: 0.14,
    parallax: 0.005,
  },
  oak: { make: oak, size: 512, metres: 2, tint: 0.15, ref: 0.035 },
  painted: { make: painted, size: 256, metres: 2, tint: "strong", ref: 0.75 },
  tiles: {
    make: rooftiles,
    size: 512,
    metres: 2,
    tint: 0.35,
    ref: 0.16,
    parallax: 0.016,
  },
  earth: {
    make: earth,
    size: 512,
    metres: 4,
    tint: 0.25,
    ref: 0.48,
    parallax: 0.006,
  },
  turf: { make: turf, size: 512, metres: 4, tint: 0.35, ref: 0.38 },
  iron: { make: iron, size: 256, metres: 1.5, tint: 0.25, ref: 0.17 },
  gilt: { make: iron, size: 256, metres: 1.5, tint: "strong", ref: 0.22 },
  canvas: { make: canvas, size: 256, metres: 1, tint: "strong", ref: 0.7 },
  leaves: { make: leaves, size: 256, metres: 2, tint: 0.5, ref: 0.09 },
  glass: { make: glazing, size: 256, metres: 1, tint: 0, ref: 1 },
  house: { make: houseFacade, size: 384, metres: 4, tint: 0, ref: 1 },
};
function hsv(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    max = Math.max(...c),
    min = Math.min(...c),
    d = max - min;
  let h = 0;
  if (d) {
    if (max === c[0]) h = ((c[1] - c[2]) / d + 6) % 6;
    else if (max === c[1]) h = (c[2] - c[0]) / d + 2;
    else h = (c[0] - c[1]) / d + 4;
  }
  return { h: h * 60, s: max ? d / max : 0, v: max };
}
// Colours with a fixed material: built pieces at every stage of damage,
// the architectural dressing, and a few one-off parts.
const fixed = new Map<string, Kind>();
for (const [i, kind] of (["planks", "ashlar", "iron"] as const).entries())
  for (let stage = 0; stage < 4; stage++)
    fixed.set(damageColour(stock[i].colour, stage), kind);
fixed.set(palette.OAK, "oak");
fixed.set(palette.PLANK, "planks");
fixed.set(palette.STONE, "ashlar");
fixed.set(palette.IRON, "iron");
fixed.set(palette.GLASS, "glass");
// Water volume, rope.
fixed.set("#2f8fb0", "plain");
fixed.set("#cfa66b", "canvas");
// The material for a palette colour and finish.
export function surfaceFor(colour: string, finish: Finish = "detail"): Kind {
  if (finish === "smooth") return "plain";
  const key = colour.toLowerCase();
  if (finish === "facade") return "house";
  if (finish === "keep") return "keep";
  const known = fixed.get(key);
  if (known) return known;
  const { h, s, v } = hsv(key);
  // Gold markers and rings.
  if (h >= 34 && h <= 58 && s > 0.5 && v > 0.85) return "gilt";
  // Mint landing pads.
  if (h >= 160 && h <= 185 && s > 0.6 && v > 0.65) return "canvas";
  // The palette's greys lean blue.
  const grey = s < 0.26 || (h >= 185 && h <= 230 && s < 0.45 && v < 0.8),
    green = h >= 65 && h <= 165 && s > 0.15,
    wood = h >= 12 && h <= 48 && s >= 0.26 && s <= 0.78 && v < 0.86,
    clay = h < 18 && s > 0.45 && v < 0.86 && v > 0.45;
  if (finish === "ground") return green ? "turf" : "earth";
  if (finish === "paving") {
    if (green) return "turf";
    if (grey && v < 0.65) return "cobbles";
    return "flags";
  }
  if (finish === "timber") {
    if (grey || wood || clay) return v < 0.6 || !grey ? "oak" : "planks";
    return "painted";
  }
  if (green && s < 0.6 && v < 0.75) return "leaves";
  if (grey) return v >= 0.58 ? "ashlar" : "rubble";
  if (clay) return "tiles";
  if (wood) return v < 0.36 ? "oak" : "planks";
  return "painted";
}
const linear = (hex: string) => Color3.FromHexString(hex).toLinearSpace();
const luminance = (c: Color3) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
// The albedo tint that brings a material towards a palette colour.
export function tintFor(kind: Kind, colour: string) {
  const c = linear(colour);
  if (kind === "plain") return c;
  const spec = specs[kind];
  if (spec.tint === "strong") return c.scale(1 / spec.ref);
  if (!spec.tint) return Color3.White();
  const l = Math.max(0.005, luminance(c)),
    k = spec.tint,
    bright = Math.min(1.35, Math.max(0.6, Math.sqrt(l / spec.ref)));
  return new Color3(
    (1 + (c.r / l - 1) * k) * bright,
    (1 + (c.g / l - 1) * k) * bright,
    (1 + (c.b / l - 1) * k) * bright,
  );
}
// Plaster colour for a house: the palette colour, lightened like a
// limewash and clear of the stone storey below.
function washFor(colour: string) {
  const c = linear(colour),
    top = Math.max(c.r, c.g, c.b, 0.01),
    l = luminance(c),
    level = Math.min(1, 0.72 + 0.5 * l),
    // Blue-greys wash out to an off-white; earth colours keep their hue.
    { h } = hsv(colour),
    keep = h > 170 && h < 250 ? 0.22 : 0.55;
  return [c.r, c.g, c.b].map((x) => (1 - keep + keep * (x / top)) * level);
}
// How the renderer finishes a box, from its shape.
export function finishOf(b: Box): Finish {
  const thin = [b.w, b.h, b.d].filter((x) => x <= 0.3).length;
  if (Math.max(b.w, b.d) >= 100 && b.h <= 2) return "ground";
  if (facade(b)) return style(b) === "keep" ? "keep" : "facade";
  if (b.h <= 0.1 && Math.min(b.w, b.d) >= 0.8 && !b.angle) return "paving";
  if (thin >= 2) return "timber";
  return "detail";
}
const scatter = (b: Box, k: number) =>
  (((Math.round(b.x * 8) * 73856093) ^
    (Math.round(b.z * 8) * 19349663) ^
    (Math.round(b.y * 8 + k) * 83492791)) >>>
    0) /
  4294967296;
// Texture coordinates for the six faces of a box (front, back, right,
// left, top, bottom), as [u0, v0, u1, v1]. Detail follows real size. House
// fronts lay their tile in whole storeys from the foot of the wall, so the
// stone ground storey and plaster above meet at the first ledge.
export function faceUVs(b: Box, finish = finishOf(b)): number[][] {
  // Coordinates start from the box's place in the world, so boxes that
  // meet continue each other's pattern, and no two start alike.
  const s = tile.detail,
    x0 = (b.x - b.w / 2) / s,
    y0 = (b.y - b.h / 2) / s,
    z0 = (b.z - b.d / 2) / s;
  if (finish === "facade") {
    const v = Math.ceil(b.h / storey - 1e-9) / houseTile.storeys,
      front = [x0, 0, x0 + b.w / houseTile.width, v],
      side = [z0, 0, z0 + b.d / houseTile.width, v],
      // The roof takes a plain patch of the stone storey.
      roof = [0.3, 0.05, 0.31, 0.051];
    return [front, front, side, side, roof, roof];
  }
  const front = [x0, y0, x0 + b.w / s, y0 + b.h / s],
    side = [z0, y0, z0 + b.d / s, y0 + b.h / s],
    top = [x0, z0, x0 + b.w / s, z0 + b.d / s];
  return [front, front, side, side, top, top];
}
// Vertex shade for a box: a little colour variation per block, and grime
// that darkens walls towards the ground.
export function shade(b: Box, y: number): [number, number, number] {
  const k = 0.93 + 0.12 * scatter(b, 3),
    warm = (scatter(b, 4) - 0.5) * 0.04,
    foot = b.y - b.h / 2;
  const grime =
    b.h > 1 && foot < 0.5 && Math.max(b.w, b.d) < 100
      ? 1 - 0.22 * Math.max(0, 1 - y / 2.5)
      : 1;
  return [k * grime * (1 + warm), k * grime, k * grime * (1 - warm)];
}
// Not every window is lit: a smooth noise over world position dims some
// rooms and leaves others dark, without a seam through any one window.
class Lamplight extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, "Lamplight", 160, { LAMPLIGHT: false });
    this._enable(true);
  }
  override prepareDefines(defines: MaterialDefines) {
    defines["LAMPLIGHT"] = true;
  }
  override getClassName() {
    return "Lamplight";
  }
  override getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef LAMPLIGHT
float lampHash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
float lampNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(lampHash(i), lampHash(i + vec3(1, 0, 0)), f.x),
        mix(lampHash(i + vec3(0, 1, 0)), lampHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(lampHash(i + vec3(0, 0, 1)), lampHash(i + vec3(1, 0, 1)), f.x),
        mix(lampHash(i + vec3(0, 1, 1)), lampHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef LAMPLIGHT
finalEmissive *= smoothstep(0.38, 0.62, lampNoise(vPositionW * vec3(0.28, 0.33, 0.28)));
#endif
`,
    };
  }
}
export function createMaterials(scene: Scene) {
  const texture = (p: Pixels, colour = false, scale = 1) => {
    const t = RawTexture.CreateRGBATexture(
      p.data,
      p.size,
      p.rows ?? p.size,
      scene,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
    // Only colour images are gamma encoded.
    t.gammaSpace = colour;
    t.anisotropicFilteringLevel = 8;
    // Raw textures clamp by default; these all repeat.
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.uScale = t.vScale = scale;
    return t;
  };
  // A small generic normal map, which the water ripples borrow.
  const bump = texture(normalMap(128, 11, 1.1));
  type Set = {
    surface: Surface;
    colour: Texture;
    normal: Texture;
    packed: Texture;
    glow?: Texture;
  };
  const sets = new Map<Kind, Set>();
  // Textures are generated the first time a material needs them.
  function textures(kind: Exclude<Kind, "plain">) {
    let s = sets.get(kind);
    if (s) return s;
    const spec = specs[kind],
      surface = spec.make(spec.size),
      scale = kind === "house" ? 1 : tile.detail / spec.metres;
    s = {
      surface,
      colour: texture(surface.colour, true, scale),
      normal: texture(surface.normal, false, scale),
      packed: texture(surface.surface, false, scale),
      glow: surface.glow && texture(surface.glow, true, scale),
    };
    sets.set(kind, s);
    return s;
  }
  const made = new Map<string, PBRMaterial>(),
    unlit = new Map<string, StandardMaterial>(),
    faces: PBRMaterial[] = [],
    rough: { m: PBRMaterial; base: number }[] = [],
    deep: { m: PBRMaterial; scale: number }[] = [];
  let wet = 0,
    parallax = false;
  return {
    bump,
    paint(colour: string, finish: Finish = "detail") {
      const key = colour + finish;
      let m = made.get(key);
      if (m) return m;
      const kind = surfaceFor(colour, finish);
      m = new PBRMaterial(key, scene);
      m.albedoColor = tintFor(kind, colour);
      m.metallic = 0;
      m.roughness = 0.7;
      m.environmentIntensity = 0.6;
      made.set(key, m);
      if (kind === "plain") return m;
      const spec = specs[kind],
        set = textures(kind);
      m.albedoTexture =
        kind === "house"
          ? texture(limewash(set.surface, washFor(colour)), true)
          : set.colour;
      m.bumpTexture = set.normal;
      m.metallicTexture = set.packed;
      m.useRoughnessFromMetallicTextureGreen = true;
      m.useAmbientOcclusionFromMetallicTextureRed = true;
      m.useMetallnessFromMetallicTextureBlue = true;
      // The packed map carries both factors; these only scale it.
      m.metallic = 1;
      m.roughness = 1;
      if (kind === "gilt") m.roughness = 0.6;
      rough.push({ m, base: m.roughness });
      if (set.glow) {
        m.emissiveTexture = set.glow;
        m.emissiveColor = Color3.Black();
        new Lamplight(m);
        faces.push(m);
      }
      if (spec.parallax) {
        deep.push({ m, scale: spec.parallax });
        m.parallaxScaleBias = spec.parallax;
        m.useParallax = m.useParallaxOcclusion = parallax;
      }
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
    // Relief mapping on the masonry, paving and tiles, for the higher
    // graphics levels.
    relief(on: boolean) {
      parallax = on;
      for (const { m } of deep) m.useParallax = m.useParallaxOcclusion = on;
    },
    // Windows light up after dark, and rain leaves surfaces glossier.
    update(night: number, rain: number) {
      const level = Math.max(0, night - 0.25) * 1.6;
      for (const m of faces) m.emissiveColor.set(level, level, level);
      if (Math.abs(rain - wet) > 0.02) {
        wet = rain;
        for (const { m, base } of rough) m.roughness = base * (1 - 0.45 * rain);
      }
    },
  };
}
export type Materials = ReturnType<typeof createMaterials>;
