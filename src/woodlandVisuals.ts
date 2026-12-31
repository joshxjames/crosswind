import {
  Constants,
  Effect,
  Mesh,
  PBRMaterial,
  ShaderMaterial,
  Vector3,
  Vector4,
  VertexData,
  type Scene,
} from "@babylonjs/core";
import { chores } from "./chores";
import { copied } from "./inView";
import { plantMaterial, shared } from "./natureVisuals";
import type { Quality } from "./quality";
import { scatter } from "./scatter";
import { sight } from "./sight";
import { patchOf, singles } from "./undergrowth";
import type { createUndergrowth } from "./undergrowthVisuals";
import { Beams, Fireflies, LeafFall, type SizeOf } from "./woodland";

// Drawing what is in the air of a wood (src/woodland.ts). Beams are flat
// ribbons along the way the light falls, turned about their length to face
// the eye and added to the picture, soft at their sides, thinning out by the
// ground, near the eye and where the crowns begin; gnats in them and
// fireflies are the same ribbon drawn round. One mesh and one call for them
// all, and one for the leaves.

Effect.ShadersStore["cwBeamVertexShader"] = `precision highp float;
attribute vec3 position;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform vec4 sun;
varying vec2 vAt;
varying vec4 vLook;
varying float vNear;
void main(void) {
  // world0: foot and half width; world1: length, brightness, seed, whether it
  // is a beam; world2: colour.
  vec3 foot = world0.xyz;
  float r = world0.w;
  vec3 p;
  if (world1.w > 0.5) {
    vec3 mid = foot + sun.xyz * world1.x * (position.y + .5);
    vec3 across = cross(sun.xyz, mid - eye);
    across /= max(length(across), 1e-3);
    // Wider as it comes down, as the sun is not a point.
    p = mid + across * position.x * 2. * r * (1.25 - .5 * (position.y + .5));
  } else {
    vec3 to = eye - foot;
    vec3 right = normalize(cross(vec3(0., 1., 0.), to));
    vec3 up = normalize(cross(to, right));
    p = foot + (right * position.x + up * position.y) * 2. * r;
  }
  vAt = position.xy * 2.;
  vLook = vec4(world2.rgb * world1.y, world1.z + (world1.w > .5 ? 0. : 2.));
  vNear = length(p - eye);
  gl_Position = viewProjection * vec4(p, 1.);
}`;
Effect.ShadersStore["cwBeamFragmentShader"] = `precision highp float;
varying vec2 vAt;
varying vec4 vLook;
varying float vNear;
uniform vec4 state;
float hash(float n) { return fract(sin(n * 91.345) * 4753.54); }
float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash(i), hash(i + 1.), f); }
void main(void) {
  float a;
  if (vLook.w < 1.5) {
    float side = 1. - vAt.x * vAt.x;
    float up = vAt.y * .5 + .5;
    // Streaks run its length, from leaf edges on the way down, and drift as
    // the leaves do.
    float s = vLook.w * 57.;
    float streak = noise(vAt.x * 3.1 + s + state.x * .13) * .55 + noise(vAt.x * 7.7 - s - state.x * .21) * .45;
    a = side * side * (.3 + 1.1 * streak);
    a *= smoothstep(0., .1, up) * (1. - smoothstep(.45, 1., up));
    a *= smoothstep(1.2, 5., vNear) * (1. - smoothstep(34., 62., vNear) * .7);
  } else {
    float q = dot(vAt, vAt);
    a = exp(-q * 5.) * max(1. - q, 0.) * smoothstep(.5, 1.4, vNear);
  }
  gl_FragColor = vec4(vLook.rgb * a * state.y, 1.);
}`;
const most = 420;
export function createWoodland(
  scene: Scene,
  sizeOf: SizeOf,
  undergrowth: ReturnType<typeof createUndergrowth>,
) {
  const beams = new Beams(sizeOf),
    fall = new LeafFall(sizeOf),
    flies = new Fireflies();
  // ---- Light ----
  const quad = new Mesh("wood.light", scene),
    shape = new VertexData();
  shape.positions = [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0];
  shape.indices = [0, 1, 2, 0, 2, 3];
  shape.applyToMesh(quad);
  const light = new ShaderMaterial(
    "wood.light",
    scene,
    { vertex: "cwBeam", fragment: "cwBeam" },
    {
      attributes: ["position"],
      uniforms: ["viewProjection", "eye", "sun", "state"],
      needAlphaBlending: true,
    },
  );
  light.alphaMode = Constants.ALPHA_ONEONE;
  light.disableDepthWrite = true;
  light.backFaceCulling = false;
  quad.material = light;
  quad.isPickable = false;
  quad.applyFog = false;
  quad.alwaysSelectAsActiveMesh = true;
  const data = new Float32Array(most * 16);
  quad.thinInstanceSetBuffer("matrix", data, 16, false);
  quad.thinInstanceCount = 1;
  light.forceCompilation(quad, undefined, { useInstances: true });
  quad.setEnabled(false);
  let n = 0;
  const put = (
    x: number,
    y: number,
    z: number,
    r: number,
    long: number,
    bright: number,
    seed: number,
    beam: boolean,
    c: readonly number[],
  ) => {
    if (n >= most || bright <= 0.002) return;
    data.set([x, y, z, r, long, bright, seed, +beam, c[0], c[1], c[2], 0], n * 16);
    n++;
  };
  // ---- Leaves ----
  const leaves: { mesh: Mesh; matrices: Float32Array; colours: Float32Array; n: number }[] = [],
    room = 260;
  function dress() {
    const picture = undergrowth.picture;
    if (leaves.length || !picture) return;
    const m = plantMaterial(
      scene,
      "wood.leaves",
      {
        leaf: true,
        card: true,
        haze: true,
        far: true,
        shade: true,
        fade: [36, 42],
      },
      0.7,
    );
    m.albedoTexture = picture;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
    m.alphaCutOff = 0.3;
    m.backFaceCulling = false;
    m.maxSimultaneousLights = 2;
    scatter(m, "canopy");
    for (let k = 0; k < singles; k++) {
      const mesh = new Mesh("wood.leaf", scene),
        vd = new VertexData(),
        { u0, v0, u1, v1 } = patchOf("single", k);
      // A leaf a metre long, its stalk behind, curled up a little at its
      // sides.
      vd.positions = [-0.4, 0.09, -0.5, 0, 0, -0.5, 0.4, 0.09, -0.5, -0.4, 0.12, 0.5, 0, 0.05, 0.5, 0.4, 0.12, 0.5];
      vd.normals = [0.3, 1, 0, 0, 1, 0, -0.3, 1, 0, 0.3, 1, 0, 0, 1, 0, -0.3, 1, 0];
      vd.colors = Array(24).fill(1);
      const mid = (u0 + u1) / 2;
      vd.uvs = [u0, v0, mid, v0, u1, v0, u0, v1, mid, v1, u1, v1];
      vd.indices = [0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4];
      vd.applyToMesh(mesh);
      mesh.setVerticesData("nature", new Float32Array([1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0]), false, 2);
      mesh.material = m;
      mesh.isPickable = false;
      mesh.receiveShadows = true;
      mesh.alwaysSelectAsActiveMesh = true;
      copied(mesh);
      const matrices = new Float32Array(room * 16),
        colours = new Float32Array(room * 4).fill(1);
      mesh.thinInstanceSetBuffer("matrix", matrices, 16, false);
      mesh.thinInstanceSetBuffer("color", colours, 4, false);
      mesh.thinInstanceCount = 0;
      leaves.push({ mesh, matrices, colours, n: 0 });
    }
  }
  // Ready with the rest, so that no shader is met for the first time in play.
  chores.add("wood leaves", dress);
  function drawLeaves() {
    for (const l of leaves) l.n = 0;
    for (const l of fall.list) {
      if (!l.alive) continue;
      const v = leaves[l.look % leaves.length];
      if (v.n >= room || !sight.sees(l.x, l.y, l.z, 0.3)) continue;
      const o = v.n * 16,
        m = v.matrices,
        cy = Math.cos(l.yaw),
        sy = Math.sin(l.yaw),
        ct = Math.cos(l.tip),
        st = Math.sin(l.tip),
        cr = Math.cos(l.roll),
        sr = Math.sin(l.roll),
        s = l.size;
      // Rolled about its length, tipped about its width, then turned.
      const x = [cr, sr, 0],
        y = [-sr * ct, cr * ct, st],
        z = [sr * st, -cr * st, ct];
      for (const [k, a] of [x, y, z].entries()) {
        m[o + k * 4] = (a[0] * cy + a[2] * sy) * s;
        m[o + k * 4 + 1] = a[1] * s;
        m[o + k * 4 + 2] = (-a[0] * sy + a[2] * cy) * s;
        m[o + k * 4 + 3] = 0;
      }
      m[o + 12] = l.x;
      m[o + 13] = l.y;
      m[o + 14] = l.z;
      m[o + 15] = 1;
      // Browner once it is down.
      const t = l.tone * (l.lying > 0 ? 0.8 : 1);
      v.colours[v.n * 4] = v.colours[v.n * 4 + 1] = v.colours[v.n * 4 + 2] = t;
      v.n++;
    }
    for (const { mesh, n } of leaves) {
      mesh.thinInstanceCount = n;
      mesh.setEnabled(n > 0);
      if (!n) continue;
      mesh.thinInstanceBufferUpdated("matrix");
      mesh.thinInstanceBufferUpdated("color");
    }
  }
  let share = 0,
    marched = false,
    linear = false;
  const last = new Vector3(Infinity, 0, 0),
    toSun = new Vector3(0, 1, 0);
  return {
    quality(q: Quality) {
      share = Math.min(1.5, q.woodland / 32);
      // Where the fog is marched through the shadows (High and up) the light
      // in it falls in shafts of itself: fewer of these are laid over it.
      marched = q.fogSteps > 0;
      linear = q.post;
      if (!share) fall.clear();
    },
    update(
      seconds: number,
      sky: { night: number; rain: number; daylight: number },
      p: { x: number; y: number; z: number },
    ) {
      dress();
      const eye = shared.eye,
        s = shared.sunDir;
      toSun.set(s.x, Math.max(0.02, s.y), s.z).normalize();
      const away = Math.hypot(eye.x - last.x, eye.z - last.z);
      last.set(eye.x, 0, eye.z);
      const dry = 1 - 0.9 * sky.rain,
        many = Math.round((marched ? 14 : 26) * share),
        sees = (x: number, y: number, z: number) => sight.sees(x, y, z, 1.5);
      if (away > 25) {
        beams.settle(eye, toSun, many, sees);
        fall.clear();
      } else beams.step(seconds, eye, toSun, many, sees);
      fall.step(seconds, eye, Math.round(150 * share));
      drawLeaves();
      // Strongest while the sun is low enough to come in aslant.
      n = 0;
      const sun = shared.sun,
        aslant = 0.55 + 0.45 * Math.min(1, Math.max(0, (0.95 - toSun.y) / 0.5)),
        power = dry * aslant * (sky.night > 0.5 ? 0.9 : 0.34) * (marched ? 0.7 : 1);
      for (const b of beams.list) {
        const lit = b.shown * power * (0.7 + 0.6 * b.seed);
        // A ray in dusty air is most seen looking towards the light.
        const dx = b.x - eye.x,
          dz = b.z - eye.z,
          l = Math.hypot(dx, dz) || 1,
          towards = (dx * toSun.x + dz * toSun.z) / l,
          k = lit * (0.62 + 0.5 * Math.max(0, towards) ** 1.5);
        put(b.x, b.y, b.z, b.r, b.long, k, b.seed, true, [
          sun.x * 0.21,
          sun.y * 0.2,
          sun.z * 0.15,
        ]);
        // Gnats dance in the light of it.
        if (sky.night < 0.4 && share > 0.5)
          for (let g = 0; g < 4; g++) {
            const t = shared.time * (0.8 + 0.2 * g) + b.seed * 60 + g * 2.1,
              up = 0.8 + g * 0.5 + 0.35 * Math.sin(t * 1.7),
              f = up / toSun.y;
            put(
              b.x + toSun.x * f + b.r * 0.7 * Math.sin(t * 1.3 + g),
              b.y + up,
              b.z + toSun.z * f + b.r * 0.7 * Math.cos(t * 1.1 + g * 2),
              0.018,
              0,
              lit * 1.6,
              0,
              false,
              [sun.x, sun.y * 0.95, sun.z * 0.7],
            );
          }
      }
      const dark = Math.max(0, (sky.night - 0.55) / 0.45) * dry;
      flies.step(seconds, p, dark > 0 ? Math.round(56 * share) : 0);
      for (const g of flies.list) {
        put(g.x, g.y, g.z, 0.035, 0, g.lit * dark * 1.6, 0, false, [0.75, 1, 0.3]);
        put(g.x, g.y, g.z, 0.24, 0, g.lit * dark * 0.16, 0, false, [0.6, 1, 0.2]);
      }
      quad.setEnabled(n > 0);
      if (!n) return;
      quad.thinInstanceCount = n;
      quad.thinInstanceBufferUpdated("matrix");
      light.setVector3("eye", new Vector3(eye.x, eye.y, eye.z));
      light.setVector4("sun", new Vector4(toSun.x, toSun.y, toSun.z, 0));
      // Into linear light where the picture is finished afterwards.
      light.setVector4("state", new Vector4(shared.time, linear ? 0.55 : 1, 0, 0));
    },
    get beams() {
      return beams.list.length;
    },
    dispose() {
      quad.dispose();
      light.dispose();
      for (const l of leaves) l.mesh.dispose();
    },
  };
}
