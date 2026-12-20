import {
  MaterialPluginBase,
  ShaderLanguage,
  type PBRMaterial,
  type UniformBuffer,
} from "@babylonjs/core";

// Re-dyes the green cloth of an imported outfit texture: texels whose hue
// is green (and that are saturated enough to be cloth rather than leather,
// skin or metal) take another hue, keeping their shading. One outfit
// texture then dresses several roles.
export type Dye = {
  // Target hue, 0..1 (0.6 woad blue, 0.98 madder red, 0.1 ochre).
  hue: number;
  // Multipliers of the texel's saturation and value.
  saturation: number;
  value: number;
};
export const dyes = {
  woad: { hue: 0.61, saturation: 0.85, value: 1.15 },
  madder: { hue: 0.99, saturation: 1.05, value: 1.3 },
  ochre: { hue: 0.1, saturation: 1, value: 1.5 },
} satisfies { [name: string]: Dye };
export class ClothTint extends MaterialPluginBase {
  constructor(
    material: PBRMaterial,
    private dye: Dye,
  ) {
    super(material, "ClothTint", 160, { CWDYE: false });
    this._enable(true);
  }
  override getClassName() {
    return "ClothTint";
  }
  override isCompatible(language: ShaderLanguage) {
    return language === ShaderLanguage.GLSL;
  }
  override prepareDefines(defines: { [k: string]: unknown }) {
    defines["CWDYE"] = true;
  }
  override getUniforms() {
    return {
      ubo: [{ name: "cwDye", size: 4, type: "vec4" }],
      fragment: "uniform vec4 cwDye;",
    };
  }
  override bindForSubMesh(ubo: UniformBuffer) {
    ubo.updateFloat4(
      "cwDye",
      this.dye.hue,
      this.dye.saturation,
      this.dye.value,
      0,
    );
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
vec3 cwHsv(vec3 c) {
  vec4 k = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, k.wz), vec4(c.gb, k.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-6)), d / (q.x + 1e-6), q.x);
}
vec3 cwRgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
#ifdef CWDYE
{
  vec3 g = pow(max(surfaceAlbedo, vec3(0.0)), vec3(1.0 / 2.2));
  vec3 h = cwHsv(g);
  float green = smoothstep(0.17, 0.22, h.x) * (1.0 - smoothstep(0.47, 0.52, h.x))
    * smoothstep(0.12, 0.24, h.y);
  vec3 dyed = cwRgb(vec3(cwDye.x, clamp(h.y * cwDye.y, 0.0, 1.0), clamp(h.z * cwDye.z, 0.0, 1.0)));
  surfaceAlbedo = mix(surfaceAlbedo, pow(dyed, vec3(2.2)), green);
}
#endif
`,
    };
  }
}
