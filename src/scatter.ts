import {
  MaterialPluginBase,
  type StandardMaterial,
  ShaderLanguage,
  type AbstractMesh,
  type Material,
  type MaterialDefines,
  type Scene,
  type UniformBuffer,
} from "@babylonjs/core";
import type { Sky } from "./daylight";
import type { Quality } from "./quality";
import {
  lanternGlassFragment,
  lanternGlassVertex,
  playerRim,
  rimLight,
  scatterAfterLights,
  scatterBeforeLights,
  scatterDefinitions,
  scatterExtension,
  scatterLevel,
  scatterLightFunction,
  scatterLightHooks,
  scatterLooks,
  scatterUniforms,
  transmits,
  type ScatterKind,
  type ScatterLevel,
  type ScatterLook,
} from "./scatterShading";

// Light through skin, leaves and thin cloth, and a rim round figures (see
// src/scatterShading.ts), as one plugin on PBR materials. It works on
// skinned figures and thin instances alike: it reads only what the lights
// loop already has.

// The renderer's settings and what the sky looks like this frame, shared by
// every material.
const state = {
  level: 0 as ScatterLevel,
  rim: 0,
  rimColour: [0, 0, 0] as [number, number, number],
  rimDir: [0, 1, 0] as [number, number, number],
  player: [0, -1000, 0] as [number, number, number],
};
const plugins = new Set<Scatter | LanternGlass>();
// Development builds can switch it all off to compare: scatterSwitch(false);
// or scale the world surfaces' rim, which recompiles nothing:
// scatterSurface(0) to see without it.
let off = false,
  surfaceScale = 1;
if (import.meta.env?.DEV && typeof window !== "undefined")
  Object.assign(window, {
    scatterSwitch(on: boolean) {
      off = !on;
      for (const p of plugins) p.markAllDefinesAsDirty();
    },
    scatterSurface(k: number) {
      surfaceScale = k;
    },
  });
// Rim falloff: higher keeps it to the very edge.
const rimPower = 3.5;
// Rim brightness at full strength, added as light.
const rimGain = 0.16;

class Scatter extends MaterialPluginBase {
  constructor(
    material: Material,
    readonly look: ScatterLook,
    readonly skinMask: boolean,
    readonly from: ScatterLevel,
  ) {
    super(material, "Scatter", 400, {
      SCATTER: false,
      SCATTER_LAMPS: false,
      SCATTER_THIN: false,
      SCATTER_RIM: false,
      SCATTER_SKINMASK: false,
    });
    this._enable(true);
    // Clones get their own (see `scatter`), so it need not be saved.
    this.doNotSerialize = true;
    plugins.add(this);
  }
  override getClassName() {
    return "Scatter";
  }
  override isCompatible(language: ShaderLanguage) {
    return language === ShaderLanguage.GLSL;
  }
  override prepareDefines(
    defines: MaterialDefines,
    scene: Scene,
    mesh: AbstractMesh,
  ) {
    const on =
      !off && transmits(this.look, state.level) && state.level >= this.from;
    defines["SCATTER"] = on;
    defines["SCATTER_LAMPS"] = on && state.level >= 2;
    defines["SCATTER_THIN"] =
      on &&
      this.look.thin > 0 &&
      scene.getEngine().getCaps().standardDerivatives;
    defines["SCATTER_RIM"] = !off && state.rim > 0 && this.look.rim > 0;
    defines["SCATTER_SKINMASK"] =
      on && this.skinMask && mesh.isVerticesDataPresent("surface");
  }
  override getUniforms() {
    return {
      ubo: scatterUniforms.map((name) => ({ name, size: 4, type: "vec4" })),
      fragment: scatterUniforms.map((n) => `uniform vec4 ${n};`).join("\n"),
    };
  }
  override bindForSubMesh(ubo: UniformBuffer) {
    const l = this.look,
      c = state.rimColour,
      k = state.rim * rimGain;
    ubo.updateFloat4("scLook", l.through, l.power, l.distortion, l.sheet);
    ubo.updateFloat4("scTint", l.tint[0], l.tint[1], l.tint[2], l.wrap);
    ubo.updateFloat4(
      "scWrap",
      l.wrapTint[0],
      l.wrapTint[1],
      l.wrapTint[2],
      l.thin,
    );
    const rim = l.surface > 0 ? l.rim * surfaceScale : l.rim;
    ubo.updateFloat4("scMore", l.floor, l.surface, rim, 0);
    ubo.updateFloat4("scRim", c[0] * k, c[1] * k, c[2] * k, rimPower);
    const d = state.rimDir;
    ubo.updateFloat4("scRimDir", d[0], d[1], d[2], playerRim.boost);
    const p = state.player;
    ubo.updateFloat4("scPlayer", p[0], p[1], p[2], playerRim.radius);
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_EXTENSION: scatterExtension,
      CUSTOM_FRAGMENT_DEFINITIONS: scatterDefinitions + scatterLightFunction,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: scatterBeforeLights,
      ...scatterLightHooks,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: scatterAfterLights,
    };
  }
  override dispose() {
    plugins.delete(this);
  }
}

// Lantern glass lit from inside (src/scatterShading.ts): on the unlit
// StandardMaterial of the panes, thin instances centred on their flames.
// One material, so one shader: on from the presets with any light through.
class LanternGlass extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, "LanternGlass", 400, { LANTERNGLASS: false });
    this._enable(true);
    this.doNotSerialize = true;
    plugins.add(this);
  }
  override getClassName() {
    return "LanternGlass";
  }
  override isCompatible(language: ShaderLanguage) {
    return language === ShaderLanguage.GLSL;
  }
  private get on() {
    return !off && state.level > 0;
  }
  // The edge needs the normals, which an unlit material leaves out.
  override prepareDefinesBeforeAttributes(defines: MaterialDefines) {
    if (this.on) defines._needNormals = true;
  }
  override prepareDefines(defines: MaterialDefines) {
    defines["LANTERNGLASS"] = this.on;
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    return shaderType === "vertex"
      ? lanternGlassVertex
      : shaderType === "fragment"
        ? lanternGlassFragment()
        : null;
  }
  override dispose() {
    plugins.delete(this);
  }
}
export function lanternGlass(material: StandardMaterial) {
  const has = material.pluginManager?.getPlugin("LanternGlass");
  return has ? (has as LanternGlass) : new LanternGlass(material);
}

// Puts the plugin on a material, once. `skinMask` limits the light through
// to the procedural figure's skin; `from` is the least level that pays for
// the light through.
export function scatter(
  material: Material,
  kind: ScatterKind,
  options: { skinMask?: boolean; from?: ScatterLevel } = {},
) {
  const has = material.pluginManager?.getPlugin("Scatter");
  if (has) return has as Scatter;
  return new Scatter(
    material,
    scatterLooks[kind],
    !!options.skinMask,
    options.from ?? 1,
  );
}
// The preset's share: changes the shader code, so every material using the
// plugin builds again.
export function scatterQuality(q: Quality) {
  const level = scatterLevel(q),
    rim = Math.max(0, q.rim);
  const recompile = level !== state.level || rim > 0 !== state.rim > 0;
  state.level = level;
  state.rim = rim;
  if (recompile) for (const p of plugins) p.markAllDefinesAsDirty();
}
// Once a frame: the rim's colour and the side it lights from, by the hour,
// and where the player stands.
export function scatterConditions(
  s: Sky,
  rain: number,
  player: { x: number; y: number; z: number },
) {
  const r = rimLight(s, rain);
  state.rimColour = [
    r.colour[0] * r.strength,
    r.colour[1] * r.strength,
    r.colour[2] * r.strength,
  ];
  state.rimDir = s.light;
  state.player = [player.x, player.y, player.z];
}
