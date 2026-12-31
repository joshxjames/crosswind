// The lie of the open world: where the towns stand, the road between them
// and how far the player may wander. Plain numbers, imported by everything
// from the terrain (src/nature.ts) to the travellers (src/travellers.ts), so
// it imports nothing itself.
//
// Each town stands on level ground at height 0, a square about its centre;
// the countryside rolls between them. Centres are multiples of 32 m, so the
// towns' chunks (src/district.ts) line up with the world's.

export type Settlement = {
  id: "crosswind" | "leeward";
  name: string;
  // Its centre and half its width, in metres.
  x: number;
  z: number;
  half: number;
};
export const crosswind: Settlement = {
  id: "crosswind",
  name: "Crosswind",
  x: 0,
  z: 0,
  half: 128,
};
// The neighbouring city: a smaller, colder town of grey stone and slate,
// north over the moor (src/leeward.ts).
export const leeward: Settlement = {
  id: "leeward",
  name: "Leeward",
  x: 128,
  z: 864,
  half: 96,
};
export const settlements = [crosswind, leeward];
// The town being played in: whose boxes are the game's `solids`, whose
// people are about, and which the walkers' grid and the crowd are laid out
// over. Set by src/place.ts as the player goes from one to the other.
export const play = { town: crosswind };
// Works something out for a town as if it were the one played in.
export function within<T>(town: Settlement, work: () => T): T {
  const was = play.town;
  play.town = town;
  try {
    return work();
  } finally {
    play.town = was;
  }
}
// Metres out from a town's edge, measured square to it. Zero or less is in it.
export const outOf = (s: Settlement, x: number, z: number) =>
  Math.max(Math.abs(x - s.x), Math.abs(z - s.z)) - s.half;
// The nearer town.
export const nearest = (x: number, z: number) =>
  outOf(crosswind, x, z) <= outOf(leeward, x, z) ? crosswind : leeward;

// How far the player can go: the hills run on, but the story does not.
export const edge = { x0: -416, x1: 480, z0: -416, z1: 1120 };
export const inRealm = (x: number, z: number, pad = 0) =>
  x > edge.x0 + pad &&
  x < edge.x1 - pad &&
  z > edge.z0 + pad &&
  z < edge.z1 - pad;

// ---- The road ----
// Out of Crosswind's North Gate, over the rise and down to Leeward's south
// gate. It never doubles back in z, so its line is a table of x by z.
const bends: [number, number][] = [
  [-27, 112],
  [-27, 152],
  [-8, 236],
  [52, 330],
  [92, 440],
  [70, 556],
  [98, 664],
  [128, 736],
  [128, 784],
];
export const road = {
  from: 126,
  to: 768,
  // Half the width of the carriageway.
  half: 2.8,
  // How high the rise in the middle stands: from its top both towns show.
  rise: 11,
};
const step = 2,
  table: number[] = [];
{
  // Catmull-Rom through the bends.
  const at = (i: number) => bends[Math.max(0, Math.min(bends.length - 1, i))];
  let i = 0;
  for (let z = bends[0][1]; z <= bends[bends.length - 1][1]; z += step) {
    while (i < bends.length - 2 && bends[i + 1][1] < z) i++;
    const [x0, z0] = at(i - 1),
      [x1, z1] = at(i),
      [x2, z2] = at(i + 1),
      [x3, z3] = at(i + 2),
      span = z2 - z1,
      t = (z - z1) / span,
      m1 = (((x2 - x0) / (z2 - z0 || 1)) * span) as number,
      m2 = ((x3 - x1) / (z3 - z1 || 1)) * span,
      t2 = t * t,
      t3 = t2 * t;
    table.push(
      (2 * t3 - 3 * t2 + 1) * x1 +
        (t3 - 2 * t2 + t) * m1 +
        (-2 * t3 + 3 * t2) * x2 +
        (t3 - t2) * m2,
    );
  }
}
export function roadX(z: number) {
  const u = (z - bends[0][1]) / step,
    i = Math.max(0, Math.min(table.length - 2, Math.floor(u))),
    t = Math.max(0, Math.min(1, u - i));
  return table[i] + (table[i + 1] - table[i]) * t;
}
export const roadSlope = (z: number) => (roadX(z + 2) - roadX(z - 2)) / 4;
// The height the road is graded to: level at both gates, over a rise between.
export function roadHeight(z: number) {
  const t = Math.max(0, Math.min(1, (z - road.from) / (road.to - road.from)));
  return road.rise * Math.sin(Math.PI * t) ** 2;
}
// Metres from the middle of the road.
export function roadDistance(x: number, z: number) {
  const c = Math.max(road.from, Math.min(road.to, z)),
    s = roadSlope(c),
    dx = Math.abs(x - roadX(c));
  return Math.hypot(dx / Math.sqrt(1 + s * s), z - c);
}
// The short tracks out of Crosswind's side gates, to their horse lines.
export const spurs = [
  { x0: -186, x1: -128, z: 0 },
  { x0: 128, x1: 186, z: 1 },
];
export const spurDistance = (x: number, z: number) =>
  Math.min(
    ...spurs.map((s) =>
      Math.hypot(Math.max(s.x0 - x, x - s.x1, 0), Math.abs(z - s.z)),
    ),
  );
// Where horses and carts are kept by the gates (src/travellers.ts): level
// ground that nothing grows on.
export const yards = [
  { x: -14, z: 148 },
  { x: -153, z: 11 },
  { x: 153, z: -10 },
  { x: 139, z: 740 },
];
export const yardDistance = (x: number, z: number) =>
  Math.min(...yards.map((y) => Math.hypot(x - y.x, z - y.z)));
export type Way = { x: number; y: number; z: number };
// Points along the road from one z to the other, `apart` metres of z, each
// `side` metres to the right of someone walking that way.
export function along(from: number, to: number, side = 0, apart = 8): Way[] {
  const out: Way[] = [],
    way = Math.sign(to - from),
    n = Math.max(1, Math.round(Math.abs(to - from) / apart));
  for (let i = 0; i <= n; i++) {
    const z = from + ((to - from) * i) / n,
      s = roadSlope(z),
      l = Math.sqrt(1 + s * s);
    // Right of north is east.
    out.push({
      x: roadX(z) + (side * way) / l,
      y: 0,
      z: z - (side * way * s) / l,
    });
  }
  return out;
}
