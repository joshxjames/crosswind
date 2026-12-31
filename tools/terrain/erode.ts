import { writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fbm, noise, rolling, smooth } from "../../src/nature.ts";
import { edge } from "../../src/realm.ts";
import { river, riverDistance } from "../../src/riverCourse.ts";
import { grid, pack, unpack } from "../../src/highland.ts";

// The mountains past the edge of the playable land, worn down as real ones
// are and written to src/highland.json:
//   npm run terrain          writes it
//   npm run terrain:check    says whether it is what this makes
//
// Fractal noise alone gives lumps and needles. What makes a mountain read
// as one is what water does to it: spurs and gullies that branch downhill,
// sharp crests between them, and fans of loose stone where the slope eases.
// So raw peaks go through two well-known steps:
// - rain: drops that run downhill, cutting where they are fast and dropping
//   what they carry where they slow (the droplet method set out by Hans
//   Beyer, "Implementation of a method for hydraulic erosion", 2015);
// - scree: slopes steeper than loose rock can lie at shed onto the cells
//   below (Musgrave, Kolb and Mace, "The synthesis and rendering of eroded
//   fractal terrains", 1989), hard rock standing steeper than soft.
// The land the player can reach is left exactly as it is.

const { size, cell, x0, z0 } = grid;
const n = size + 1;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Metres outside the playable land, 0 inside.
const outside = (x: number, z: number) =>
  Math.hypot(
    Math.max(edge.x0 - x, x - edge.x1, 0),
    Math.max(edge.z0 - z, z - edge.z1, 0),
  );
// Crests where the noise crosses its middle, each octave finer where the
// one above it is high: ranges with foothills, not an even crumple.
function ridges(x: number, z: number, octaves: number, seed: number) {
  let sum = 0,
    amp = 0.5,
    total = 0,
    weight = 1;
  for (let o = 0; o < octaves; o++) {
    let v = 1 - Math.abs(noise(x, z, seed + o * 17) * 2 - 1);
    v *= v * weight;
    weight = Math.min(1, v * 1.8);
    sum += v * amp;
    total += amp;
    const nx = x * 1.7 - z * 1.1 + 3.1,
      nz = x * 1.1 + z * 1.7 + 1.9;
    x = nx;
    z = nz;
    amp *= 0.47;
  }
  return sum / total;
}
// The young mountains, before any weather.
function young(x: number, z: number, out: number) {
  const wx = x + (fbm(x / 700, z / 700, 3, 51) - 0.5) * 520,
    wz = z + (fbm(x / 700 + 9, z / 700, 3, 52) - 0.5) * 520;
  // Ranges stand in a broken ring, higher in some quarters than others,
  // with passes between.
  const stand = smooth(110, 900, out),
    massif = 0.62 + 0.75 * smooth(0.36, 0.62, fbm(x / 1500, z / 1500, 2, 53));
  // Lower towards the far border, so no range is cut off by it.
  const rim =
    1 -
    0.55 *
      smooth(
        2300,
        3200,
        Math.max(Math.abs(x - 32), Math.abs(z - 352)),
      );
  const crest = ridges(wx / 1050, wz / 1050, 6, 54);
  const hills = fbm(x / 420 + 4, z / 420, 4, 55);
  return (
    30 +
    hills * 120 * (0.45 + 0.55 * stand) +
    Math.pow(crest, 1.45) * 1020 * stand * massif * rim
  );
}

export function erode() {
  const h = new Float32Array(n * n),
    keep = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = x0 + i * cell,
        z = z0 + j * cell,
        out = outside(x, z),
        dr = riverDistance(x, z);
      // How far a point belongs to the mountains: nothing at the edge of
      // the playable land, nor in the river's valley.
      const w =
        smooth(0, 300, out) * smooth(river.half + 24, river.half + 330, dr);
      const base = rolling(x, z);
      keep[j * n + i] = w;
      h[j * n + i] = w > 0 ? mix(base, young(x, z, out), w) : base;
    }
  let state = 20261231;
  const rand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  scree(h, keep, 12, 1.5);
  rain(h, keep, 520000, rand);
  scree(h, keep, 30, 1.05);
  rain(h, keep, 160000, rand);
  scree(h, keep, 4, 1.25);
  return h;
}
// Drops of rain.
function rain(
  h: Float32Array,
  keep: Float32Array,
  drops: number,
  rand: () => number,
) {
  const inertia = 0.06,
    capacity = 3.5,
    least = 0.01,
    wear = 0.12,
    settle = 0.16,
    dry = 0.014,
    pull = 4,
    life = 70,
    // Heights in cells, so slopes are true ones.
    unit = cell;
  // Wear is spread over the cells about the drop, so it cuts valleys and
  // not wells.
  const brush: [number, number][] = [];
  let sum = 0;
  for (let dj = -2; dj <= 2; dj++)
    for (let di = -2; di <= 2; di++) {
      const w = Math.max(0, 2.2 - Math.hypot(di, dj));
      if (w > 0) {
        brush.push([dj * n + di, w]);
        sum += w;
      }
    }
  for (const b of brush) b[1] /= sum;
  for (let d = 0; d < drops; d++) {
    let x = 3 + rand() * (n - 7),
      y = 3 + rand() * (n - 7),
      dx = 0,
      dy = 0,
      speed = 1,
      water = 1,
      load = 0;
    for (let s = 0; s < life; s++) {
      const i = x | 0,
        j = y | 0,
        u = x - i,
        v = y - j,
        k = j * n + i;
      const a = h[k],
        b = h[k + 1],
        c = h[k + n],
        e = h[k + n + 1];
      const gx = ((b - a) * (1 - v) + (e - c) * v) / unit,
        gy = ((c - a) * (1 - u) + (e - b) * u) / unit,
        at = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
      dx = dx * inertia - gx * (1 - inertia);
      dy = dy * inertia - gy * (1 - inertia);
      const l = Math.hypot(dx, dy);
      if (l < 1e-6) break;
      dx /= l;
      dy /= l;
      const px = x + dx,
        py = y + dy;
      if (px < 3 || py < 3 || px > n - 4 || py > n - 4) break;
      const pi = px | 0,
        pj = py | 0,
        pu = px - pi,
        pv = py - pj,
        pk = pj * n + pi,
        to =
          h[pk] * (1 - pu) * (1 - pv) +
          h[pk + 1] * pu * (1 - pv) +
          h[pk + n] * (1 - pu) * pv +
          h[pk + n + 1] * pu * pv,
        fall = (to - at) / unit;
      const hold = Math.max(-fall, least) * speed * water * capacity;
      if (load > hold || fall > 0) {
        const lay = fall > 0 ? Math.min(fall, load) : (load - hold) * settle;
        load -= lay;
        const m = lay * unit;
        h[k] += m * (1 - u) * (1 - v) * keep[k];
        h[k + 1] += m * u * (1 - v) * keep[k + 1];
        h[k + n] += m * (1 - u) * v * keep[k + n];
        h[k + n + 1] += m * u * v * keep[k + n + 1];
      } else {
        const cut = Math.min((hold - load) * wear, -fall);
        // Nothing is cut below where the drop is going, or pits would dig
        // themselves.
        for (const [o, w] of brush) {
          const m = Math.min(cut * unit * w * keep[k + o], h[k + o] - to);
          if (m <= 0) continue;
          h[k + o] -= m;
          load += m / unit;
        }
      }
      speed = Math.sqrt(Math.max(0, speed * speed - fall * pull));
      water *= 1 - dry;
      x = px;
      y = py;
    }
  }
}
// Loose rock sliding to where it can lie.
function scree(h: Float32Array, keep: Float32Array, passes: number, rest: number) {
  const side = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1],
    far = side.map((_, i) => (i < 4 ? cell : cell * Math.SQRT2));
  const move = new Float32Array(n * n);
  for (let p = 0; p < passes; p++) {
    move.fill(0);
    for (let j = 1; j < n - 1; j++)
      for (let i = 1; i < n - 1; i++) {
        const k = j * n + i;
        if (keep[k] <= 0.02) continue;
        // Beds of hard and soft rock, one over another.
        const bed = noise(i * 0.05 + 3, h[k] / 34 + j * 0.02, 61),
          stand = rest * (0.72 + 0.75 * bed);
        let most = 0,
          total = 0;
        for (let s = 0; s < 8; s++) {
          const over = h[k] - h[k + side[s]] - stand * far[s];
          if (over > 0) {
            total += over;
            most = Math.max(most, over);
          }
        }
        if (!total) continue;
        const shift = most * 0.42 * keep[k];
        move[k] -= shift;
        for (let s = 0; s < 8; s++) {
          const over = h[k] - h[k + side[s]] - stand * far[s];
          if (over > 0) move[k + side[s]] += (shift * over) / total;
        }
      }
    for (let k = 0; k < h.length; k++) h[k] += move[k];
  }
}
const file = resolve(import.meta.dirname, "../../src/highland.json");
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const began = Date.now(),
    text = JSON.stringify({ data: pack(erode()) }) + "\n";
  if (process.argv.includes("--check")) {
    if (readFileSync(file, "utf8") !== text) {
      console.error("Out of date: src/highland.json. Run `npm run terrain`.");
      process.exit(1);
    }
    console.log("src/highland.json is up to date");
  } else {
    writeFileSync(file, text);
    const h = unpack(JSON.parse(text).data);
    let top = -Infinity;
    for (const v of h) top = Math.max(top, v);
    console.log(
      `src/highland.json: ${text.length} bytes, highest ${top.toFixed(0)} m, ${Date.now() - began} ms`,
    );
  }
}
