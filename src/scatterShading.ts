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

export const scatterKinds = ["skin", "hair", "leaf", "cloth", "wear"] as const;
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

// Shader code. Uniforms, all vec4:
// scLook: through, power, distortion, sheet
// scTint: tint rgb, wrap
// scWrap: wrap tint rgb, thin
// scMore: floor, unused, rim factor, unused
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
  float rimEdge = pow(1.0 - rimNV, scRim.w);
  // Brighter on the side the sun or moon is on.
  float rimSide = 0.55 + 0.45 * clamp(dot(normalW, scRimDir.xyz) + 0.3, 0.0, 1.0);
  finalEmissive += scRim.rgb * scMore.z * rimEdge * rimSide * scBoost();
}
#endif
`;
