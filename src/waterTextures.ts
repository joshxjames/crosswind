// Procedural textures for water, kept free of the renderer so they can be
// unit tested: a tiling ripple normal map and a tiling caustic pattern.
// Everything here repeats exactly across the unit square, so the textures
// can scroll and wrap without a seam.

// Integer hash to [0, 1), wrapped to `period` cells so the lattice tiles.
function hash(i: number, j: number, period: number, seed: number) {
  const a = ((i % period) + period) % period,
    b = ((j % period) + period) % period;
  let h =
    Math.imul(a, 374761393) ^
    Math.imul(b, 668265263) ^
    Math.imul(seed + 1, -1640531535);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
// Value noise on a lattice of `period` cells across the unit square.
export function tilingNoise(u: number, v: number, period: number, seed = 0) {
  const x = u * period,
    y = v * period;
  const i = Math.floor(x),
    j = Math.floor(y);
  const fx = fade(x - i),
    fy = fade(y - j);
  const a = hash(i, j, period, seed),
    b = hash(i + 1, j, period, seed),
    c = hash(i, j + 1, period, seed),
    d = hash(i + 1, j + 1, period, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
// Height of the ripples: a few octaves of tiling noise, 0 to about 1.
export function rippleHeight(u: number, v: number) {
  let h = 0,
    amp = 0.5,
    period = 4;
  for (let o = 0; o < 4; o++) {
    h += tilingNoise(u, v, period, 17 + o) * amp;
    amp *= 0.5;
    period *= 2;
  }
  return h;
}
// RGBA normal map of the ripples: tangent-space normals, z up, encoded
// as (n + 1) / 2. Differences wrap round the edges, so it tiles.
export function rippleNormals(size = 256, strength = 5) {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      height[y * size + x] = rippleHeight(x / size, y / size);
  const at = (x: number, y: number) =>
    height[((y + size) % size) * size + ((x + size) % size)];
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength,
        dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      out[i] = Math.round(((-dx / l + 1) / 2) * 255);
      out[i + 1] = Math.round(((-dy / l + 1) / 2) * 255);
      out[i + 2] = Math.round(((1 / l + 1) / 2) * 255);
      out[i + 3] = 255;
    }
  return out;
}
// Distance to the nearest edge between Voronoi cells (F2 - F1, in cells),
// for `cells` jittered points per side of the unit square, wrapping. The
// bright web of a caustic sits where this is near zero.
export function causticEdge(u: number, v: number, cells: number, seed = 0) {
  const x = u * cells,
    y = v * cells;
  const i = Math.floor(x),
    j = Math.floor(y);
  let f1 = 9,
    f2 = 9;
  for (let dj = -1; dj <= 1; dj++)
    for (let di = -1; di <= 1; di++) {
      const ci = i + di,
        cj = j + dj;
      const px = ci + 0.15 + 0.7 * hash(ci, cj, cells, seed),
        py = cj + 0.15 + 0.7 * hash(ci, cj, cells, seed + 101);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) f2 = d;
    }
  return f2 - f1;
}
// Two caustic layers in one RGBA texture: red and green hold the edge
// distance of two different cell patterns, scaled so 1 is a third of a
// cell or more; blue is smooth tiling noise the shader warps the web with,
// so its lines curve and swell like light focused by real ripples. The shader scrolls them apart and sharpens each into lines
// by depth, so the same texture serves shallow and deep water.
export function causticTile(size = 256, cells = 6) {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      const i = (y * size + x) * 4;
      out[i] = Math.round(Math.min(1, causticEdge(u, v, cells, 3) * 3) * 255);
      out[i + 1] = Math.round(
        Math.min(1, causticEdge(u, v, cells + 1, 11) * 3) * 255,
      );
      out[i + 2] = Math.round(
        (tilingNoise(u, v, 3, 5) * 0.6 + tilingNoise(u, v, 7, 9) * 0.4) * 255,
      );
      out[i + 3] = 255;
    }
  return out;
}
// How a caustic layer of edge distance `edge` (0 to 1, as stored) lights a
// point, with lines of the given width: 1 on the web, 0 inside the cells.
export function causticLine(edge: number, width: number) {
  const t = Math.min(1, Math.max(0, edge / width));
  return 1 - t * t * (3 - 2 * t);
}
// The river's foam in one RGBA texture: red is a lace of bubbles (bright on
// the edges between Voronoi cells, dark inside them), green and blue are
// smooth tiling noise for patches and for where standing waves break. The
// shader stretches it along the flow, so the lace streams downstream.
export function foamTile(size = 128, cells = 10) {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      const i = (y * size + x) * 4;
      const edge = Math.min(
        causticEdge(u, v, cells, 23),
        causticEdge(u, v, cells * 2, 29) * 1.6,
      );
      out[i] = Math.round(Math.max(0, 1 - edge * 3.2) * 255);
      out[i + 1] = Math.round(
        (tilingNoise(u, v, 4, 31) * 0.6 + tilingNoise(u, v, 9, 37) * 0.4) * 255,
      );
      out[i + 2] = Math.round(
        (tilingNoise(u, v, 3, 41) * 0.5 + tilingNoise(u, v, 6, 43) * 0.5) * 255,
      );
      out[i + 3] = 255;
    }
  return out;
}
