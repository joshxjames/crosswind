import baked from "./highland.json" with { type: "json" };

// The mountains round the playable land, as heights on a grid, worn by
// weather in advance (tools/terrain/erode.ts) and kept in highland.json.
// Everything here is plain arithmetic: src/nature.ts reads heights from it
// and src/countryVisuals.ts draws it.

// The grid: `size` squares a side, `cell` metres each, from its low corner.
// The edges of the playable land (src/realm.ts) fall on its lines.
export const grid = { size: 512, cell: 12.8, x0: -3244.8, z0: -2924.8 };
const n = grid.size + 1;

// Heights are kept to the quarter metre, each as its difference from what
// its three known neighbours suggest: one byte, or a marker and two.
const step = 0.25;
const alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function pack(h: Float32Array) {
  const q = new Int32Array(h.length),
    bytes: number[] = [];
  h.forEach((v, i) => (q[i] = Math.round(v / step)));
  for (let k = 0; k < q.length; k++) {
    const d = q[k] - guess(q, k);
    if (d >= -127 && d <= 127) bytes.push(d + 127);
    else bytes.push(255, (d >> 8) & 255, d & 255);
  }
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const v =
      (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out +=
      alphabet[v >> 18] +
      alphabet[(v >> 12) & 63] +
      alphabet[(v >> 6) & 63] +
      alphabet[v & 63];
  }
  return out;
}
function guess(q: Int32Array, k: number) {
  const i = k % n;
  if (k < n) return i ? q[k - 1] : 0;
  return i ? q[k - 1] + q[k - n] - q[k - n - 1] : q[k - n];
}
export function unpack(text: string) {
  const code = new Uint8Array(128);
  for (let i = 0; i < 64; i++) code[alphabet.charCodeAt(i)] = i;
  const bytes = new Uint8Array((text.length / 4) * 3);
  for (let i = 0, o = 0; i < text.length; i += 4) {
    const v =
      (code[text.charCodeAt(i)] << 18) |
      (code[text.charCodeAt(i + 1)] << 12) |
      (code[text.charCodeAt(i + 2)] << 6) |
      code[text.charCodeAt(i + 3)];
    bytes[o++] = v >> 16;
    bytes[o++] = (v >> 8) & 255;
    bytes[o++] = v & 255;
  }
  const q = new Int32Array(n * n),
    h = new Float32Array(n * n);
  for (let k = 0, o = 0; k < q.length; k++) {
    let d = bytes[o++];
    if (d === 255) {
      d = ((bytes[o] << 8) | bytes[o + 1]) << 16 >> 16;
      o += 2;
    } else d -= 127;
    q[k] = guess(q, k) + d;
    h[k] = q[k] * step;
  }
  return h;
}
let known: Float32Array | undefined;
// Every height, row by row from the low corner, z the slower.
export const heights = () => (known ??= unpack(baked.data));
// The height between the grid's points. Beyond it, its border's.
export function highland(x: number, z: number) {
  const h = heights(),
    u = Math.min(grid.size - 1e-6, Math.max(0, (x - grid.x0) / grid.cell)),
    v = Math.min(grid.size - 1e-6, Math.max(0, (z - grid.z0) / grid.cell)),
    i = Math.floor(u),
    j = Math.floor(v),
    fu = u - i,
    fv = v - j,
    k = j * n + i,
    a = h[k] + (h[k + 1] - h[k]) * fu,
    b = h[k + n] + (h[k + n + 1] - h[k + n]) * fu;
  return a + (b - a) * fv;
}
