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
  type UniformBuffer,
} from "@babylonjs/core";
import {
  limewash,
  normalMap,
  houseTile,
  type Pixels,
  type Surface,
} from "./textures";
import { crosswind, leeward } from "./realm";
import { SLATE, SLATE_RIDGE } from "./town";
import { recipes } from "./surfaceRecipes";
import { surface as surfaceOf } from "./surfaces";
import { facade, storey } from "./holds";
import type { Box } from "./world";
import { damageColour } from "./building";
import { scatter as rimAndScatter } from "./scatter";
import { materials as stock } from "./catalog";
import { palette, style } from "./architecture";
import {
  heightField,
  setHeightField,
  setWeathering,
  weather,
} from "./weathering";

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
  | "slate"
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
    ...recipes.ashlar,
    metres: 2.4,
    tint: 0.3,
    ref: 0.42,
    parallax: 0.016,
  },
  keep: {
    ...recipes.keep,
    metres: 2.7,
    tint: 0.25,
    ref: 0.4,
    parallax: 0.014,
  },
  rubble: {
    ...recipes.rubble,
    metres: 2,
    tint: 0.3,
    ref: 0.22,
    parallax: 0.02,
  },
  cobbles: {
    ...recipes.cobbles,
    metres: 2,
    tint: 0.2,
    ref: 0.26,
    parallax: 0.024,
  },
  flags: {
    ...recipes.flags,
    metres: 3,
    tint: 0.35,
    ref: 0.5,
    parallax: 0.008,
  },
  planks: {
    ...recipes.planks,
    metres: 2,
    tint: 0.3,
    ref: 0.14,
    parallax: 0.005,
  },
  oak: { ...recipes.oak, metres: 2, tint: 0.15, ref: 0.035 },
  painted: { ...recipes.painted, metres: 2, tint: "strong", ref: 0.75 },
  tiles: {
    ...recipes.tiles,
    metres: 2,
    tint: 0.35,
    ref: 0.16,
    parallax: 0.016,
  },
  // Leeward's roofs (src/leeward.ts): the clay tiles' own images, dyed to
  // the blue grey of slate by a strong tint, so they cost no texture.
  slate: {
    ...recipes.tiles,
    metres: 2,
    tint: "strong",
    ref: 0.16,
    parallax: 0.016,
  },
  earth: {
    ...recipes.earth,
    metres: 4,
    tint: 0.25,
    ref: 0.48,
    parallax: 0.006,
  },
  turf: { ...recipes.turf, metres: 4, tint: 0.35, ref: 0.38 },
  iron: { ...recipes.iron, metres: 1.5, tint: 0.25, ref: 0.17 },
  gilt: { ...recipes.gilt, metres: 1.5, tint: "strong", ref: 0.22 },
  canvas: { ...recipes.canvas, metres: 1, tint: "strong", ref: 0.7 },
  leaves: { ...recipes.leaves, metres: 2, tint: 0.5, ref: 0.09 },
  glass: { ...recipes.glass, metres: 1, tint: 0, ref: 1 },
  house: { ...recipes.house, metres: 4, tint: 0, ref: 1 },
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
fixed.set(SLATE, "slate");
fixed.set(SLATE_RIDGE, "slate");
// Water volume, rope.
fixed.set("#2f8fb0", "plain");
fixed.set("#cfa66b", "canvas");
// The vault's breakable window is leaded glass like the houses'.
fixed.set("#9fe6f2", "glass");
// Medieval signal colours: a woad-dyed rug under weapon drops.
export const signal = { rug: "#2b4f8c" } as const;
fixed.set(signal.rug, "canvas");
// Gameplay colours keep their meaning but are painted in period pigments:
// the yard's orange bars, beams and ledge lips in red lead, the mint
// landing pads in verdigris-dyed canvas.
const pigments = new Map<string, string>([
  ["#ff672d", "#c9512c"],
  ["#38bba7", "#3d8572"],
]);
// Forged metal on loaded models and bombs: the asset pipeline's weapon
// steels (tools/asset-pipeline/weapons.ts) and the black iron of bombs.
// Plain colour otherwise, but metallic, so they catch the sky.
export const metals = new Map<string, { metallic: number; roughness: number }>([
  // Polished blade steel.
  ["#b4b3ae", { metallic: 0.5, roughness: 0.32 }],
  // Hilt steel: guards, pommels, fullers, arrowheads.
  ["#6c6a66", { metallic: 0.4, roughness: 0.48 }],
  // Black iron: bombs.
  ["#22262b", { metallic: 0.5, roughness: 0.55 }],
]);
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
// How strongly the world-space variation moves each material.
const macro: Partial<Record<Kind, number>> = {
  glass: 0,
  gilt: 0.35,
  iron: 0.6,
  painted: 0.6,
  canvas: 0.7,
  house: 0.8,
  earth: 1.7,
  turf: 1.2,
  cobbles: 1.1,
};
const linear = (hex: string) => Color3.FromHexString(hex).toLinearSpace();
const luminance = (c: Color3) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
// The albedo tint that brings a material towards a palette colour.
export function tintFor(kind: Kind, colour: string) {
  if (kind === "plain") return linear(colour);
  const spec = specs[kind];
  if (spec.tint === "strong")
    return linear(pigments.get(colour.toLowerCase()) ?? colour).scale(
      1 / spec.ref,
    );
  if (!spec.tint) return Color3.White();
  const c = linear(colour),
    { h, s } = hsv(colour.toLowerCase());
  // The old palette's blue-greys would turn stone and timber slate blue:
  // they keep their lightness but only a trace of their hue.
  const blue = h >= 185 && h <= 240 && s < 0.5;
  const l = Math.max(0.005, luminance(c)),
    k = blue ? spec.tint * 0.2 : spec.tint,
    bright = Math.min(1.35, Math.max(0.6, Math.sqrt(l / spec.ref)));
  return new Color3(
    (1 + (c.r / l - 1) * k) * bright,
    (1 + (c.g / l - 1) * k) * bright,
    (1 + (c.b / l - 1) * k) * bright,
  );
}
// Untextured wood: brown hues no darker than a weathered board (linear
// luminance 0.07, about sRGB 0.3), keeping their hue. Others pass through.
function woodAlbedo(colour: string, c: Color3) {
  const { h, s, v } = hsv(colour.toLowerCase());
  if (h < 12 || h > 48 || s < 0.26 || s > 0.8 || v > 0.6) return c;
  const l = Math.max(0.005, luminance(c));
  return l >= 0.07 ? c : c.scale(0.07 / l);
}
// Plaster colour for a house: the palette colour, lightened like a
// limewash and clear of the stone storey below.
export function washFor(colour: string) {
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
      // The roof takes a plain patch of the plaster, wide enough that its
      // texture coordinates still have a slope (a near-zero patch broke the
      // normal map's tangent frame and drew the roofs near black); the
      // Rooftop plugin paints its tiles over it.
      roof = [0.2, 0.45, 0.8, 0.55];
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
export class Lamplight extends MaterialPluginBase {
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
// The flat tops of houses, roofed in weathered clay tiles laid by world
// position, so a whole block reads as one roofscape from above. Faces that
// look up take the tiles' colour and relief; walls keep their own.
export class Rooftop extends MaterialPluginBase {
  constructor(
    material: Material,
    private colour: Texture,
    private normal: Texture,
    private packed: Texture,
  ) {
    super(material, "Rooftop", 170, { ROOFTOP: false });
    this._enable(true);
  }
  override prepareDefines(defines: MaterialDefines) {
    defines["ROOFTOP"] = true;
  }
  override getClassName() {
    return "Rooftop";
  }
  override getSamplers(samplers: string[]) {
    samplers.push("roofColour", "roofNormal", "roofPacked");
  }
  override isReadyForSubMesh() {
    return (
      this.colour.isReady() && this.normal.isReady() && this.packed.isReady()
    );
  }
  override bindForSubMesh(ubo: UniformBuffer) {
    ubo.setTexture("roofColour", this.colour);
    ubo.setTexture("roofNormal", this.normal);
    ubo.setTexture("roofPacked", this.packed);
  }
  override getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef ROOFTOP
uniform sampler2D roofColour;
uniform sampler2D roofNormal;
uniform sampler2D roofPacked;
float roofHash(vec2 p) {
  return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453);
}
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
#ifdef ROOFTOP
float roofK = smoothstep(0.8, 0.95, vNormalW.y);
// The tiles' own occlusion and roughness, for the lighting below.
vec2 roofOrm = vec2(1.0);
if (roofK > 0.0) {
  // Two metres to a repeat of the tiles; each house block weathers a
  // little differently.
  vec2 roofUV = vPositionW.xz * 0.5;
  vec3 tiles = toLinearSpace(texture2D(roofColour, roofUV).rgb);
  vec2 cell = floor(vPositionW.xz / 9.0);
  float age = roofHash(cell);
  // Sun-bleached and sooty: less fresh red than new clay.
  tiles = mix(tiles, vec3(dot(tiles, vec3(0.3, 0.55, 0.15))), 0.3);
  tiles *= mix(vec3(1.0, 0.94, 0.88), vec3(0.66, 0.64, 0.6), age);
  // North of the moor they roof in slate (src/leeward.ts).
  tiles = mix(tiles, vec3(dot(tiles, vec3(0.4, 0.4, 0.2))) * vec3(0.72, 0.86, 1.02), step(${((crosswind.half + leeward.z - leeward.half) / 2).toFixed(1)}, vPositionW.z));
  vec3 bumped = texture2D(roofNormal, roofUV).xyz * 2.0 - 1.0;
  roofOrm = texture2D(roofPacked, roofUV).rg;
  surfaceAlbedo = mix(surfaceAlbedo, tiles, roofK);
  normalW = normalize(mix(normalW, normalize(vec3(bumped.x, bumped.z, -bumped.y)), roofK));
}
#endif
`,
      // A key of its own (the weathering's matches the same line), so each
      // goes in ahead of it.
      "!(float NdotVUnclamped=dot\\(normalW,viewDirectionW\\);)": `
#ifdef ROOFTOP
if (roofK > 0.0) {
  roughness = mix(roughness, roofOrm.y, roofK);
  microSurface = 1.0 - roughness;
  aoOut.ambientOcclusionColor *= mix(1.0, roofOrm.x, roofK);
}
#endif
$1`,
    };
  }
}
// How brightly lit windows glow: lamps come on through dusk, before full
// dark, and burn their brightest at night.
export function windowGlow(night: number) {
  const t = Math.min(1, Math.max(0, (night - 0.06) / 0.5));
  // Peak over 1 in linear light, so lit windows bloom (src/glow.ts).
  return t * t * (3 - 2 * t) * 2.2;
}
// Rain on the ground: paving, cobbles and earth darken as they soak, and
// water gathers in the joints and hollows first, spreading into broad
// puddles that are flat and glossy enough to mirror the sky.
export const wetness = { rain: 0 };
export class Puddles extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, "Puddles", 175, { PUDDLES: false }, true, true);
  }
  override prepareDefines(defines: MaterialDefines) {
    defines["PUDDLES"] = true;
  }
  override getClassName() {
    return "Puddles";
  }
  override getUniforms() {
    return {
      ubo: [{ name: "cwWet", size: 4, type: "vec4" }],
      fragment: "uniform vec4 cwWet;",
    };
  }
  override bindForSubMesh(ubo: UniformBuffer) {
    ubo.updateFloat4("cwWet", wetness.rain, 0, 0, 0);
  }
  override getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef PUDDLES
float puddleHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float puddleNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(puddleHash(i), puddleHash(i + vec2(1, 0)), f.x),
             mix(puddleHash(i + vec2(0, 1)), puddleHash(i + vec2(1, 1)), f.x), f.y);
}
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
float cwPuddle = 0.0;
#ifdef PUDDLES
if (cwWet.x > 0.001) {
  float up = smoothstep(0.85, 0.97, vNormalW.y);
  // Low ground in the relief fills first: joints, then hollows.
  float height = 0.5;
#ifdef BUMP
  height = texture2D(bumpSampler, vBumpUV).a;
#endif
  vec2 xz = vPositionW.xz;
  float broad = puddleNoise(xz * 0.16) * 0.7 + puddleNoise(xz * 0.5 + 7.3) * 0.3;
  float fill = cwWet.x * (0.25 + 0.95 * smoothstep(0.45, 0.8, broad));
  cwPuddle = clamp((fill - height) * 8.0, 0.0, 1.0) * up;
  surfaceAlbedo *= mix(1.0, 0.62, cwWet.x * up) * mix(1.0, 0.7, cwPuddle);
  normalW = normalize(mix(normalW, vNormalW, cwPuddle));
}
#endif
`,
      // Standing water mirrors the sky far more than the captured sky's
      // modest level gives rough stone (see atmosphere.ts).
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#if defined(PUDDLES) && defined(REFLECTION)
finalRadianceScaled *= 1.0 + 2.5 * cwPuddle;
#endif
`,
      "!float microSurface=reflectivityOut\\.microSurface;\\s*float roughness=reflectivityOut\\.roughness;": `float microSurface=reflectivityOut.microSurface;
#ifdef PUDDLES
microSurface=mix(microSurface,0.97,cwPuddle);
#endif
float roughness=1.0-microSurface;`,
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
  function textures(kind: Exclude<Kind, "plain">): Set {
    if (kind === "slate") return textures("tiles");
    let s = sets.get(kind);
    if (s) return s;
    const spec = specs[kind],
      surface = surfaceOf(kind),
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
    shared = new Map<Kind, PBRMaterial>(),
    white = Color3.White(),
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
      // The captured sky is most of the light in shade: at 0.6 timber and
      // stone out of the sun went near black. Reflections stay modest
      // through the probe's own level (see atmosphere.ts).
      m.environmentIntensity = 0.85;
      made.set(key, m);
      // A faint fresnel edge by roughness, sharper and tinted on metal, so
      // walls, roofs and blades read against the fog (src/scatter.ts).
      rimAndScatter(m, "surface");
      if (kind === "plain") {
        // Loaded models' timber is picked in dark browns; as a PBR albedo
        // those read near black in shade, so lift them to a wood's level.
        m.albedoColor = woodAlbedo(colour, m.albedoColor);
        const metal = metals.get(colour.toLowerCase());
        if (metal) {
          m.metallic = metal.metallic;
          m.roughness = metal.roughness;
        }
        // No texture coordinates: a procedural grain, finer on metal.
        weather(m, { macro: 0.5, relief: metal ? 1.2 : 2.5 });
        return m;
      }
      const spec = specs[kind],
        set = textures(kind);
      m.albedoTexture =
        kind === "house"
          ? texture(limewash(set.surface, washFor(colour)), true)
          : set.colour;
      m.bumpTexture = set.normal;
      if (kind === "house") {
        const roof = textures("tiles");
        new Rooftop(m, roof.colour, roof.normal, roof.packed);
      }
      if (kind === "cobbles" || kind === "flags" || kind === "earth")
        new Puddles(m);
      // World-space variation breaks up the repeat; the contact occlusion
      // grounds every block.
      weather(m, { macro: macro[kind] ?? 1 });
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
    // For merged geometry: one material per surface, white, with the
    // colour's albedo tint to multiply into the vertex colours. The shader
    // multiplies the albedo by both, so the look is the same, but boxes
    // of every colour on a surface draw in one call. Limewashed houses
    // carry their colour in the texture and keep their own material.
    blend(colour: string, finish: Finish = "detail") {
      const own = this.paint(colour, finish),
        kind = surfaceFor(colour, finish);
      if (kind === "house") return { material: own, tint: white };
      let m = shared.get(kind);
      if (!m) {
        // Build it through paint, so it joins the rain, night and relief
        // lists like any other, then put the colour's own one back.
        const key = colour + finish;
        made.delete(key);
        m = this.paint(colour, finish);
        made.set(key, own);
        m.name = "shared " + kind;
        m.albedoColor = Color3.White();
        shared.set(kind, m);
      }
      return { material: m, tint: own.albedoColor };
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
    // World-space variation, contact occlusion and procedural grain, by
    // the graphics level (src/weathering.ts).
    weathering(level: number, ssao: boolean) {
      setWeathering(level, ssao);
    },
    // Bakes the contact occlusion from the static boxes of the world.
    ground(boxes: readonly Box[]) {
      setHeightField(scene, heightField(boxes));
    },
    relief(on: boolean) {
      parallax = on;
      for (const { m } of deep) m.useParallax = m.useParallaxOcclusion = on;
    },
    // Windows light up after dark, and rain leaves surfaces glossier.
    update(night: number, rain: number) {
      wetness.rain = rain;
      const level = windowGlow(night);
      for (const m of faces) m.emissiveColor.set(level, level, level);
      if (Math.abs(rain - wet) > 0.02) {
        wet = rain;
        for (const { m, base } of rough) m.roughness = base * (1 - 0.45 * rain);
      }
    },
  };
}
export type Materials = ReturnType<typeof createMaterials>;
