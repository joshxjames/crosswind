import {
  Constants,
  GlowLayer,
  MaterialPluginBase,
  ShaderStore,
  StandardMaterial,
  type AbstractEngine,
  type Camera,
  type Material,
  type Mesh,
  type MaterialDefines,
  type Scene,
  type Color4,
} from "@babylonjs/core";
import { bloomLook } from "./tone";

// Emissive bloom and the filmic curve the whole frame goes through.
//
// Every surface is lit in linear light. On Low and Medium the materials tone
// map their own pixels (Babylon's forward image processing), so the curve
// runs in each shader; on High and Ultra the pipeline renders to a half-float
// target, blooms it there, and tone maps once at the end. Either way the
// curve is ACES filmic (Stephen Hill's fit of the RRT and ODT), the same fit
// the sky shader uses, so the sky, the lit world, the unlit emissives and
// the particles all roll off the same way.
//
// Bloom is for light sources only: lamps in windows, flames, embers, the
// witch's brew, spell motes, blast flashes and the sun. They are pushed
// above 1 in linear light, over the bloom threshold; lit walls by day stay
// below it. High and Ultra bloom the HDR frame (a soft knee rather than
// Babylon's hard step, so lamps do not pop in and out as they cross it).
// Medium has no HDR target, so a glow layer draws the registered emissive
// meshes alone at a sixteenth of the pixels and blurs them over the frame.

// Babylon's highlight pass keeps whole pixels over a hard threshold; this
// keeps the excess over a soft knee (see bloomShare), and clamps the very
// brightest pixels (the sun's disc) so they cannot flare across the frame.
const extract = `#include<helperFunctions>
varying vec2 vUV;uniform sampler2D textureSampler;uniform float threshold;uniform float exposure;
#define CUSTOM_FRAGMENT_DEFINITIONS
void main(void) {
  vec4 c = texture2D(textureSampler, vUV);
  c.rgb = min(c.rgb, vec3(48.0));
  float l = dot(LuminanceEncodeApprox, c.rgb * exposure);
  float knee = max(threshold * ${(bloomLook.knee / bloomLook.threshold).toFixed(4)}, 1e-3);
  float soft = clamp(l - threshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  gl_FragColor = vec4(c.rgb * max(soft, l - threshold) / max(l, 1e-4), c.a);
}`;
let extractInstalled = false;
export function installSoftBloom() {
  if (extractInstalled) return;
  extractInstalled = true;
  ShaderStore.ShadersStore["extractHighlightsPixelShader"] = extract;
}

// StandardMaterial clamps its emissive to 1 (in its gamma space) before the
// image processing, so lamps drawn with it could never reach the bloom.
// This puts the clamped-off excess back: an emissive of 1.9 is 1.9, about
// 4 in linear light once the material linearises it. Only for the unlit
// light-source materials it is given to.
export class HdrEmissive extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, "HdrEmissive", 170, { HDREMISSIVE: false });
    this._enable(true);
  }
  override prepareDefines(defines: MaterialDefines) {
    defines["HDREMISSIVE"] = true;
  }
  override getClassName() {
    return "HdrEmissive";
  }
  override getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FOG: `
#ifdef HDREMISSIVE
color.rgb += max(emissiveColor - 1.0, 0.0) * baseColor.rgb;
#endif
`,
    };
  }
}
// The emissive meshes that bloom, for the glow layer. Register a light
// source's mesh once; it is drawn into the glow layer if one is on.
const sources = new Set<Mesh>();
let layer: GlowLayer | undefined;
// Mark a light source: its StandardMaterial keeps emissives over 1, and its
// mesh joins the glow layer. Returns the mesh.
export function lightSource<T extends Mesh>(mesh: T): T {
  const m = mesh.material;
  if (
    m instanceof StandardMaterial &&
    !m.pluginManager?.getPlugin("HdrEmissive")
  )
    new HdrEmissive(m);
  if (!sources.has(mesh)) {
    sources.add(mesh);
    mesh.onDisposeObservable.addOnce(() => {
      sources.delete(mesh);
      layer?.removeIncludedOnlyMesh(mesh);
    });
    layer?.addIncludedOnlyMesh(mesh);
  }
  return mesh;
}
// Give a material the HDR emissive without registering a mesh, for
// materials shared by meshes made later.
export function hdrMaterial<T extends StandardMaterial>(m: T): T {
  if (!m.pluginManager?.getPlugin("HdrEmissive")) new HdrEmissive(m);
  return m;
}
// Meshes drawn into the glow map alone, with their own colour: the main
// pass draws them fully transparent.
const glowOnly = new Map<Mesh, Color4>();
// Draw a mesh into the glow layer only, in `colour` (alpha is its
// strength). Its material should be transparent (alpha 0) in the main pass.
export function glowOnlySource<T extends Mesh>(mesh: T, colour: Color4): T {
  glowOnly.set(mesh, colour);
  mesh.onDisposeObservable.addOnce(() => glowOnly.delete(mesh));
  return lightSource(mesh);
}
// Whether Medium's glow layer is on, and a count of the times it has been
// made, so sources that start hidden can build its shader again.
export const glowActive = () => !!layer;
let made = 0;
export const glowEpoch = () => made;
// Turn Medium's glow layer on or off.
export function setGlowLayer(scene: Scene, camera: Camera, on: boolean) {
  if (!on) {
    layer?.dispose();
    layer = undefined;
    return;
  }
  if (layer) return;
  made++;
  layer = new GlowLayer("emissive glow", scene, {
    // A sixteenth of the pixels; the blur hides it.
    mainTextureRatio: 0.25,
    blurKernelSize: bloomLook.glowKernel,
    camera,
    excludeByDefault: true,
    mainTextureType: Constants.TEXTURETYPE_UNSIGNED_BYTE,
  });
  layer.intensity = bloomLook.glow;
  // The glow map holds 0 to 1: scale hot emissives down into it whole, so
  // an orange flame glows orange rather than clipping to yellow.
  layer.customEmissiveColorSelector = (mesh, _sub, material, result) => {
    const own = glowOnly.get(mesh as Mesh);
    if (own) return result.copyFrom(own);
    const c = (material as StandardMaterial).emissiveColor;
    if (!c) return result.set(0, 0, 0, 0);
    const k = 1 / Math.max(1, c.r, c.g, c.b);
    result.set(c.r * k, c.g * k, c.b * k, material.alpha);
  };
  for (const mesh of sources) layer.addIncludedOnlyMesh(mesh);
}
// Half float for passes that carry the lit scene, where the GPU can render
// to it; bytes clip everything over 1.
export const hdrTarget = (engine: AbstractEngine) =>
  engine.getCaps().textureHalfFloatRender
    ? Constants.TEXTURETYPE_HALF_FLOAT
    : Constants.TEXTURETYPE_UNSIGNED_BYTE;
