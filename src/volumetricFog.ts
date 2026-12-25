import {
  Constants,
  Effect,
  Matrix,
  PostProcess,
  Texture,
  type Camera,
  type CascadedShadowGenerator,
  type PointLight,
  type Scene,
} from "@babylonjs/core";
import { densityAt, fogGlsl, fogMarch, type FogLayers } from "./fog";
import type { Quality } from "./quality";

// Ray-marched fog on High and Ultra: a few noise-jittered steps along each
// pixel's ray through the depth buffer, at reduced resolution, sampling the
// sun's cascaded shadow map so that sunlight in the haze falls in shafts
// between the buildings and the shade under them stays clear. Lanterns get a
// halo from an exact single-scattering integral. The result is blurred up
// and added to the picture ahead of bloom and tone mapping. The materials'
// own analytic fog (src/sky.ts) still carries the haze's colour and
// extinction; this pass only adds the light the fog scatters.
//
// Two post processes: the march, which reads the depth the pre-pass writes
// and draws into the composite's smaller input; and the composite, which
// adds that to the scene colour it reads from the march's input.
const maxTorches = 8;
const march = (steps: number) => `precision highp float;
precision highp sampler2DArrayShadow;
#define STEPS ${steps}
varying vec2 vUV;
uniform sampler2D depthSampler;
uniform sampler2DArrayShadow sunShadow;
uniform mat4 lightMatrix[4];
uniform mat4 invView;
uniform vec4 frustum;
uniform vec3 eye;
uniform vec4 sunDir;
uniform vec4 sunCol;
uniform vec4 layersA;
uniform vec4 layersB;
uniform vec4 torchPos[${maxTorches}];
uniform vec4 torchCol[${maxTorches}];
uniform float torchCount;
${fogGlsl}
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// Value noise on the ground plane, sheared a little with height: four
// lookups rather than a 3D noise's eight, and mist lies in sheets anyway.
float vnoise(vec3 p) {
  vec2 q = p.xz + p.y * vec2(0.7, -0.4);
  vec2 i = floor(q), f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Haze and mist (src/fog.ts), the mist drifting in patches.
float density(vec3 p) {
  float h = max(p.y - layersB.x, 0.0);
  float mist = layersA.z * exp(-layersA.w * h);
  float n = mist > 1e-4 ? vnoise(p * 0.07 + vec3(layersB.y * 0.35, 0.0, layersB.y * 0.12)) : 0.5;
  return layersA.x * exp(-layersA.y * h) + mist * (0.35 + 1.3 * n);
}
// 1 where the sun reaches the point, from the first cascade that holds it.
float sunLit(vec3 p) {
  for (int c = 0; c < 4; c++) {
    if (float(c) >= sunCol.w) break;
    vec4 lp = lightMatrix[c] * vec4(p, 1.0);
    vec3 q = lp.xyz / lp.w * 0.5 + 0.5;
    if (q.x > 0.01 && q.y > 0.01 && q.x < 0.99 && q.y < 0.99) {
      if (q.z >= 1.0) return 1.0;
      return texture(sunShadow, vec4(q.xy, float(c), clamp(q.z, 0.0, 0.9999) - 0.003));
    }
  }
  return 1.0;
}
void main(void) {
  vec3 rv = vec3((vUV * 2.0 - 1.0) * frustum.xy, 1.0);
  vec3 wr = (invView * vec4(rv, 0.0)).xyz;
  float len = length(wr);
  vec3 rd = wr / len;
  // The pre-pass stores view depth; nothing drawn there (the sky) is 0.
  float z = texture2D(depthSampler, vUV).r;
  float end = z > 0.0 ? min(z * len, frustum.z) : frustum.z;
  // Interleaved gradient noise: each pixel starts its steps a little apart,
  // and the blur after evens out the banding that would leave.
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float dt = end / float(STEPS);
  float od = 0.0, lit = 0.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = eye + rd * ((float(i) + jitter) * dt);
    float d = density(p);
    lit += d * sunLit(p) * exp(-od) * dt;
    od += d * dt;
  }
  // Forward scattering round the sun, with an even part so shafts show
  // from the side too; 1 would be scattering the same every way.
  float mu = dot(rd, sunDir.xyz);
  float ph = min(mix(cwPhase(mu, sunDir.w) * 12.566371, 1.0, 0.3), 9.0);
  vec3 col = sunCol.rgb * ph * lit * layersB.z;
  // Lanterns: single scattering from a point light along the ray, exact for
  // fog of even density: the integral of 1 / (h^2 + s^2) along the ray.
  for (int i = 0; i < ${maxTorches}; i++) {
    if (float(i) >= torchCount) break;
    vec3 L = torchPos[i].xyz - eye;
    float b = dot(L, rd);
    float h = sqrt(max(dot(L, L) - b * b, 0.0)) + 0.12;
    float a = (atan((end - b) / h) - atan(-b / h)) / h;
    col += torchCol[i].rgb * a * torchCol[i].w;
  }
  gl_FragColor = vec4(col, 1.0);
}`;
const composite = `precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D sceneSampler;
uniform vec2 texel;
void main(void) {
  vec4 c = texture2D(sceneSampler, vUV);
  vec3 f = 0.36 * texture2D(textureSampler, vUV).rgb
    + 0.16 * (texture2D(textureSampler, vUV + texel * vec2(1.2, 0.6)).rgb
    + texture2D(textureSampler, vUV + texel * vec2(-0.6, 1.2)).rgb
    + texture2D(textureSampler, vUV + texel * vec2(-1.2, -0.6)).rgb
    + texture2D(textureSampler, vUV + texel * vec2(0.6, -1.2)).rgb);
  gl_FragColor = vec4(c.rgb + f, c.a);
}`;
// What the pass needs from the atmosphere each frame.
export type FogFrame = {
  layers: FogLayers;
  // Direction to the light (sun or moon) and its colour times strength.
  light: number[];
  colour: number[];
  // Shafts' strength; lantern halo strength.
  shafts: number;
  halo: number;
  time: number;
  shadows?: CascadedShadowGenerator;
  torches: PointLight[];
};
export function createVolumetricFog(scene: Scene) {
  const engine = scene.getEngine();
  let pass: PostProcess | undefined,
    blend: PostProcess | undefined,
    owner: Camera | undefined;
  const invView = new Matrix(),
    lights = new Float32Array(64),
    torchPos = new Float32Array(maxTorches * 4),
    torchCol = new Float32Array(maxTorches * 4);
  let frame: FogFrame | undefined;
  function dispose() {
    if (owner) {
      pass?.dispose(owner);
      blend?.dispose(owner);
      // The pre-pass drops the depth it wrote for us.
      scene.prePassRenderer?.markAsDirty();
    }
    pass = blend = owner = undefined;
  }
  return {
    // Build or remove the pass for a preset. Call after ambient occlusion and
    // before bloom and tone mapping, so it lands between them in the chain.
    configure(q: Quality, camera: Camera) {
      dispose();
      const { steps, ratio } = fogMarch(q);
      if (!steps || engine.version < 2) return false;
      const prePass = scene.enablePrePassRenderer();
      if (!prePass) return false;
      Effect.ShadersStore["cwFogMarch" + steps + "FragmentShader"] =
        march(steps);
      Effect.ShadersStore["cwFogBlendFragmentShader"] = composite;
      const half = Constants.TEXTURETYPE_HALF_FLOAT;
      pass = new PostProcess("fog march", "cwFogMarch" + steps, {
        uniforms: [
          "lightMatrix",
          "invView",
          "frustum",
          "eye",
          "sunDir",
          "sunCol",
          "layersA",
          "layersB",
          "torchPos",
          "torchCol",
          "torchCount",
        ],
        samplers: ["depthSampler", "sunShadow"],
        size: 1,
        camera,
        samplingMode: Texture.BILINEAR_SAMPLINGMODE,
        engine,
        reusable: false,
        textureType: half,
      });
      // The pre-pass writes view depth for this pass.
      pass._prePassEffectConfiguration = {
        name: "cwFog",
        enabled: true,
        texturesRequired: [Constants.PREPASS_DEPTH_TEXTURE_TYPE],
      };
      blend = new PostProcess("fog blend", "cwFogBlend", {
        uniforms: ["texel"],
        samplers: ["sceneSampler"],
        size: ratio,
        camera,
        samplingMode: Texture.BILINEAR_SAMPLINGMODE,
        engine,
        reusable: false,
        textureType: half,
      });
      owner = camera;
      const march0 = pass;
      pass.onApply = (effect) => {
        const f = frame,
          cam = scene.activeCamera ?? camera,
          rt = prePass.getRenderTarget();
        effect.setTexture(
          "depthSampler",
          rt.textures[prePass.getIndex(Constants.PREPASS_DEPTH_TEXTURE_TYPE)],
        );
        cam.getViewMatrix().invertToRef(invView);
        effect.setMatrix("invView", invView);
        const tanY = Math.tan(cam.fov / 2),
          aspect = engine.getAspectRatio(cam);
        const c = f?.shadows,
          cascades = c && c.getShadowMap() ? c.numCascades : 0;
        effect.setFloat4(
          "frustum",
          tanY * aspect,
          tanY,
          c ? c.shadowMaxZ : 60,
          0,
        );
        const e = cam.globalPosition;
        effect.setFloat3("eye", e.x, e.y, e.z);
        if (c && cascades) {
          for (let i = 0; i < cascades; i++)
            c.getCascadeTransformMatrix(i)?.copyToArray(lights, i * 16);
          effect.setDepthStencilTexture("sunShadow", c.getShadowMap());
        }
        effect.setMatrices("lightMatrix", lights);
        const l = f?.layers;
        effect.setFloat4(
          "sunDir",
          f?.light[0] ?? 0,
          f?.light[1] ?? 1,
          f?.light[2] ?? 0,
          l?.g ?? 0.5,
        );
        effect.setFloat4(
          "sunCol",
          f?.colour[0] ?? 0,
          f?.colour[1] ?? 0,
          f?.colour[2] ?? 0,
          cascades,
        );
        effect.setFloat4(
          "layersA",
          l?.haze ?? 0,
          l?.hazeFalloff ?? 0,
          l?.mist ?? 0,
          l?.mistFalloff ?? 0,
        );
        effect.setFloat4(
          "layersB",
          l?.base ?? 0,
          f?.time ?? 0,
          f?.shafts ?? 0,
          0,
        );
        // The nearest lit lanterns.
        let n = 0;
        if (f && f.halo > 0) {
          const near = f.torches
            .filter((t) => t.isEnabled() && t.intensity > 0)
            .map((t) => ({ t, d: t.position.subtract(e).lengthSquared() }))
            .sort((a, b) => a.d - b.d)
            .slice(0, maxTorches);
          for (const { t } of near) {
            const p = t.position,
              k = t.intensity * f.halo;
            torchPos.set([p.x, p.y, p.z, t.range], n * 4);
            // The fog round the lamp, without the drift (worked out here
            // once rather than for every pixel).
            const d = Math.max(densityAt(f.layers, p.y), 0.004);
            torchCol.set(
              [t.diffuse.r * k, t.diffuse.g * k, t.diffuse.b * k, d],
              n * 4,
            );
            n++;
          }
        }
        effect.setArray4("torchPos", torchPos as unknown as number[]);
        effect.setArray4("torchCol", torchCol as unknown as number[]);
        effect.setFloat("torchCount", n);
      };
      blend.onApply = (effect) => {
        effect.setTextureFromPostProcess("sceneSampler", march0);
        effect.setFloat2("texel", 1 / blend!.width, 1 / blend!.height);
      };
      prePass.markAsDirty();
      return true;
    },
    // This frame's sun, fog and lanterns.
    update(f: FogFrame) {
      frame = f;
    },
    get active() {
      return !!pass;
    },
    dispose,
  };
}
export type VolumetricFog = ReturnType<typeof createVolumetricFog>;
