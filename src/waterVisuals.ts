import {
  Color3,
  Constants,
  MaterialPluginBase,
  InstancedMesh,
  Mesh,
  MeshBuilder,
  MirrorTexture,
  MultiMaterial,
  PBRBaseMaterial,
  PBRMaterial,
  Plane,
  RawTexture,
  Texture,
  Vector3,
  type AbstractMesh,
  type Material,
  type MaterialDefines,
  type Scene,
  type UniformBuffer,
} from "@babylonjs/core";
import { lin, type Sky } from "./daylight";
import type { Quality } from "./quality";
import {
  causticBand,
  causticMargin,
  causticStrength,
  touchesWater,
  Wake,
} from "./water";
import { causticTile, rippleNormals } from "./waterTextures";
import type { Water } from "./world";
import type { Piece } from "./dressing";
import { props } from "./interiors";
import { river } from "./nature";
import { createRiver, riverGlsl } from "./riverVisuals";

// Water: the tank's surface and the wells' (src/water.ts for the rules).
//
// The surface is a PBR sheet with a plugin that draws the water itself:
// two scrolling layers of a procedural ripple normal map, rings where the
// player swims and where rain falls, the depth of water under each point
// worked out from the tank's box so the bed shows through with a
// blue-green tint that thickens with depth, a pale meniscus at the walls,
// and fresnel between what lies below and what is reflected. High and
// Ultra reflect the scene itself in a planar mirror drawn at reduced
// resolution from the meshes round the tank; Medium reflects the captured
// sky (the light probe); Low mixes the sky's two colours by fresnel.
//
// Caustics: a second plugin, attached to every material that reaches into
// a body of water (the bed, the walls, the swimmer), lights what lies under
// the surface with two scrolling layers of a Voronoi caustic pattern
// projected down along the sun, and throws a faint dance of reflected light
// on walls just above it. It knows the river's course too, and so lights
// the river bed (the terrain) and anyone swimming in it.
//
// The river south of the town is drawn by src/riverVisuals.ts, created and
// driven from here so it shares the ripples, the sky and the warm-up.
type Point = { x: number; y: number; z: number };
// The meshes round the tank drawn into its mirror: anything this near,
// small pieces (props, figures, dressing) only nearer still. Nothing wholly
// under the surface, which the mirror's clip plane would cut away anyway.
const mirrorReach = 32,
  smallReach = 14,
  smallSize = 1.2;
// The mirror fades out to the captured sky between these distances.
const mirrorNear = 55,
  mirrorFar = 75;
// Caustic volumes the shader knows about at once.
const volumeCount = 2;
const shared = {
  time: 0,
  rain: 0,
  // Unit vector towards the sun and the caustics' strength.
  sun: [0, 1, 0, 0],
  // The caustic light's colour and the clock.
  light: [1, 1, 1, 0],
  horizon: [0.6, 0.7, 0.8],
  zenith: [0.3, 0.45, 0.7],
  rings: [] as { x: number; z: number; t: number; amp: number }[],
  volumes: [] as Water[],
  mirrorWeight: 0,
};
// One body of water's sheet: its box, how quickly light is absorbed in it,
// and whether it is the tank, which takes the mirror and the swimmer's
// rings.
type Body = {
  box: [number, number, number, number];
  floor: number;
  surface: number;
  absorb: number;
  // Strength of the ripples' normal.
  ripple: number;
  // How brightly the water body scatters light: low for a shaded well.
  scatter: number;
  tank: boolean;
};
class WaterSurface extends MaterialPluginBase {
  mirror?: MirrorTexture;
  constructor(
    material: Material,
    private body: Body,
    private normals: Texture,
  ) {
    super(material, "WaterSurface", 210, {
      WATER: false,
      WATER_MIRROR: false,
    });
    this._enable(true);
    this.doNotSerialize = true;
  }
  override getClassName() {
    return "WaterSurface";
  }
  override isCompatible(language: number) {
    return language === 0;
  }
  override prepareDefines(defines: MaterialDefines) {
    defines["WATER"] = true;
    defines["WATER_MIRROR"] = this.body.tank && !!this.mirror;
  }
  // The mirror came or went with a change of preset.
  setMirror(mirror: MirrorTexture | undefined) {
    if (this.mirror === mirror) return;
    this.mirror = mirror;
    this.markAllDefinesAsDirty();
  }
  override getSamplers(samplers: string[]) {
    samplers.push("wtrNormal", "wtrMirror");
  }
  override isReadyForSubMesh() {
    return this.normals.isReady();
  }
  override getUniforms() {
    const names = [
      "wtrBox",
      "wtrLevel",
      "wtrTime",
      "wtrSkyLow",
      "wtrSkyHigh",
      "wtrRing0",
      "wtrRing1",
      "wtrRing2",
      "wtrRing3",
    ];
    return {
      ubo: names.map((name) => ({ name, size: 4, type: "vec4" })),
      fragment: names.map((n) => `uniform vec4 ${n};`).join("\n"),
    };
  }
  override bindForSubMesh(ubo: UniformBuffer) {
    const b = this.body;
    ubo.updateFloat4("wtrBox", ...b.box);
    ubo.updateFloat4("wtrLevel", b.floor, b.surface, b.absorb, b.ripple);
    ubo.updateFloat4(
      "wtrTime",
      shared.time,
      shared.rain,
      b.tank ? shared.mirrorWeight : 0,
      0.045,
    );
    const [hr, hg, hb] = shared.horizon,
      [zr, zg, zb] = shared.zenith;
    ubo.updateFloat4("wtrSkyLow", hr, hg, hb, b.scatter);
    ubo.updateFloat4("wtrSkyHigh", zr, zg, zb, 0);
    for (let i = 0; i < 4; i++) {
      const r = b.tank ? shared.rings[i] : undefined;
      if (r) ubo.updateFloat4("wtrRing" + i, r.x, r.z, r.t, r.amp);
      else ubo.updateFloat4("wtrRing" + i, 0, 0, -99, 0);
    }
    ubo.setTexture("wtrNormal", this.normals);
    if (this.mirror) ubo.setTexture("wtrMirror", this.mirror);
  }
  override getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef WATER
uniform sampler2D wtrNormal;
#ifdef WATER_MIRROR
uniform sampler2D wtrMirror;
#endif
// Slope of a ring spreading from where a swimmer stirred the water.
vec2 wtrRing(vec2 p, vec4 r, float t) {
  float age = t - r.z;
  if (age < 0. || age > 3.5) return vec2(0.);
  vec2 d = p - r.xy;
  float l = length(d) + 1e-4;
  float x = l - .25 - age * 1.25;
  float env = exp(-x * x * 5.) * exp(-age * 1.1) * r.w * smoothstep(0., .25, age);
  return d / l * sin(x * 15.) * env * .35;
}
float wtrHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
// Slope of the rings raindrops make: one drop per cell, each on its own
// clock, in two offset grids.
vec2 wtrDrops(vec2 p, float t) {
  vec2 s = vec2(0.);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * 3.1 + float(k) * vec2(.37, .71);
    vec2 c = floor(q);
    float h = wtrHash(c + float(k) * 17.);
    vec2 o = vec2(fract(h * 13.7), fract(h * 71.3)) * .6 + .2;
    float ph = fract(t * .9 + h);
    vec2 d = fract(q) - o;
    float l = length(d) + 1e-4;
    float x = l - ph * .45;
    s += d / l * sin(x * 70.) * exp(-x * x * 500.) * (1. - ph) * .5;
  }
  return s;
}
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
#ifdef WATER
vec3 wtrToEye = vEyePosition.xyz - vPositionW;
float wtrDist = length(wtrToEye);
vec3 wtrV = wtrToEye / max(wtrDist, 1e-4);
bool wtrBelow = vEyePosition.y < vPositionW.y;
{
  float t = wtrTime.x;
  vec2 p = vPositionW.xz;
  // Two layers of ripples scrolling across each other.
  vec2 n1 = texture2D(wtrNormal, p * .21 + vec2(.017, .011) * t).xy * 2. - 1.;
  vec2 n2 = texture2D(wtrNormal, p * vec2(.47, -.43) + vec2(-.013, .023) * t).xy * 2. - 1.;
  vec2 g = (n1 + n2 * .6) * wtrLevel.w;
  g += wtrRing(p, wtrRing0, t) + wtrRing(p, wtrRing1, t) + wtrRing(p, wtrRing2, t) + wtrRing(p, wtrRing3, t);
  g += wtrDrops(p, t) * wtrTime.y;
  // Calmer with distance, where the ripples would only shimmer.
  g *= 1. - .75 * smoothstep(10., 70., wtrDist);
  normalW = normalize(vec3(g.x, 1., g.y));
}
// How far the light runs through the water under this point, along the
// refracted view, to the bed or a wall of the tank.
float wtrAbsorb;
float wtrEdge = min(min(vPositionW.x - wtrBox.x, wtrBox.z - vPositionW.x), min(vPositionW.z - wtrBox.y, wtrBox.w - vPositionW.z));
if (wtrBelow) {
  // Looking up: the sky shows through Snell's window, and beyond it the
  // surface mirrors the water below.
  float window = smoothstep(.6, .75, abs(wtrV.y));
  wtrAbsorb = mix(.96, .2, window);
  surfaceAlbedo = vec3(.03, .12, .12);
} else {
  vec3 r = refract(-wtrV, normalW, .75);
  float ty = (vPositionW.y - wtrLevel.x) / max(-r.y, .05);
  float tx = abs(r.x) < 1e-4 ? 1e4 : ((r.x > 0. ? wtrBox.z : wtrBox.x) - vPositionW.x) / r.x;
  float tz = abs(r.z) < 1e-4 ? 1e4 : ((r.z > 0. ? wtrBox.w : wtrBox.y) - vPositionW.z) / r.z;
  float path = max(min(ty, min(tx, tz)), 0.);
  wtrAbsorb = 1. - exp(-path * wtrLevel.z);
  // Shallow water is a clear green, deep water a dark blue-green.
  surfaceAlbedo = mix(vec3(.06, .2, .16), vec3(.008, .04, .05), wtrAbsorb) * wtrSkyLow.w;
  // A pale meniscus where the water meets the walls.
  float lip = 1. - smoothstep(0., .12, wtrEdge);
  surfaceAlbedo += vec3(.12, .14, .13) * lip * .5;
  wtrAbsorb = max(wtrAbsorb, lip * .5);
}
alpha = mix(.08, .97, wtrAbsorb);
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef WATER
{
  vec3 n = wtrBelow ? -normalW : normalW;
  float cosV = clamp(dot(n, wtrV), 0., 1.);
  // Schlick's fresnel for water; from below, total internal reflection.
  float F = .02 + .98 * pow(1. - cosV, 5.);
  if (wtrBelow) F = 1. - smoothstep(.6, .75, cosV) * .97;
  vec3 rd = reflect(-wtrV, n);
  // The sky's colours, for Low and for the far edge of the mirror.
  vec3 sky = mix(wtrSkyLow.rgb, wtrSkyHigh.rgb, clamp(rd.y * 1.4, 0., 1.)) * F;
  vec3 refl = sky;
#ifdef REFLECTION
  // The captured sky, already weighted by the PBR fresnel: lift it a
  // little, as the water's own fresnel is stronger at grazing angles.
  refl = finalRadianceScaled * 1.3 + sky * .15;
  finalRadianceScaled = vec3(0.);
#endif
#ifdef WATER_MIRROR
  if (wtrTime.z > 0.) {
    vec4 clip = viewProjection * vec4(vPositionW, 1.);
    vec2 uv = clip.xy / clip.w * .5 + .5;
    uv += normalW.xz * wtrTime.w / (1. + wtrDist * .04);
    vec3 m = texture2D(wtrMirror, clamp(uv, .002, .998)).rgb * F;
    refl = mix(refl, m, wtrTime.z);
  }
#endif
  if (wtrBelow) refl = mix(surfaceAlbedo * .6, sky * 1.5, smoothstep(.6, .75, cosV));
  vec3 body = finalDiffuse + finalAmbient;
#ifdef REFLECTION
  body += finalIrradiance;
  finalIrradiance = vec3(0.);
#endif
  vec3 glint = vec3(0.);
#ifdef SPECULARTERM
  glint = finalSpecularScaled;
  finalSpecularScaled = vec3(0.);
#endif
  // Reflection over the water body over whatever lies beneath, as one
  // colour and coverage for the blend.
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
// Caustic light on whatever lies in a body of water: the bed, the walls
// and anyone swimming.
class Caustics extends MaterialPluginBase {
  constructor(
    material: Material,
    private pattern: Texture,
  ) {
    super(material, "Caustics", 205, { CAUSTICS: false });
    this._enable(true);
    this.doNotSerialize = true;
  }
  override getClassName() {
    return "Caustics";
  }
  override isCompatible(language: number) {
    return language === 0;
  }
  override prepareDefines(defines: MaterialDefines) {
    defines["CAUSTICS"] = true;
  }
  override getSamplers(samplers: string[]) {
    samplers.push("cauPattern");
  }
  override isReadyForSubMesh() {
    return this.pattern.isReady();
  }
  override getUniforms() {
    const names = ["cauSun", "cauLight", "cauRiver"];
    for (let i = 0; i < volumeCount; i++)
      names.push("cauBox" + i, "cauLevel" + i);
    return {
      ubo: names.map((name) => ({ name, size: 4, type: "vec4" })),
      fragment: names.map((n) => `uniform vec4 ${n};`).join("\n"),
    };
  }
  override bindForSubMesh(ubo: UniformBuffer) {
    ubo.updateFloat4(
      "cauSun",
      shared.sun[0],
      shared.sun[1],
      shared.sun[2],
      shared.sun[3],
    );
    ubo.updateFloat4(
      "cauLight",
      shared.light[0],
      shared.light[1],
      shared.light[2],
      shared.time,
    );
    ubo.updateFloat4("cauRiver", river.level, river.half + 1, 0, 1);
    for (let i = 0; i < volumeCount; i++) {
      const w = shared.volumes[i];
      if (w) {
        ubo.updateFloat4(
          "cauBox" + i,
          w.x - w.w / 2 - causticMargin,
          w.z - w.d / 2 - causticMargin,
          w.x + w.w / 2 + causticMargin,
          w.z + w.d / 2 + causticMargin,
        );
        ubo.updateFloat4("cauLevel" + i, w.floor, w.surface, causticBand, 1);
      } else {
        ubo.updateFloat4("cauBox" + i, 0, 0, 0, 0);
        ubo.updateFloat4("cauLevel" + i, 0, 0, 0, 0);
      }
    }
    ubo.setTexture("cauPattern", this.pattern);
  }
  override getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    const volumes = Array.from(
      { length: volumeCount },
      (_, i) => `cauI += cauVolume(cauBox${i}, cauLevel${i}, normalW);`,
    ).join("\n");
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef CAUSTICS
uniform sampler2D cauPattern;
// Two layers of the caustic web scrolling apart, sharpened into lines of
// the given width.
float cauWeb(vec2 p, float t, float w) {
  // Warped by slow noise so the web's lines bend and swell.
  vec2 warp = vec2(
    texture2D(cauPattern, p * .07 + vec2(.004, .003) * t).b,
    texture2D(cauPattern, p * .07 + vec2(.47, .31) - vec2(.003, .005) * t).b) - .5;
  p += warp * 1.4;
  float a = texture2D(cauPattern, p * .46 + vec2(.021, .013) * t).r;
  float b = texture2D(cauPattern, p * vec2(.37, -.41) + vec2(-.016, .019) * t).g;
  float wa = w * (.55 + 1.1 * (warp.x + .5)), wb = w * (.55 + 1.1 * (.5 - warp.y));
  float la = 1. - smoothstep(0., wa, a), lb = 1. - smoothstep(0., wb, b);
  return (la * la + lb * lb) * .45 + la * lb * 2.2;
}
float cauVolume(vec4 box, vec4 level, vec3 n) {
  if (level.w < .5) return 0.;
  vec3 p = vPositionW;
  if (p.x < box.x || p.x > box.z || p.z < box.y || p.z > box.w) return 0.;
  float depth = level.y - p.y;
  float t = cauLight.w;
  vec3 l = cauSun.xyz;
  if (depth >= 0. && p.y >= level.x - .1) {
    // Projected down along the sun from the surface: sharp near it,
    // broader and dimmer deeper down.
    vec2 q = p.xz + l.xz / max(l.y, .25) * depth;
    float w = mix(.1, .26, clamp(depth / 3., 0., 1.));
    float facing = clamp(dot(n, l) * .75 + .25, 0., 1.);
    return cauWeb(q, t, w) * facing * (1.5 - .2 * min(depth, 4.));
  }
  if (depth < 0. && -depth < level.z) {
    // Sunlight thrown back off the ripples onto walls just above.
    float side = 1. - abs(n.y);
    float fade = 1. + depth / level.z;
    vec2 q = vec2(p.x + p.z, p.y * 1.6 - t * .05);
    return cauWeb(q * 1.3, t * 1.4, .16) * side * fade * fade * .3;
  }
  return 0.;
}
${riverGlsl}
// Under the river: what lies below its level within its banks.
float cauRiverAt(vec3 n) {
  vec3 p = vPositionW;
  float depth = cauRiver.x - p.y;
  if (cauRiver.w < .5 || depth < 0. || depth > 8.) return 0.;
  if (riverAcross(p.xz) > cauRiver.y) return 0.;
  float t = cauLight.w;
  vec3 l = cauSun.xyz;
  vec2 q = p.xz + l.xz / max(l.y, .25) * depth;
  float w = mix(.12, .28, clamp(depth / 3., 0., 1.));
  float facing = clamp(dot(n, l) * .75 + .25, 0., 1.);
  // Murkier than the tank, and faint in the last few centimetres.
  return cauWeb(q * .8, t * 1.3, w) * facing * smoothstep(0., .25, depth) * (1.1 - .22 * min(depth, 4.));
}
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef CAUSTICS
#ifndef UNLIT
if (cauSun.w > .001) {
  float cauI = 0.;
  ${volumes}
  cauI += cauRiverAt(normalW);
  if (cauI > 0.) {
    // Sunlight, so it falls only where the sun does: the sun's share of the
    // lights' shadow.
    float cauShade = numLights > .5 ? clamp(aggShadow * numLights - (numLights - 1.), 0., 1.) : 1.;
    finalDiffuse += surfaceAlbedo * cauLight.rgb * cauSun.w * cauI * cauShade;
  }
}
#endif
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
  t.anisotropicFilteringLevel = 4;
  return t;
}
// The well heads about the town: the dressing's and Shop Row's.
function wellHeads(pieces: readonly Piece[]) {
  const out: { x: number; y: number; z: number; scale: number }[] = [];
  for (const p of pieces)
    if (p.model === "prop.well") out.push({ x: p.x, y: p.y, z: p.z, scale: 1 });
  for (const p of props)
    if (p.model === "prop.well")
      out.push({ x: p.x, y: p.y, z: p.z, scale: p.scale ?? 1 });
  return out;
}
export function createWater(scene: Scene, waters: readonly Water[]) {
  const normals = texture(scene, "water ripples", rippleNormals(256), 256);
  const pattern = texture(scene, "water caustics", causticTile(256, 6), 256);
  const sheets: Mesh[] = [];
  const planar: { plugin: WaterSurface; water: Water; sheet: Mesh }[] = [];
  function waterMaterial(name: string, body: Body) {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.White();
    m.metallic = 0;
    m.roughness = 0.06;
    m.alpha = 0.99;
    m.backFaceCulling = false;
    m.environmentIntensity = 1;
    m.useRadianceOverAlpha = false;
    m.useSpecularOverAlpha = false;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    const plugin = new WaterSurface(m, body, normals);
    return { m, plugin };
  }
  for (const w of waters) {
    const sheet = MeshBuilder.CreateGround(
      "water",
      { width: w.w, height: w.d },
      scene,
    );
    sheet.position.set(w.x, w.surface, w.z);
    const { m, plugin } = waterMaterial("water", {
      box: [w.x - w.w / 2, w.z - w.d / 2, w.x + w.w / 2, w.z + w.d / 2],
      floor: w.floor,
      surface: w.surface,
      absorb: 0.42,
      ripple: 0.22,
      scatter: 1,
      tank: true,
    });
    sheet.material = m;
    sheet.isPickable = false;
    sheet.receiveShadows = true;
    sheets.push(sheet);
    planar.push({ plugin, water: w, sheet });
  }
  // The wells: deep, still water at the brim of each well head, once the
  // streets are laid out.
  function wells(pieces: readonly Piece[]) {
    const heads = wellHeads(pieces);
    if (!heads.length) return;
    const discs = heads.map((h) => {
      const d = MeshBuilder.CreateDisc(
        "well water",
        { radius: 0.61 * h.scale, tessellation: 24 },
        scene,
      );
      d.rotation.x = Math.PI / 2;
      d.position.set(h.x, h.y + 0.888 * h.scale, h.z);
      return d;
    });
    const brims = Mesh.MergeMeshes(discs, true, true)!;
    brims.name = "well water";
    const { m } = waterMaterial("well water", {
      box: [-1e4, -1e4, 1e4, 1e4],
      floor: -100,
      surface: 0,
      absorb: 1,
      ripple: 0.12,
      scatter: 0.25,
      tank: false,
    });
    // Clear of the dark disc the model draws in the shaft.
    m.zOffset = -2;
    brims.material = m;
    brims.isPickable = false;
    brims.freezeWorldMatrix();
    sheets.push(brims);
    watery.add(brims);
  }
  const watery = new Set<AbstractMesh>(sheets);
  // The river, flowing south of the town.
  const riverView = createRiver(scene, {
    normals,
    mirrorReady: (m, list) => mirrorReady(scene, m, list),
    skip: (m) => watery.has(m),
  });
  const wet = (m: AbstractMesh) => watery.has(m) || riverView.has(m);
  // The river bed is the terrain, too large for the scan below: caustics
  // go on it once it is made.
  let bed = false;
  function dressBed() {
    const terrain = bed ? undefined : riverView.terrain();
    if (terrain) {
      attach(terrain.material);
      bed = true;
    }
  }
  shared.volumes = waters.slice(0, volumeCount);
  // Caustics go on the materials that reach into the water.
  const dressed = new WeakSet<Material>();
  function attach(material: Material | null | undefined) {
    if (!material || dressed.has(material)) return;
    if (material instanceof MultiMaterial) {
      dressed.add(material);
      for (const s of material.subMaterials) attach(s);
      return;
    }
    if (!(material instanceof PBRBaseMaterial)) return;
    dressed.add(material);
    new Caustics(material, pattern);
    // Where it had been drawn already, what was compiled for it no longer
    // fits its uniforms and was thrown away for every mesh in the scene, but
    // not for the originals of the loaded models, which are kept out of the
    // scene: their copies came out pure white.
    for (const m of scene.meshes)
      if (m instanceof InstancedMesh && m.sourceMesh.material === material)
        m.sourceMesh.resetDrawCache();
  }
  const checked = new WeakSet<AbstractMesh>();
  function scan() {
    for (const m of scene.meshes) {
      if (checked.has(m) || wet(m) || !m.getTotalVertices()) continue;
      checked.add(m);
      const box = m.getBoundingInfo().boundingBox;
      // Not the countryside's terrain and forests, which only skirt it.
      const span = box.extendSizeWorld;
      if (Math.max(span.x, span.z) > 500) continue;
      if (
        shared.volumes.some((w) =>
          touchesWater(box.minimumWorld, box.maximumWorld, w),
        )
      )
        attach(m.material);
    }
  }
  // The planar mirror, when the preset has one.
  let mirror: MirrorTexture | undefined,
    wanted = false,
    caustics = true,
    frame = 0;
  const wake = new Wake();
  function setMirror(q: Quality) {
    if (mirror) {
      const i = scene.customRenderTargets.indexOf(mirror);
      if (i >= 0) scene.customRenderTargets.splice(i, 1);
      mirror.dispose();
      mirror = undefined;
    }
    const target = planar[0];
    if (q.reflection === "planar" && q.mirror > 0 && target) {
      const engine = scene.getEngine();
      mirror = new MirrorTexture(
        "water mirror",
        { ratio: q.mirror },
        scene,
        false,
        engine.getCaps().textureHalfFloatRender
          ? Constants.TEXTURETYPE_HALF_FLOAT
          : Constants.TEXTURETYPE_UNSIGNED_BYTE,
        Texture.BILINEAR_SAMPLINGMODE,
        true,
      );
      mirror.mirrorPlane = new Plane(0, -1, 0, target.water.surface);
      mirror.wrapU = mirror.wrapV = Texture.CLAMP_ADDRESSMODE;
      mirror.renderList = [];
      mirror.refreshRate = Math.max(1, q.mirrorRate);
      wanted = false;
    }
    for (const p of planar) p.plugin.setMirror(mirror);
  }
  const tmp = new Vector3();
  return {
    meshes: sheets,
    wells,
    // Gives materials the light under water before they are first drawn, for
    // what is only put up later: given to them in play, every one of their
    // shaders would have to be built again.
    soak(materials: Iterable<Material>) {
      for (const m of materials) attach(m);
    },
    // Caustics on a moving figure (the hero) that may swim.
    wade(m: AbstractMesh) {
      attach(m.material);
      for (const c of m.getChildMeshes()) attach(c.material);
    },
    quality(q: Quality) {
      setMirror(q);
      caustics = q.caustics;
      riverView.quality(q);
    },
    river: riverView,
    update(
      s: Sky,
      rain: number,
      seconds: number,
      player: Point,
      swimming: boolean,
    ) {
      shared.time += seconds;
      shared.rain = rain;
      frame++;
      if (frame % 90 === 1) scan();
      const k = caustics ? causticStrength(s, rain) : 0;
      // Caustic light is a focus of the sun's: brighter than its diffuse.
      const c = s.lightColour,
        sl = s.lightStrength * 1.1;
      shared.sun = [s.sun[0], s.sun[1], s.sun[2], k];
      shared.light = [c[0] * sl, c[1] * sl, c[2] * sl, shared.time];
      shared.horizon = lin(s.horizon);
      shared.zenith = lin(s.zenith);
      wake.step(shared.time, player, swimming, seconds);
      shared.rings = wake.rings;
      dressBed();
      // Sun glints on the river, in daylight and out of the rain.
      const glint = s.daylight * (1 - 0.8 * rain) * 14;
      riverView.update({
        time: shared.time,
        rain,
        horizon: shared.horizon,
        zenith: shared.zenith,
        sun: [s.sun[0], s.sun[1], s.sun[2], s.sun[1] > 0 ? glint : 0],
        sunColour: [c[0] * sl, c[1] * sl, c[2] * sl],
        rings: wake.rings,
      });
      // Draw the mirror only while its water is near, in view and seen
      // from above; fade to the captured sky further out.
      const camera = scene.activeCamera,
        target = planar[0];
      if (!mirror || !camera || !target) {
        shared.mirrorWeight = 0;
        return;
      }
      const eye = camera.globalPosition,
        w = target.water;
      const far = Math.hypot(
        Math.max(Math.abs(eye.x - w.x) - w.w / 2, 0),
        Math.max(Math.abs(eye.z - w.z) - w.d / 2, 0),
      );
      shared.mirrorWeight = Math.min(
        1,
        Math.max(0, (mirrorFar - far) / (mirrorFar - mirrorNear)),
      );
      const want =
        shared.mirrorWeight > 0 &&
        eye.y > w.surface &&
        camera.isInFrustum(target.sheet);
      if (want !== wanted) {
        wanted = want;
        const i = scene.customRenderTargets.indexOf(mirror);
        if (want && i < 0) scene.customRenderTargets.push(mirror);
        if (!want && i >= 0) scene.customRenderTargets.splice(i, 1);
        if (want) frame = 0;
      }
      if (!want) shared.mirrorWeight = 0;
      // The nearby meshes, refreshed now and then.
      if (want && frame % 30 === 1) mirror.renderList = reflected(w);
    },
    // Whether the mirror's own shader variants (clip plane, mirrored) are
    // compiled for what it would reflect now, starting any that are not,
    // whether or not the tank is in view (src/warmup.ts). Only the
    // materials: the mirror draws no shadows of its own.
    warm() {
      const target = planar[0],
        camera = scene.activeCamera;
      dressBed();
      const banks = riverView.warm();
      if (!mirror || !target || !camera) return banks;
      return mirrorReady(scene, mirror, reflected(target.water)) && banks;
    },
  };
  function reflected(w: Water) {
    tmp.set(w.x, w.surface, w.z);
    return scene.meshes.filter((m) => {
      if (wet(m) || !m.isEnabled() || !m.isVisible || !m.layerMask) return false;
      if (m.infiniteDistance) return true;
      const bounds = m.getBoundingInfo(),
        sphere = bounds.boundingSphere;
      if (bounds.boundingBox.maximumWorld.y < w.surface) return false;
      const gap =
        Vector3.Distance(sphere.centerWorld, tmp) - sphere.radiusWorld;
      return gap < (sphere.radiusWorld < smallSize ? smallReach : mirrorReach);
    });
  }
}
export type WaterView = ReturnType<typeof createWater>;
// Whether a mirror's own shader variants (clip plane, mirrored) are
// compiled for the given meshes, starting any that are not. Only the
// materials: the mirror draws no shadows of its own.
function mirrorReady(
  scene: Scene,
  mirror: MirrorTexture,
  meshes: AbstractMesh[],
) {
  const camera = scene.activeCamera;
  if (!camera) return true;
  const engine = scene.getEngine(),
    pass = engine.currentRenderPassId,
    clip = scene.clipPlane,
    eye = scene._mirroredCameraPosition;
  engine.currentRenderPassId = mirror.renderPassId;
  scene.clipPlane = mirror.mirrorPlane;
  scene._mirroredCameraPosition = camera.globalPosition;
  let ready = true;
  try {
    for (const m of meshes) {
      const source = m instanceof InstancedMesh ? m.sourceMesh : m,
        many =
          m !== source ||
          (source instanceof Mesh &&
            (source.hasThinInstances || source.instances.length > 0));
      for (const sub of m.subMeshes ?? []) {
        const mat = sub.getMaterial();
        if (
          mat &&
          !(mat._storeEffectOnSubMeshes
            ? mat.isReadyForSubMesh(source, sub, many)
            : mat.isReady(source, many))
        )
          ready = false;
      }
    }
  } finally {
    engine.currentRenderPassId = pass;
    scene.clipPlane = clip;
    scene._mirroredCameraPosition = eye;
  }
  return ready;
}
