import {
  Constants,
  Effect,
  MeshBuilder,
  ShaderMaterial,
  Vector3,
  type AbstractMesh,
  type Camera,
  type Scene,
} from "@babylonjs/core";
import { glowActive } from "./glow";
import { windowGlow } from "./materials";
import { aerial } from "./sky";
import {
  densityFrom,
  haloFade,
  haloLook,
  haloRadius,
  haloStrength,
  panes,
  windowHaloFade,
  windowHaloStrength,
  type Pane,
} from "./fogHalo";

// Halos round lamps and lit windows on Medium (src/fogHalo.ts): one quad,
// a thin instance per halo near the eye, turned to face the camera in its
// vertex shader and added over the frame, depth tested so walls hide the
// halos behind them. One draw call and one shader. Shown with Medium's
// glow layer (src/glow.ts): Low has neither, and High and Ultra bloom the
// HDR frame and march the fog, lit from the lamps, instead.
//
// Each instance's "matrix" carries the halo, not a transform: the first
// row its centre and radius, the second its colour and whether it is a
// window. A window's pane is lit or dark by the same noise over world
// position as its glass (the Lamplight plugin, src/materials.ts), worked
// out here on the GPU at the pane's centre so the two agree.
Effect.ShadersStore["cwFogHaloVertexShader"] = `precision highp float;
attribute vec3 position;
attribute vec4 world0;
attribute vec4 world1;
uniform mat4 view;
uniform mat4 viewProjection;
uniform vec3 cameraPosition;
varying vec2 vDisc;
varying vec3 vColour;
float cwLampHash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
float cwLampNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(cwLampHash(i), cwLampHash(i + vec3(1, 0, 0)), f.x),
        mix(cwLampHash(i + vec3(0, 1, 0)), cwLampHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(cwLampHash(i + vec3(0, 0, 1)), cwLampHash(i + vec3(1, 0, 1)), f.x),
        mix(cwLampHash(i + vec3(0, 1, 1)), cwLampHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
void main(void) {
  vec3 c = world0.xyz;
  float r = world0.w;
  vColour = world1.rgb;
  if (world1.w > 0.5)
    vColour *= smoothstep(0.38, 0.62, cwLampNoise(c * vec3(0.28, 0.33, 0.28)));
  vec3 toEye = cameraPosition - c;
  float d = max(length(toEye), 1e-3);
  // Drawn a little towards the eye, so the wall behind a lamp or round a
  // window does not cut the disc.
  c += toEye / d * min(0.8 * r, 0.5 * d);
  vec3 right = vec3(view[0][0], view[1][0], view[2][0]);
  vec3 up = vec3(view[0][1], view[1][1], view[2][1]);
  vDisc = position.xy * 2.0;
  gl_Position = viewProjection * vec4(c + (right * position.x + up * position.y) * 2.0 * r, 1.0);
  // A dark pane draws nothing.
  if (dot(vColour, vec3(1.0)) <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
Effect.ShadersStore["cwFogHaloFragmentShader"] = `precision highp float;
varying vec2 vDisc;
varying vec3 vColour;
void main(void) {
  float q = dot(vDisc, vDisc);
  // A bright core in a wide skirt, gone at the rim.
  float a = (0.45 * exp(-q * 7.0) + 0.55 * exp(-q * 2.2)) * max(1.0 - q, 0.0);
  gl_FragColor = vec4(vColour * a, 1.0);
}`;

export type HaloLamp = { x: number; y: number; z: number; kind: string };
let enabled = true;
// Turn the halos off and on, for measuring them.
export function setFogHalos(on: boolean) {
  enabled = on;
}

export function createFogHalos(scene: Scene, lamps: readonly HaloLamp[]) {
  const quad = MeshBuilder.CreatePlane("fog halo", { size: 1 }, scene);
  const material = new ShaderMaterial(
    "fog halo",
    scene,
    { vertex: "cwFogHalo", fragment: "cwFogHalo" },
    {
      attributes: ["position"],
      uniforms: ["view", "viewProjection", "cameraPosition"],
      needAlphaBlending: true,
    },
  );
  material.alphaMode = Constants.ALPHA_ONEONE;
  material.disableDepthWrite = true;
  material.backFaceCulling = false;
  quad.material = material;
  quad.isPickable = false;
  quad.applyFog = false;
  // Placed in its shader: never culled by where the quad itself is.
  quad.alwaysSelectAsActiveMesh = true;
  const lampMost = Math.min(haloLook.most, lamps.length),
    most = lampMost + haloLook.window.most;
  const data = new Float32Array(most * 16);
  quad.thinInstanceSetBuffer("matrix", data, 16, false);
  // Built now, instanced, not when the first lamp is lit.
  quad.thinInstanceCount = 1;
  material.forceCompilation(quad, undefined, { useInstances: true });
  quad.setEnabled(false);
  const eye = new Vector3(),
    at = new Vector3();
  const near: { lamp: HaloLamp; d: number }[] = [];
  // The panes of every lamplit window mesh, gathered as the meshes are
  // built (houses near the eye are built and dropped as it moves).
  const windows = new Map<AbstractMesh, Pane[]>();
  const seen = new WeakSet<AbstractMesh>();
  // A few meshes a call, so a street of houses built at once does not
  // stall a frame.
  function gather() {
    let left = 4;
    for (const m of scene.meshes) {
      if (seen.has(m) || !m.material?.pluginManager?.getPlugin("Lamplight"))
        continue;
      if (!left--) return;
      seen.add(m);
      const p = m.getVerticesData("position"),
        i = m.getIndices();
      if (!p || !i) continue;
      const w = m.computeWorldMatrix(true),
        world = new Float32Array(p.length);
      for (let k = 0; k < p.length; k += 3) {
        Vector3.TransformCoordinatesFromFloatsToRef(
          p[k],
          p[k + 1],
          p[k + 2],
          w,
          at,
        );
        world[k] = at.x;
        world[k + 1] = at.y;
        world[k + 2] = at.z;
      }
      windows.set(m, panes(world, i));
      m.onDisposeObservable.addOnce(() => windows.delete(m));
    }
  }
  // The nearest panes, picked a few times a second.
  let picked: { p: Pane; d: number }[] = [],
    frame = 0;
  const forward = new Vector3(),
    taken = new Set<string>();
  function pick(camera: Camera) {
    const gone = haloLook.window.gone;
    camera.getDirectionToRef(Vector3.Forward(), forward);
    const list: { p: Pane; d: number }[] = [];
    for (const [m, set] of windows) {
      if (!m.isEnabled()) continue;
      for (const p of set) {
        const dx = p.x - eye.x,
          dy = p.y - eye.y,
          dz = p.z - eye.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        // Not those behind the eye.
        if (d2 >= gone * gone) continue;
        if (dx * forward.x + dy * forward.y + dz * forward.z < -p.r - 2)
          continue;
        list.push({ p, d: Math.sqrt(d2) });
      }
    }
    list.sort((a, b) => a.d - b.d);
    // A house near the eye has its detail built over its plain front, so
    // its panes come twice: one halo each.
    taken.clear();
    picked = [];
    for (const e of list) {
      if (picked.length >= haloLook.window.most) break;
      const key =
        Math.round(e.p.x * 4) +
        "," +
        Math.round(e.p.y * 4) +
        "," +
        Math.round(e.p.z * 4);
      if (taken.has(key)) continue;
      taken.add(key);
      picked.push(e);
    }
  }
  return {
    // This frame's halos: `night` 0 by day to 1 at night, `lit` whether a
    // lamp is burning, `clock` seconds for the flicker.
    update(night: number, lit: (lamp: HaloLamp) => boolean, clock: number) {
      const camera = scene.activeCamera;
      const dark = haloStrength(night, 0),
        level = windowGlow(night);
      if (!enabled || !glowActive() || !camera || (dark <= 0 && level <= 0)) {
        quad.setEnabled(false);
        return;
      }
      eye.copyFrom(camera.globalPosition);
      if (frame % 10 === 0) gather();
      if (frame++ % 4 === 0) pick(camera);
      let n = 0;
      if (dark > 0) {
        near.length = 0;
        for (const lamp of lamps) {
          const d = Math.hypot(lamp.x - eye.x, lamp.y - eye.y, lamp.z - eye.z);
          if (d >= haloLook.gone || !lit(lamp)) continue;
          near.push({ lamp, d });
        }
        near.sort((a, b) => a.d - b.d);
        for (const { lamp, d } of near) {
          if (n >= lampMost) break;
          const density = densityFrom(aerial, lamp.y);
          const k = haloStrength(night, density) * haloFade(d);
          if (k < 0.01) continue;
          const flicker =
            lamp.kind === "lantern"
              ? 1
              : 0.93 + 0.07 * Math.sin(clock * 9 + lamp.x * 3.1 + lamp.z);
          const c = haloLook.colour[lamp.kind] ?? haloLook.colour.torch;
          // Fog between the lamp and the eye dims it too.
          const shown = k * flicker * Math.exp(-density * d * 0.5);
          n = put(n, lamp, haloRadius(lamp.kind, density), c, shown, 0);
        }
      }
      if (level > 0) {
        const c = haloLook.window.colour;
        for (const { p, d } of picked) {
          const density = densityFrom(aerial, p.y);
          const k =
            windowHaloStrength(level, density) *
            windowHaloFade(d) *
            Math.exp(-density * d * 0.5);
          if (k < 0.01) continue;
          n = put(n, p, p.r * (1 + 0.3 * k), c, k, 1);
        }
      }
      quad.setEnabled(n > 0);
      if (!n) return;
      quad.thinInstanceCount = n;
      quad.thinInstanceBufferUpdated("matrix");
    },
  };
  function put(
    n: number,
    p: { x: number; y: number; z: number },
    r: number,
    c: readonly number[],
    k: number,
    window: number,
  ) {
    const o = n * 16;
    data[o] = p.x;
    data[o + 1] = p.y;
    data[o + 2] = p.z;
    data[o + 3] = r;
    data[o + 4] = c[0] * k;
    data[o + 5] = c[1] * k;
    data[o + 6] = c[2] * k;
    data[o + 7] = window;
    return n + 1;
  }
}
export type FogHalos = ReturnType<typeof createFogHalos>;
