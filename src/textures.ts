// Procedural texture data. Every function returns RGBA bytes for a square,
// seamlessly tiling image, generated from a fixed seed. No image files.
export type Pixels = { size: number; data: Uint8Array };
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
// Periodic value noise in octaves: a height field that wraps at its edges.
export function heights(size: number, seed: number, cells = 8, octaves = 4) {
  const out = new Float32Array(size * size);
  let amplitude = 1,
    total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o,
      next = random(seed + o * 101),
      lattice = Float32Array.from({ length: n * n }, next);
    const at = (x: number, y: number) => lattice[(y % n) * n + (x % n)];
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n,
          fy = (y / size) * n,
          x0 = Math.floor(fx),
          y0 = Math.floor(fy);
        const tx = fx - x0,
          ty = fy - y0,
          sx = tx * tx * (3 - 2 * tx),
          sy = ty * ty * (3 - 2 * ty);
        const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx,
          bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
        out[y * size + x] += (top + (bottom - top) * sy) * amplitude;
      }
    total += amplitude;
    amplitude /= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
const image = (size: number): Pixels => ({
  size,
  data: new Uint8Array(size * size * 4),
});
// Tangent-space normal map from a height field. Strength scales the slope.
export function normalMap(size: number, seed: number, strength = 2, cells = 8) {
  const h = heights(size, seed, cells),
    out = image(size);
  const at = (x: number, y: number) =>
    h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength * size * 0.02,
        dy = (at(x, y + 1) - at(x, y - 1)) * strength * size * 0.02;
      const l = Math.hypot(dx, dy, 1),
        i = (y * size + x) * 4;
      out.data[i] = Math.round((-dx / l) * 127.5 + 127.5);
      out.data[i + 1] = Math.round((-dy / l) * 127.5 + 127.5);
      out.data[i + 2] = Math.round((1 / l) * 127.5 + 127.5);
      out.data[i + 3] = 255;
    }
  return out;
}
// Occlusion in red, roughness in green, metalness in blue, as glTF packs them.
export function surfaceMap(size: number, seed: number) {
  const fine = heights(size, seed, 16, 3),
    broad = heights(size, seed + 7, 4, 2),
    out = image(size);
  for (let i = 0; i < size * size; i++) {
    out.data[i * 4] = Math.round(255 * (0.78 + 0.22 * broad[i]));
    out.data[i * 4 + 1] = Math.round(255 * (0.62 + 0.3 * fine[i]));
    out.data[i * 4 + 2] = 0;
    out.data[i * 4 + 3] = 255;
  }
  return out;
}
// A building face: three storeys of windows per tile. The colour image
// tints the wall and darkens the glass. The glow image lights some windows.
export const facadeGrid = { columns: 4, rows: 3 };
export function facade(size: number, seed: number) {
  const colour = image(size),
    glow = image(size),
    next = random(seed);
  const lit = Array.from(
    { length: facadeGrid.columns * facadeGrid.rows },
    () => next() < 0.45,
  );
  const grain = heights(size, seed + 3, 16, 2);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * facadeGrid.columns,
        v = (y / size) * facadeGrid.rows;
      const column = Math.floor(u),
        row = Math.floor(v),
        fu = u - column,
        fv = v - row;
      const pane = fu > 0.24 && fu < 0.76 && fv > 0.26 && fv < 0.8;
      const frame = fu > 0.2 && fu < 0.8 && fv > 0.22 && fv < 0.84 && !pane;
      const band = fv < 0.06;
      const i = (y * size + x) * 4;
      const wall = 205 + 50 * grain[y * size + x];
      const shade = pane
        ? [70, 96, 122]
        : frame || band
          ? [150, 150, 150]
          : [wall, wall, wall];
      colour.data.set([shade[0], shade[1], shade[2], 255], i);
      const on = pane && lit[row * facadeGrid.columns + column];
      glow.data.set(on ? [255, 214, 150, 255] : [0, 0, 0, 255], i);
    }
  return { colour, glow };
}
// A soft round dot for particles, white with alpha falling off to the rim.
export function dot(size: number, hardness = 1.6) {
  const out = image(size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const a = Math.max(0, 1 - r) ** hardness;
      out.data.set([255, 255, 255, Math.round(255 * a)], (y * size + x) * 4);
    }
  return out;
}
// A scorch mark: dark, ragged-edged and transparent outside.
export function scorch(size: number, seed: number) {
  const out = image(size),
    edge = heights(size, seed, 6, 3);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const ragged = r + (edge[y * size + x] - 0.5) * 0.35;
      const a = Math.min(1, Math.max(0, (0.85 - ragged) * 3));
      out.data.set([18, 14, 12, Math.round(215 * a)], (y * size + x) * 4);
    }
  return out;
}
