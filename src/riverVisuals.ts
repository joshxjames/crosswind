import {
  Color3,
  Constants,
  MaterialPluginBase,
  Mesh,
  MirrorTexture,
  PBRMaterial,
  Plane,
  RawTexture,
  Texture,
  VertexData,
  type AbstractMesh,
  type Material,
  type MaterialDefines,
  type Scene,
  type UniformBuffer,
} from "@babylonjs/core";
import { heightAt, river, riverDistance, riverSlope, riverZ } from "./nature";
import { current, downstream } from "./river";
import type { Quality } from "./quality";
import { foamTile } from "./waterTextures";
import { bridges } from "./riverside";
import { hazeLike } from "./natureVisuals";

// The river south of the town, drawn as flowing water (src/river.ts for
// the water itself, src/nature.ts for its course).
//
// The surface is a flat sheet at the river's level following the course,
// wide enough to run under the banks, which cover its edges. Each vertex
// carries where it lies across the river and how far downstream, the depth
// of the bed under it (from the terrain's height) and the speed of the
// current there, and the way downstream. With those the shader draws:
//
// - Ripples that flow. Two layers of the ripple normal map are laid along
//   the river, across and downstream, and slid downstream at the current's
//   own speed, quicker in the middle than at the banks. Sliding by
//   different speeds across the river would shear the pattern without end,
//   so each layer is two copies on a short cycle, each reset while the
//   other is shown (a flow map's usual trick). Standing waves stand still
//   over the fast water, where the current breaks over the bed.
// - Depth. Light runs through the water down to the bed along the
//   refracted view: the shallows are clear and show the bed, the middle a
//   darker green-blue. Foam laces the shallows at the banks, streams off
//   anything standing in the river, and streaks the fastest water.
// - Reflection, by fresnel, as the tank's (src/waterVisuals.ts): the
//   captured sky on Medium, a planar mirror of what stands nearby on High
//   and Ultra (the river lies at one level, so one mirror serves all of
//   it), the sky's two colours on Low; and a sparkle of sun glints.
// - From below, Snell's window: the sky overhead, and beyond it the water
//   mirrored darkly back.
//
// The river is five kilometres long, so it is drawn twice over: a coarse
// sheet for its whole length, cheaply shaded, and near the camera fine
// pieces with every layer, the coarse sheet leaving a gap where they lie.
// The caustics on the bed are the tank's plugin, which also knows the
// river's course (riverGlsl below), attached to the terrain.

// The course in closed form, as src/nature.ts riverZ has it, for the
// shaders: z = centre + sum of a sin(x / b + c). A unit test holds the two
// together.
export const course = {
  centre: -238,
  terms: [
    [34, 190, 0.6],
    [14, 71, 2.1],
  ] as const,
};
// The sheet: how far it reaches either side of the middle, how long it runs
// east and west, the pieces it is cut into near the camera, and its
// spacing along (near and far) and the vertices across.
export const sheet = {
  reach: river.half + 4,
  extent: 19 * 144,
  piece: 144,
  near: 3,
  far: 12,
  acrossNear: 13,
  acrossFar: 7,
  // Pieces either side of the camera's drawn in full, and how near the
  // river the camera must be for any of them.
  around: 2,
  nearby: 500,
};
// The mirror shows what stands within this of the nearest river bank,
// small things only nearer, and fades out between these distances of the
// camera from the river.
const mirrorReach = 40,
  smallReach = 14,
  smallSize = 1.2,
  mirrorNear = 70,
  mirrorFar = 110;
// Things standing in the river the shader foams round at once.
export const obstacleCount = 6;
// Footprints on the ground, as src/riverside.ts gives its piers.
export type Obstacle = { x0: number; x1: number; z0: number; z1: number };

// GLSL for the course: its middle and slope at x, and the distance across
// from the middle, as src/nature.ts riverZ, riverSlope and riverDistance.
export const riverGlsl = (() => {
  const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
  const z = course.terms
    .map(([a, b, c]) => `${f(a)}*sin(x/${f(b)}+${f(c)})`)
    .join("+");
  const s = course.terms
    .map(([a, b, c]) => `${f(a / b)}*cos(x/${f(b)}+${f(c)})`)
    .join("+");
  return `
float riverMid(float x){return ${f(course.centre)}+${z};}
float riverSlopeAt(float x){return ${s};}
float riverAcross(vec2 p){float s=riverSlopeAt(p.x);return abs(p.y-riverMid(p.x))*inversesqrt(1.+s*s);}
`;
})();

// Length along the river's middle from its eastern end to x, by a table
// filled once (the course is a function of x, so x orders it).
const lengthStep = 1.5;
let lengths: Float64Array | undefined;
export function courseLength(x: number) {
  const e = sheet.extent + 12;
  if (!lengths) {
    const n = Math.ceil((2 * e) / lengthStep) + 1;
    lengths = new Float64Array(n);
    for (let i = 1; i < n; i++) {
      const mid = -e + (i - 0.5) * lengthStep;
      lengths[i] = lengths[i - 1] + lengthStep * Math.hypot(1, riverSlope(mid));
    }
  }
  const t = Math.min(Math.max((x + e) / lengthStep, 0), lengths.length - 1.001),
    i = Math.floor(t),
    k = t - i;
  return lengths[i] + (lengths[i + 1] - lengths[i]) * k;
}
// Metres downstream at x: the river flows west, so it grows as x falls.
export const downstreamAt = (x: number) => -courseLength(x);
// The point `across` metres from the middle at x, square to the course
// (positive to the north).
export function acrossPoint(x: number, across: number) {
  const s = riverSlope(x),
    n = Math.hypot(1, s);
  return { x: x - (across * s) / n, z: riverZ(x) + across / n };
}
// A stretch of the sheet from x0 to x1 (x1 > x0) at the given spacing,
// with `count` vertices across. Per vertex: position, normal, the river's
// own coordinates (across, downstream, bed depth, current speed) and the
// way downstream on the ground.
export function strip(x0: number, x1: number, step: number, count: number) {
  const along = Math.max(1, Math.round((x1 - x0) / step));
  const positions: number[] = [],
    normals: number[] = [],
    flow: number[] = [],
    way: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= along; i++) {
    const x = x0 + ((x1 - x0) * i) / along,
      down = downstreamAt(x),
      d = downstream(x);
    for (let j = 0; j < count; j++) {
      const a = -sheet.reach + (2 * sheet.reach * j) / (count - 1),
        p = acrossPoint(x, a),
        c = current(p.x, p.z);
      positions.push(p.x, river.level, p.z);
      normals.push(0, 1, 0);
      flow.push(
        a,
        down,
        river.level - heightAt(p.x, p.z),
        Math.hypot(c.x, c.z),
      );
      way.push(d.x, d.z);
    }
  }
  for (let i = 0; i < along; i++)
    for (let j = 0; j < count - 1; j++) {
      const a = i * count + j,
        b = a + count;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  return { positions, normals, flow, way, indices };
}
// The pieces drawn in full for a camera at (x, z): their indices, first
// and last, or none when the river is far off. Piece k runs from
// -extent + k * piece.
export function nearPieces(x: number, z: number) {
  const count = Math.ceil((2 * sheet.extent) / sheet.piece);
  if (riverDistance(x, z) > sheet.nearby) return;
  const k = Math.floor((x + sheet.extent) / sheet.piece);
  const first = Math.max(0, k - sheet.around),
    last = Math.min(count - 1, k + sheet.around);
  if (first > last) return;
  return { first, last };
}
export const pieceStart = (k: number) => -sheet.extent + k * sheet.piece;

// Values the river's shader reads, refreshed once a frame.
const shared = {
  time: 0,
  rain: 0,
  mirrorWeight: 0,
  horizon: [0.6, 0.7, 0.8] as readonly number[],
  zenith: [0.3, 0.45, 0.7] as readonly number[],
  sun: [0, 1, 0, 0] as readonly number[],
  sunColour: [1, 1, 1] as readonly number[],
  rings: [] as { x: number; z: number; t: number; amp: number }[],
  // Downstream span the fine pieces cover, which the coarse sheet leaves.
  gap: [0, 0],
  obstacles: [] as Obstacle[],
};
class RiverSurface extends MaterialPluginBase {
  mirror?: MirrorTexture;
  lite = false;
  constructor(
    material: Material,
    private far: boolean,
    private normals: Texture,
    private foam: Texture,
  ) {
    super(material, "RiverSurface", 210, {
      RIVER: false,
      RIVER_FAR: false,
      RIVER_LITE: false,
      RIVER_MIRROR: false,
    });
    this._enable(true);
    this.doNotSerialize = true;
  }
  override getClassName() {
    return "RiverSurface";
  }
  override isCompatible(language: number) {
    return language === 0;
  }
  override prepareDefines(defines: MaterialDefines) {
    defines["RIVER"] = true;
    defines["RIVER_FAR"] = this.far;
    defines["RIVER_LITE"] = this.lite;
    defines["RIVER_MIRROR"] = !this.far && !!this.mirror;
  }
  setMirror(mirror: MirrorTexture | undefined) {
    if (this.mirror === mirror) return;
    this.mirror = mirror;
    this.markAllDefinesAsDirty();
  }
  setLite(lite: boolean) {
    if (this.lite === lite) return;
    this.lite = lite;
    this.markAllDefinesAsDirty();
  }
  override getAttributes(attributes: string[]) {
    attributes.push("riverFlow", "riverWay");
  }
  override getSamplers(samplers: string[]) {
    samplers.push("rvNormal", "rvFoam", "rvMirror");
  }
  override isReadyForSubMesh() {
    return this.normals.isReady() && this.foam.isReady();
  }
  override getUniforms() {
    const names = ["rvTime", "rvSkyLow", "rvSkyHigh", "rvSun", "rvSunColour"];
    names.push("rvGap");
    for (let i = 0; i < 4; i++) names.push("rvRing" + i);
    for (let i = 0; i < obstacleCount; i++) names.push("rvStone" + i);
    return {
      ubo: names.map((name) => ({ name, size: 4, type: "vec4" })),
      fragment: names.map((n) => `uniform vec4 ${n};`).join("\n"),
    };
  }
  override bindForSubMesh(ubo: UniformBuffer) {
    ubo.updateFloat4(
      "rvTime",
      shared.time,
      shared.rain,
      this.far ? 0 : shared.mirrorWeight,
      0.04,
    );
    const [hr, hg, hb] = shared.horizon,
      [zr, zg, zb] = shared.zenith;
    ubo.updateFloat4("rvSkyLow", hr, hg, hb, 1);
    ubo.updateFloat4("rvSkyHigh", zr, zg, zb, 0);
    const [sx, sy, sz, sk] = shared.sun,
      [cr, cg, cb] = shared.sunColour;
    ubo.updateFloat4("rvSun", sx, sy, sz, sk);
    ubo.updateFloat4("rvSunColour", cr, cg, cb, 0);
    ubo.updateFloat4("rvGap", shared.gap[0], shared.gap[1], 0, 0);
    for (let i = 0; i < 4; i++) {
      const r = this.far ? undefined : shared.rings[i];
      if (r) ubo.updateFloat4("rvRing" + i, r.x, r.z, r.t, r.amp);
      else ubo.updateFloat4("rvRing" + i, 0, 0, -99, 0);
    }
    for (let i = 0; i < obstacleCount; i++) {
      const o = shared.obstacles[i];
      if (o)
        ubo.updateFloat4(
          "rvStone" + i,
          (o.x0 + o.x1) / 2,
          (o.z0 + o.z1) / 2,
          (o.x1 - o.x0) / 2,
          (o.z1 - o.z0) / 2,
        );
      else ubo.updateFloat4("rvStone" + i, 0, 0, 0, 0);
    }
    ubo.setTexture("rvNormal", this.normals);
    ubo.setTexture("rvFoam", this.foam);
    if (this.mirror) ubo.setTexture("rvMirror", this.mirror);
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: `
#ifdef RIVER
attribute vec4 riverFlow;
attribute vec2 riverWay;
varying vec4 vRiverFlow;
varying vec2 vRiverWay;
#endif`,
        CUSTOM_VERTEX_MAIN_END: `
#ifdef RIVER
vRiverFlow = riverFlow;
vRiverWay = riverWay;
#endif`,
      };
    if (shaderType !== "fragment") return null;
    const rings = Array.from(
      { length: 4 },
      (_, i) => `w += rvRing(p, rvRing${i}, t);`,
    ).join("\n    ");
    const stones = Array.from(
      { length: obstacleCount },
      (_, i) => `rvStones += rvStone(p, rvStone${i}, dn);`,
    ).join("\n");
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef RIVER
varying vec4 vRiverFlow;
varying vec2 vRiverWay;
uniform sampler2D rvNormal;
uniform sampler2D rvFoam;
#ifdef RIVER_MIRROR
uniform sampler2D rvMirror;
#endif
// One layer of ripples carried downstream: the slope of the normal map at
// q (across, downstream, in texture units), slid by shift texture units a
// second. Two copies on a cycle of P seconds, each faded out as it jumps
// back, so the pattern never stretches however the speed varies across.
vec2 rvFlow(vec2 q, float shift, float t, float P, vec2 jump) {
  float a = fract(t / P), b = fract(t / P + .5);
  vec2 na = texture2D(rvNormal, q - vec2(0., shift * a * P)).xy * 2. - 1.;
  vec2 nb = texture2D(rvNormal, q - vec2(0., shift * b * P) + jump).xy * 2. - 1.;
  float w = 1. - abs(1. - 2. * a);
  return (na * w + nb * (1. - w)) * inversesqrt(w * w + (1. - w) * (1. - w));
}
// The foam's lace carried the same way.
float rvLace(vec2 q, float shift, float t, float P) {
  float a = fract(t / P), b = fract(t / P + .5);
  float la = texture2D(rvFoam, q - vec2(0., shift * a * P)).r;
  float lb = texture2D(rvFoam, q - vec2(0., shift * b * P) + vec2(.37, .61)).r;
  float w = 1. - abs(1. - 2. * a);
  return mix(lb, la, w);
}
#ifndef RIVER_FAR
vec2 rvRing(vec2 p, vec4 r, float t) {
  float age = t - r.z;
  if (age < 0. || age > 3.5) return vec2(0.);
  vec2 d = p - r.xy;
  float l = length(d) + 1e-4;
  float x = l - .25 - age * 1.25;
  float env = exp(-x * x * 5.) * exp(-age * 1.1) * r.w * smoothstep(0., .25, age);
  return d / l * sin(x * 15.) * env * .35;
}
float rvHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
vec2 rvDrops(vec2 p, float t) {
  vec2 s = vec2(0.);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * 3.1 + float(k) * vec2(.37, .71);
    vec2 c = floor(q);
    float h = rvHash(c + float(k) * 17.);
    vec2 o = vec2(fract(h * 13.7), fract(h * 71.3)) * .6 + .2;
    float ph = fract(t * .9 + h);
    vec2 d = fract(q) - o;
    float l = length(d) + 1e-4;
    float x = l - ph * .45;
    s += d / l * sin(x * 70.) * exp(-x * x * 500.) * (1. - ph) * .5;
  }
  return s;
}
// Foam round something standing in the river (a pier's footprint: its
// middle and half sizes), trailing off downstream of it in a widening wake.
float rvStone(vec2 p, vec4 s, vec2 dn) {
  if (s.z <= 0.) return 0.;
  vec2 d = p - s.xy;
  float r = length(max(abs(d) - s.zw, 0.));
  if (r > 30.) return 0.;
  vec2 ac = vec2(dn.y, -dn.x);
  float ext = abs(dn.x) * s.z + abs(dn.y) * s.w, span = abs(ac.x) * s.z + abs(ac.y) * s.w;
  float along = dot(d, dn) - ext, side = abs(dot(d, ac));
  float ring = exp(-r * 2.2);
  float wake = along > 0. ? exp(-along * .09) * (1. - smoothstep(span * .5, span * 1.1 + along * .22, side)) : 0.;
  return ring + wake * .45;
}
#endif
#endif
`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
#ifdef RIVER_FAR
// The fine pieces near the camera draw this stretch.
if (vRiverFlow.y > rvGap.x && vRiverFlow.y < rvGap.y) discard;
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
#ifdef RIVER
vec3 rvToEye = vEyePosition.xyz - vPositionW;
float rvDist = length(rvToEye);
vec3 rvV = rvToEye / max(rvDist, 1e-4);
bool rvBelow = vEyePosition.y < vPositionW.y;
float rvFoamK = 0.;
float rvAbsorb;
// Whether there is water here at all: none where the bed stands at the
// surface (a film over the ground), nor past the sheet's edges under low
// ground beyond the banks.
float rvWet;
{
  float t = rvTime.x;
  vec2 dn = normalize(vRiverWay);
  vec2 ac = vec2(dn.y, -dn.x);
  vec2 q = vRiverFlow.xy;
  float depth = vRiverFlow.z;
  float speed = vRiverFlow.w;
  float fast = clamp(speed / 1.2, 0., 1.);
  // Full detail only near: beyond, one layer and calmer water.
  float rvNear = 1. - smoothstep(110., 260., rvDist);
  vec2 g = rvFlow(q * vec2(.19, .15), speed * .15, t, 2.3, vec2(0.));
#if !defined(RIVER_FAR) && !defined(RIVER_LITE)
  if (rvNear > 0.) {
    g += rvFlow(q * vec2(.43, .37) + vec2(.31, .17), speed * .37 * .9, t + .7, 1.6, vec2(.5)) * .65 * rvNear;
    // Standing waves where the fast water breaks over the bed: ridges
    // across the flow that stay where they are.
    float n0 = texture2D(rvFoam, q * vec2(.021, .013)).g;
    float stand = smoothstep(.52, .72, n0) * smoothstep(.45, 1., fast) * rvNear;
    g.y += cos(q.y * 2.2 + n0 * 14.) * .22 * stand;
  }
#endif
  g *= mix(.15, .32, fast);
  vec2 p = vPositionW.xz;
#ifndef RIVER_FAR
  {
    // Rings where a swimmer stirs the water, and raindrops; these are in
    // world directions already.
    vec2 w = vec2(0.);
    ${rings}
#ifndef RIVER_LITE
    w += rvDrops(p, t) * rvTime.y;
#endif
    g += vec2(dot(w, ac), dot(w, dn));
  }
#endif
  g *= 1. - .7 * smoothstep(15., 120., rvDist);
  vec2 gw = g.x * ac + g.y * dn;
  normalW = normalize(vec3(gw.x, 1., gw.y));
  // Foam: lacing the shallows at the banks, off anything standing in the
  // river, and in faint streaks down the fastest water.
  float mask = (1. - smoothstep(.05, .28, depth)) * smoothstep(.02, .06, depth) * .8;
#ifndef RIVER_FAR
  float rvStones = 0.;
  ${stones}
  mask += rvStones;
#endif
  float rvPatch = texture2D(rvFoam, q * vec2(.05, .018) - vec2(0., speed * .018 * t)).b;
  mask += smoothstep(.75, 1.1, fast) * smoothstep(.55, .8, rvPatch) * .55;
  mask = clamp(mask, 0., 1.);
  vec2 warp = texture2D(rvFoam, q * vec2(.07, .03)).gb - .5;
  float lace = rvLace(q * vec2(.42, .11) + warp * 1.3, speed * .11, t, 3.1);
  float detail = 1. - smoothstep(60., 200., rvDist);
  lace = mix(.42, lace, detail);
  rvFoamK = smoothstep(1.2 - mask * .8, 1.36 - mask * .8, lace) * mask;
  rvFoamK *= mix(1., smoothstep(.25, .6, texture2D(rvFoam, q * vec2(.09, .035)).g), detail);
  if (rvBelow) {
    float window = smoothstep(.6, .75, abs(rvV.y));
    rvAbsorb = mix(.96, .2, window);
    surfaceAlbedo = vec3(.025, .1, .09);
  } else {
    // How far the light runs through the water to the bed under this
    // point, along the refracted view.
    vec3 r = refract(-rvV, normalW, .75);
    float path = max(depth, 0.) / max(-r.y, .12);
    rvAbsorb = 1. - exp(-path * .6);
    // Clear, faintly peaty shallows over the bed; a dark green-blue in the
    // deep middle.
    vec3 shallow = mix(vec3(.09, .16, .1), vec3(.05, .17, .14), smoothstep(.2, 1., depth));
    surfaceAlbedo = mix(shallow, vec3(.006, .032, .036), rvAbsorb);
    surfaceAlbedo = mix(surfaceAlbedo, vec3(.5, .54, .53), rvFoamK);
    rvAbsorb = max(rvAbsorb, rvFoamK * .85);
  }
  rvWet = smoothstep(-.01, .04, depth) * (1. - smoothstep(${(sheet.reach - 2).toFixed(1)}, ${sheet.reach.toFixed(1)}, abs(q.x)));
}
alpha = mix(.06, .97, rvAbsorb) * rvWet;
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef RIVER
{
  vec3 n = rvBelow ? -normalW : normalW;
  float cosV = clamp(dot(n, rvV), 0., 1.);
  // Schlick's fresnel for water; from below, total internal reflection
  // outside Snell's window.
  float F = .02 + .98 * pow(1. - cosV, 5.);
  if (rvBelow) F = 1. - smoothstep(.6, .75, cosV) * .97;
  F *= (1. - rvFoamK) * rvWet;
  vec3 rd = reflect(-rvV, n);
  vec3 sky = mix(rvSkyLow.rgb, rvSkyHigh.rgb, clamp(rd.y * 1.4, 0., 1.)) * F;
  vec3 refl = sky;
#ifdef REFLECTION
  refl = finalRadianceScaled * 1.3 * (1. - rvFoamK) + sky * .15;
  finalRadianceScaled = vec3(0.);
#endif
#ifdef RIVER_MIRROR
  if (rvTime.z > 0.) {
    vec4 clip = viewProjection * vec4(vPositionW, 1.);
    vec2 uv = clip.xy / clip.w * .5 + .5;
    uv += normalW.xz * rvTime.w / (1. + rvDist * .04);
    vec3 m = texture2D(rvMirror, clamp(uv, .002, .998)).rgb * F;
    // Out to the captured sky far off, where the mirror holds only the
    // nearby banks.
    refl = mix(refl, m, rvTime.z * (1. - smoothstep(120., 220., rvDist)));
  }
#endif
  if (rvBelow) refl = mix(surfaceAlbedo * .5, sky * 1.6, smoothstep(.6, .75, cosV));
  vec3 body = finalDiffuse + finalAmbient;
#ifdef REFLECTION
  body += finalIrradiance;
  finalIrradiance = vec3(0.);
#endif
  vec3 glint = vec3(0.);
#ifdef SPECULARTERM
  glint = finalSpecularScaled * (1. - rvFoamK);
  finalSpecularScaled = vec3(0.);
#endif
  // Sun glints: a tight, bright highlight off the ripples' facets, only
  // where the sun reaches.
  if (!rvBelow && rvSun.w > 0.) {
    float shade = 1.;
#ifndef UNLIT
    shade = numLights > .5 ? clamp(aggShadow * numLights - (numLights - 1.), 0., 1.) : 1.;
#endif
    float sp = pow(max(dot(rd, rvSun.xyz), 0.), 700.);
    glint += rvSunColour.rgb * sp * rvSun.w * shade * (1. - rvFoamK);
  }
  refl *= rvWet;
  glint *= rvWet;
  float a0 = alpha;
  float a = clamp(F + (1. - F) * a0, .001, 1.);
  finalDiffuse = (refl + glint + (1. - F) * body * a0) / a;
  finalAmbient = vec3(0.);
  alpha = clamp(a + dot(glint, vec3(.3, .59, .11)), 0., 1.);
}
#endif
`,
    };
  }
}
function texture(scene: Scene, name: string, data: Uint8Array, size: number) {
  const t = RawTexture.CreateRGBATexture(
    data,
    size,
    size,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  t.name = name;
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 8;
  return t;
}
function sheetMesh(scene: Scene, name: string, part: ReturnType<typeof strip>) {
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = part.positions;
  vd.normals = part.normals;
  vd.indices = part.indices;
  vd.applyToMesh(m);
  m.setVerticesData("riverFlow", new Float32Array(part.flow), false, 4);
  m.setVerticesData("riverWay", new Float32Array(part.way), false, 2);
  m.isPickable = false;
  m.freezeWorldMatrix();
  return m;
}
export type MirrorCheck = (
  mirror: MirrorTexture,
  meshes: AbstractMesh[],
) => boolean;
export function createRiver(
  scene: Scene,
  options: {
    // The ripple normal map, shared with the tank.
    normals: Texture;
    // Whether the mirror's shader variants are built for these meshes
    // (src/waterVisuals.ts).
    mirrorReady: MirrorCheck;
    // Meshes never drawn in the river's mirror (the other water).
    skip: (m: AbstractMesh) => boolean;
  },
) {
  const foam = texture(scene, "river foam", foamTile(128, 10), 128);
  function material(name: string, far: boolean) {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.White();
    m.metallic = 0;
    m.roughness = 0.07;
    m.alpha = 0.99;
    m.backFaceCulling = false;
    m.environmentIntensity = 1;
    m.useRadianceOverAlpha = false;
    m.useSpecularOverAlpha = false;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    const plugin = new RiverSurface(m, far, options.normals, foam);
    hazeLike(m);
    return { m, plugin };
  }
  const near = material("river", false),
    far = material("river far", true);
  // The whole river, coarse.
  const whole = sheetMesh(
    scene,
    "river far",
    strip(-sheet.extent, sheet.extent, sheet.far, sheet.acrossFar),
  );
  whole.material = far.m;
  whole.alwaysSelectAsActiveMesh = true;
  // Fine pieces, made as the camera first comes near them.
  const pieces = new Map<number, Mesh>();
  const own = new Set<AbstractMesh>([whole]);
  // The bridges' piers in the water (src/riverside.ts).
  shared.obstacles = bridges.flatMap((b) => b.piers);
  function piece(k: number) {
    let m = pieces.get(k);
    if (!m) {
      const x0 = pieceStart(k);
      m = sheetMesh(
        scene,
        "river",
        strip(x0, x0 + sheet.piece, sheet.near, sheet.acrossNear),
      );
      m.material = near.m;
      m.receiveShadows = true;
      pieces.set(k, m);
      own.add(m);
    }
    return m;
  }
  let shown: { first: number; last: number } | undefined;
  function show(x: number, z: number) {
    const want = nearPieces(x, z);
    if (want?.first === shown?.first && want?.last === shown?.last) return;
    for (const [k, m] of pieces)
      m.setEnabled(!!want && k >= want.first && k <= want.last);
    if (want) for (let k = want.first; k <= want.last; k++) piece(k);
    shown = want;
    // The coarse sheet leaves the gap the pieces fill (downstream grows
    // westward, so the western end is the larger number).
    shared.gap = want
      ? [
          downstreamAt(pieceStart(want.last + 1)),
          downstreamAt(pieceStart(want.first)),
        ]
      : [0, 0];
  }
  // Something pieces at the start, where the player will be, and one
  // always for the shader warm-up to compile against.
  const start = scene.activeCamera?.globalPosition;
  show(start?.x ?? 0, start?.z ?? 0);
  if (!pieces.size)
    piece(Math.floor(sheet.extent / sheet.piece)).setEnabled(false);
  let mirror: MirrorTexture | undefined,
    wanted = false,
    frame = 0,
    ratio = 0;
  function setMirror(q: Quality) {
    if (mirror) {
      const i = scene.customRenderTargets.indexOf(mirror);
      if (i >= 0) scene.customRenderTargets.splice(i, 1);
      mirror.dispose();
      mirror = undefined;
    }
    if (q.reflection === "planar" && q.mirror > 0) {
      const engine = scene.getEngine();
      ratio = q.mirror * 0.75;
      mirror = new MirrorTexture(
        "river mirror",
        { ratio },
        scene,
        false,
        engine.getCaps().textureHalfFloatRender
          ? Constants.TEXTURETYPE_HALF_FLOAT
          : Constants.TEXTURETYPE_UNSIGNED_BYTE,
        Texture.BILINEAR_SAMPLINGMODE,
        true,
      );
      mirror.mirrorPlane = new Plane(0, -1, 0, river.level);
      mirror.wrapU = mirror.wrapV = Texture.CLAMP_ADDRESSMODE;
      mirror.renderList = [];
      mirror.refreshRate = Math.max(1, q.mirrorRate);
      wanted = false;
    }
    near.plugin.setMirror(mirror);
  }
  // What the mirror shows: the sky and the land, and what stands near the
  // river by the camera; nothing wholly under the water.
  function reflected(x: number) {
    const bx = x,
      bz = riverZ(x);
    return scene.meshes.filter((m) => {
      if (own.has(m) || options.skip(m) || !m.isEnabled() || !m.isVisible)
        return false;
      // Not the grass: too fine to tell in the water, and dear to draw again.
      if (/^(meadow|nature\.floor|wood)\./.test(m.name) || !m.layerMask)
        return false;
      if (m.infiniteDistance || m.name === "nature.hills") return true;
      const bounds = m.getBoundingInfo(),
        sphere = bounds.boundingSphere;
      if (bounds.boundingBox.maximumWorld.y < river.level) return false;
      // Not the whole forest or the town in one: only what is near.
      if (sphere.radiusWorld > 150) return false;
      const c = sphere.centerWorld;
      const gap =
        Math.max(0, riverDistance(c.x, c.z) - sheet.reach) +
        Math.max(0, Math.abs(c.x - bx) - mirrorReach * 1.5) -
        sphere.radiusWorld;
      return (
        gap < (sphere.radiusWorld < smallSize ? smallReach : mirrorReach) &&
        Math.hypot(c.x - bx, c.z - bz) < 140
      );
    });
  }
  return {
    meshes: [whole, ...pieces.values()],
    has: (m: AbstractMesh) => own.has(m),
    // The terrain, which holds the river bed, once it is made.
    terrain: () => scene.getMeshByName("nature.terrain"),
    // Piers and the like standing in the river, to foam round, in place of
    // the bridges' piers.
    obstacles(list: readonly Obstacle[]) {
      shared.obstacles = list.slice();
    },
    quality(q: Quality) {
      setMirror(q);
      near.plugin.setLite(q.reflection === "sky");
      far.plugin.setLite(q.reflection === "sky");
    },
    update(state: {
      time: number;
      rain: number;
      horizon: readonly number[];
      zenith: readonly number[];
      sun: readonly number[];
      sunColour: readonly number[];
      rings: { x: number; z: number; t: number; amp: number }[];
    }) {
      shared.time = state.time;
      shared.rain = state.rain;
      shared.horizon = state.horizon;
      shared.zenith = state.zenith;
      shared.sun = state.sun;
      shared.sunColour = state.sunColour;
      shared.rings = state.rings;
      frame++;
      const camera = scene.activeCamera;
      if (!camera) return;
      const eye = camera.globalPosition;
      show(eye.x, eye.z);
      // The obstacles nearest the camera, when there are more than the
      // shader takes.
      if (shared.obstacles.length > obstacleCount && frame % 30 === 1)
        shared.obstacles.sort(
          (a, b) =>
            Math.hypot((a.x0 + a.x1) / 2 - eye.x, (a.z0 + a.z1) / 2 - eye.z) -
            Math.hypot((b.x0 + b.x1) / 2 - eye.x, (b.z0 + b.z1) / 2 - eye.z),
        );
      if (!mirror) {
        shared.mirrorWeight = 0;
        return;
      }
      const off = riverDistance(eye.x, eye.z);
      shared.mirrorWeight = Math.min(
        1,
        Math.max(0, (mirrorFar - off) / (mirrorFar - mirrorNear)),
      );
      let seen = false;
      if (shared.mirrorWeight > 0 && eye.y > river.level + 0.05 && shown)
        for (let k = shown.first; k <= shown.last && !seen; k++) {
          const m = pieces.get(k);
          if (m && camera.isInFrustum(m)) seen = true;
        }
      if (seen !== wanted) {
        wanted = seen;
        const i = scene.customRenderTargets.indexOf(mirror);
        if (seen && i < 0) scene.customRenderTargets.push(mirror);
        if (!seen && i >= 0) scene.customRenderTargets.splice(i, 1);
        if (seen) frame = 0;
      }
      if (!seen) shared.mirrorWeight = 0;
      if (seen && frame % 30 === 1) mirror.renderList = reflected(eye.x);
    },
    // Whether the river's materials, and its mirror's variants for what it
    // would show by the camera now, are built (src/warmup.ts), starting
    // any that are not, near the river or not.
    warm() {
      let ready = far.m.isReady(whole);
      const any = pieces.values().next().value;
      if (any && !near.m.isReady(any)) ready = false;
      const camera = scene.activeCamera;
      if (mirror && camera)
        ready =
          options.mirrorReady(mirror, reflected(camera.globalPosition.x)) &&
          ready;
      return ready;
    },
    get mirror() {
      return mirror;
    },
    get mirrorRatio() {
      return ratio;
    },
  };
}
export type RiverView = ReturnType<typeof createRiver>;
