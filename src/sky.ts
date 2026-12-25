import {
  MaterialPluginBase,
  PBRBaseMaterial,
  RegisterMaterialPlugin,
  ShaderLanguage,
  StandardMaterial,
  type Material,
  type UniformBuffer,
} from "@babylonjs/core";
import { fogGlsl } from "./fog";

// The procedural sky and the aerial perspective that matches it.
//
// The sky is one shader on a dome drawn at the far plane: a scattering-style
// gradient, a sun disc with its glow, drifting fbm clouds, stars and a moon.
// Colours arrive in linear light. `look.x` picks the output: 0 leaves them
// linear for the post-processing pipeline and the light probe, 1 tone maps
// and gamma encodes them as the materials do on Medium, 2 only exposes and
// gamma encodes.
export const skyVertex = `precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main(void) {
  vDir = position;
  vec4 p = worldViewProjection * vec4(position, 1.0);
  // On the far plane, so everything else draws in front of it.
  gl_Position = p.xyww;
}`;
export const skyFragment = `precision highp float;
${fogGlsl}
varying vec3 vDir;
uniform vec3 sunDir;
uniform vec3 moonDir;
uniform vec3 zenithCol;
uniform vec3 horizonCol;
uniform vec3 sunCol;
uniform vec4 glow;
uniform vec4 state;
uniform vec4 look;
uniform vec3 cloudLit;
uniform vec3 cloudShade;

// Small multipliers on purpose: the noise asks for each lattice corner from
// two neighbouring cells, and a hash that scales by hundreds turns the GPU's
// rounding differences between them into different values, so the clouds
// showed hard seams along the rotated cell edges (pale wedges in the sky).
float hash2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
             mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float sum = 0.0, amp = 0.55;
  mat2 turn = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) {
    if (float(i) >= look.w) break;
    sum += amp * noise(p);
    p = turn * p;
    amp *= 0.5;
  }
  return sum;
}
// Henyey-Greenstein phase: forward scattering around the sun.
float phase(float mu, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * mu, 1.5));
}
vec3 aces(vec3 c) {
  const mat3 inMat = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 outMat = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = inMat * c;
  vec3 a = c * (c + 0.0245786) - 0.000090537;
  vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081;
  return clamp(outMat * (a / b), 0.0, 1.0);
}
void main(void) {
  vec3 d = normalize(vDir);
  float daylight = state.x, night = state.y, rain = state.z, time = state.w;
  float up = max(d.y, 0.0);
  float mu = dot(d, sunDir);
  // Sky: horizon to zenith, the horizon band warmed on the sun's side as the
  // fog is, so the two meet without a seam.
  float rise = pow(up, 0.42);
  // Haze with the sun behind is lit by the blue sky, not the sun: the
  // fog cools the same way (aerial fog below), so the two meet cleanly.
  vec3 haze = horizonCol * mix(vec3(1.0), vec3(0.8, 0.9, 1.12), glow.w * (1.0 - mu) * 0.5);
  float band = pow(1.0 - up, 3.0);
  vec3 col = mix(haze, zenithCol, rise);
  col += glow.rgb * cwSunward(mu) * band;
  // Mie glow round the sun, wider in haze and rain.
  float clear = 1.0 - 0.8 * rain;
  col += sunCol * (phase(mu, 0.82) * 0.018 + pow(max(mu, 0.0), 8.0) * 0.04 * band) * clear * daylight;
  // Below the horizon the haze carries on down.
  float probe = look.z;
  if (d.y < 0.0) {
    col = haze + glow.rgb * cwSunward(mu);
    // The light probe sees sunlit earth below, not more sky: a dim warm
    // bounce, so the ground does not light things from underneath.
    col = mix(col, horizonCol * vec3(0.28, 0.24, 0.18), probe * smoothstep(0.0, -0.12, d.y));
  }
  // Stars and the moon, behind the clouds.
  if (night > 0.01 && d.y > 0.0) {
    vec3 sp = d * 260.0;
    vec3 cell = floor(sp);
    float r = hash3(cell);
    if (r > 0.982) {
      vec3 at = vec3(hash3(cell + 1.7), hash3(cell + 3.1), hash3(cell + 5.3)) * 0.6 + 0.2;
      float dist = length(fract(sp) - at);
      float twinkle = 0.75 + 0.25 * sin(time * (2.0 + r * 9.0) + r * 60.0);
      float bright = (r - 0.982) / 0.018;
      col += vec3(0.8, 0.86, 1.0) * smoothstep(0.2, 0.0, dist) * bright * bright * 2.2 * twinkle
        * night * smoothstep(0.0, 0.25, d.y) * (1.0 - probe);
    }
  }
  float md = dot(d, moonDir);
  float moonMask = smoothstep(0.99935, 0.99955, md);
  if (moonMask > 0.0) {
    vec2 face = vec2(dot(d, normalize(cross(moonDir, vec3(0.0, 1.0, 0.0)))), d.y - moonDir.y) * 900.0;
    float maria = noise(face * 0.12) * 0.6 + noise(face * 0.3) * 0.4;
    col = mix(col, vec3(0.75, 0.78, 0.85) * (0.75 + 0.35 * maria) * 1.6, moonMask * night);
  }
  col += vec3(0.32, 0.38, 0.55) * pow(max(md, 0.0), 400.0) * 0.35 * night;
  // Sun disc, a little soft at the rim. The probe leaves it out: the sun
  // lamp already lights the scene directly.
  float disc = smoothstep(0.99962, 0.99978, mu);
  col += sunCol * disc * 28.0 * (1.0 - probe) * clear * smoothstep(-0.05, 0.02, d.y);
  // Clouds: two octave-limited fbm layers projected on a high plane.
  float dens = 0.0;
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.14) * 0.75 + vec2(time * 0.006, time * 0.0025);
    float cover = mix(0.4, 0.97, rain);
    float n = fbm(uv * 1.3) + 0.25 * fbm(uv * 4.0 + 7.0) - 0.12;
    dens = smoothstep(1.0 - cover, 1.0 - cover + 0.38, n);
    // Light comes through thin edges and the near side of the sun.
    float toward = fbm((uv + sunDir.xz * 0.06) * 1.3);
    float lit = clamp(0.55 + (n - toward) * 2.2, 0.0, 1.0);
    vec3 cc = mix(cloudShade, cloudLit, lit);
    cc += sunCol * phase(mu, 0.55) * 0.5 * (1.0 - dens) * daylight * clear;
    float fade = smoothstep(0.0, 0.2, d.y);
    // Near the horizon the clouds melt into haze.
    cc = mix(haze, cc, smoothstep(0.0, 0.35, d.y));
    col = mix(col, cc, dens * fade * 0.96);
  }
  // The shaft pass: only the sun and its near glow, where clouds let it by.
  if (look.x > 2.5) {
    float shaft = disc * 6.0 + pow(max(mu, 0.0), 600.0) * 1.5 + pow(max(mu, 0.0), 60.0) * 0.25;
    col = sunCol * shaft * (1.0 - dens * 0.9) * smoothstep(-0.02, 0.04, d.y);
  }
  else if (look.x > 1.5) col = pow(clamp(col * look.y, 0.0, 1.0), vec3(0.4545));
  else if (look.x > 0.5) col = pow(aces(col * look.y), vec3(0.4545));
  gl_FragColor = vec4(col, 1.0);
}`;

// Aerial perspective: exponential height fog with sun-side inscattering,
// worked into every Standard and PBR material through a plugin. It takes
// over Babylon's own fog factor and colour, so a material without the plugin
// still fogs, only more plainly. Values are shared by all materials.
export const aerial = {
  // Density at the base height, per metre, and how fast it thins with
  // height. Fog starts a few metres out so the player stays crisp.
  density: 0.008,
  falloff: 0.03,
  base: 0,
  start: 6,
  // A second, low layer: mist in the streets at dawn, in rain and at night.
  mist: 0,
  mistFalloff: 0.2,
  // Direction to the sun and the inscattered colour towards it (linear),
  // shaped by a Henyey-Greenstein phase (src/fog.ts). `glowScale` turns it
  // down where the ray-marched fog adds the sunlit part itself.
  sun: [0, 1, 0] as number[],
  glow: [0, 0, 0] as number[],
  glowScale: 1,
  // How much bluer the haze is with the sun behind.
  cool: 0,
};
class AerialFog extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, "AerialFog", 300, undefined, true, true);
  }
  isCompatible(language: ShaderLanguage) {
    return language === ShaderLanguage.GLSL;
  }
  getClassName() {
    return "AerialFog";
  }
  getUniforms() {
    return {
      ubo: [
        { name: "cwFogA", size: 4, type: "vec4" },
        { name: "cwFogB", size: 4, type: "vec4" },
        { name: "cwFogC", size: 4, type: "vec4" },
        { name: "cwFogD", size: 4, type: "vec4" },
      ],
      fragment: `uniform vec4 cwFogA;
uniform vec4 cwFogB;
uniform vec4 cwFogC;
uniform vec4 cwFogD;`,
    };
  }
  bindForSubMesh(ubo: UniformBuffer) {
    const a = aerial;
    ubo.updateFloat4("cwFogA", a.density, a.falloff, a.base, a.start);
    ubo.updateFloat4("cwFogB", a.sun[0], a.sun[1], a.sun[2], a.cool);
    ubo.updateFloat4("cwFogC", a.glow[0], a.glow[1], a.glow[2], a.glowScale);
    ubo.updateFloat4("cwFogD", a.mist, a.mistFalloff, 0, 0);
  }
  getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef FOG
${fogGlsl}
// One exponential layer's fog along the ray, exact (src/fog.ts).
float cwLayer(float d, float k, float L, float dh) {
  float at = d * exp(-k * max(vEyePosition.y - cwFogA.z, 0.0));
  float kh = k * dh;
  float fall = abs(kh) > 0.01 ? (1.0 - exp(-kh)) / kh : 1.0 - 0.5 * kh;
  return at * L * max(fall, 0.0);
}
float cwFogFactor() {
  vec3 ray = vPositionW - vEyePosition.xyz;
  float L = max(length(ray) - cwFogA.w, 0.0);
  float dh = ray.y * L / max(length(ray), 0.001);
  // The high haze and the low mist, each thinning with height.
  float t = exp(-cwLayer(cwFogA.x, cwFogA.y, L, dh) - cwLayer(cwFogD.x, cwFogD.y, L, dh));
#ifdef PBR
  // Babylon squares the factor into linear space for PBR; undo that.
  return pow(t, 0.4545);
#else
  return t;
#endif
}
vec3 cwFogColour() {
  vec3 dir = normalize(vPositionW - vEyePosition.xyz);
  float mu = dot(dir, cwFogB.xyz);
  // Gold towards the sun, a little bluer away from it, as the sky does.
  vec3 cool = mix(vec3(1.0), vec3(0.8, 0.9, 1.12), cwFogB.w * (1.0 - mu) * 0.5);
  vec3 tint = cwFogC.rgb * cwFogC.w * cwSunward(mu);
#ifdef PBR
  return vFogColor * cool + tint;
#else
  return vFogColor * pow(cool, vec3(0.4545)) + pow(max(tint, 0.0), vec3(0.4545));
#endif
}
#endif
`,
      "!float fog=CalcFogFactor\\(\\);": "float fog=cwFogFactor();",
      "!mix\\(vFogColor,": "mix(cwFogColour(),",
    };
  }
}
let registered = false;
export function installAerialFog() {
  if (registered) return;
  registered = true;
  RegisterMaterialPlugin("AerialFog", (m) =>
    m instanceof PBRBaseMaterial || m instanceof StandardMaterial
      ? new AerialFog(m)
      : null,
  );
}
