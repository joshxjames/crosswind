import {
  beyond,
  castle,
  fieldAt,
  hash,
  landAt,
  river,
  riverDistance,
  trunkAt,
  windmill,
} from "./nature";
import { inRealm, roadDistance, spurDistance, yardDistance } from "./realm";
import { growthAt } from "./meadow";
import { rockIn } from "./rocks";
import { lattice, sheer, terrainAt } from "./terrain";
import { wind } from "./wind";
import type { Tribe, WildLand } from "./animals";

// The country as the wild animals know it (src/animals.ts): where there is
// room to stand, where the cover is, and what ground suits each.

const roads = (x: number, z: number) =>
  Math.min(roadDistance(x, z), spurDistance(x, z));
const lie = (x: number, z: number) => {
  const { h, gx, gz } = lattice(x, z),
    slope = Math.hypot(gx, gz);
  return landAt(x, z, h, slope);
};
// Whether they go there at all: out of the towns and the yards, off cliffs
// and out of the river.
const land = (x: number, z: number) =>
  beyond(x, z) > 7 &&
  inRealm(x, z, 12) &&
  !sheer(x, z) &&
  riverDistance(x, z) > river.half + 1.5 &&
  yardDistance(x, z) > 17 &&
  Math.hypot(x - castle.x, z - castle.z) > castle.radius + 12 &&
  Math.hypot(x - windmill.x, z - windmill.z) > 11;
const suits: Record<Tribe, (x: number, z: number, night: number) => boolean> = {
  // The edge of a wood, or open hill well away from the road.
  deer(x, z) {
    if (roads(x, z) < 24 || beyond(x, z) < 26) return false;
    const l = lie(x, z);
    if (l.slope > 0.42 || l.forest > 0.55) return false;
    if (l.forest > 0.03) return true;
    return [0, 1, 2, 3].some((k) => {
      const a = (k / 4) * Math.PI * 2;
      return lie(x + Math.cos(a) * 24, z + Math.sin(a) * 24).forest > 0.2;
    });
  },
  boar(x, z) {
    if (roads(x, z) < 20) return false;
    const l = lie(x, z);
    return l.slope < 0.5 && l.forest > 0.45;
  },
  // Along the hedges, or the skirts of a wood.
  fox(x, z) {
    if (roads(x, z) < 9 || beyond(x, z) < 14) return false;
    const l = lie(x, z);
    if (l.slope > 0.5) return false;
    return l.farm > 0.5
      ? Math.abs(fieldAt(x, z).edge - 2.2) < 1.4
      : l.forest > 0.05 && l.forest < 0.6;
  },
  // Short turf, near enough level and dry.
  rabbit(x, z) {
    if (roads(x, z) < 7 || beyond(x, z) < 10) return false;
    const l = lie(x, z);
    if (l.slope > 0.34 || l.forest > 0.4 || l.wet > 0.1) return false;
    const short = (dx: number, dz: number) => {
      const g = growthAt(x + dx, z + dz);
      return !g || g.tall < 0.26;
    };
    return short(0, 0) && short(3, 1) && short(-2, 3) && short(-1, -3);
  },
};
const spread: Record<Tribe, number> = { deer: 11, boar: 6, fox: 3, rabbit: 5 };
export function wildLand(): WildLand {
  return {
    ground: terrainAt,
    open(x, z, r) {
      if (!land(x, z)) return false;
      const { h, gx, gz } = lattice(x, z);
      return (
        Math.hypot(gx, gz) < 0.8 &&
        !trunkAt(x, z, r) &&
        !rockIn(x, z, r, h + 0.12)
      );
    },
    forest: (x, z) => (land(x, z) ? lie(x, z).forest : 0),
    growth: (x, z) => {
      const g = growthAt(x, z);
      return g ? g.tall * Math.min(1, g.cover * 1.2) : 0;
    },
    site(kind, near, from, to, roll) {
      for (let i = 0; i < 14; i++) {
        const a = roll() * Math.PI * 2,
          r = from + roll() * (to - from),
          x = near.x + Math.sin(a) * r,
          z = near.z + Math.cos(a) * r;
        if (!land(x, z) || !suits[kind](x, z, 0)) continue;
        if (!this.open(x, z, 0.8)) continue;
        return { x, z, radius: spread[kind] * (0.8 + hash(i, r | 0, 9) * 0.4) };
      }
      return undefined;
    },
    wind: () => wind,
  };
}
