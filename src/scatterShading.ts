// Light that passes through thin things and a rim round figures, as pure
// data and shader strings so they can be tested without a renderer:
// - skin: a red-orange glow through ears, noses and fingers held against
//   the sun or a lamp, and a softer, warmer edge where the light turns away;
// - leaves and grass: a yellow-green glow with the sun behind them;
// - thin cloth (banners, awnings): its own colour shining through;
// - a rim on figures, coloured by the sky and the sun and stronger at dusk
//   and at night, so they read against dark streets. Strongest on the
//   player.
// src/scatter.ts puts it on the materials.
import { mix, smooth, type Rgb, type Sky } from "./daylight";
import type { Quality } from "./quality";

export const scatterKinds = [
  "skin",
  "hair",
  "leaf",
  "canopy",
  "cloth",
  "wear",
  "surface",
] as const;
export type ScatterKind = (typeof scatterKinds)[number];
export type ScatterLook = {
  // Light seen straight through, when the eye looks towards the light.
  through: number;
  // Narrowness of that glow round the light: higher hugs it more tightly.
  power: number;
  // How far the surface normal bends the light on its way through.
  distortion: number;
  // Light from behind a thin sheet, whatever the eye's angle.
  sheet: number;
  // Linear colour the light takes on inside, as a factor on the albedo.
  tint: Rgb;
  // Light wrapping past the terminator, as a fraction of a right angle,
  // and the colour it wraps in.
  wrap: number;
  wrapTint: Rgb;
  // How much the light through is kept to tightly curved parts (ears,
  // fingers, nostrils), found from the screen-space curvature, 0 to 1.
  thin: number;
  // Least share of the light that gets through where the shadow map says
  // the surface is shaded: thin things barely shade themselves.
  floor: number;
  // Rim strength, as a factor on the time of day's.
  rim: number;
  // 0: the figures' even rim (brightest on the player). 1: the world's,
  // a fresnel by what the surface is made of (see surfaceRim).
  surface: number;
};
export const scatterLooks: Record<ScatterKind, ScatterLook> = {
  skin: {
    through: 0.38,
    power: 5,
    distortion: 0.3,
    sheet: 0.06,
    tint: [1, 0.36, 0.16],
    wrap: 0.42,
    wrapTint: [1, 0.48, 0.34],
    thin: 0.88,
    floor: 0.05,
    rim: 1,
    surface: 0,
  },
  hair: {
    through: 0.35,
    power: 4,
    distortion: 0.2,
    sheet: 0,
    tint: [1, 0.78, 0.5],
    wrap: 0.15,
    wrapTint: [1, 0.9, 0.8],
    thin: 0,
    floor: 0.25,
    rim: 1,
    surface: 0,
  },
  leaf: {
    through: 0.2,
    power: 3,
    distortion: 0.25,
    sheet: 0.12,
    tint: [1.15, 1.1, 0.5],
    wrap: 0.15,
    wrapTint: [1, 1, 0.8],
    thin: 0,
    floor: 0.08,
    rim: 0,
    surface: 0,
  },
  // A wood's leaves, seen from below with the sun over them: most of the
  // light there is in them has come through.
  canopy: {
    through: 0.42,
    power: 2.5,
    distortion: 0.25,
    sheet: 0.34,
    tint: [1.25, 1.2, 0.42],
    wrap: 0.2,
    wrapTint: [1, 1, 0.75],
    thin: 0,
    floor: 0.3,
    rim: 0,
    surface: 0,
  },
  cloth: {
    through: 0.45,
    power: 3,
    distortion: 0.15,
    sheet: 0.85,
    tint: [1.1, 0.95, 0.8],
    wrap: 0,
    wrapTint: [1, 1, 1],
    thin: 0,
    floor: 0.3,
    rim: 0,
    surface: 0,
  },
  // Clothes and gear worn on the body: too thick to pass light, but a rim.
  wear: {
    through: 0,
    power: 1,
    distortion: 0,
    sheet: 0,
    tint: [1, 1, 1],
    wrap: 0.08,
    wrapTint: [1, 1, 1],
    thin: 0,
    floor: 0,
    rim: 0.75,
    surface: 0,
  },
  // Stone, timber, tiles and iron of the city, weapons and armour: no light
  // through, but an edge by their roughness and metalness.
  surface: {
    through: 0,
    power: 1,
    distortion: 0,
    sheet: 0,
    tint: [1, 1, 1],
    wrap: 0,
    wrapTint: [1, 1, 1],
    thin: 0,
    floor: 0,
    // A large factor on small weights (see surfaceRimWeight): rough stone
    // stays near a figure's at the same angle. At 3 it was about 1/255 at
    // night, too faint to read; 9 showed on steps and pillars without
    // looking plastic; 18 looked computer-made.
    rim: 6,
    surface: 1,
  },
};
// What each preset pays for: 0 no transmission, 1 through the sun and moon,
// 2 also through the lamps, and the far trees.
export type ScatterLevel = 0 | 1 | 2;
export const scatterLevel = (q: Pick<Quality, "translucency">): ScatterLevel =>
  q.translucency >= 2 ? 2 : q.translucency >= 1 ? 1 : 0;
// Whether a material of this kind runs the transmission code at this level.
export function transmits(look: ScatterLook, level: ScatterLevel) {
  return level > 0 && (look.through > 0 || look.sheet > 0 || look.wrap > 0);
}

// The rim's colour (linear, peak component 1) and strength by the hour.
// Faint at noon, strongest as the sun sets and through the night; warm in
// the low sun, cool under the moon. A wet sky dulls it.
export function rimLight(s: Sky, rain = 0) {
  const height = s.sun[1];
  // 1 with the sun near the horizon, either side of it.
  const low = 1 - smooth(Math.abs(height) / 0.35);
  const strength =
    (0.3 + 0.55 * s.night + 0.6 * low * (1 - 0.5 * s.night)) *
    (1 - 0.35 * rain);
  // Lit from the sky behind and the sun or moon.
  const sky = mix(s.horizon, s.zenith, 0.4);
  const raw = mix(sky, s.lightColour, 0.35 + 0.4 * low * s.daylight);
  const peak = Math.max(raw[0], raw[1], raw[2], 1e-3);
  const colour: Rgb = [
    (raw[0] / peak) ** 2.2,
    (raw[1] / peak) ** 2.2,
    (raw[2] / peak) ** 2.2,
  ];
  return { colour, strength: Math.min(1, strength) };
}
// How much brighter the rim is on the player, and over what distance from
// them it fades back to everyone else's.
export const playerRim = { boost: 1.5, radius: 0.9 };

const f = (x: number) => x.toFixed(3);
const v3 = (c: Rgb) => `vec3(${f(c[0])}, ${f(c[1])}, ${f(c[2])})`;
export const glslVec3 = v3;

// The rim on the world's surfaces: a grazing-angle fresnel, much fainter
// than the figures' and kept off rough, level ground, so buildings and
// blades read against the fog and sky without the city turning to plastic.
// - Dielectrics (stone, timber, tiles, plaster): a broad Schlick-like edge,
//   dulled as they get rougher, and faded out on upward faces (the ground
//   seen far off is all grazing, and would glow at the horizon).
// - Metals: a narrower, brighter edge tinted by the metal's own colour,
//   as its reflection would be; a polished blade's more than rusted iron's.
// Metalness blends one into the other.
export const surfaceRim = {
  // Dielectric edge falloff and gain; its share left on the roughest
  // surface, and the roughness over which it falls to that.
  power: 4,
  gain: 1,
  roughFloor: 0.3,
  roughFrom: 0.4,
  roughTo: 1,
  // Share taken off upward faces, and over which |normal.y| it goes.
  level: 0.85,
  levelFrom: 0.55,
  levelTo: 0.9,
  // Metal: sharper and brighter, its share left when rough, and how much
  // of its colour it takes.
  metalPower: 7,
  metalGain: 3,
  metalFloor: 0.35,
  metalFrom: 0.25,
  metalTo: 0.9,
  metalTint: 0.75,
};
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// The rim's linear colour weight on a world surface, as the shader works
// it out: `nv` the cosine between normal and eye, `up` |normal.y|, `base`
// the linear albedo before metalness takes it.
export function surfaceRimWeight(
  nv: number,
  roughness: number,
  metallic: number,
  base: Rgb,
  up: number,
): Rgb {
  const s = surfaceRim,
    e = 1 - Math.min(1, Math.abs(nv));
  const gd =
    (1 - (1 - s.roughFloor) * smoothstep(s.roughFrom, s.roughTo, roughness)) *
    (1 - s.level * smoothstep(s.levelFrom, s.levelTo, up));
  const gm =
    1 - (1 - s.metalFloor) * smoothstep(s.metalFrom, s.metalTo, roughness);
  const d = s.gain * gd * e ** s.power;
  const peak = Math.max(base[0], base[1], base[2], 1e-3);
  const m = s.metalGain * gm * e ** s.metalPower;
  return base.map((c) => {
    const tint = 1 + (c / peak - 1) * s.metalTint;
    return d + (m * tint - d) * metallic;
  }) as Rgb;
}
const surfaceRimGlsl = () => {
  const s = surfaceRim;
  return `
vec3 scSurfaceRim(float nv, float r, float m, vec3 base, float up) {
  float e = 1.0 - clamp(nv, 0.0, 1.0);
  float gd = (1.0 - ${f(1 - s.roughFloor)} * smoothstep(${f(s.roughFrom)}, ${f(s.roughTo)}, r))
    * (1.0 - ${f(s.level)} * smoothstep(${f(s.levelFrom)}, ${f(s.levelTo)}, up));
  float gm = 1.0 - ${f(1 - s.metalFloor)} * smoothstep(${f(s.metalFrom)}, ${f(s.metalTo)}, r);
  float d = ${f(s.gain)} * gd * pow(e, ${f(s.power)});
  float peak = max(max(base.r, base.g), max(base.b, 1e-3));
  vec3 tint = mix(vec3(1.0), base / peak, ${f(s.metalTint)});
  vec3 mt = ${f(s.metalGain)} * gm * pow(e, ${f(s.metalPower)}) * tint;
  return mix(vec3(d), mt, m);
}
`;
};

// Lantern glass, lit from the flame inside: light comes through the pane
// as glass passes it (all but its Schlick reflectance), brightest where the
// line of sight runs past the flame, and a faint warm edge where the glass
// turns away and mirrors the frame's glow instead.
export const lanternGlass = {
  // Transmitted share away from the flame, and the extra right over it.
  base: 0.32,
  core: 1.3,
  // How close (metres) the line of sight must pass the flame to see it.
  radius: 0.03,
  // The edge's gain and colour, as factors on the pane's glow.
  edge: 0.45,
  edgeTint: [1, 0.86, 0.72] as Rgb,
  // Glass reflectance looking straight on.
  f0: 0.04,
};
// The factor on the pane's glow: `nv` the cosine between normal and eye,
// `miss` how far (metres) the line of sight passes from the flame.
export function lanternGlassLight(nv: number, miss: number): Rgb {
  const g = lanternGlass,
    e = 1 - Math.min(1, Math.abs(nv));
  const fresnel = g.f0 + (1 - g.f0) * e ** 5;
  const seen = Math.exp(-((miss / g.radius) ** 2));
  const through = (1 - fresnel) * (g.base + g.core * seen);
  return g.edgeTint.map((t) => through + fresnel * g.edge * t) as Rgb;
}
// Shader code for the lantern glass plugin, on an unlit StandardMaterial
// drawn as thin instances centred on their flames.
export const lanternGlassVertex = {
  CUSTOM_VERTEX_DEFINITIONS: `
#ifdef LANTERNGLASS
varying vec3 vLgFlame;
#endif
`,
  CUSTOM_VERTEX_MAIN_END: `
#ifdef LANTERNGLASS
vLgFlame = finalWorld[3].xyz;
#endif
`,
};
export const lanternGlassFragment = () => {
  const g = lanternGlass;
  return {
    CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef LANTERNGLASS
varying vec3 vLgFlame;
vec3 lanternGlassLight() {
  vec3 eye = vEyePosition.xyz;
  vec3 ray = normalize(vPositionW - eye);
#ifdef NORMAL
  float nv = abs(dot(normalize(vNormalW), ray));
#else
  float nv = 1.0;
#endif
  float e = 1.0 - clamp(nv, 0.0, 1.0);
  float fresnel = ${f(g.f0)} + ${f(1 - g.f0)} * pow(e, 5.0);
  // How near the line of sight passes the flame, beyond the pane.
  vec3 toFlame = vLgFlame - eye;
  float miss = length(toFlame - ray * dot(toFlame, ray));
  float seen = exp(-pow(miss / ${f(g.radius)}, 2.0));
  float through = (1.0 - fresnel) * (${f(g.base)} + ${f(g.core)} * seen);
  return vec3(through) + fresnel * ${f(g.edge)} * ${v3(g.edgeTint)};
}
#endif
`,
    "!vec3 emissiveColor=vEmissiveColor;": `$0
#ifdef LANTERNGLASS
emissiveColor *= lanternGlassLight();
#endif
`,
  };
};

// Shader code. Uniforms, all vec4:
// scLook: through, power, distortion, sheet
// scTint: tint rgb, wrap
// scWrap: wrap tint rgb, thin
// scMore: floor, world surface (0 or 1), rim factor, unused
// scRim: rim colour times strength, rim power
// scRimDir: towards the sun or moon, player boost
// scPlayer: player position, radius
export const scatterUniforms = [
  "scLook",
  "scTint",
  "scWrap",
  "scMore",
  "scRim",
  "scRimDir",
  "scPlayer",
] as const;

export const scatterExtension = `
#ifdef SCATTER_THIN
#extension GL_OES_standard_derivatives : enable
#endif
`;
export const scatterDefinitions = `
#if defined(SCATTER) || defined(SCATTER_RIM)
float scBoost() {
  float d = distance(vPositionW, scPlayer.xyz + vec3(0.0, 0.9, 0.0));
  return 1.0 + (scRimDir.w - 1.0) * (1.0 - smoothstep(scPlayer.w, scPlayer.w * 1.6, d));
}
#endif
#ifdef SCATTER_RIM
${surfaceRimGlsl()}
#endif
`;
// Before the lights. Sets up what each light adds to.
export const scatterBeforeLights = `
#ifdef SCATTER
vec3 scAcc = vec3(0.0);
vec3 scLc = vec3(0.0);
float scOn = 1.0;
#ifdef SCATTER_LAMPS
float scLamps = 1.0;
#else
float scLamps = 0.0;
#endif
// Only part of a plant's mesh is leaves (the trunks are not).
float scMask = 1.0;
#if defined(NATURE_LEAF) && defined(NATURE_DATA)
scMask = vNature.x > 0.5 && vNature.x < 1.5 ? 1.0 : 0.0;
#endif
#ifdef SCATTER_SKINMASK
// The procedural figure: skin is surface 0.
scMask = vCwSurf < 0.5 ? 1.0 : 0.0;
#endif
float scThin = 1.0;
#if defined(SCATTER_THIN) && defined(NORMAL)
{
  // Curvature: how fast the normal turns per metre on screen. Ears and
  // fingers turn in a centimetre or two, a head in ten. Light passes
  // through the tight curves and hardly at all through the rest.
  float k = length(fwidth(vNormalW)) / max(length(fwidth(vPositionW)), 1e-5);
  scThin = mix(1.0, smoothstep(28.0, 90.0, k), scWrap.w);
}
#else
scThin = 1.0 - 0.7 * scWrap.w;
#endif
#endif
`;
// One light's share: wrap past the terminator, light seen through
// towards the light, and light through a thin sheet from behind.
export const scatterLightFunction = `
#ifdef SCATTER
vec3 scatterLight(preLightingInfo p, vec3 lc, float sh, vec3 n, vec3 v, float thin) {
  float nl = p.NdotLUnclamped;
  float w = scTint.w;
  float wrap = max((nl + w) / (1.0 + w), 0.0) - max(nl, 0.0);
  vec3 lt = normalize(p.L + n * scLook.z);
  float vt = pow(clamp(dot(v, -lt), 0.0, 1.0), scLook.y) * scLook.x * thin;
  float back = max(-nl, 0.0) * scLook.w;
  float pass = mix(scMore.x, 1.0, sh);
  return lc * p.attenuation * pass * (wrap * scWrap.rgb + (vt + back) * scTint.rgb);
}
#endif
`;
// Hooks into the lights loop, as regular expressions on Babylon's PBR
// shader once its includes are in: the light's colour, which kind of light
// it is, and after its diffuse is added.
export const scatterLightHooks: Record<string, string> = {
  "!vec4 diffuse(\\d+)=light\\d+\\.vLightDiffuse;": `$0
#ifdef SCATTER
scLc = diffuse$1.rgb;
#endif
`,
  // The sky's hemispheric fill comes from everywhere: it does not pass
  // through anything.
  "!preInfo=computeHemisphericPreLightingInfo\\([^;]*\\);": `$0
#ifdef SCATTER
scOn = 0.0;
#endif
`,
  "!preInfo=computePointAndSpotPreLightingInfo\\([^;]*\\);": `$0
#ifdef SCATTER
scOn = scLamps;
#endif
`,
  "!diffuseBase\\+=info\\.diffuse\\*shadow;": `$0
#ifdef SCATTER
scAcc += scOn * scatterLight(preInfo, scLc, shadow, normalW, viewDirectionW, scThin);
scOn = 1.0;
#endif
`,
};
// After the lights, before the colour is put together.
export const scatterAfterLights = `
#ifdef SCATTER
finalDiffuse += scAcc * scMask * surfaceAlbedo.rgb * vLightingIntensity.x;
#endif
#ifdef SCATTER_RIM
{
  // Either way round: the imported models are mirrored, so their faces
  // may wind the other way.
  float rimNV = abs(dot(normalW, normalize(vEyePosition.xyz - vPositionW)));
  // Brighter on the side the sun or moon is on.
  float rimSide = 0.55 + 0.45 * clamp(dot(normalW, scRimDir.xyz) + 0.3, 0.0, 1.0);
  // Figures: one even edge, brightest on the player. The world
  // (scMore.y): a fresnel by roughness and metalness, tinted by metal.
  float rimMetal = 0.0;
#ifdef METALLICWORKFLOW
  rimMetal = clamp(reflectivityOut.metallic, 0.0, 1.0);
#endif
  vec3 rimEdge = mix(
    vec3(pow(1.0 - rimNV, scRim.w) * scBoost()),
    scSurfaceRim(rimNV, roughness, rimMetal, baseColor, abs(normalW.y)),
    scMore.y);
  finalEmissive += scRim.rgb * scMore.z * rimSide * rimEdge;
}
#endif
`;
