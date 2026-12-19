// What each part of a figure is made of, and the shader code that turns
// that into skin, linen, wool, leather, mail, plate, hair, straw and wood.
// Pure data and strings, so the table and the generated code can be tested
// without a renderer.

// Surface ids, in the order the figure's "surface" vertex buffer numbers
// them (see `surfaces` in figure.ts).
export const surfaceNames = [
  "skin",
  "cloth",
  "wool",
  "leather",
  "mail",
  "plate",
  "hair",
  "straw",
  "wood",
] as const;
export type SurfaceName = (typeof surfaceNames)[number];

export type SurfaceLook = {
  roughness: number;
  metallic: number;
  // Brightening at grazing angles: the fuzz on wool, the sheen on leather.
  sheen: number;
  // Strength of the fine relief in the normal.
  bump: number;
  // How far the pattern moves the outfit's colour, as a fraction.
  tone: number;
};

export const looks: Record<SurfaceName, SurfaceLook> = {
  skin: { roughness: 0.55, metallic: 0, sheen: 0.04, bump: 0.3, tone: 0.07 },
  cloth: { roughness: 0.9, metallic: 0, sheen: 0.08, bump: 1, tone: 0.09 },
  wool: { roughness: 0.95, metallic: 0, sheen: 0.22, bump: 1, tone: 0.16 },
  leather: { roughness: 0.6, metallic: 0, sheen: 0.12, bump: 0.7, tone: 0.14 },
  mail: { roughness: 0.4, metallic: 0.9, sheen: 0, bump: 1, tone: 0.1 },
  plate: { roughness: 0.25, metallic: 1, sheen: 0, bump: 0.35, tone: 0.06 },
  hair: { roughness: 0.5, metallic: 0, sheen: 0.1, bump: 0.8, tone: 0.24 },
  straw: { roughness: 0.85, metallic: 0, sheen: 0.06, bump: 0.8, tone: 0.26 },
  wood: { roughness: 0.7, metallic: 0, sheen: 0, bump: 0.6, tone: 0.22 },
};

// The look a figure had before it knew its materials, for a vertex with no
// known surface.
export const plain: SurfaceLook = {
  roughness: 0.72,
  metallic: 0,
  sheen: 0,
  bump: 0,
  tone: 0,
};

export function lookFor(id: number): SurfaceLook {
  const name = surfaceNames[Math.round(id)];
  return name ? looks[name] : plain;
}

const f = (x: number) => x.toFixed(3);

// The table as a GLSL function. Ids arrive as floats, so each branch takes
// everything below the next half step. GLSL ES 1.0 has no constant arrays.
export function looksGlsl() {
  const branch = (look: SurfaceLook) =>
    `{ a = vec4(${f(look.roughness)}, ${f(look.metallic)}, ${f(look.sheen)}, ${f(look.bump)}); t = ${f(look.tone)}; }`;
  const lines = surfaceNames.map(
    (name, i) =>
      `${i ? "  else " : "  "}if (s < ${f(i + 0.5)}) ${branch(looks[name])}`,
  );
  return `void cwLook(float s, out vec4 a, out float t) {
${lines.join("\n")}
  else ${branch(plain)}
}`;
}

const id = (name: SurfaceName) => f(surfaceNames.indexOf(name) + 0.5);

export const vertexDefinitions = `
#ifdef CWSURF
attribute float surface;
#ifdef CWREST
attribute vec3 rest;
#endif
varying float vCwSurf;
varying vec3 vCwRest;
#endif
`;
export const vertexMain = `
#ifdef CWSURF
vCwSurf = surface;
#ifdef CWREST
vCwRest = rest;
#else
// Skinning happens in the shader, so the vertex position is the rest pose.
vCwRest = position;
#endif
#endif
`;

export const fragmentExtension = `
#ifdef CWDERIV
#extension GL_OES_standard_derivatives : enable
#endif
`;

export function fragmentDefinitions() {
  return `
#ifdef CWSURF
varying float vCwSurf;
varying vec3 vCwRest;
${looksGlsl()}
float cwHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
// Value noise, 0 to 1.
float cwNoise(vec3 p) {
  vec3 i = floor(p), u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(
    mix(mix(cwHash(i), cwHash(i + vec3(1, 0, 0)), u.x),
        mix(cwHash(i + vec3(0, 1, 0)), cwHash(i + vec3(1, 1, 0)), u.x), u.y),
    mix(mix(cwHash(i + vec3(0, 0, 1)), cwHash(i + vec3(1, 0, 1)), u.x),
        mix(cwHash(i + vec3(0, 1, 1)), cwHash(i + vec3(1, 1, 1)), u.x), u.y),
    u.z);
}
float cwFbm(vec3 p) {
  return 0.5 * cwNoise(p) + 0.3 * cwNoise(p * 2.03 + 7.1) + 0.2 * cwNoise(p * 4.17 + 3.3);
}
// A pattern whose period spans fewer than about two pixels would shimmer:
// it fades to its average first.
float cwFade(float period, float px) {
  return 1.0 - smoothstep(0.12, 0.45, px / period);
}
// Plain weave: threads that pass over and under one another, 0 to 1.
float cwWeave(vec2 uv) {
  vec2 i = floor(uv), u = fract(uv);
  float a = sin(3.14159 * u.y) * (0.55 + 0.45 * sin(3.14159 * u.x));
  float b = sin(3.14159 * u.x) * (0.55 + 0.45 * sin(3.14159 * u.y));
  return mix(a, b, mod(i.x + i.y, 2.0));
}
// Riveted mail: rings on two interleaved lattices, so each ring links into
// its neighbours. Height of the wire, 0 in the gaps.
float cwRing(vec2 uv) {
  vec2 u = fract(uv) - 0.5;
  return 1.0 - smoothstep(0.0, 0.13, abs(length(u) - 0.33));
}
float cwRings(vec2 uv) {
  return max(cwRing(uv), cwRing(uv + vec2(0.5, 0.5)) * 0.85);
}
#endif
`;
}

// Runs once the outfit colour is known, before the lights: moves the
// albedo, the normal, and the metallic and roughness the lights will use.
export const fragmentSurface = `
vec4 cwReflectivity = vReflectivityColor;
#ifdef CWSURF
float cwS = floor(vCwSurf + 0.5);
vec4 cwL;
float cwTone;
cwLook(cwS, cwL, cwTone);
vec3 cwP = vCwRest;
#ifdef CWDERIV
vec3 cwDx = dFdx(cwP), cwDy = dFdy(cwP);
// Metres of the rest pose under one pixel.
float cwPx = max(length(cwDx), length(cwDy));
vec3 cwN = cross(cwDx, cwDy);
cwN = dot(cwN, cwN) > 1e-14 ? normalize(cwN) : vec3(0.0, 0.0, 1.0);
#else
float cwPx = length(vPositionW - vEyePosition.xyz) * 0.0013;
vec3 cwN = normalW;
#endif
// Projections blended by the rest-pose facing, for the woven patterns.
vec3 cwW = pow(abs(cwN), vec3(4.0));
cwW /= cwW.x + cwW.y + cwW.z + 1e-4;
// Mottling over a hand's width or so: reads from any distance.
float cwBroad = cwFbm(cwP * 9.0);
float cwCol = (cwBroad - 0.5) * 1.4;
vec3 cwTint = vec3(1.0);
float cwH = 0.0;
float cwRough = 0.0;
float cwMetal = 1.0;
float cwPorous = 0.0;
if (cwS < ${id("skin")}) {
  // Warmer, redder where blood shows; pores far too fine to see but up close.
  cwTint = mix(vec3(0.97, 1.0, 1.02), vec3(1.06, 0.96, 0.93), cwBroad);
  float pores = cwNoise(cwP * 700.0);
  cwH = pores * 0.00025 * cwFade(0.0015, cwPx);
  cwRough = (pores - 0.5) * 0.12;
} else if (cwS < ${id("cloth")}) {
  float per = 0.0045;
  float wv = cwW.x * cwWeave(cwP.zy / per) + cwW.y * cwWeave(cwP.xz / per) + cwW.z * cwWeave(cwP.xy / per);
  float fade = cwFade(per, cwPx);
  float slub = cwNoise(cwP * vec3(40.0, 260.0, 40.0));
  cwCol += (wv - 0.5) * 0.6 * fade + (slub - 0.5) * 0.5;
  cwH = (wv - 0.5) * per * 0.14 * fade;
  // Grime gathers at the hem and the knees.
  cwTint *= mix(vec3(0.82, 0.8, 0.76), vec3(1.0), smoothstep(0.05, 0.6, cwP.y + (cwBroad - 0.5) * 0.25));
  cwPorous = 1.0;
} else if (cwS < ${id("wool")}) {
  float fuzz = cwFbm(cwP * 160.0);
  float knit = cwNoise(cwP * vec3(220.0, 110.0, 220.0));
  float fade = cwFade(0.01, cwPx);
  cwCol += (fuzz - 0.5) * 0.9 * fade + (knit - 0.5) * 0.5 * cwFade(0.006, cwPx);
  cwH = (fuzz - 0.5) * 0.0012 * fade;
  cwTint *= mix(vec3(0.85, 0.83, 0.8), vec3(1.0), smoothstep(0.05, 0.6, cwP.y + (cwBroad - 0.5) * 0.25));
  cwPorous = 1.0;
} else if (cwS < ${id("leather")}) {
  float grain = cwNoise(cwP * 520.0);
  float creases = cwNoise(cwP * vec3(60.0, 18.0, 60.0));
  cwH = (grain - 0.5) * 0.0003 * cwFade(0.0025, cwPx) - smoothstep(0.42, 0.5, creases) * smoothstep(0.58, 0.5, creases) * 0.0006;
  // Rubbed lighter and smoother along edges and where it wears.
  float wear = smoothstep(0.55, 0.8, cwFbm(cwP * 22.0));
#ifdef CWDERIV
  float bend = length(fwidth(normalW)) / max(length(fwidth(vPositionW)), 1e-5);
  wear = max(wear, smoothstep(10.0, 40.0, bend) * 0.5);
#endif
  cwTint *= 1.0 + wear * vec3(0.3, 0.26, 0.2);
  cwRough = -wear * 0.14 + (grain - 0.5) * 0.1;
  cwCol += (grain - 0.5) * 0.3;
  cwPorous = 0.6;
} else if (cwS < ${id("mail")}) {
  float per = 0.011;
  vec2 rowsX = cwP.zy / per, rowsY = cwP.xz / per, rowsZ = cwP.xy / per;
  float ring = cwW.x * cwRings(rowsX) + cwW.y * cwRings(rowsY) + cwW.z * cwRings(rowsZ);
  float fade = cwFade(per, cwPx);
  // Far off the rings blur to wire over dark padding.
  float cover = mix(0.72, ring, fade);
  cwTint *= mix(0.18, 1.0, cover);
  cwMetal = mix(0.35, 1.0, cover);
  cwRough = mix(0.25, 0.0, cover) + (cwBroad - 0.5) * 0.2;
  cwH = ring * per * 0.18 * fade;
} else if (cwS < ${id("plate")}) {
  // Fine scratches across the steel, mostly one way, and broad smudges.
  float scratch = cwNoise(cwP * vec3(320.0, 10.0, 320.0) + cwNoise(cwP * 30.0) * 4.0);
  float line = smoothstep(0.8, 0.9, scratch) * cwFade(0.006, cwPx);
  float smudge = cwFbm(cwP * 14.0);
  cwRough = line * 0.2 + (smudge - 0.5) * 0.22 + 0.04;
  cwTint *= 1.0 + line * 0.15 - smoothstep(0.6, 0.9, smudge) * 0.12;
  cwH = -line * 0.00006;
  cwCol *= 0.5;
} else if (cwS < ${id("hair")}) {
  float strands = cwNoise(cwP * vec3(380.0, 9.0, 380.0));
  float clumps = cwNoise(cwP * vec3(70.0, 4.0, 70.0));
  float fade = cwFade(0.003, cwPx);
  cwCol += (strands - 0.5) * 0.9 * fade + (clumps - 0.5) * 0.6;
  cwH = (strands - 0.5) * 0.00035 * fade + (clumps - 0.5) * 0.0008;
  cwRough = (0.5 - strands) * 0.15;
} else if (cwS < ${id("straw")}) {
  // Stalks along the length, bleached unevenly.
  float stalks = cwNoise(cwP * vec3(300.0, 12.0, 300.0) + cwNoise(cwP * 25.0) * 2.0);
  float fade = cwFade(0.004, cwPx);
  cwCol += (stalks - 0.5) * 1.1 * fade;
  cwTint *= mix(vec3(0.92, 0.9, 0.8), vec3(1.06, 1.04, 0.96), stalks);
  cwH = (stalks - 0.5) * 0.0006 * fade;
  cwPorous = 1.0;
} else if (cwS < ${id("wood")}) {
  // Growth rings, warped, running along the length.
  float warp = cwNoise(cwP * vec3(6.0, 1.5, 6.0)) * 2.5;
  float rings = fract(length(cwP.xz) * 140.0 + cwP.y * 3.0 + warp);
  float late = smoothstep(0.65, 0.95, rings);
  float fade = cwFade(0.005, cwPx);
  cwCol += (0.25 - late) * 0.9 * fade + (cwNoise(cwP * vec3(200.0, 8.0, 200.0)) - 0.5) * 0.4;
  cwH = -late * 0.0002 * fade;
  cwRough = late * 0.08;
  cwPorous = 0.5;
}
// Steel reflects at least about 40% whatever its finish: keep the outfit's
// hue for blued or blackened metal, but no darker than that.
if (cwL.y > 0.5) {
  float lum = dot(surfaceAlbedo, vec3(0.2126, 0.7152, 0.0722));
  surfaceAlbedo = mix(vec3(lum), surfaceAlbedo, 0.3) * max(1.0, 0.4 / max(lum, 0.01));
}
// Grazing fuzz on cloth, the sheen of leather.
float cwNV = max(dot(normalW, normalize(vEyePosition.xyz - vPositionW)), 0.0);
float cwSheen = cwL.z * pow(1.0 - cwNV, 3.0);
// Rain darkens what soaks it up and slicks everything.
float cwWet = cwCharLight.y;
surfaceAlbedo *= cwTint * max(1.0 + cwTone * 2.0 * cwCol, 0.2) * (1.0 + cwSheen) * (1.0 - 0.22 * cwWet * cwPorous);
surfaceAlbedo = clamp(surfaceAlbedo, 0.0, 1.0);
float cwRoughness = clamp(cwL.x + cwRough, 0.08, 1.0);
cwReflectivity.r = clamp(cwL.y * cwMetal, 0.0, 1.0);
// A night sky gives steel little to mirror: let more of it scatter the
// lamps and moonlight, so armour still reads as grey metal.
cwReflectivity.r *= 1.0 - 0.4 * cwCharLight.x;
#ifndef REFLECTION
// With no sky to mirror, bare metal would render black: let some of it
// scatter light instead.
cwReflectivity.r *= 0.6;
#endif
cwReflectivity.g = mix(cwRoughness, cwRoughness * 0.6, cwWet);
#if defined(CWDETAIL) && defined(CWDERIV)
// Relief without tangents: bend the normal by the screen-space slope of
// the height (Mikkelsen's surface gradient).
{
  float h = cwH * cwL.w;
  vec3 dpdx = dFdx(vPositionW), dpdy = dFdy(vPositionW);
  vec3 r1 = cross(dpdy, normalW), r2 = cross(normalW, dpdx);
  float det = dot(dpdx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  vec3 bent = abs(det) * normalW - grad;
  if (dot(bent, bent) > 1e-20) normalW = normalize(bent);
}
#endif
#endif
`;

// After the lights: a faint cool rim at night, so figures keep their outline
// against dark streets.
export const fragmentRim = `
{
  float rimNV = max(dot(normalW, normalize(vEyePosition.xyz - vPositionW)), 0.0);
  finalEmissive += cwCharLight.x * cwCharLight.z * pow(1.0 - rimNV, 3.0) * vec3(0.55, 0.66, 0.95);
}
`;
