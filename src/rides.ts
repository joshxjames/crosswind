import type { Player, Point } from "./controller";
import { box, decor, solids, type Box } from "./world";
import { town } from "./district";

// Authored traversal fixtures: ladders, zip lines, grapple anchors and moving
// platforms. All are data. The course stands on the open strip east of the yard.
// The ferry perches are oak decks on oak posts.
const pillar = "#4a3423",
  deck = "#7a5a3a",
  gold = "#ffcf70";
// The trim is dressed for the town: oak ladders, hemp zip lines on timber
// posts and iron grapple arms. Colours only; the shapes are gameplay.
const ladderWood = "#8a6440",
  hemp = "#a88a5c",
  post = "#6b4a2f",
  iron = "#3d3b38";
// A ladder is a vertical line the climber follows, facing (nx, nz).
// The first is the gadget course's; the rest go up to the town's flat
// roofs (src/town.ts).
export const ladders = [
  { x: 24.66, z: 2, base: 0, top: 8, nx: 1, nz: 0 },
  ...town.ladders,
];
// A zip line runs downhill from `from` to `to`. Riders hang beneath it.
export const zips = [
  { from: { x: 27, y: 10.3, z: 3.4 }, to: { x: 27, y: 2.7, z: 27 } },
];
// A grapple anchor pulls the player to `via`, a point in clear air beside
// the surface, then across to the standing point `land`.
export const anchors = [
  {
    x: 28.1,
    y: 7.4,
    z: 14,
    via: { x: 27.1, y: 5.7, z: 14 },
    land: { x: 28.9, y: 5.2, z: 14 },
  },
];
// A rope hangs from an anchor. The swinger's feet are the bob of a pendulum.
export const ropes = [{ x: -26, y: 9.5, z: 6.5, length: 4 }];
// Height of the hands above the feet when hanging at full stretch.
export const hangHeight = 1.93;
export type Mover = {
  box: Box;
  a: Point;
  b: Point;
  // Seconds to travel one way, and to wait at each end.
  travel: number;
  dwell: number;
  clock: number;
};
const mover = (b: Box, to: Partial<Point>, travel: number, dwell: number) => ({
  box: b,
  a: { x: b.x, y: b.y, z: b.z },
  b: { x: b.x, y: b.y, z: b.z, ...to },
  travel,
  dwell,
  clock: 0,
});
export const movers: Mover[] = [
  // Lift beside the tower: floor level up to the 8 m roof.
  mover(box(27, 0.12, -1.6, 3, 0.24, 3, gold), { y: 7.88 }, 4, 2.5),
  // Ferry between the grapple perch and the far platform.
  mover(box(29.5, 5.05, 16.8, 2.4, 0.3, 2.4, gold), { z: 24.7 }, 4, 2),
];
const fixtures = [
  box(27, 4, 2, 4, 8, 4, "#8ca0af"),
  box(29.5, 5, 14, 3, 0.4, 3, deck),
  box(29.5, 2.4, 14, 0.6, 4.8, 0.6, pillar),
  box(29.5, 5, 27.5, 3, 0.4, 3, deck),
  box(29.5, 2.4, 27.5, 0.6, 4.8, 0.6, pillar),
];
const trim: Box[] = [];
for (const l of ladders) {
  const along = { x: -l.nz, z: l.nx };
  const wallX = l.x + l.nx * 0.3,
    wallZ = l.z + l.nz * 0.3;
  for (const side of [-1, 1])
    trim.push(
      box(
        wallX + along.x * side * 0.28,
        (l.base + l.top) / 2,
        wallZ + along.z * side * 0.28,
        0.07,
        l.top - l.base,
        0.07,
        ladderWood,
      ),
    );
  for (let y = l.base + 0.35; y < l.top; y += 0.4)
    trim.push(
      box(
        wallX,
        y,
        wallZ,
        l.nx ? 0.05 : 0.56,
        0.05,
        l.nx ? 0.56 : 0.05,
        ladderWood,
      ),
    );
}
for (const { from, to } of zips) {
  const run = to.z - from.z,
    drop = from.y - to.y;
  trim.push(
    box(
      (from.x + to.x) / 2,
      (from.y + to.y) / 2,
      (from.z + to.z) / 2,
      0.05,
      0.05,
      Math.hypot(run, drop),
      hemp,
      Math.atan2(drop, run),
    ),
  );
  for (const end of [from, to]) {
    const foot = end === from ? 8 : 0;
    trim.push(
      box(
        end.x,
        (foot + end.y) / 2 + 0.1,
        end.z,
        0.16,
        end.y - foot + 0.2,
        0.16,
        post,
      ),
    );
  }
}
for (const a of anchors) {
  trim.push(
    box(a.x, a.y, a.z, 0.34, 0.34, 0.08, gold),
    box(a.x + 0.7, a.y + 0.1, a.z, 1.5, 0.08, 0.08, iron),
    box(
      a.x + 1.4,
      (a.y + a.land.y) / 2 + 0.1,
      a.z,
      0.1,
      a.y - a.land.y,
      0.1,
      iron,
    ),
  );
}
export function installRides() {
  for (const b of [...fixtures, ...movers.map((m) => m.box)])
    if (!solids.includes(b)) solids.push(b);
  for (const b of trim) if (!decor.includes(b)) decor.push(b);
}
// The whole space each platform moves through, for keeping it clear.
export function sweeps() {
  return movers.map((m) => ({
    x: (m.a.x + m.b.x) / 2,
    y: (m.a.y + m.b.y) / 2,
    z: (m.a.z + m.b.z) / 2,
    w: m.box.w + Math.abs(m.b.x - m.a.x),
    h: m.box.h + Math.abs(m.b.y - m.a.y),
    d: m.box.d + Math.abs(m.b.z - m.a.z),
    colour: "",
    angle: 0,
  }));
}
// Whether the player is standing on a moving platform.
export const onMover = (p: Player) =>
  movers.some(
    ({ box: b }) =>
      p.grounded &&
      Math.abs(p.x - b.x) <= b.w / 2 + 0.1 &&
      Math.abs(p.z - b.z) <= b.d / 2 + 0.1 &&
      Math.abs(p.y - (b.y + b.h / 2)) < 0.06,
  );
export function resetMovers() {
  for (const m of movers) {
    m.clock = 0;
    Object.assign(m.box, m.a);
  }
}
const smooth = (t: number) => t * t * (3 - 2 * t);
function position(m: Mover, clock: number) {
  const cycle = 2 * (m.travel + m.dwell),
    t = (clock / 60) % cycle;
  const k =
    t < m.dwell
      ? 0
      : t < m.dwell + m.travel
        ? smooth((t - m.dwell) / m.travel)
        : t < 2 * m.dwell + m.travel
          ? 1
          : 1 - smooth((t - 2 * m.dwell - m.travel) / m.travel);
  return {
    x: m.a.x + (m.b.x - m.a.x) * k,
    y: m.a.y + (m.b.y - m.a.y) * k,
    z: m.a.z + (m.b.z - m.a.z) * k,
  };
}
// Advance every platform one simulation tick, carrying a rider with it.
// A platform waits rather than move into a player who is not riding it.
export function stepMovers(p?: Player) {
  for (const m of movers) {
    const b = m.box,
      next = position(m, m.clock + 1);
    const over =
      p &&
      Math.abs(p.x - b.x) <= b.w / 2 + 0.1 &&
      Math.abs(p.z - b.z) <= b.d / 2 + 0.1;
    const riding = over && p.grounded && Math.abs(p.y - (b.y + b.h / 2)) < 0.06;
    if (p && !riding) {
      const reach = 0.34;
      const hit =
        Math.abs(p.x - next.x) < b.w / 2 + reach &&
        Math.abs(p.z - next.z) < b.d / 2 + reach &&
        p.y < next.y + b.h / 2 - 0.01 &&
        p.y + p.height > next.y - b.h / 2;
      if (hit) continue;
    }
    if (riding) {
      p.x += next.x - b.x;
      p.z += next.z - b.z;
      p.y = next.y + b.h / 2;
    }
    m.clock++;
    Object.assign(b, next);
  }
}
export type Ride = {
  kind: "ladder" | "zip" | "grapple" | "rope";
  index: number;
  // Distance along a zip line in metres, and the rider's speed on it.
  along: number;
  speed: number;
  path: Point[];
  // Rope swing: pendulum angle from vertical, its rate, the direction of
  // swing and the distance from the anchor to the feet.
  angle: number;
  omega: number;
  heading: number;
  reach: number;
};
const hang = 1.93;
const names = {
  ladder: "Ladder",
  zip: "Zipline",
  grapple: "Grapple",
  rope: "Rope",
};
const prompts = {
  ladder: "E  Climb ladder",
  zip: "E  Ride zip line",
  grapple: "E  Grapple",
  rope: "E  Grab rope",
};
const lineLength = (z: (typeof zips)[number]) =>
  Math.hypot(z.to.x - z.from.x, z.to.y - z.from.y, z.to.z - z.from.z);
function onLine(z: (typeof zips)[number], along: number): Point {
  const k = along / lineLength(z);
  return {
    x: z.from.x + (z.to.x - z.from.x) * k,
    y: z.from.y + (z.to.y - z.from.y) * k - hang,
    z: z.from.z + (z.to.z - z.from.z) * k,
  };
}
// The fixture the player could use right now, nearest kind first.
export function candidate(p: Player, yaw: number) {
  for (const [index, l] of ladders.entries()) {
    const d = Math.hypot(p.x - l.x, p.z - l.z);
    const facing = l.nx * Math.sin(yaw) + l.nz * Math.cos(yaw);
    const foot =
      d < 0.95 && p.y < l.top - 1 && p.y >= l.base - 0.1 && facing > 0.3;
    const head =
      Math.abs(p.y - l.top) < 0.3 &&
      Math.hypot(p.x - (l.x + l.nx * 0.9), p.z - (l.z + l.nz * 0.9)) < 1.1;
    if (foot || head)
      return { kind: "ladder" as const, index, prompt: prompts.ladder };
  }
  for (const [index, z] of zips.entries()) {
    const start = onLine(z, 0);
    if (
      Math.hypot(p.x - start.x, p.z - start.z) < 1.5 &&
      Math.abs(p.y - start.y) < 1.2
    )
      return { kind: "zip" as const, index, prompt: prompts.zip };
  }
  for (const [index, r] of ropes.entries()) {
    const reach = Math.hypot(p.x - r.x, r.y - p.y, p.z - r.z);
    if (
      Math.hypot(p.x - r.x, p.z - r.z) < 1.4 &&
      r.y - p.y > 2.9 &&
      reach < r.length + hangHeight + 0.4
    )
      return { kind: "rope" as const, index, prompt: prompts.rope };
  }
  for (const [index, a] of anchors.entries()) {
    const dx = a.x - p.x,
      dz = a.z - p.z,
      d = Math.hypot(dx, dz);
    if (
      d > 4 &&
      d < 18 &&
      p.y < a.land.y - 1 &&
      (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d > 0.82
    )
      return { kind: "grapple" as const, index, prompt: prompts.grapple };
  }
}
type Controls = {
  use: boolean;
  forward: number;
  jump: boolean;
  yaw: number;
  // A climbable wall is within reach, so the grab key means climb.
  wall: boolean;
  // Collision-checked movement from the traversal system. 1 arrived, 0 still
  // travelling, -1 blocked.
  advance: (to: Point, limit?: number) => number;
  release: (vx?: number, vy?: number, vz?: number) => boolean;
};
// Start or continue a ride. Returns true while the ride owns the player.
export function rideTick(p: Player, c: Controls) {
  const t = p.tr;
  const end = (vx = 0, vy = 0, vz = 0) => {
    t.ride = null;
    t.action = "";
    return c.release(vx, vy, vz);
  };
  const began = !t.ride;
  if (!t.ride) {
    if (!c.use || t.grip || t.action || t.dive || t.lock) return false;
    const found = candidate(p, c.yaw);
    if (!found || (found.kind === "grapple" && c.wall)) return false;
    const ride: Ride = {
      ...found,
      along: 0,
      speed: 0,
      path: [],
      angle: 0,
      omega: 0,
      heading: c.yaw,
      reach: 0,
    };
    if (found.kind === "ladder") {
      const l = ladders[found.index];
      // From the roof, step out over the edge before climbing down.
      const y = Math.abs(p.y - l.top) < 0.3 ? l.top + 0.02 : p.y;
      ride.path = [
        { x: l.x, y, z: l.z },
        ...(y > l.top ? [{ x: l.x, y: l.top - 0.4, z: l.z }] : []),
      ];
      p.facing = Math.atan2(l.nx, l.nz);
    } else if (found.kind === "rope") {
      // Swing in the direction faced, keeping the speed carried in.
      const rope = ropes[found.index],
        dx = Math.sin(c.yaw),
        dz = Math.cos(c.yaw);
      const along = (p.x - rope.x) * dx + (p.z - rope.z) * dz;
      ride.reach = Math.min(
        rope.length + hangHeight,
        Math.hypot(along, rope.y - p.y),
      );
      ride.angle = Math.atan2(along, rope.y - p.y);
      ride.omega = (p.vx * dx + p.vz * dz) / ride.reach;
      p.facing = c.yaw;
    } else if (found.kind === "zip") {
      ride.speed = 5;
      const z = zips[found.index];
      p.facing = Math.atan2(z.to.x - z.from.x, z.to.z - z.from.z);
    } else {
      const a = anchors[found.index];
      ride.path = [{ ...a.via }, { ...a.land, y: a.land.y + 0.02 }];
      p.facing = Math.atan2(a.x - p.x, a.z - p.z);
    }
    t.ride = ride;
    t.action = names[found.kind];
    t.frames = 0;
    p.grounded = false;
    p.vx = p.vy = p.vz = 0;
  }
  const r = t.ride;
  p.state = names[r.kind];
  if (r.kind === "rope") {
    const rope = ropes[r.index],
      dx = Math.sin(r.heading),
      dz = Math.cos(r.heading);
    r.omega += (-20 * Math.sin(r.angle) + c.forward * 5) / r.reach / 60;
    r.angle += r.omega / 60;
    const v = r.reach * r.omega;
    if (c.jump || (c.use && !began))
      return end(
        dx * v * Math.cos(r.angle),
        v * Math.sin(r.angle) + (c.jump ? 2 : 0),
        dz * v * Math.cos(r.angle),
      );
    // Pumping past the top of the arc holds the rope there instead of
    // throwing the player off.
    if (Math.abs(r.angle) > 1.35) {
      r.angle = Math.sign(r.angle) * 1.35;
      r.omega = 0;
    }
    const swing = r.reach * Math.sin(r.angle);
    if (
      c.advance({
        x: rope.x + dx * swing,
        y: rope.y - r.reach * Math.cos(r.angle),
        z: rope.z + dz * swing,
      }) < 0
    )
      return end();
    return true;
  }
  if (r.kind === "zip") {
    const z = zips[r.index],
      length = lineLength(z);
    const at = onLine(z, r.along);
    // Reach the cable first, then accelerate down it.
    if (Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z) > 0.05) {
      if (c.advance(at, 0.3) < 0) return end();
      return true;
    }
    r.speed = Math.min(15, r.speed + 6 / 60);
    r.along += r.speed / 60;
    const k = r.speed / length;
    const v = {
      x: (z.to.x - z.from.x) * k,
      y: (z.to.y - z.from.y) * k,
      z: (z.to.z - z.from.z) * k,
    };
    if (c.jump || c.use) return end(v.x, v.y + (c.jump ? 3 : 0), v.z);
    if (r.along >= length - 1.2 || c.advance(onLine(z, r.along)) < 0)
      return end(v.x * 0.5, 0, v.z * 0.5);
    return true;
  }
  if (r.path.length) {
    const status = c.advance(r.path[0], r.kind === "grapple" ? 0.27 : 0.09);
    if (status < 0) return end();
    if (status === 1) r.path.shift();
    if (r.kind === "ladder" && !r.path.length && r.along) {
      // Finished the step onto the roof.
      t.ride = null;
      t.action = "";
      t.lock = 6;
    }
    if (r.kind === "grapple") {
      if (c.jump) return end(0, 2, 0);
      if (!r.path.length) {
        t.ride = null;
        t.action = "";
        t.lock = 6;
      }
    }
    return true;
  }
  // On the ladder itself.
  const l = ladders[r.index];
  if (c.jump) return end(-l.nx * 4, 5, -l.nz * 4);
  if (c.use) return end();
  if (c.forward > 0 && p.y >= l.top - 1.58) {
    r.along = 1;
    r.path = [
      { x: l.x, y: l.top + 0.02, z: l.z },
      { x: l.x + l.nx * 0.9, y: l.top + 0.02, z: l.z + l.nz * 0.9 },
    ];
    return true;
  }
  if (c.forward < 0 && p.y <= l.base + 0.03) {
    t.ride = null;
    t.action = "";
    p.grounded = true;
    return true;
  }
  if (c.forward) {
    const y = Math.max(l.base, p.y + (c.forward * 3.2) / 60);
    if (c.advance({ x: l.x, y, z: l.z }) < 0) return end();
  }
  return true;
}
