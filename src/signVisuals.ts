import {
  Constants,
  Effect,
  MeshBuilder,
  ShaderMaterial,
  Vector3,
  type Scene,
} from "@babylonjs/core";
import type { Hunt } from "./hunt";

// Drawing the animals' tracks (src/hunt.ts): a cloven slot for deer and boar,
// a pad and four toes for a fox. They show while the player is bent low to
// look for them, and those of one that is hurt a little even when not. One
// quad, a thin instance per track, lying on the ground.
//
// Grass stands over them, so each is drawn as if it lay nearer the eye, where
// the look to it comes in over the blades: through those, and not through a
// hill or a rock further off.
//
// Each instance's "matrix" carries the track: the first row where it is and
// which way it points, the second its size, its kind, how plain it is and
// whether it is a hurt one's, the third the ground's slope.
Effect.ShadersStore["cwSignVertexShader"] = `precision highp float;
attribute vec3 position;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
uniform mat4 viewProjection;
uniform vec3 cameraPosition;
varying vec2 vAt;
varying vec4 vKind;
void main(void) {
  float s = sin(world0.w), c = cos(world0.w), size = world1.x;
  vAt = position.xy * 2.0;
  vKind = world1;
  vec2 p = position.xy * size;
  vec3 at = world0.xyz + vec3(p.x * c + p.y * s, 0.0, -p.x * s + p.y * c);
  vec2 off = at.xz - world0.xz, look = world0.xz - cameraPosition.xz;
  float along = max(length(look), 0.01);
  // Further off it is tipped up towards the eye, or it would be a line.
  float tip = clamp(0.62 - (cameraPosition.y - world0.y) / along, 0.0, 0.62);
  at.y += dot(off, world2.xy) + 0.03 + tip * (dot(off, look / along) + size * 0.4);
  gl_Position = viewProjection * vec4(at, 1.0);
  vec3 toEye = cameraPosition - at;
  float d = max(length(toEye), 0.001);
  float over = d * min(0.62, 0.9 / max(toEye.y, 0.4));
  vec4 nearer = viewProjection * vec4(at + toEye / d * over, 1.0);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  if (world1.z <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
Effect.ShadersStore["cwSignFragmentShader"] = `precision highp float;
uniform vec3 light;
varying vec2 vAt;
varying vec4 vKind;
float blob(vec2 p, vec2 at, vec2 r) {
  vec2 q = (p - at) / r;
  return 1.0 - dot(q, q);
}
void main(void) {
  vec2 p = vAt;
  float k;
  if (vKind.y > 0.5) {
    k = max(blob(p, vec2(0.0, -0.28), vec2(0.34, 0.27)),
        max(blob(p, vec2(-0.42, 0.1), vec2(0.14, 0.2)),
        max(blob(p, vec2(0.42, 0.1), vec2(0.14, 0.2)),
        max(blob(p, vec2(-0.17, 0.42), vec2(0.14, 0.22)),
            blob(p, vec2(0.17, 0.42), vec2(0.14, 0.22))))));
  } else {
    // Two halves, drawn in towards the point.
    float side = abs(p.x) - 0.06 - 0.1 * (0.6 - p.y) * 0.4;
    k = blob(vec2(side, p.y), vec2(0.17, -0.02), vec2(0.18 + 0.05 * (0.4 - p.y), 0.72));
  }
  float body = smoothstep(0.0, 0.35, k), rim = body * (1.0 - smoothstep(0.35, 0.95, k));
  float glow = max(0.0, 1.0 - dot(p, p)) * 0.3;
  float a = max(body * (0.5 + 0.5 * rim), glow) * vKind.z;
  if (a < 0.004) discard;
  vec3 c = mix(vec3(0.95, 0.8, 0.46), vec3(1.0, 0.5, 0.22), vKind.w);
  gl_FragColor = vec4(c * light, a);
}`;

const most = 160;
// How far off they are drawn, and from where they fade.
const reach = 34;
export function createSigns(scene: Scene) {
  const quad = MeshBuilder.CreatePlane("tracks", { size: 1 }, scene),
    material = new ShaderMaterial(
      "tracks",
      scene,
      { vertex: "cwSign", fragment: "cwSign" },
      {
        attributes: ["position"],
        uniforms: ["viewProjection", "cameraPosition", "light"],
        needAlphaBlending: true,
      },
    );
  material.alphaMode = Constants.ALPHA_COMBINE;
  material.disableDepthWrite = true;
  material.backFaceCulling = false;
  material.setVector3("light", new Vector3(1, 1, 1));
  quad.material = material;
  quad.isPickable = false;
  quad.applyFog = false;
  quad.alwaysSelectAsActiveMesh = true;
  const data = new Float32Array(most * 16);
  quad.thinInstanceSetBuffer("matrix", data, 16, false);
  quad.thinInstanceCount = 1;
  material.forceCompilation(quad, undefined, { useInstances: true });
  quad.setEnabled(false);
  const lit = new Vector3();
  let looking = 0;
  return {
    update(
      hunt: Hunt | undefined,
      p: { x: number; y: number; z: number; height: number },
      seconds: number,
      daylight: number,
    ) {
      const low = p.height < 1.4;
      looking += (+low - looking) * Math.min(1, seconds * (low ? 3 : 1.4));
      let n = 0;
      if (hunt?.signs.length) {
        const { signs, clock, land } = hunt;
        // The newest first, should there be too many to draw.
        for (let i = signs.length - 1; i >= 0 && n < most; i--) {
          const s = signs[i],
            d = Math.hypot(s.x - p.x, s.z - p.z),
            seen = Math.max(looking, s.hurt ? 0.45 : 0);
          if (d > reach || seen < 0.02) continue;
          const old = (clock - s.at) / s.last,
            plain =
              seen *
              (1 - (d / reach) ** 2) *
              (s.hurt ? 1 : 0.85) *
              Math.max(0, 1 - old ** 1.5 * 0.85);
          const e = 0.3,
            o = n * 16;
          data[o] = s.x;
          data[o + 1] = s.y;
          data[o + 2] = s.z;
          data[o + 3] = s.yaw;
          data[o + 4] =
            (s.tribe === "fox" ? 0.15 : s.tribe === "boar" ? 0.2 : 0.23) *
            (0.7 + 0.3 * s.size) *
            // Kept big enough to make out from standing height.
            (1 + Math.min(1.9, d * 0.1));
          data[o + 5] = +(s.tribe === "fox");
          data[o + 6] = plain;
          data[o + 7] = +s.hurt;
          data[o + 8] =
            (land.ground(s.x + e, s.z) - land.ground(s.x - e, s.z)) / (2 * e);
          data[o + 9] =
            (land.ground(s.x, s.z + e) - land.ground(s.x, s.z - e)) / (2 * e);
          n++;
        }
      }
      quad.setEnabled(n > 0);
      if (!n) return;
      quad.thinInstanceCount = n;
      quad.thinInstanceBufferUpdated("matrix");
      const k = 0.28 + 0.72 * daylight;
      material.setVector3("light", lit.set(k, k, k));
    },
  };
}
