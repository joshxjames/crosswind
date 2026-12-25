// Procedural texture data. Every function returns RGBA bytes for a square,
// seamlessly tiling image, generated from a fixed seed. No image files.
// Row 0 is the bottom of the image: v runs up a wall, as the box UVs do.
// Rows defaults to size: most images are square.
export type Pixels = { size: number; data: Uint8Array; rows?: number };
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
const image = (size: number, rows = size): Pixels => ({
  size,
  data: new Uint8Array(size * rows * 4),
  ...(rows !== size && { rows }),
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

// A soft, lumpy puff of smoke: a round falloff broken up by noise so that
// overlapping puffs read as a billowing cloud, lit a little from above (the
// top paler, the underside greyer) for some body.
export function puff(size: number, seed: number) {
  const out = image(size),
    lumps = heights(size, seed, 4, 4),
    fine = heights(size, seed + 7, 12, 2);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size - 0.5,
        v = (y + 0.5) / size - 0.5,
        r = Math.hypot(u, v) * 2,
        i = y * size + x;
      const edge = r + (lumps[i] - 0.5) * 0.55 + (fine[i] - 0.5) * 0.12;
      const a = Math.min(1, Math.max(0, (0.92 - edge) / 0.55)) ** 1.5;
      // Image rows run top down: v below zero is the top of the puff.
      const lit = 0.78 + 0.22 * Math.min(1, Math.max(0, 0.5 - v * 1.3)),
        grey = Math.round(255 * Math.min(1, lit * (0.9 + fine[i] * 0.12)));
      out.data.set([grey, grey, grey, Math.round(255 * a * a)], i * 4);
    }
  return out;
}
// The mark a powder blast leaves: a black heart, a ragged charred ring with
// soot flecks thrown past it, transparent beyond.
export function blastScorch(size: number, seed: number) {
  const out = image(size),
    edge = heights(size, seed, 6, 3),
    grain = heights(size, seed + 3, 48, 2);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x,
        u = x + 0.5 - size / 2,
        v = y + 0.5 - size / 2,
        r = Math.hypot(u, v) / (size / 2);
      const ragged = r + (edge[i] - 0.5) * 0.3;
      // Soot laid over the ground, not a hole in it: it thins towards a
      // ragged edge and is patchy all over, so the paving shows through.
      const body = Math.min(1, Math.max(0, (0.8 - ragged) * 1.9));
      const patchy = 0.55 + 0.45 * edge[(i * 7) % edge.length] * grain[i];
      // Flecks: specks beyond the edge, thinning outwards.
      const fleck =
        grain[i] > 0.72 - 0.3 * Math.max(0, 1 - r) && r < 0.98
          ? Math.max(0, 1 - r) * 0.9
          : 0;
      // A darker ring of char just inside the edge, where the burning
      // powder was thrown out and lay.
      const ring = Math.exp(-(((ragged - 0.58) / 0.13) ** 2));
      const a = Math.min(
        0.88,
        Math.max(body * (0.5 * patchy + 0.32 * ring), fleck * 0.7),
      );
      // Warm brown-black soot, lighter and greyer where it lies thin.
      const shade = Math.round(
        18 + 34 * (1 - ring) * grain[i] + 16 * (1 - body),
      );
      out.data.set([shade + 7, shade + 4, shade, Math.round(255 * a)], i * 4);
    }
  return out;
}
// A thin bright ring fading inwards: the pale front of a blast wave seen
// along the ground.
export function shockRing(size: number) {
  const out = image(size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const a = r > 1 ? 0 : r > 0.9 ? (1 - r) / 0.1 : (r / 0.9) ** 4;
      out.data.set([255, 248, 235, Math.round(255 * a)], (y * size + x) * 4);
    }
  return out;
}

// ---------------------------------------------------------------------------
// Medieval surfaces. Each generator paints one tile of a material, pixel by
// pixel, into a sheet of height, colour, roughness, occlusion, metalness and
// glow, then packs it into textures for a PBR material:
//   colour   sRGB albedo
//   normal   tangent-space normal, with the height in alpha for parallax
//   surface  occlusion, roughness, metalness (red, green, blue)
//   glow     lit windows, for the emissive channel (facades only)
// The tile covers `width` by `height` metres of surface.
// ---------------------------------------------------------------------------
export type Surface = {
  colour: Pixels;
  normal: Pixels;
  surface: Pixels;
  glow?: Pixels;
  // Where the colour image holds lime plaster, 0 to 1. Facades are
  // repainted per building colour through it.
  plaster?: Float32Array;
  width: number;
  height: number;
};
// Hash of integer lattice coordinates to [0, 1).
export function hash(x: number, y: number, seed: number) {
  let h =
    (Math.imul(x | 0, 0x27d4eb2d) ^
      Math.imul(y | 0, 0x165667b1) ^
      Math.imul(seed | 0, 0x9e3779b1)) >>>
    0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const wrap = (a: number, n: number) => ((a % n) + n) % n;
const clamp = (a: number, lo = 0, hi = 1) => (a < lo ? lo : a > hi ? hi : a);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const fract = (a: number) => a - Math.floor(a);
const len = (x: number, y: number) => Math.sqrt(x * x + y * y);
// Value noise with px by py cells across the tile, so it wraps at the edge.
export function noise(u: number, v: number, px: number, py: number, s: number) {
  const x = u * px,
    y = v * py,
    x0 = Math.floor(x),
    y0 = Math.floor(y),
    tx = x - x0,
    ty = y - y0,
    sx = tx * tx * (3 - 2 * tx),
    sy = ty * ty * (3 - 2 * ty),
    a = wrap(x0, px),
    b = wrap(x0 + 1, px),
    c = wrap(y0, py),
    d = wrap(y0 + 1, py);
  const ac = hash(a, c, s),
    bc = hash(b, c, s),
    ad = hash(a, d, s),
    bd = hash(b, d, s);
  const top = ac + (bc - ac) * sx,
    bottom = ad + (bd - ad) * sx;
  return top + (bottom - top) * sy;
}
export function fbm(
  u: number,
  v: number,
  px: number,
  py: number,
  octaves: number,
  seed: number,
) {
  let sum = 0,
    amp = 1,
    total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(u, v, px << o, py << o, seed + o * 131) * amp;
    total += amp;
    amp *= 0.5;
  }
  return sum / total;
}
// Sixteen unit gradients round the circle, for Perlin noise.
const gradients = Float64Array.from({ length: 32 }, (_, i) =>
  (i & 1 ? Math.sin : Math.cos)(((i >> 1) / 16) * Math.PI * 2 + 0.2),
);
// Gradient (Perlin) noise with px by py cells across the tile, so it wraps
// at the edge: smoother and less blocky than value noise, for mottling and
// wear. About 0 to 1, centred on a half.
export function perlin(
  u: number,
  v: number,
  px: number,
  py: number,
  s: number,
) {
  const x = u * px,
    y = v * py,
    x0 = Math.floor(x),
    y0 = Math.floor(y),
    tx = x - x0,
    ty = y - y0;
  const g = (i: number, j: number, dx: number, dy: number) => {
    const k = (hash(wrap(i, px), wrap(j, py), s) * 16) | 0;
    return gradients[k * 2] * dx + gradients[k * 2 + 1] * dy;
  };
  // Quintic fade, so the slope is continuous across cells too.
  const fx = tx * tx * tx * (tx * (tx * 6 - 15) + 10),
    fy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
  const a = g(x0, y0, tx, ty),
    b = g(x0 + 1, y0, tx - 1, ty),
    c = g(x0, y0 + 1, tx, ty - 1),
    d = g(x0 + 1, y0 + 1, tx - 1, ty - 1);
  const top = a + (b - a) * fx,
    bottom = c + (d - c) * fx;
  return clamp(0.5 + (top + (bottom - top) * fy) * 0.75);
}
// Octaves of Perlin noise, each twice as fine and half as strong.
export function pfbm(
  u: number,
  v: number,
  px: number,
  py: number,
  octaves: number,
  seed: number,
) {
  let sum = 0,
    amp = 1,
    total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += perlin(u, v, px << o, py << o, seed + o * 137) * amp;
    total += amp;
    amp *= 0.5;
  }
  return sum / total;
}
// Cellular noise: distance to the nearest and second nearest of one jittered
// point per cell, in cell units, and the nearest cell's id.
const cellular = { f1: 0, f2: 0, id: 0, dx: 0, dy: 0 };
// Worley noise over n by n cells, wrapping: the distances to the nearest
// and second nearest feature points, in cell units, and the nearest's id.
// Stones, cells and cracks are drawn from f1 and the edge f2 - f1.
export function worley(u: number, v: number, n: number, seed: number) {
  const c = cells(u, v, n, seed);
  return { f1: c.f1, f2: c.f2, id: c.id };
}
function cells(u: number, v: number, n: number, seed: number, jitter = 0.85) {
  const x = u * n,
    y = v * n,
    cx = Math.floor(x),
    cy = Math.floor(y);
  let f1 = 9,
    f2 = 9,
    id = 0,
    bx = 0,
    by = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const gx = wrap(cx + i, n),
        gy = wrap(cy + j, n),
        px = cx + i + 0.5 + (hash(gx, gy, seed) - 0.5) * jitter,
        py = cy + j + 0.5 + (hash(gx, gy, seed + 1) - 0.5) * jitter,
        d = len(px - x, py - y);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = gy * n + gx;
        bx = px - x;
        by = py - y;
      } else if (d < f2) f2 = d;
    }
  cellular.f1 = f1;
  cellular.f2 = f2;
  cellular.id = id;
  cellular.dx = bx;
  cellular.dy = by;
  return cellular;
}
// What a generator writes for one pixel.
type Texel = {
  h: number;
  r: number;
  g: number;
  b: number;
  rough: number;
  metal: number;
  ao: number;
  glow: number;
  plaster: number;
};
const set = (t: Texel, c: readonly number[], k = 1) => {
  t.r = c[0] * k;
  t.g = c[1] * k;
  t.b = c[2] * k;
};
const mix = (t: Texel, c: readonly number[], a: number) => {
  t.r += (c[0] - t.r) * a;
  t.g += (c[1] - t.g) * a;
  t.b += (c[2] - t.b) * a;
};
type Painter = (u: number, v: number, t: Texel) => void;
// Paint a tile and pack it. Depth is the relief, in metres, of the full
// height range; it sets the slope of the normals and the cavity occlusion.
function sheet(
  size: number,
  rows: number,
  width: number,
  height: number,
  depth: number,
  paint: Painter,
  options: {
    glow?: boolean;
    plaster?: boolean;
    cavity?: number;
    // How far wear moves the roughness: grime in the hollows, polish on
    // the high spots and a slow mottle of weathering. 0 leaves it alone.
    wear?: number;
  } = {},
): Surface {
  const n = size * rows,
    h = new Float32Array(n),
    colour = image(size, rows),
    normal = image(size, rows),
    surface = image(size, rows),
    glow = options.glow ? image(size, rows) : undefined,
    plaster = options.plaster ? new Float32Array(n) : undefined,
    rough = new Float32Array(n),
    ao = new Float32Array(n);
  const t: Texel = {
    h: 0,
    r: 0,
    g: 0,
    b: 0,
    rough: 1,
    metal: 0,
    ao: 1,
    glow: 0,
    plaster: 0,
  };
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < size; x++) {
      t.h = 0.5;
      t.r = t.g = t.b = 0.5;
      t.rough = 0.9;
      t.metal = 0;
      t.ao = 1;
      t.glow = 0;
      t.plaster = 0;
      paint((x + 0.5) / size, (y + 0.5) / rows, t);
      const i = y * size + x,
        j = i * 4;
      h[i] = clamp(t.h);
      colour.data[j] = Math.round(clamp(t.r) * 255);
      colour.data[j + 1] = Math.round(clamp(t.g) * 255);
      colour.data[j + 2] = Math.round(clamp(t.b) * 255);
      colour.data[j + 3] = 255;
      rough[i] = t.rough;
      ao[i] = t.ao;
      surface.data[j + 2] = Math.round(clamp(t.metal) * 255);
      surface.data[j + 3] = 255;
      if (glow) {
        const g = clamp(t.glow);
        glow.data[j] = Math.round(255 * g);
        glow.data[j + 1] = Math.round(190 * g);
        glow.data[j + 2] = Math.round(120 * g * g);
        glow.data[j + 3] = 255;
      }
      if (plaster) plaster[i] = t.plaster;
    }
  // Cavities: a pixel below its blurred neighbourhood is shadowed, at two
  // scales: the fine one darkens joints and pits, the broad one the
  // hollows between whole stones and boards.
  const blur = boxBlur(
      boxBlur(h, size, rows, Math.max(2, size >> 6)),
      size,
      rows,
      2,
    ),
    broad = boxBlur(
      boxBlur(h, size, rows, Math.max(3, size >> 4)),
      size,
      rows,
      Math.max(2, size >> 5),
    );
  const sx = (depth * size) / (2 * width),
    sy = (depth * rows) / (2 * height),
    cavity = options.cavity ?? 2.2,
    wear = options.wear ?? 1,
    // Weathering mottle: about two cells a metre, whole cells to the tile.
    mu = Math.max(1, Math.round(width * 1.5)),
    mv = Math.max(1, Math.round(height * 1.5)),
    seed = 977 + Math.round(depth * 1000 + width * 10);
  const at = (x: number, y: number) => h[wrap(y, rows) * size + wrap(x, size)];
  // The mottle is smooth, so it is worked out on a grid an eighth the size
  // and filtered up, wrapping.
  const cw = Math.max(1, size >> 3),
    ch = Math.max(1, rows >> 3),
    grid = new Float32Array(cw * ch);
  if (wear)
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++)
        grid[y * cw + x] = pfbm(x / cw, y / ch, mu, mv, 3, seed);
  const coarse = (x: number, y: number) => {
    const fx = (x / size) * cw,
      fy = (y / rows) * ch,
      x0 = Math.floor(fx),
      y0 = Math.floor(fy),
      tx = fx - x0,
      ty = fy - y0,
      g = (i: number, j: number) => grid[wrap(j, ch) * cw + wrap(i, cw)];
    const top = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * tx,
      bottom = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * tx;
    return top + (bottom - top) * ty;
  };
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x,
        j = i * 4;
      // Sobel slopes: central differences smoothed across the other axis,
      // so one-pixel steps do not alias into speckled normals.
      const gx =
          (at(x + 1, y - 1) +
            2 * at(x + 1, y) +
            at(x + 1, y + 1) -
            at(x - 1, y - 1) -
            2 * at(x - 1, y) -
            at(x - 1, y + 1)) /
          4,
        gy =
          (at(x - 1, y + 1) +
            2 * at(x, y + 1) +
            at(x + 1, y + 1) -
            at(x - 1, y - 1) -
            2 * at(x, y - 1) -
            at(x + 1, y - 1)) /
          4;
      const n = tangentNormal(gx * sx, gy * sy);
      normal.data[j] = n[0];
      normal.data[j + 1] = n[1];
      normal.data[j + 2] = n[2];
      normal.data[j + 3] = Math.round(h[i] * 255);
      const hollow = Math.max(0, blur[i] - h[i]),
        basin = Math.max(0, broad[i] - h[i]),
        crown = Math.max(0, h[i] - broad[i]);
      const occlusion =
        clamp(1 - hollow * cavity - basin * cavity * 0.45) * ao[i];
      surface.data[j] = Math.round(clamp(occlusion, 0.15) * 255);
      let r = rough[i];
      if (wear) {
        // Grime and dust gather in the hollows; feet, hands and weather
        // polish the high spots; and the whole face weathers unevenly.
        const mottle = coarse(x, y);
        r +=
          wear *
          (clamp(hollow * cavity * 1.5) * 0.12 -
            clamp(crown * cavity * 1.5) * 0.1 +
            (mottle - 0.5) * 0.16);
      }
      surface.data[j + 1] = Math.round(clamp(r, 0.04) * 255);
    }
  return { colour, normal, surface, glow, plaster, width, height };
}
// A tangent-space normal for slopes dx and dy (height per pixel, scaled),
// packed into bytes. The normal is unit length before it is rounded.
export function tangentNormal(
  dx: number,
  dy: number,
): [number, number, number] {
  const l = Math.sqrt(dx * dx + dy * dy + 1);
  return [
    Math.round((-dx / l) * 127.5 + 127.5),
    Math.round((-dy / l) * 127.5 + 127.5),
    Math.round((1 / l) * 127.5 + 127.5),
  ];
}
// Wrapping box blur, one pass each way.
function boxBlur(src: Float32Array, size: number, rows: number, r: number) {
  const tmp = new Float32Array(src.length),
    out = new Float32Array(src.length),
    k = 1 / (2 * r + 1);
  for (let y = 0; y < rows; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += src[y * size + wrap(x, size)];
    for (let x = 0; x < size; x++) {
      tmp[y * size + x] = s * k;
      s +=
        src[y * size + wrap(x + r + 1, size)] -
        src[y * size + wrap(x - r, size)];
    }
  }
  for (let x = 0; x < size; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[wrap(y, rows) * size + x];
    for (let y = 0; y < rows; y++) {
      out[y * size + x] = s * k;
      s +=
        tmp[wrap(y + r + 1, rows) * size + x] -
        tmp[wrap(y - r, rows) * size + x];
    }
  }
  return out;
}
// Courses of blocks with a running bond, as one tile: the height of each
// course and where each block starts along it, in tile units. Courses and
// blocks are scaled to fill the tile exactly, so the bond wraps.
type Bond = {
  tops: number[];
  starts: number[][];
  shift: number[];
};
function bond(
  seed: number,
  courses: number,
  across: number,
  shortest: number,
  longest: number,
  unevenness = 0.35,
): Bond {
  const next = random(seed);
  const heights = Array.from(
    { length: courses },
    () => 1 + unevenness * (next() - 0.5) * 2,
  );
  const sum = heights.reduce((a, b) => a + b);
  const tops: number[] = [];
  let acc = 0;
  for (const h of heights) tops.push((acc += h / sum));
  tops[tops.length - 1] = 1;
  const starts = heights.map(() => {
    const lengths: number[] = [];
    let total = 0;
    while (total < across - shortest * 0.5) {
      const l = shortest + (longest - shortest) * next();
      lengths.push(l);
      total += l;
    }
    const out: number[] = [];
    let at = 0;
    for (const l of lengths) {
      out.push(at / total);
      at += l;
    }
    out.push(1);
    return out;
  });
  return { tops, starts, shift: heights.map(() => next()) };
}
// The block a point falls in, and its distance to the block's edges.
const block = { course: 0, index: 0, edge: 0, fu: 0, fv: 0, lu: 0, lv: 0 };
function locate(b: Bond, u: number, v: number, w: number, h: number) {
  let c = 0;
  while (c < b.tops.length - 1 && v >= b.tops[c]) c++;
  const bottom = c ? b.tops[c - 1] : 0,
    top = b.tops[c];
  const s = b.starts[c],
    uu = fract(u + b.shift[c]);
  let k = 0;
  while (k < s.length - 2 && uu >= s[k + 1]) k++;
  const left = s[k],
    right = s[k + 1];
  block.course = c;
  block.index = k;
  block.fu = (uu - left) / (right - left);
  block.fv = (v - bottom) / (top - bottom);
  block.lu = (right - left) * w;
  block.lv = (top - bottom) * h;
  block.edge = Math.min(
    (uu - left) * w,
    (right - uu) * w,
    (v - bottom) * h,
    (top - v) * h,
  );
  return block;
}
type Stone = {
  width: number;
  courses: number;
  shortest: number;
  longest: number;
  mortar: number;
  bevel: number;
  warp: number;
  moss: number;
  base: readonly number[];
  mortarColour: readonly number[];
  variety: number;
};
// Dressed ashlar or coursed rubble: blocks in mortar, with chipped arrises,
// pitted faces, per-block colour and moss in the joints.
function masonry(size: number, seed: number, o: Stone): Surface {
  const w = o.width,
    b = bond(seed, o.courses, w, o.shortest, o.longest);
  return sheet(size, size, w, w, 0.04, (u, v, t) => {
    const wu = o.warp ? (fbm(u, v, 6, 6, 2, seed + 9) - 0.5) * o.warp : 0,
      wv = o.warp ? (fbm(u, v, 6, 6, 2, seed + 19) - 0.5) * o.warp : 0;
    const k = locate(b, fract(u + wu / w), fract(v + wv / w), w, w);
    const id = k.course * 97 + k.index,
      chip = (fbm(u, v, 48, 48, 2, seed + 3) - 0.5) * 0.02,
      edge = k.edge + chip;
    const grain = fbm(u, v, 24, 24, 4, seed + 5),
      fine = noise(u, v, 160, 160, seed + 7);
    const tone = 0.88 + 0.2 * hash(id, 1, seed),
      warm = (hash(id, 2, seed) - 0.5) * o.variety;
    const stone = smooth(o.mortar, o.mortar + o.bevel, edge);
    // A rounded, slightly domed block face.
    const dome =
      1 -
      0.25 *
        ((2 * k.fu - 1) ** 2 * (k.lu > 0.5 ? 0.5 : 1) + (2 * k.fv - 1) ** 2);
    t.h =
      stone * (0.55 + 0.25 * dome + 0.2 * grain) +
      (1 - stone) * (0.25 + 0.1 * fine);
    const c = o.base;
    t.r = c[0] * tone * (1 + warm) * (0.86 + 0.24 * grain + 0.06 * fine);
    t.g = c[1] * tone * (0.86 + 0.24 * grain + 0.06 * fine);
    t.b = c[2] * tone * (1 - warm) * (0.86 + 0.24 * grain + 0.06 * fine);
    // Weathered blocks, darker and streaked.
    if (hash(id, 3, seed) < 0.12) {
      const streak = fbm(u, v, 30, 3, 2, seed + 11);
      t.r *= 0.72 + 0.2 * streak;
      t.g *= 0.72 + 0.2 * streak;
      t.b *= 0.7 + 0.2 * streak;
    }
    t.rough = 0.8 + 0.15 * grain;
    if (stone < 1) {
      const m = o.mortarColour,
        a = 1 - stone;
      t.r += (m[0] * (0.85 + 0.3 * fine) - t.r) * a;
      t.g += (m[1] * (0.85 + 0.3 * fine) - t.g) * a;
      t.b += (m[2] * (0.85 + 0.3 * fine) - t.b) * a;
      t.rough += (0.97 - t.rough) * a;
    }
    // Moss creeps out of the joints and over the lower edge of a block.
    if (o.moss) {
      const patch = fbm(u, v, 5, 5, 3, seed + 13),
        near = 1 - smooth(0, o.mortar + o.bevel * 3 + 0.03, edge),
        lower = k.fv < 0.3 ? (0.3 - k.fv) * 2 : 0;
      const m =
        clamp((patch - 0.52) * 4) * clamp(near + lower) * o.moss +
        clamp((patch - 0.7) * 5) * o.moss * 0.6;
      if (m > 0) {
        mix(t, [0.26 + 0.1 * fine, 0.33 + 0.08 * grain, 0.13], clamp(m));
        t.h += 0.06 * m * fine;
        t.rough = Math.max(t.rough, 0.95 * m + t.rough * (1 - m));
      }
    }
  });
}
export const ashlar = (size: number, seed = 31) =>
  masonry(size, seed, {
    width: 2.4,
    courses: 6,
    shortest: 0.45,
    longest: 1.0,
    mortar: 0.006,
    bevel: 0.03,
    warp: 0,
    moss: 0.35,
    base: [0.68, 0.65, 0.59],
    mortarColour: [0.66, 0.63, 0.57],
    variety: 0.05,
  });
// Big dressed blocks for keeps and towers.
export const keepstone = (size: number, seed = 107) =>
  masonry(size, seed, {
    width: 2.7,
    courses: 6,
    shortest: 0.6,
    longest: 1.3,
    mortar: 0.007,
    bevel: 0.035,
    warp: 0,
    moss: 0.5,
    base: [0.62, 0.6, 0.56],
    mortarColour: [0.62, 0.6, 0.55],
    variety: 0.05,
  });
export const rubble = (size: number, seed = 37) =>
  masonry(size, seed, {
    width: 2,
    courses: 7,
    shortest: 0.22,
    longest: 0.6,
    mortar: 0.009,
    bevel: 0.04,
    warp: 0.035,
    moss: 0.55,
    base: [0.56, 0.54, 0.5],
    mortarColour: [0.58, 0.55, 0.49],
    variety: 0.12,
  });
// Rounded cobbles set in packed dirt.
export function cobbles(size: number, seed = 41): Surface {
  const w = 2,
    n = 11,
    metre = w / n;
  const tones = [
    [0.55, 0.53, 0.5],
    [0.53, 0.48, 0.42],
    [0.5, 0.5, 0.5],
    [0.6, 0.58, 0.53],
    [0.46, 0.44, 0.4],
  ];
  return sheet(size, size, w, w, 0.06, (u, v, t) => {
    const wu = (fbm(u, v, 12, 12, 2, seed + 4) - 0.5) * 0.04,
      wv = (fbm(u, v, 12, 12, 2, seed + 5) - 0.5) * 0.04;
    const c = cells(fract(u + wu), fract(v + wv), n, seed, 0.8);
    const edge = (c.f2 - c.f1) * 0.5 * metre,
      id = c.id;
    const fine = noise(u, v, 200, 200, seed + 2),
      grain = fbm(u, v, 40, 40, 3, seed + 3);
    // Rounded: the crown rises from the centre as well as the edge.
    const stone = smooth(0.006, 0.022, edge),
      dome = Math.sqrt(clamp(edge / 0.06)) * (1 - 0.35 * clamp(c.f1 * c.f1));
    const dirt = fbm(u, v, 30, 30, 3, seed + 6);
    t.h =
      stone * (0.45 + 0.45 * dome + 0.1 * grain) + (1 - stone) * 0.15 * dirt;
    const tone = tones[Math.floor(hash(id, 7, seed) * tones.length)],
      k = 0.9 + 0.18 * hash(id, 8, seed);
    set(t, tone, k * (0.85 + 0.2 * grain + 0.07 * fine));
    // Worn, polished crowns; dirty sides.
    t.rough = 0.88 - 0.3 * dome * stone;
    mix(t, [0.3, 0.27, 0.22], (1 - dome) * 0.35);
    if (stone < 1) {
      mix(t, [0.36 + 0.06 * dirt, 0.32 + 0.05 * dirt, 0.25], 1 - stone);
      t.rough += (0.97 - t.rough) * (1 - stone);
      // Weeds between the stones here and there.
      const weed = clamp((fbm(u, v, 9, 9, 2, seed + 9) - 0.6) * 5);
      if (weed > 0) mix(t, [0.24, 0.32, 0.12], weed * (1 - stone) * fine);
    }
  });
}
// Large irregular paving slabs with dirty joints and the odd crack.
export function flagstones(size: number, seed = 43): Surface {
  const w = 3,
    b = bond(seed, 4, w, 0.55, 1.2, 0.3);
  return sheet(size, size, w, w, 0.025, (u, v, t) => {
    const wu = (fbm(u, v, 5, 5, 2, seed + 1) - 0.5) * 0.06,
      wv = (fbm(u, v, 5, 5, 2, seed + 2) - 0.5) * 0.06;
    const k = locate(b, fract(u + wu / w), fract(v + wv / w), w, w);
    const id = k.course * 101 + k.index;
    const grain = fbm(u, v, 18, 18, 4, seed + 3),
      fine = noise(u, v, 240, 240, seed + 4);
    const slab = smooth(0.006, 0.014, k.edge + (fine - 0.5) * 0.006);
    const tilt =
      (hash(id, 1, seed) - 0.5) * (k.fu - 0.5) +
      (hash(id, 2, seed) - 0.5) * (k.fv - 0.5);
    t.h =
      slab * (0.62 + 0.18 * hash(id, 3, seed) + 0.15 * tilt + 0.12 * grain) +
      (1 - slab) * 0.1;
    const tone = 0.82 + 0.3 * hash(id, 4, seed),
      warm = (hash(id, 5, seed) - 0.5) * 0.12;
    t.r = 0.62 * tone * (1 + warm) * (0.86 + 0.24 * grain);
    t.g = 0.59 * tone * (0.86 + 0.24 * grain);
    t.b = 0.53 * tone * (1 - warm) * (0.86 + 0.24 * grain);
    t.rough = 0.72 + 0.2 * grain;
    // Cracks in some slabs.
    if (hash(id, 6, seed) < 0.15) {
      const crack = Math.abs(fbm(u, v, 7, 7, 3, seed + id) - 0.5);
      if (crack < 0.008) {
        const a = 1 - crack / 0.008;
        t.h -= 0.25 * a;
        mix(t, [0.22, 0.2, 0.17], a * 0.8);
      }
    }
    // Wear in the middle of the slab, dirt at its rim.
    mix(t, [0.4, 0.37, 0.32], (1 - smooth(0.01, 0.12, k.edge)) * 0.35);
    if (slab < 1) {
      const moss = clamp((fbm(u, v, 8, 8, 2, seed + 7) - 0.5) * 3);
      mix(t, [0.36, 0.33, 0.27], 1 - slab);
      mix(t, [0.25, 0.33, 0.13], (1 - slab) * moss);
      t.rough += (0.97 - t.rough) * (1 - slab);
    }
  });
}
type Wood = {
  base: readonly number[];
  boards: number;
  joints: boolean;
  nails: boolean;
  gap: number;
  checks: number;
  paint: number;
};
// Boards running along u: grain, growth rings, knots, butt joints and nails.
function boards(size: number, seed: number, o: Wood): Surface {
  const w = 2,
    boardWidth = w / o.boards;
  return sheet(size, size, w, w, 0.012, (u, v, t) => {
    const row = Math.floor(v * o.boards),
      fv = v * o.boards - row,
      joint = hash(row, 1, seed),
      shift = hash(row, 2, seed);
    const piece = o.joints && fract(u - joint) > 0.5 ? 1 : 0,
      id = row * 2 + piece;
    const uu = fract(u + shift);
    const warpV = (fbm(uu, v, 3, 2 * o.boards, 2, seed + id) - 0.5) * 0.6;
    const rings = fract((fv + warpV) * 6 + hash(id, 3, seed) * 3),
      grain = fbm(uu, v, 4, 24 * o.boards, 3, seed + 5),
      fine = noise(uu, v, 12, 64 * o.boards, seed + 6);
    // Knots: a dark eye with the rings bent round it.
    let knot = 0;
    if (hash(id, 4, seed) < 0.5) {
      const ku = hash(id, 5, seed),
        dx = (fract(u - ku + 0.5) - 0.5) * w,
        dy = (fv - 0.5) * boardWidth,
        r = len(dx * 0.45, dy) / (0.25 * boardWidth);
      knot = clamp(1 - r);
    }
    const ring = smooth(0.0, 0.25, rings) * smooth(1, 0.55, rings);
    const tone = 0.8 + 0.35 * hash(id, 6, seed);
    const shade =
      tone *
      (0.72 + 0.2 * grain + 0.12 * ring + 0.06 * fine) *
      (1 - 0.5 * knot);
    set(t, o.base, shade);
    // Edges of each board, and the gaps between them.
    const ev = Math.min(fv, 1 - fv) * boardWidth,
      eu = o.joints
        ? Math.min(
            Math.abs(fract(u - joint + 0.25) - 0.25),
            Math.abs(fract(u - joint + 0.75) - 0.75),
          ) * w
        : 9,
      e = Math.min(ev, eu);
    const solid = smooth(o.gap, o.gap + 0.006, e);
    t.h = solid * (0.75 + 0.15 * grain + 0.1 * ring - 0.2 * knot) + 0.02;
    t.rough = 0.72 + 0.2 * grain;
    // Drying cracks along the grain.
    if (o.checks) {
      const crack = Math.abs(fbm(uu, v, 2, 10 * o.boards, 2, seed + 8) - 0.5);
      if (crack < 0.006 * o.checks) {
        const a = 1 - crack / (0.006 * o.checks);
        t.h -= 0.35 * a;
        t.r *= 1 - 0.6 * a;
        t.g *= 1 - 0.6 * a;
        t.b *= 1 - 0.6 * a;
      }
    }
    if (o.paint) {
      // Paint over the wood, worn through in places.
      const wear =
        clamp((fbm(u, v, 48, 48, 2, seed + 9) - 0.7) * 8) * 0.7 +
        (1 - smooth(0, 0.015, ev)) * 0.4;
      const cover = o.paint * (1 - wear);
      const p = 0.88 + 0.08 * grain;
      t.r += (p - t.r) * cover;
      t.g += (p - t.g) * cover;
      t.b += (p - t.b) * cover;
      t.rough = 0.6 + 0.3 * wear;
    }
    if (solid < 1) {
      set(t, [0.07, 0.05, 0.035]);
      t.rough = 1;
    }
    if (o.nails && eu < 0.06 && eu > 0.02) {
      const nu = fract(u - joint + 0.5),
        side = nu > 0.5 ? 1 : -1;
      const dx = (Math.abs(fract(u - joint + 0.25) - 0.25) * w - 0.04) * side,
        d1 = len(dx, (fv - 0.3) * boardWidth),
        d2 = len(dx, (fv - 0.7) * boardWidth),
        d = Math.min(d1, d2);
      if (d < 0.008) {
        const a = 1 - d / 0.008;
        set(t, [0.18, 0.17, 0.16]);
        t.metal = 0.7;
        t.rough = 0.55;
        t.h = 0.8 + 0.1 * a;
      }
    }
  });
}
export const planks = (size: number, seed = 47) =>
  boards(size, seed, {
    base: [0.62, 0.45, 0.3],
    boards: 10,
    joints: true,
    nails: true,
    gap: 0.003,
    checks: 0.6,
    paint: 0,
  });
export const oak = (size: number, seed = 53) =>
  boards(size, seed, {
    // Weathered oak, mid brown: dark enough to frame the plaster, light
    // enough to read as wood rather than black in shade.
    base: [0.52, 0.36, 0.23],
    boards: 8,
    joints: false,
    nails: false,
    gap: -1,
    checks: 1.4,
    paint: 0,
  });
export const painted = (size: number, seed = 59) =>
  boards(size, seed, {
    base: [0.5, 0.38, 0.26],
    boards: 10,
    joints: true,
    nails: true,
    gap: 0.002,
    checks: 0.3,
    paint: 1,
  });
// Overlapping clay roof tiles, a half-tile bond, with lichen.
export function rooftiles(size: number, seed = 61): Surface {
  const w = 2,
    rows = 8,
    columns = 10;
  return sheet(size, size, w, w, 0.04, (u, v, t) => {
    const row = Math.floor(v * rows),
      fv = v * rows - row,
      uu = u * columns + (row % 2) * 0.5,
      column = Math.floor(uu),
      fu = uu - column,
      id = wrap(column, columns) * 31 + row;
    const lift = (hash(id, 1, seed) - 0.5) * 0.08;
    // The visible part of a tile: thick at its lower lip, curved across.
    const across = Math.sin(Math.PI * fu),
      lip = smooth(0, 0.12 + 0.05 * across, fv);
    const gap = smooth(0, 0.06, Math.min(fu, 1 - fu));
    const grain = fbm(u, v, 20, 20, 3, seed + 2),
      fine = noise(u, v, 180, 180, seed + 3);
    t.h =
      (0.35 + 0.35 * (1 - fv) + 0.25 * across + lift + 0.05 * grain) *
      gap *
      lip;
    const tone = 0.78 + 0.35 * hash(id, 2, seed),
      burnt = hash(id, 3, seed) < 0.15 ? 0.7 : 1;
    t.r = 0.66 * tone * burnt * (0.85 + 0.2 * grain + 0.05 * fine);
    t.g = 0.34 * tone * burnt * (0.85 + 0.2 * grain);
    t.b = 0.22 * tone * burnt * (0.85 + 0.2 * grain);
    // Shadow under the lip of the row above.
    t.ao = 0.55 + 0.45 * smooth(0, 0.35, fv);
    t.rough = 0.72 + 0.15 * grain;
    const lichen = clamp((fbm(u, v, 10, 10, 3, seed + 4) - 0.6) * 4) * fine;
    mix(t, [0.62, 0.6, 0.45], lichen * 0.7);
    if (gap * lip < 0.5) {
      set(t, [0.12, 0.07, 0.05]);
      t.rough = 1;
    }
  });
}
// Packed earth with gravel, damp patches and sparse tufts.
export function earth(size: number, seed = 67): Surface {
  const w = 4;
  return sheet(size, size, w, w, 0.03, (u, v, t) => {
    const broad =
        fbm(u, v, 4, 4, 4, seed) * 0.6 + perlin(u, v, 3, 3, seed) * 0.4,
      mid = fbm(u, v, 24, 24, 3, seed + 1),
      fine = noise(u, v, 300, 300, seed + 2);
    t.h = 0.35 + 0.25 * broad + 0.15 * mid + 0.05 * fine;
    const damp = smooth(0.45, 0.62, fbm(u, v, 3, 3, 3, seed + 3));
    set(t, [0.5, 0.42, 0.31], 0.85 + 0.25 * mid + 0.08 * fine);
    // Kept faint: the patches repeat with the tile, and the broad damp
    // and dry of the ground comes from the world-space weathering instead.
    mix(t, [0.3, 0.25, 0.19], damp * 0.3);
    t.rough = 0.95 - damp * 0.15;
    // Gravel.
    const c = cells(u, v, 60, seed + 4, 0.9);
    if (hash(c.id, 1, seed) < 0.22) {
      const r = 0.18 + 0.18 * hash(c.id, 2, seed);
      if (c.f1 < r) {
        const a = Math.sqrt(1 - c.f1 / r);
        t.h += 0.3 * a;
        set(t, [0.5, 0.47, 0.42], 0.7 + 0.35 * hash(c.id, 3, seed));
        t.rough = 0.8;
      }
    }
    // Dried mud: where the ground dries out after rain it shrinks into
    // plates, cracked along the edges of Worley cells.
    const dry = smooth(0.55, 0.7, perlin(u, v, 3, 3, seed + 7)) * (1 - damp);
    if (dry > 0) {
      const m = worley(u, v, 22, seed + 8),
        crack = 1 - smooth(0.03, 0.09, m.f2 - m.f1);
      t.h -= 0.2 * crack * dry;
      mix(t, [0.26, 0.21, 0.16], crack * dry * 0.8);
      mix(t, [0.58, 0.5, 0.38], (1 - crack) * dry * 0.25);
      t.rough = Math.min(1, t.rough + 0.04 * crack * dry);
    }
    const tuft = clamp((fbm(u, v, 14, 14, 3, seed + 5) - 0.66) * 5) * fine;
    mix(t, [0.33, 0.4, 0.16], tuft);
  });
}
// Short grass over earth.
export function turf(size: number, seed = 71): Surface {
  const w = 4;
  return sheet(size, size, w, w, 0.03, (u, v, t) => {
    const broad = fbm(u, v, 4, 4, 4, seed),
      blades = fbm(u, v, 128, 128, 2, seed + 1),
      fine = noise(u, v, 400, 400, seed + 2);
    const bare = smooth(0.38, 0.28, fbm(u, v, 6, 6, 3, seed + 3));
    t.h = 0.4 + 0.4 * blades * (1 - bare) + 0.1 * broad;
    set(t, [0.3, 0.42, 0.15], 0.7 + 0.45 * blades + 0.1 * fine);
    mix(t, [0.46, 0.46, 0.2], smooth(0.5, 0.8, broad) * 0.5);
    mix(t, [0.4, 0.33, 0.24], bare * (0.8 + 0.2 * fine));
    // Blades are waxy and catch a little sheen; bare earth is dull.
    t.rough = 0.84 + 0.08 * (1 - blades) + 0.08 * bare;
    t.ao = 0.8 + 0.2 * blades + 0.2 * bare;
  });
}
// Wrought iron plates with rivets, hammer marks and rust.
export function iron(size: number, seed = 73): Surface {
  const w = 1.5,
    plates = 2,
    plate = w / plates;
  return sheet(size, size, w, w, 0.01, (u, v, t) => {
    const pu = fract(u * plates),
      pv = fract(v * plates + (Math.floor(u * plates) % 2) * 0.5),
      eu = Math.min(pu, 1 - pu) * plate,
      ev = Math.min(pv, 1 - pv) * plate,
      e = Math.min(eu, ev);
    const dents = cells(u, v, 30, seed + 1, 0.9),
      grain = fbm(u, v, 16, 16, 4, seed + 2),
      fine = noise(u, v, 200, 200, seed + 3);
    t.h = 0.6 + 0.08 * dents.f1 + 0.05 * grain;
    set(t, [0.5, 0.5, 0.52], 0.85 + 0.2 * grain + 0.05 * fine);
    t.metal = 1;
    t.rough = 0.42 + 0.25 * grain;
    // Rivets in rows along the seams.
    const along = eu < ev ? pv : pu,
      spacing = 0.1 / plate,
      off = (fract(along / spacing) - 0.5) * spacing * plate,
      d = len(off, e - 0.035);
    if (d < 0.013) {
      const a = Math.sqrt(1 - d / 0.013);
      t.h = 0.7 + 0.3 * a;
      t.rough = 0.4;
    }
    if (e < 0.004) {
      t.h = 0.25;
      set(t, [0.2, 0.19, 0.18]);
    }
    const rust =
      clamp((fbm(u, v, 6, 6, 4, seed + 4) - 0.64) * 4) +
      (1 - smooth(0.0, 0.03, e)) * 0.3;
    if (rust > 0) {
      const a = clamp(rust) * (0.7 + 0.3 * fine);
      mix(t, [0.4, 0.2, 0.1], a);
      t.metal *= 1 - a;
      t.rough += (0.92 - t.rough) * a;
      t.h += 0.05 * a * fine;
    }
  });
}
// Heavy woven canvas with folds.
export function canvas(size: number, seed = 79): Surface {
  const w = 1,
    threads = 90;
  return sheet(size, size, w, w, 0.004, (u, v, t) => {
    const a = Math.sin(Math.PI * u * threads * 2),
      b = Math.sin(Math.PI * v * threads * 2),
      over = (Math.floor(u * threads) + Math.floor(v * threads)) % 2;
    const weave = over ? Math.abs(a) * 0.6 + 0.4 : Math.abs(b) * 0.6 + 0.4;
    const fold = fbm(u, v, 3, 3, 3, seed),
      grime = fbm(u, v, 8, 8, 4, seed + 1);
    t.h = 0.3 + 0.4 * weave + 0.3 * fold;
    set(t, [0.86, 0.84, 0.79], (0.82 + 0.15 * weave) * (0.88 + 0.12 * fold));
    mix(t, [0.5, 0.46, 0.4], clamp((grime - 0.55) * 2) * 0.6);
    // Raised threads rub smoother than the gaps; grime dulls it.
    t.rough = 0.88 - 0.06 * weave + 0.08 * clamp((grime - 0.5) * 2);
    t.ao = 0.82 + 0.18 * weave;
  });
}
// Leaves in clusters, with dark gaps between.
export function leaves(size: number, seed = 83): Surface {
  const w = 2;
  return sheet(size, size, w, w, 0.06, (u, v, t) => {
    const c = cells(u, v, 36, seed, 0.95),
      id = c.id,
      angle = hash(id, 1, seed) * Math.PI,
      x = c.dx * Math.cos(angle) + c.dy * Math.sin(angle),
      y = -c.dx * Math.sin(angle) + c.dy * Math.cos(angle),
      r = len(x * 1.9, y);
    const leaf = smooth(0.62, 0.5, r),
      cluster = fbm(u, v, 6, 6, 3, seed + 2),
      vein = Math.abs(y) < 0.04 ? 0.85 : 1;
    t.h = leaf * (0.5 + 0.3 * (1 - r) + 0.2 * cluster);
    const tone = 0.7 + 0.5 * hash(id, 2, seed);
    set(t, [0.25, 0.38, 0.16], tone * vein);
    mix(t, [0.42, 0.45, 0.18], hash(id, 3, seed) < 0.15 ? 0.6 : 0);
    mix(t, [0.04, 0.07, 0.03], (1 - leaf) * 0.85);
    t.ao = 0.55 + 0.45 * cluster;
    t.rough = 0.56 + 0.14 * (1 - leaf) + 0.1 * hash(id, 4, seed);
  });
}

// Dark, slightly rippled glass.
function glass(x: number, y: number, t: Texel, lit: number) {
  const ripple = noise(x, y, 8, 8, 5);
  set(t, [0.1 + 0.05 * ripple, 0.14 + 0.05 * ripple, 0.13 + 0.03 * ripple]);
  t.rough = 0.08 + 0.1 * ripple;
  t.h = 0.25;
  t.glow = lit * (0.75 + 0.25 * ripple);
}
// Lead cames in a diamond lattice over the glass.
function leaded(x: number, y: number, t: Texel, lit: number, spacing: number) {
  glass(x, y, t, lit);
  const a = fract((x + y) / spacing),
    b = fract((x - y) / spacing),
    came = Math.min(a, 1 - a, b, 1 - b) * spacing,
    pane = smooth(0.004, 0.009, came);
  if (pane < 1) {
    mix(t, [0.2, 0.2, 0.21], 1 - pane);
    t.metal = 0.6 * (1 - pane);
    t.rough = 0.5;
    t.h = 0.25 + 0.5 * (1 - pane);
    t.glow *= pane;
  }
}
// Glass for leaded windows: diamond cames over dark, rippled glass that
// glows warm after dark. One metre to the tile.
export function glazing(size: number, seed = 103): Surface {
  return sheet(
    size,
    size,
    1,
    1,
    0.01,
    (u, v, t) => {
      leaded(u, v, t, 1, 0.125);
      // Panes catch the light a little differently.
      const a = Math.floor((u + v) / 0.125),
        b = Math.floor((u - v) / 0.125),
        k = hash(wrap(a, 16), wrap(b, 16), seed);
      t.r *= 0.85 + 0.3 * k;
      t.g *= 0.85 + 0.3 * k;
      t.glow *= 0.7 + 0.3 * k;
    },
    { glow: true, wear: 0.15 },
  );
}
// Houses. One tile is a bay four metres wide and five storeys tall: a
// stone ground storey with lime plaster above. Timber framing, doors and
// windows are modelled on top (architecture.ts), so the walls stay plain.
export const houseTile = { width: 4, storey: 3, storeys: 5 };
export function houseFacade(size: number, seed = 89): Surface {
  const { width, storey, storeys } = houseTile,
    height = storey * storeys,
    rows = size * (height / width),
    // Noise cells per metre fit the tile both ways.
    f = (perMetre: number) => [width * perMetre, height * perMetre] as const,
    b = bond(seed, 9, width, 0.3, 0.8, 0.3);
  const [a1, b1] = f(1),
    [, b2] = f(2),
    [a6, b6] = f(6),
    [a24, b24] = f(24),
    [a80, b80] = f(80);
  return sheet(
    size,
    rows,
    width,
    height,
    0.05,
    (u, v, t) => {
      const Y = v * height,
        s = Math.floor(Y / storey),
        y = Y - s * storey;
      const broad =
          fbm(u, v, a1, b1, 2, seed) * 0.5 + perlin(u, v, a1, b1, seed) * 0.5,
        grain = fbm(u, v, a24, b24, 3, seed + 1),
        fine = noise(u, v, a80, b80, seed + 2);
      if (s === 0) {
        // Coursed stone with rising damp and moss at the foot.
        const k = locate(b, u, y / storey, width, storey),
          id = k.course * 97 + k.index,
          chip = (fbm(u, v, a24, b24, 2, seed + 3) - 0.5) * 0.025,
          stone = smooth(0.01, 0.05, k.edge + chip);
        const tone = 0.8 + 0.34 * hash(id, 1, seed),
          warm = (hash(id, 2, seed) - 0.5) * 0.12;
        t.h = stone * (0.6 + 0.2 * grain + 0.1 * broad) + (1 - stone) * 0.12;
        const shade = tone * (0.84 + 0.24 * grain + 0.06 * fine);
        t.r = 0.6 * shade * (1 + warm);
        t.g = 0.57 * shade;
        t.b = 0.52 * shade * (1 - warm);
        t.rough = 0.85;
        if (stone < 1) mix(t, [0.5, 0.47, 0.42], 1 - stone);
        const damp = smooth(0.9, 0.1, y + (broad - 0.5) * 0.6);
        mix(t, [0.3, 0.29, 0.24], damp * 0.55);
        const moss = clamp((fbm(u, v, a6, b6, 2, seed + 4) - 0.55) * 4) * damp;
        mix(t, [0.27, 0.33, 0.14], moss * 0.8);
        return;
      }
      // Lime plaster: a slightly different wash on each storey, mottled,
      // streaked by rain, damp above each sill beam and spalled here and
      // there to the daub beneath.
      const wash = 0.94 + 0.08 * hash(s, 1, seed);
      t.plaster = 1;
      set(t, [0.92, 0.9, 0.85], wash * (0.9 + 0.1 * broad + 0.04 * fine));
      t.h = 0.55 + 0.12 * grain + 0.04 * fine;
      t.rough = 0.92;
      const streak = fbm(u, v, a24, b2, 3, seed + 5);
      mix(t, [0.7, 0.67, 0.6], clamp((streak - 0.55) * 3) * 0.35);
      const damp = smooth(0.7, 0.15, y + (broad - 0.5) * 0.5);
      mix(t, [0.62, 0.58, 0.5], damp * 0.45);
      const spall = fbm(u, v, a6, b6, 3, seed + 6);
      if (spall > 0.74) {
        const a = smooth(0.74, 0.76, spall);
        t.plaster = 1 - a;
        mix(t, [0.56, 0.48, 0.38], a * (0.8 + 0.2 * fine));
        t.h -= 0.25 * a;
        t.rough = 0.95;
      }
    },
    { plaster: true, cavity: 2.5 },
  );
}
// Recolour the plaster of a facade, leaving its stone alone. The result is
// half the size each way: colour carries less detail than the normals.
export function limewash(f: Surface, tint: readonly number[]): Pixels {
  const size = f.colour.size,
    rows = f.colour.rows ?? size,
    out = image(size >> 1, rows >> 1),
    src = f.colour.data,
    mask = f.plaster!;
  for (let y = 0; y < rows >> 1; y++)
    for (let x = 0; x < size >> 1; x++) {
      const o = (y * (size >> 1) + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (const [dx, dy] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ]) {
          const i = (y * 2 + dy) * size + x * 2 + dx,
            a = mask[i];
          sum += src[i * 4 + c] * (1 - a + a * tint[c]);
        }
        out.data[o + c] = Math.round(sum / 4);
      }
      out.data[o + 3] = 255;
    }
  return out;
}
