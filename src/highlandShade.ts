import {
  RawTexture,
  Texture,
  Constants,
  type Scene,
} from "@babylonjs/core";
import { grid, heights } from "./highland";

// The lie of the land, read off the grid of heights for its shader
// (src/landShading.ts): which way each point faces, how shut in it is, and
// how high the ridges stand to the east and west of it, where the sun and
// the moon come up and go down.
const { size, cell } = grid,
  n = size + 1;

// The mean height of the squares within `r` steps of every point, by running
// sums, whatever the radius.
function around(h: Float32Array, r: number) {
  const mid = new Float32Array(h.length),
    out = new Float32Array(h.length);
  const pass = (from: Float32Array, to: Float32Array, next: number, line: number) => {
    for (let a = 0; a < n; a++) {
      let sum = 0;
      const at = (i: number) => from[a * line + Math.min(n - 1, Math.max(0, i)) * next];
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) {
        to[a * line + i * next] = sum / (2 * r + 1);
        sum += at(i + r + 1) - at(i - r);
      }
    }
  };
  pass(h, mid, 1, n);
  pass(mid, out, n, 1);
  return out;
}
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
// (facing x, facing z, openness, hollow) at each point.
export function form(h = heights()) {
  const near = around(h, 1),
    mid = around(h, 4),
    wide = around(h, 14),
    out = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = j * n + i,
        l = i ? k - 1 : k,
        d = j ? k - n : k,
        gx = (h[k + 1] - h[l]) / (cell * (i ? 2 : 1)),
        gz = (h[k + n] - h[d]) / (cell * (j ? 2 : 1)),
        s = 1 / Math.hypot(gx, 1, gz),
        shut =
          Math.max(0, near[k] - h[k]) / (1.2 * cell) +
          Math.max(0, mid[k] - h[k]) / (3.4 * cell) +
          Math.max(0, wide[k] - h[k]) / (12 * cell),
        dip = (near[k] - h[k]) / 5 + (mid[k] - h[k]) / 26,
        o = (j * size + i) * 4;
      out[o] = byte(-gx * s * 0.5 + 0.5);
      out[o + 1] = byte(-gz * s * 0.5 + 0.5);
      out[o + 2] = byte(1 / (1 + 1.5 * shut));
      out[o + 3] = byte(Math.max(-1, Math.min(1, dip)) * 0.5 + 0.5);
    }
  return out;
}
// How steeply the skyline stands above each point towards the low sun in the
// east and in the west, as rise over run, 2 at most. The sun's path leans
// south (src/daylight.ts), so the way there does too.
export const horizonSize = size / 2;
export function horizons(h = heights()) {
  const out = new Uint8Array(horizonSize * horizonSize * 4),
    lean = -0.35,
    far = Math.hypot(1, lean) * cell,
    steps: number[] = [];
  for (let s = 1.5; s < 190; s *= 1.27) steps.push(s);
  for (let j = 0; j < horizonSize; j++)
    for (let i = 0; i < horizonSize; i++) {
      const x = i * 2 + 0.5,
        y = j * 2 + 0.5,
        k = j * 2 * n + i * 2,
        at = (h[k] + h[k + 1] + h[k + n] + h[k + n + 1]) / 4,
        o = (j * horizonSize + i) * 4;
      for (const side of [0, 1]) {
        let most = 0;
        for (const s of steps) {
          const u = Math.round(x + (side ? -s : s)),
            v = Math.round(y + lean * s);
          if (u < 0 || v < 0 || u > size || v > size) break;
          const up = (h[v * n + u] - at) / (s * far);
          if (up > most) most = up;
        }
        out[o + side] = byte(most / 2);
      }
      out[o + 3] = 255;
    }
  return out;
}
export function createRelief(scene: Scene) {
  const texture = (data: Uint8Array, wide: number, mips: boolean) => {
    const t = new RawTexture(
      data,
      wide,
      wide,
      Constants.TEXTUREFORMAT_RGBA,
      scene,
      mips,
      false,
      mips ? Texture.TRILINEAR_SAMPLINGMODE : Texture.BILINEAR_SAMPLINGMODE,
    );
    t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = mips ? 4 : 1;
    return t;
  };
  return {
    form: texture(form(), size, true),
    horizon: texture(horizons(), horizonSize, false),
  };
}
