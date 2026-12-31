import { atlasSize } from "./foliage";
import type { Tree } from "./treeModels";

// Trees seen from afar, as pictures of themselves. Past a hundred metres or
// so a tree is a few dozen pixels high: two triangles that turn to the eye,
// showing the tree as it looks from that side, are as good as thousands, and
// the forest runs to the skyline for next to nothing. Each picture keeps the
// way every leaf faces beside its colour, so it is lit by the same sun as the
// trees close by. (After Brucks, "Octahedral Impostors", 2018, with only the
// views from about eye level.)
//
// The pictures are drawn here, by the processor, from the very models that
// stand close by, a view at a time while the menu is up: pure arithmetic, so
// it can be tested, and nothing to download.

// Views round the tree, and pixels along the side of each.
export const views = 8,
  cell = 128;
const fine = 2;
export type Sheet = {
  colour: Uint8Array;
  normal: Uint8Array;
  width: number;
  height: number;
};
// From the picture's numbers to light, and back again.
const light = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2),
  shown = Uint8Array.from(
    { length: 4096 },
    (_, i) => (i / 4095) ** (1 / 2.2) * 255,
  );
const show = (v: number) => shown[v >= 1 ? 4095 : (v * 4095 + 0.5) | 0];
// The picture of the leaves at a quarter of its size, so that a pixel here
// takes in all the leaves it covers.
export function shrink(atlas: Uint8Array) {
  const by = 4,
    n = atlasSize / by,
    out = new Float32Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let a = 0,
        r = 0,
        g = 0,
        b = 0;
      for (let j = 0; j < by; j++)
        for (let i = 0; i < by; i++) {
          const o = ((y * by + j) * atlasSize + x * by + i) * 4,
            k = atlas[o + 3] / 255;
          a += k;
          if (!k) continue;
          // Added up as light.
          r += light[atlas[o]] * k;
          g += light[atlas[o + 1]] * k;
          b += light[atlas[o + 2]] * k;
        }
      const o = (y * n + x) * 4;
      if (a > 0) {
        out[o] = r / a;
        out[o + 1] = g / a;
        out[o + 2] = b / a;
      }
      out[o + 3] = a / (by * by);
    }
  return { n, data: out };
}
// How large a square a tree's picture covers, in metres.
export const frame = (t: Pick<Tree, "tall" | "wide">) =>
  Math.max(t.tall * 1.02, t.wide * 2.04);
// The way right on the picture is, seen from `turn` round from +z.
export const rightOf = (turn: number) => ({
  x: -Math.cos(turn),
  z: Math.sin(turn),
});
export function* paintImpostors(
  trees: Tree[],
  atlas: Uint8Array,
): Generator<void, Sheet> {
  const width = views * cell,
    height = trees.length * cell,
    colour = new Uint8Array(width * height * 4),
    normal = new Uint8Array(width * height * 4),
    { n, data: texels } = shrink(atlas),
    side = cell * fine;
  yield;
  const depth = new Float32Array(side * side),
    lit = new Float32Array(side * side * 3),
    faced = new Float32Array(side * side * 3),
    of = new Int32Array(side * side),
    texel = new Int32Array(side * side),
    weigh = new Float32Array(side * side * 2);
  for (const [row, tree] of trees.entries()) {
    const g = tree.near,
      count = g.p.length / 3,
      uv = Float32Array.from(g.uv),
      size = frame(tree),
      sx = new Float32Array(count),
      sy = new Float32Array(count),
      sz = new Float32Array(count);
    for (let v = 0; v < views; v++) {
      const turn = (v / views) * Math.PI * 2,
        right = rightOf(turn),
        dx = Math.sin(turn),
        dz = Math.cos(turn);
      depth.fill(-Infinity);
      for (let i = 0; i < count; i++) {
        const x = g.p[i * 3],
          z = g.p[i * 3 + 2];
        sx[i] = ((x * right.x + z * right.z) / size + 0.5) * side;
        sy[i] = (g.p[i * 3 + 1] / size) * side;
        sz[i] = x * dx + z * dz;
      }
      // Nearest first, so that most of what is behind is never looked up.
      const order = Array.from({ length: g.i.length / 3 }, (_, t) => t * 3),
        far = order.map(
          (t) => sz[g.i[t]] + sz[g.i[t + 1]] + sz[g.i[t + 2]],
        );
      order.sort((p, q) => far[q / 3] - far[p / 3]);
      for (const t of order) {
        const a = g.i[t],
          b = g.i[t + 1],
          c = g.i[t + 2],
          area =
            (sx[b] - sx[a]) * (sy[c] - sy[a]) -
            (sx[c] - sx[a]) * (sy[b] - sy[a]);
        if (Math.abs(area) < 1e-6) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(sx[a], sx[b], sx[c]) - 0.5)),
          x1 = Math.min(
            side - 1,
            Math.floor(Math.max(sx[a], sx[b], sx[c]) - 0.5),
          ),
          y0 = Math.max(0, Math.ceil(Math.min(sy[a], sy[b], sy[c]) - 0.5)),
          y1 = Math.min(
            side - 1,
            Math.floor(Math.max(sy[a], sy[b], sy[c]) - 0.5),
          );
        // What each corner counts for, a step along x, and so where along a
        // row the triangle begins and ends.
        const bx = (sy[c] - sy[a]) / area,
          cx = (sy[a] - sy[b]) / area,
          ax = -bx - cx;
        for (let y = y0; y <= y1; y++) {
          const py = y + 0.5 - sy[a],
            b0 = ((sx[a] - sx[c]) * py) / area + (0.5 - sx[a]) * bx,
            c0 = ((sx[b] - sx[a]) * py) / area + (0.5 - sx[a]) * cx,
            a0 = 1 - b0 - c0;
          let from = x0,
            to = x1;
          if (ax > 0) from = Math.max(from, Math.ceil(-a0 / ax));
          else if (ax < 0) to = Math.min(to, Math.floor(-a0 / ax));
          if (bx > 0) from = Math.max(from, Math.ceil(-b0 / bx));
          else if (bx < 0) to = Math.min(to, Math.floor(-b0 / bx));
          if (cx > 0) from = Math.max(from, Math.ceil(-c0 / cx));
          else if (cx < 0) to = Math.min(to, Math.floor(-c0 / cx));
          for (let x = from; x <= to; x++) {
            const kb = b0 + x * bx,
              kc = c0 + x * cx,
              ka = 1 - kb - kc,
              at = y * side + x,
              z = sz[a] * ka + sz[b] * kb + sz[c] * kc;
            if (z <= depth[at]) continue;
            const u = uv[a * 2] * ka + uv[b * 2] * kb + uv[c * 2] * kc,
              w = uv[a * 2 + 1] * ka + uv[b * 2 + 1] * kb + uv[c * 2 + 1] * kc,
              tx = Math.min(n - 1, Math.max(0, Math.floor(u * n))),
              // It repeats up a trunk, and the picture's side is a power of 2.
              ty = Math.floor(w * n) & (n - 1),
              o = (ty * n + tx) * 4;
            if (texels[o + 3] < 0.38) continue;
            depth[at] = z;
            of[at] = t;
            texel[at] = o;
            weigh[at * 2] = kb;
            weigh[at * 2 + 1] = kc;
          }
        }
      }
      // Only what is left in front is coloured.
      for (let at = 0; at < side * side; at++) {
        if (depth[at] === -Infinity) continue;
        const t = of[at],
          a = g.i[t],
          b = g.i[t + 1],
          c = g.i[t + 2],
          kb = weigh[at * 2],
          kc = weigh[at * 2 + 1],
          ka = 1 - kb - kc;
        for (let m = 0; m < 3; m++) {
          lit[at * 3 + m] =
            texels[texel[at] + m] *
            (g.c[a * 4 + m] * ka + g.c[b * 4 + m] * kb + g.c[c * 4 + m] * kc);
          faced[at * 3 + m] =
            g.n[a * 3 + m] * ka + g.n[b * 3 + m] * kb + g.n[c * 3 + m] * kc;
        }
      }
      settle(v, row);
      yield;
    }
  }
  // Brings a view down to its size, and runs its colours out past its edge so
  // that nothing dark bleeds in when it is drawn smaller still.
  function settle(v: number, row: number) {
    let mr = 0,
      mg = 0,
      mb = 0,
      many = 0;
    for (let i = 0; i < side * side; i++)
      if (depth[i] > -Infinity) {
        mr += lit[i * 3];
        mg += lit[i * 3 + 1];
        mb += lit[i * 3 + 2];
        many++;
      }
    const share = 1 / Math.max(1, many);
    mr = show(mr * share);
    mg = show(mg * share);
    mb = show(mb * share);
    for (let y = 0; y < cell; y++)
      for (let x = 0; x < cell; x++) {
        const o = ((row * cell + y) * width + v * cell + x) * 4;
        let k = 0,
          r = 0,
          g = 0,
          b = 0,
          nx = 0,
          ny = 0,
          nz = 0;
        for (let j = 0; j < fine; j++)
          for (let i = 0; i < fine; i++) {
            const at = (y * fine + j) * side + x * fine + i;
            if (depth[at] === -Infinity) continue;
            k++;
            r += lit[at * 3];
            g += lit[at * 3 + 1];
            b += lit[at * 3 + 2];
            nx += faced[at * 3];
            ny += faced[at * 3 + 1];
            nz += faced[at * 3 + 2];
          }
        colour[o] = k ? show(r / k) : mr;
        colour[o + 1] = k ? show(g / k) : mg;
        colour[o + 2] = k ? show(b / k) : mb;
        if (!k) ny = 1;
        const l = 127.5 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        normal[o] = nx * l + 127.5;
        normal[o + 1] = ny * l + 127.5;
        normal[o + 2] = nz * l + 127.5;
        normal[o + 3] = 255;
        // The outermost pixels stay clear, or they would streak.
        const rim = x < 1 || y > cell - 2 || x > cell - 2;
        colour[o + 3] = rim ? 0 : (k / (fine * fine)) * 255;
      }
  }
  return { colour, normal, width, height };
}
