import { facade, holds, storeyed } from "./holds";
import type { Box } from "./world";

// Medieval dressing for buildings and walls: timber framing, stone
// quoins and plinths, windows with shutters, studded doors under arches,
// arrow slits, corbels, gate arches and battlements on the town wall.
// Everything here is drawn only. It never collides, holds or blocks, so it
// stays thin on any face a climber uses and keeps clear of the ledges that
// hands grip.

// Palette. Each colour is its own material; the material pass maps them to
// surfaces (oak, planks, dressed stone, wrought iron, leaded glass).
export const OAK = "#3e2a1b",
  PLANK = "#6b4b2f",
  STONE = "#9b8f7f",
  IRON = "#23201d",
  GLASS = "#2a323b";
export const palette = { OAK, PLANK, STONE, IRON, GLASS } as const;

// Limits the tests hold every piece to. A climbable face carries nothing
// further out than `relief`; the band below each ledge where hands grip,
// and a little above it, carries nothing further out than `gripRelief`.
export const relief = 0.12,
  gripRelief = 0.05,
  gripBelow = 0.15,
  gripAbove = 0.06;
// Walls taller than this with no storey ledges cannot be climbed, so their
// tops may carry battlements.
export const unreachable = 30;

export type Face = {
  axis: "x" | "z";
  sign: 1 | -1;
  plane: number;
  centre: number;
  length: number;
};
export const faces = (b: Box): Face[] => [
  { axis: "x", sign: 1, plane: b.x + b.w / 2, centre: b.z, length: b.d },
  { axis: "x", sign: -1, plane: b.x - b.w / 2, centre: b.z, length: b.d },
  { axis: "z", sign: 1, plane: b.z + b.d / 2, centre: b.x, length: b.w },
  { axis: "z", sign: -1, plane: b.z - b.d / 2, centre: b.x, length: b.w },
];
const piece = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  colour: string,
  angle = 0,
): Box => ({ x, y, z, w, h, d, colour, angle });
// A block on a face, spanning u0..u1 along it and y0..y1, standing `out`
// proud of it and sunk a little into the wall so no seam shows.
function slab(
  f: Face,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  out: number,
  colour: string,
  back = 0.03,
): Box {
  const n = f.plane + (f.sign * (out - back)) / 2,
    t = out + back,
    c = f.centre + (u0 + u1) / 2,
    l = u1 - u0,
    y = (y0 + y1) / 2,
    h = y1 - y0;
  return f.axis === "x"
    ? piece(n, y, c, t, h, l, colour)
    : piece(c, y, n, l, h, t, colour);
}
// A diagonal timber from one corner of the panel to the other, fitted so
// its bounds stay inside the panel.
function brace(
  f: Face,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  out: number,
  width: number,
  rising: boolean,
): Box {
  const a = (u1 - u0) / 2,
    b = (y1 - y0) / 2;
  let t = Math.atan2(b, a);
  for (let i = 0; i < 6; i++)
    t = Math.atan2(
      b - (width / 2) * Math.cos(t),
      a - (width / 2) * Math.sin(t),
    );
  const length = (2 * (a - (width / 2) * Math.sin(t))) / Math.cos(t),
    back = 0.03,
    n = f.plane + (f.sign * (out - back)) / 2,
    c = f.centre + (u0 + u1) / 2,
    y = (y0 + y1) / 2,
    // A positive pitch lowers the far end, so a rising brace pitches back.
    angle = rising ? -t : t,
    b2 = piece(0, y, 0, out + back, width, length, OAK, angle);
  if (f.axis === "x") return { ...b2, x: n, z: c };
  return { ...b2, x: c, z: n, cross: true };
}
// World-space bounds of a piece, pitched about x and turned when crossed.
export function bounds(b: Box) {
  const c = Math.abs(Math.cos(b.angle)),
    s = Math.abs(Math.sin(b.angle)),
    ex = b.w / 2,
    ey = (b.h / 2) * c + (b.d / 2) * s,
    ez = (b.h / 2) * s + (b.d / 2) * c,
    hx = b.cross ? ez : ex,
    hz = b.cross ? ex : ez;
  return {
    x0: b.x - hx,
    x1: b.x + hx,
    y0: b.y - ey,
    y1: b.y + ey,
    z0: b.z - hz,
    z1: b.z + hz,
  };
}
type Bounds = ReturnType<typeof bounds>;
const box3 = (b: Box): Bounds => bounds(b);
const overlaps = (a: Bounds, b: Bounds, pad = 0) =>
  a.x0 < b.x1 + pad &&
  a.x1 > b.x0 - pad &&
  a.y0 < b.y1 + pad &&
  a.y1 > b.y0 - pad &&
  a.z0 < b.z1 + pad &&
  a.z1 > b.z0 - pad;
// A small deterministic hash, so a building dresses the same every load.
export function hash(b: Box, k: number) {
  let h =
    Math.imul(Math.round(b.x * 8) ^ (k * 0x9e3779b1), 0x85ebca6b) ^
    Math.imul(Math.round(b.z * 8) + Math.round(b.h * 4), 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
// Bands either side of every hold that must stay clear.
const bands = (b: Box) =>
  holds(b).map((h) => [h - gripBelow, h + gripAbove] as const);
// Splits an upright run into the parts clear of the grip bands.
function clear(b: Box, y0: number, y1: number, min = 0.12) {
  const out: [number, number][] = [];
  let from = y0;
  for (const [lo, hi] of bands(b).sort((p, q) => p[0] - q[0])) {
    if (hi <= from || lo >= y1) continue;
    if (lo - from >= min) out.push([from, lo]);
    from = Math.max(from, hi);
  }
  if (y1 - from >= min) out.push([from, y1]);
  return out;
}
const levels = (b: Box) => [b.y - b.h / 2, ...holds(b)];
const bays = (length: number, size: number) => {
  const n = Math.max(1, Math.round(length / size)),
    gap = length / n;
  return Array.from({ length: n + 1 }, (_, i) => -length / 2 + i * gap);
};

// Courses of dressed stone up a corner, long and short in turn, between
// y0 and y1 and clear of the grip bands.
function quoins(b: Box, y0: number, y1: number, out = 0.05, course = 0.34) {
  const parts: Box[] = [];
  for (const [lo, hi] of clear(b, y0, y1, course * 0.6))
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        let i = 0;
        for (let y = lo; y < hi - 0.05; y += course, i++) {
          const top = Math.min(hi, y + course - 0.03),
            long = (i + (sx * sz > 0 ? 0 : 1)) % 2 === 0,
            lx = Math.min(long ? 0.6 : 0.34, b.w / 3),
            lz = Math.min(long ? 0.34 : 0.6, b.d / 3),
            cx = b.x + sx * (b.w / 2),
            cz = b.z + sz * (b.d / 2),
            x0 = cx - sx * lx,
            x1 = cx + sx * out,
            z0 = cz - sz * lz,
            z1 = cz + sz * out;
          parts.push(
            piece(
              (x0 + x1) / 2,
              (y + top) / 2,
              (z0 + z1) / 2,
              Math.abs(x1 - x0),
              top - y,
              Math.abs(z1 - z0),
              STONE,
            ),
          );
        }
      }
  return parts;
}
// A stone base course wrapping the foot of the wall.
function plinth(b: Box, height: number, out: number) {
  const base = b.y - b.h / 2;
  return faces(b).map((f) =>
    slab(
      f,
      -f.length / 2 - (f.axis === "z" ? out : 0),
      f.length / 2 + (f.axis === "z" ? out : 0),
      base,
      base + height,
      out,
      STONE,
    ),
  );
}
// A window: dark leaded glass in a frame, a sill below, a head above,
// glazing bars and a pair of open shutters.
function window(
  f: Face,
  u: number,
  y0: number,
  width: number,
  height: number,
  frame: string,
  shutters: boolean,
) {
  const a = u - width / 2,
    z = u + width / 2,
    y1 = y0 + height,
    t = 0.09,
    parts = [
      slab(f, a, z, y0, y1, 0.02, GLASS),
      slab(f, a - t, a, y0, y1, 0.06, frame),
      slab(f, z, z + t, y0, y1, 0.06, frame),
      slab(f, a - t - 0.06, z + t + 0.06, y0 - 0.09, y0, 0.1, STONE),
      slab(f, a - t, z + t, y1, y1 + 0.13, 0.07, frame),
      slab(f, u - 0.018, u + 0.018, y0, y1, 0.035, IRON),
      slab(
        f,
        a,
        z,
        y0 + height * 0.55 - 0.018,
        y0 + height * 0.55 + 0.018,
        0.035,
        IRON,
      ),
    ];
  if (shutters)
    for (const s of [-1, 1]) {
      const edge = s < 0 ? a - t : z + t;
      parts.push(
        slab(
          f,
          Math.min(edge, edge + s * width * 0.48),
          Math.max(edge, edge + s * width * 0.48),
          y0 + 0.02,
          y1 - 0.02,
          0.04,
          PLANK,
        ),
      );
    }
  return parts;
}
// A plank door with iron straps and studs under a stone segmental arch.
// Returns nothing when the storey is too low to fit one under the ledge.
function door(b: Box, f: Face, u: number, ceiling: number) {
  const base = b.y - b.h / 2,
    half = 0.55,
    rise = 0.3,
    ring = 0.22,
    top = Math.min(base + 2.15, ceiling - rise - ring);
  if (top - base < 1.9) return [];
  const parts: Box[] = [
    slab(f, u - half, u + half, base, top, 0.035, PLANK),
    slab(f, u - half - 0.22, u - half, base, top, 0.07, STONE),
    slab(f, u + half, u + half + 0.22, base, top, 0.07, STONE),
    slab(f, u - 0.22, u + 0.22, base, base + 0.12, 0.08, STONE),
  ];
  for (const y of [base + 0.45, top - 0.5])
    parts.push(
      slab(f, u - half + 0.06, u + half - 0.06, y, y + 0.06, 0.05, IRON),
    );
  for (const y of [base + 0.9, base + 1.3])
    for (const s of [-0.3, 0, 0.3])
      parts.push(slab(f, u + s - 0.03, u + s + 0.03, y, y + 0.06, 0.06, IRON));
  parts.push(slab(f, u + 0.32, u + 0.4, base + 1.05, base + 1.17, 0.075, IRON));
  // Stepped columns fill the arch: planks below the curve, stone above.
  const n = 7,
    span = (half + 0.22) * 2;
  for (let i = 0; i < n; i++) {
    const a = u - span / 2 + (i * span) / n,
      z = a + span / n,
      m = ((a + z) / 2 - u) / (span / 2),
      curve = top + rise * (1 - m * m);
    if (Math.abs((a + z) / 2 - u) < half)
      parts.push(slab(f, a, z, top, curve, 0.035, PLANK));
    parts.push(slab(f, a, z, curve, curve + ring, 0.08, STONE));
  }
  return parts;
}
// A shop board hung flat on the wall from two iron hooks.
function signboard(f: Face, u: number, y: number) {
  return [
    slab(f, u - 0.45, u + 0.45, y, y + 0.42, 0.05, PLANK),
    slab(f, u - 0.5, u + 0.5, y + 0.42, y + 0.47, 0.07, IRON),
    ...[-0.35, 0.35].map((s) =>
      slab(f, u + s - 0.02, u + s + 0.02, y + 0.47, y + 0.62, 0.07, IRON),
    ),
  ];
}

// Whether the street in front of a spot on a face is open, for a door.
export function open(f: Face, u: number, b: Box, near: Box[]) {
  const ahead = slab(
    f,
    u - 0.9,
    u + 0.9,
    b.y - b.h / 2 + 0.05,
    b.y - b.h / 2 + 2.8,
    1.4,
    OAK,
    0,
  );
  return !near.some((o) => o !== b && overlaps(box3(ahead), box3(o)));
}
// The door bay of a face: the middle one, or left of middle.
const doorway = (posts: number[]) => Math.floor((posts.length - 1) / 2);
// Where along a face its doorway would stand, were it the front.
export function doorwayU(f: Face) {
  const p = bays(f.length, 2.2),
    m = doorway(p);
  return (p[m] + p[m + 1]) / 2;
}
// The face a house's door goes on, picked by hash among the long ones whose
// doorway opens onto a clear street, and where along it the door stands.
export function doorAt(b: Box, near: Box[]) {
  const long = faces(b).filter(
    (f) => f.length >= 4 && open(f, doorwayU(f), b, near),
  );
  const face = long[Math.floor(hash(b, 1) * long.length)];
  if (!face) return;
  return { face, u: doorwayU(face) };
}
// A house: a stone ground storey with a door, windows and quoins, and
// timber-framed storeys above with posts, braces, rails and jetty joists.
function house(b: Box, near: Box[]) {
  const out: Box[] = [],
    l = levels(b),
    base = l[0],
    first = l[1];
  out.push(...plinth(b, 0.42, 0.06));
  out.push(...quoins(b, base + 0.42, first - gripBelow));
  const sides = faces(b),
    chosen = doorAt(b, near)?.face,
    front = sides.find(
      (f) => f.axis === chosen?.axis && f.sign === chosen.sign,
    );
  for (const [k, f] of sides.entries()) {
    const posts = bays(f.length, 2.2),
      mid = doorway(posts);
    // Ground storey.
    for (let i = 0; i + 1 < posts.length; i++) {
      const u = (posts[i] + posts[i + 1]) / 2,
        bay = posts[i + 1] - posts[i];
      if (f === front && i === mid) {
        out.push(...door(b, f, u, first - gripBelow));
        continue;
      }
      if (f === front && i === mid + 1 && hash(b, 2) < 0.6)
        out.push(
          ...signboard(f, u, Math.min(base + 2.0, first - gripBelow - 0.7)),
        );
      else if (
        bay > 1.4 &&
        hash(b, 10 + k * 13 + i) < 0.45 &&
        first - base > 2.6
      )
        out.push(
          ...window(
            f,
            u,
            base + 1.05,
            Math.min(0.7, bay - 0.8),
            Math.min(0.95, first - base - 1.45 - gripBelow),
            STONE,
            false,
          ),
        );
    }
    // Timber storeys.
    for (let s = 1; s + 1 < l.length; s++) {
      const y0 = l[s] + gripAbove,
        // The top plate sits below the painted cornice of the roof edge.
        y1 = l[s + 1] - (s + 2 === l.length ? 0.34 : gripBelow),
        sill = 0.2,
        plate = 0.18,
        wrap = f.axis === "z" ? 0.06 : 0;
      if (y1 - y0 < 1.6) continue;
      out.push(
        slab(
          f,
          -f.length / 2 - wrap,
          f.length / 2 + wrap,
          y0,
          y0 + sill,
          0.06,
          OAK,
        ),
        slab(
          f,
          -f.length / 2 - wrap,
          f.length / 2 + wrap,
          y1 - plate,
          y1,
          0.06,
          OAK,
        ),
      );
      // Joist ends under the first floor hint at a jetty.
      if (s === 1)
        for (let u = -f.length / 2 + 0.35; u < f.length / 2 - 0.2; u += 0.75)
          out.push(
            slab(
              f,
              u - 0.07,
              u + 0.07,
              l[s] - gripBelow - 0.15,
              l[s] - gripBelow,
              0.1,
              OAK,
            ),
          );
      const p0 = y0 + sill,
        p1 = y1 - plate;
      for (const [i, u] of posts.entries()) {
        // Corner posts reach round to meet the next face.
        const a =
            i === 0 ? u - wrap : i === posts.length - 1 ? u - 0.2 : u - 0.1,
          z = i === 0 ? u + 0.2 : i === posts.length - 1 ? u + wrap : u + 0.1;
        out.push(slab(f, a, z, p0, p1, 0.05, OAK));
      }
      for (let i = 0; i + 1 < posts.length; i++) {
        const a = posts[i] + 0.1,
          z = posts[i + 1] - 0.1,
          u = (a + z) / 2,
          bay = z - a;
        const lit =
          bay > 1.3 && p1 - p0 > 1.6 && hash(b, 100 + s * 31 + k * 7 + i) < 0.5;
        if (lit) {
          const h = Math.min(1.05, p1 - p0 - 0.9),
            w = Math.min(0.9, bay - 0.75),
            y = p0 + (p1 - p0 - h) / 2 + 0.05;
          // Rails above and below the window.
          out.push(
            slab(f, a, z, y - 0.26, y - 0.12, 0.045, OAK),
            slab(f, a, z, y + h + 0.13, y + h + 0.25, 0.045, OAK),
            ...window(f, u, y, w, h, OAK, true),
          );
        } else {
          // Braces lean in towards the middle of the face.
          const rising = u < 0;
          out.push(brace(f, a, z, p0, p1, 0.045, 0.16, rising));
        }
      }
    }
  }
  return out;
}

// A stone keep: quoins all the way up, arrow slits each storey, a door at
// the foot and a corbel table under the top edge.
function keep(b: Box, near: Box[]) {
  const out: Box[] = [],
    l = levels(b),
    top = l[l.length - 1];
  out.push(...plinth(b, 0.7, 0.1));
  out.push(...quoins(b, l[0] + 0.7, top - gripBelow, 0.06, 0.45));
  const sides = faces(b),
    clear = sides.filter((f) => open(f, 0, b, near)),
    front = clear[Math.floor(hash(b, 3) * clear.length)];
  for (const [k, f] of sides.entries()) {
    for (let s = 0; s + 1 < l.length; s++) {
      const y0 = l[s] + gripAbove,
        y1 = l[s + 1] - gripBelow;
      if (s === 0 && f === front) {
        out.push(...door(b, f, 0, y1));
        continue;
      }
      if (y1 - y0 < 1.4) continue;
      const u = ((s + k) % 2 ? 0.6 : -0.6) * Math.min(1, f.length / 8),
        h = Math.min(1.0, y1 - y0 - 0.6),
        y = y0 + (y1 - y0 - h) / 2;
      out.push(
        slab(f, u - 0.06, u + 0.06, y, y + h, 0.02, GLASS),
        slab(f, u - 0.2, u - 0.06, y - 0.1, y + h + 0.1, 0.05, STONE),
        slab(f, u + 0.06, u + 0.2, y - 0.1, y + h + 0.1, 0.05, STONE),
        slab(f, u - 0.2, u + 0.2, y - 0.2, y - 0.1, 0.07, STONE),
        slab(f, u - 0.2, u + 0.2, y + h + 0.1, y + h + 0.22, 0.07, STONE),
      );
    }
    // Corbels under the top ledge.
    for (let u = -f.length / 2 + 0.6; u < f.length / 2 - 0.4; u += 0.7)
      out.push(slab(f, u - 0.13, u + 0.13, top - 0.74, top - 0.34, 0.1, STONE));
  }
  return out;
}

// Narrow masonry: arcade walls, piers and pillars. A plinth, quoins where
// there is room, and a slim string course under each storey ledge.
function masonry(b: Box) {
  const out: Box[] = [],
    l = levels(b);
  out.push(...plinth(b, 0.35, 0.05));
  if (Math.min(b.w, b.d) >= 0.9)
    out.push(...quoins(b, l[0] + 0.35, l[l.length - 1] - gripBelow, 0.04, 0.4));
  for (const h of l.slice(1, -1))
    for (const f of faces(b)) {
      const wrap = f.axis === "z" ? 0.04 : 0;
      out.push(
        slab(
          f,
          -f.length / 2 - wrap,
          f.length / 2 + wrap,
          h - gripBelow - 0.14,
          h - gripBelow,
          0.04,
          STONE,
        ),
      );
    }
  return out;
}

// A lintel across two piers becomes a gateway: a stone segmental arch
// rings the opening on both faces, high above the road.
export const archSpring = 4.2;
function gateway(lintel: Box, piers: Box[]) {
  const out: Box[] = [];
  const along = lintel.w >= lintel.d ? "x" : "z";
  const [p, q] = piers.sort((a, b) => (along === "x" ? a.x - b.x : a.z - b.z));
  const from = along === "x" ? p.x + p.w / 2 : p.z + p.d / 2,
    to = along === "x" ? q.x - q.w / 2 : q.z - q.d / 2,
    span = to - from,
    soffit = lintel.y - lintel.h / 2,
    spring = Math.max(archSpring, soffit - 1.5),
    crown = soffit - 0.3;
  if (span < 2 || crown - spring < 0.4) return out;
  const depth = along === "x" ? lintel.d : lintel.w,
    centre = along === "x" ? lintel.z : lintel.x,
    n = Math.max(8, Math.round(span / 0.28));
  for (const sign of [-1, 1]) {
    const plane = centre + (sign * depth) / 2;
    const f: Face = {
      axis: along === "x" ? "z" : "x",
      sign: sign as 1 | -1,
      plane,
      centre: (from + to) / 2,
      length: span,
    };
    for (let i = 0; i < n; i++) {
      const a = -span / 2 + (i * span) / n,
        z = a + span / n,
        m = (a + z) / span,
        curve = spring + (crown - spring) * Math.sqrt(Math.max(0, 1 - m * m));
      // Voussoirs on the curve, and the spandrel up to the lintel.
      out.push(
        slab(f, a, z, curve, Math.min(soffit, curve + 0.32), 0.06, STONE, 0.14),
      );
      if (curve + 0.32 < soffit)
        out.push(slab(f, a, z, curve + 0.32, soffit, 0.03, STONE, 0.14));
    }
    // A keystone at the crown.
    out.push(slab(f, -0.16, 0.16, crown - 0.08, soffit, 0.09, STONE, 0.14));
  }
  return out;
}

// The town wall: a battered plinth, pilaster buttresses, string courses,
// arrow slits and an overhanging parapet with merlons, all out of reach.
function townWall(b: Box) {
  const out: Box[] = [],
    base = b.y - b.h / 2,
    top = b.y + b.h / 2,
    along = b.d > b.w ? "z" : "x",
    long = along === "z" ? b.d : b.w,
    thick = along === "z" ? b.w : b.d,
    centre = along === "z" ? b.x : b.z,
    // The inner face looks back towards the middle of the world.
    inward = (centre > 0 ? -1 : 1) as 1 | -1;
  const inner: Face = {
    axis: along === "z" ? "x" : "z",
    sign: inward,
    plane: centre + (inward * thick) / 2,
    centre: along === "z" ? b.z : b.x,
    length: long,
  };
  const outer: Face = {
    ...inner,
    sign: -inward as 1 | -1,
    plane: centre - (inward * thick) / 2,
  };
  const run = 32;
  for (let u = -long / 2; u < long / 2 - 0.01; u += run) {
    const e = Math.min(long / 2, u + run);
    out.push(
      slab(inner, u, e, base, base + 1.2, 0.12, STONE),
      slab(inner, u, e, base + 1.2, base + 1.45, 0.06, STONE),
      slab(inner, u, e, base + 12, base + 12.3, 0.1, STONE),
      slab(inner, u, e, base + 24, base + 24.3, 0.1, STONE),
      // The parapet overhangs on corbels, well above any climb.
      slab(inner, u, e, top - 0.55, top, 0.45, STONE),
      slab(outer, u, e, top - 0.55, top, 0.2, STONE),
    );
  }
  for (let u = -long / 2 + 8; u < long / 2 - 4; u += 16)
    out.push(slab(inner, u - 0.8, u + 0.8, base + 1.45, top - 2, 0.12, STONE));
  for (let u = -long / 2 + 16; u < long / 2 - 4; u += 16)
    for (const y of [base + 8, base + 18]) {
      out.push(
        slab(inner, u - 0.07, u + 0.07, y, y + 1.3, 0.02, GLASS),
        slab(inner, u - 0.25, u - 0.07, y - 0.12, y + 1.42, 0.06, STONE),
        slab(inner, u + 0.07, u + 0.25, y - 0.12, y + 1.42, 0.06, STONE),
        slab(inner, u - 0.25, u + 0.25, y + 1.42, y + 1.6, 0.08, STONE),
      );
    }
  for (let u = -long / 2 + 0.65; u < long / 2 - 0.3; u += 1.3)
    out.push(
      slab(inner, u - 0.18, u + 0.18, top - 1.15, top - 0.55, 0.4, STONE),
    );
  // Merlons stand on the wall top, a slit in every other one.
  for (let i = 0, u = -long / 2 + 0.9; u < long / 2 - 0.6; u += 2.6, i++) {
    const m = slab(
      inner,
      u - 0.7,
      u + 0.7,
      top,
      top + 1.35,
      0.45,
      STONE,
      thick + 0.2,
    );
    out.push(m);
    if (i % 2 === 0) {
      const slit = slab(
        inner,
        u - 0.05,
        u + 0.05,
        top + 0.35,
        top + 1.1,
        0.47,
        GLASS,
        0,
      );
      out.push(slit);
    }
  }
  return out;
}

// Pieces are cut back where a neighbouring solid or the ground would
// clash with them, and where they would stand proud in a grip band. Cuts
// run along a piece's longest side; pitched pieces that clash are dropped.
function carve(p: Box, lo: number, hi: number, axis: "x" | "y" | "z") {
  const size = { x: p.w, y: p.h, z: p.d }[axis],
    from = p[axis] - size / 2,
    to = p[axis] + size / 2,
    parts: Box[] = [];
  for (const [a, z] of [
    [from, Math.min(to, lo)],
    [Math.max(from, hi), to],
  ])
    if (z - a >= 0.1) {
      const key = { x: "w", y: "h", z: "d" }[axis] as "w" | "h" | "d";
      parts.push({ ...p, [axis]: (a + z) / 2, [key]: z - a });
    }
  return parts;
}
export function fitted(pieces: Box[], owner: Box, near: Box[], grip = true) {
  const others = near.filter((o) => o !== owner).map(box3);
  const grips = grip ? bands(owner) : [];
  const own = box3(owner);
  const out: Box[] = [];
  const queue = [...pieces];
  next: while (queue.length) {
    const p = queue.pop()!;
    const q = box3(p);
    if (q.y0 < -0.001) continue;
    const long =
      p.h >= p.w && p.h >= p.d ? "y" : p.w >= p.d ? "x" : ("z" as const);
    for (const o of others)
      if (overlaps(q, o, 0.005)) {
        if (p.angle) continue next;
        const [lo, hi] = {
          x: [o.x0 - 0.01, o.x1 + 0.01],
          y: [o.y0 - 0.01, o.y1 + 0.01],
          z: [o.z0 - 0.01, o.z1 + 0.01],
        }[long];
        queue.push(...carve(p, lo, hi, long));
        continue next;
      }
    // Anything standing proud in a grip band is cut out of it.
    const proud = Math.max(
      own.x0 - q.x0,
      q.x1 - own.x1,
      own.z0 - q.z0,
      q.z1 - own.z1,
    );
    if (proud > gripRelief + 1e-6)
      for (const [lo, hi] of grips)
        if (q.y0 < hi - 1e-4 && q.y1 > lo + 1e-4) {
          if (!p.angle && long === "y") queue.push(...carve(p, lo, hi, "y"));
          continue next;
        }
    out.push(p);
  }
  return out.reverse();
}

// Which dressing a solid gets, if any.
export type Style = "house" | "keep" | "masonry" | "wall";
export function style(b: Box): Style | undefined {
  if (b.angle || b.feature || b.built || b.cross) return;
  if (b.h > 20 && Math.max(b.w, b.d) >= 100 && Math.min(b.w, b.d) <= 3)
    return "wall";
  if (facade(b)) return b.h >= 15 && Math.max(b.w, b.d) <= 9 ? "keep" : "house";
  if (storeyed(b)) return "masonry";
}
const dressings = { house, keep, masonry, wall: townWall };

// Every solid in `boxes` dressed, against all of `world` for clashes.
// The ground, the town walls and pieces the player builds are left out of
// the clash test: the first two are everywhere, the last come and go.
export function ornaments(boxes: Box[], world: Box[]) {
  const statics = world
    .filter((o) => !o.built && Math.max(o.w, o.d) < 100)
    .map((o) => ({ o, at: box3(o) }));
  const out: { owner: Box; kind: Style | "gate"; pieces: Box[] }[] = [];
  for (const b of boxes) {
    const s = style(b),
      own = box3(b),
      near = statics.filter((n) => overlaps(own, n.at, 2)).map((n) => n.o);
    if (s)
      out.push({
        owner: b,
        kind: s,
        pieces: fitted(dressings[s](b, near), b, near, s !== "wall"),
      });
    else if (
      b.h < 1 &&
      Math.max(b.w, b.d) >= 5 &&
      !b.angle &&
      !b.feature &&
      !b.built
    ) {
      // A gate lintel: a thin span resting on exactly two piers.
      const soffit = b.y - b.h / 2,
        supports = near.filter(
          (o) =>
            o !== b &&
            Math.abs(o.y + o.h / 2 - soffit) < 0.01 &&
            overlaps(own, box3(o), 0.01),
        ),
        piers = supports.filter(
          (o) =>
            storeyed(o) &&
            o.x - o.w / 2 >= own.x0 - 0.01 &&
            o.x + o.w / 2 <= own.x1 + 0.01 &&
            o.z - o.d / 2 >= own.z0 - 0.01 &&
            o.z + o.d / 2 <= own.z1 + 0.01,
        );
      if (piers.length === 2 && supports.length === 2)
        out.push({
          owner: b,
          kind: "gate",
          pieces: fitted(
            gateway(b, piers),
            b,
            near.filter((o) => !piers.includes(o)),
          ),
        });
    }
  }
  return out;
}

export const architecture = (boxes: Box[], world: Box[]) =>
  ornaments(boxes, world).flatMap((o) => o.pieces);

// District generation paints ribbon windows round every storey; the
// dressing gives each storey its own windows instead, so the ribbons go.
export const ribbon = (b: Box) =>
  b.colour === "#556979" && b.h === 0.86 && Math.min(b.w, b.d) === 0.05;
