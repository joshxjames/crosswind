import {
  beyond,
  landAt,
  parkLawns,
  river,
  riverDistance,
  slight,
  stands,
  stretchOf,
  treesKnown,
  treesOf,
  treeSpan,
  type Tree,
} from "./nature";
import { inRealm, roadDistance, spurDistance } from "./realm";
import { growthAt } from "./meadow";
import { lattice, sheer, terrainAt } from "./terrain";
import { treeSway } from "./wind";
import type { Country, Perch, Threat } from "./birds";
import type { Combat } from "./combat";

// The land as birds see it (src/birds.ts): where they can walk, which trees
// they can sit in, and how high they have to keep.

// Longer grass than this hides a bird.
const short = 0.3;
export type TreePerch = { x: number; y: number; z: number; sway: number };
// Where a tree's perches are in the world.
export function seatsIn(t: Tree, perches: TreePerch[]): Perch[] {
  const c = Math.cos(t.turn) * t.scale,
    s = Math.sin(t.turn) * t.scale,
    tall = t.scale * stretchOf(t);
  return perches.map((p) => ({
    x: t.x + p.x * c + p.z * s,
    y: t.y - 0.1 + p.y * tall,
    z: t.z - p.x * s + p.z * c,
    sway: p.sway,
  }));
}
// `perches` tells where a bird can sit in a tree, in its model's own metres.
export function birdCountry(perches: (t: Tree) => TreePerch[]): Country {
  const clears = new Map<number, number>();
  // Lawns in the towns' parks stand a little over the paving.
  const lawn = (x: number, z: number) =>
    parkLawns.find(
      (p) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < p.half - 1.2,
    );
  const ground = (x: number, z: number) => {
    if (beyond(x, z) <= 0) return lawn(x, z) ? 0.05 : -Infinity;
    if (!inRealm(x, z, 4) || sheer(x, z)) return -Infinity;
    if (riverDistance(x, z) < river.half + 4) return -Infinity;
    return terrainAt(x, z);
  };
  // Good feeding: open, fairly level, short, and off the road.
  const feeding = (x: number, z: number) => {
    if (beyond(x, z) < 6 || ground(x, z) === -Infinity) return false;
    if (Math.min(roadDistance(x, z), spurDistance(x, z)) < 6) return false;
    const { h, gx, gz } = lattice(x, z),
      slope = Math.hypot(gx, gz);
    if (slope > 0.3 || landAt(x, z, h, slope).forest > 0.25) return false;
    const g = growthAt(x, z);
    return !g || g.tall < short;
  };
  const seats = (t: Tree) => seatsIn(t, perches(t));
  return {
    ground,
    clear(x, z) {
      const i = Math.floor(x / 14),
        j = Math.floor(z / 14),
        k = (i + 1024) * 4096 + j + 2048;
      let y = clears.get(k);
      if (y === undefined) {
        const cx = (i + 0.5) * 14,
          cz = (j + 0.5) * 14;
        if (beyond(cx, cz) <= 6) y = 21;
        else {
          const { h, gx, gz } = lattice(cx, cz),
            slope = Math.hypot(gx, gz);
          y = h + slope * 10 + (landAt(cx, cz, h, slope).forest > 0.1 ? 21 : 4);
        }
        clears.set(k, y);
      }
      return y;
    },
    site(kind, near, reach, roll) {
      const at = () => {
        const a = roll() * Math.PI * 2,
          r = 22 + roll() * (reach - 22);
        return { x: near.x + Math.sin(a) * r, z: near.z + Math.cos(a) * r };
      };
      if (kind === "ground") {
        // In town, a park now and then.
        if (roll() < 0.5) {
          const parks = parkLawns.filter(
            (p) => Math.hypot(p.x - near.x, p.z - near.z) < reach,
          );
          if (parks.length) {
            const p = parks[Math.floor(roll() * parks.length)],
              side = (p.half - 6) * 2;
            return {
              kind,
              x: p.x + (roll() - 0.5) * side,
              z: p.z + (roll() - 0.5) * side,
              radius: 4,
            };
          }
        }
        for (let i = 0; i < 40; i++) {
          const { x, z } = at();
          if (!feeding(x, z)) continue;
          // Short all round, not a gap in the long grass.
          if (!feeding(x + 3, z) || !feeding(x - 2, z + 3) || !feeding(x, z - 3))
            continue;
          return { kind, x, z, radius: 4 + roll() * 3 };
        }
        return undefined;
      }
      const trees: Tree[] = [];
      for (
        let a = Math.floor((near.x - reach) / treeSpan);
        a <= (near.x + reach) / treeSpan;
        a++
      )
        for (
          let b = Math.floor((near.z - reach) / treeSpan);
          b <= (near.z + reach) / treeSpan;
          b++
        ) {
          if (!treesKnown(a, b)) continue;
          for (const t of treesOf(a, b))
            if (
              stands(t) &&
              !slight(t.kind) &&
              inRealm(t.x, t.z, 10) &&
              Math.hypot(t.x - near.x, t.z - near.z) < reach
            )
              trees.push(t);
        }
      if (!trees.length) return undefined;
      // Trees that stand by themselves are easiest seen, so sat in more.
      let best = trees[0],
        most = -1;
      for (let i = 0; i < 6; i++) {
        const t = trees[Math.floor(roll() * trees.length)],
          crowd = trees.filter(
            (o) => Math.hypot(o.x - t.x, o.z - t.z) < 16,
          ).length,
          score = 1 / crowd + roll() * 0.3;
        if (score > most) {
          most = score;
          best = t;
        }
      }
      const by = trees
        .filter((t) => Math.hypot(t.x - best.x, t.z - best.z) < 14)
        .slice(0, 3);
      if (!by.includes(best)) by[0] = best;
      return { kind, x: best.x, z: best.z, perches: by.flatMap(seats) };
    },
    lean: treeSway,
  };
}
// What birds mind about: the player, more the faster they go and less
// crouched, everyone else, whom they are used to, and anything going off.
type At = { x: number; y: number; z: number };
export function disturbing(
  p: At & { vx: number; vz: number; height: number },
  others: { at: At; loud: number }[],
): Threat[] {
  const pace = Math.hypot(p.vx, p.vz),
    low = p.height < 1.4;
  return [
    {
      x: p.x,
      y: p.y,
      z: p.z,
      loud: Math.min(2, (low ? 0.4 : 0.6) + pace * (low ? 0.08 : 0.14)),
    },
    ...others.map(({ at, loud }) => ({ x: at.x, y: at.y, z: at.z, loud })),
  ];
}
// Everyone and everything about that the wild things mind. An arrow going
// over is for the birds: the animals hear one land (src/hunt.ts).
export function stirring(
  p: Parameters<typeof disturbing>[0],
  combat: Combat,
  arrows = true,
) {
  return disturbing(p, [
    ...(combat.patrol?.agents ?? []).map((a) => ({ at: a.pos, loud: 0.4 })),
    ...(combat.horses?.list ?? []).map((h) => ({
      at: h.pos,
      loud: Math.min(1.7, 0.2 + Math.abs(h.speed) * 0.15),
    })),
    ...(arrows ? combat.arrows : []).map((a) => ({ at: a.origin, loud: 0.5 })),
    ...combat.blasts.map((b) => ({ at: b, loud: 6 })),
  ]);
}
