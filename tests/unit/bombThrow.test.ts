import { expect, it } from "vitest";
import {
  bombRadius,
  bombTuning,
  predictArc,
  releaseOffset,
  releasePoint,
  releaseTick,
  solveLaunch,
  stepBomb,
  type BombBody,
  type Caster,
} from "../../src/bombThrow";
import { Combat, fuseTicks, intersect } from "../../src/combat";
import { spawn, type Player } from "../../src/controller";
import { ids } from "../../src/inventory";
import { box, solids, type Box } from "../../src/world";
import { PlayerDriver } from "../../src/characterMotion";
import { clips } from "../../src/clips";

const r = bombRadius;
// A caster over a few boxes, as the combat's cast is over the world's.
function world(...boxes: Box[]): Caster {
  return (o, d, range) => {
    let far = range,
      body: Box | undefined;
    for (const b of boxes) {
      const k = intersect(o, d, b);
      if (k < far) {
        far = k;
        body = b;
      }
    }
    return {
      point: { x: o.x + d.x * far, y: o.y + d.y * far, z: o.z + d.z * far },
      body,
    };
  };
}
const stone = "#8ca0af",
  soft = "#38bba7";
const flat = (colour = stone) => box(0, -0.5, 0, 400, 1, 400, colour);
const ball = (y: number, v = { x: 0, y: 0, z: 0 }): BombBody => ({
  origin: { x: 0, y, z: 0 },
  velocity: { ...v },
});

it.each([2, 5, 9, 14, 19])(
  "lobs a bomb to land within half a metre of a mark %s m off",
  (far) => {
    const from = { x: 0.3, y: 1.9, z: 0.4 },
      mark = { x: 0.3, y: r, z: 0.4 + far };
    const { velocity, reach } = solveLaunch(from, mark, 0);
    expect(reach).toBe(true);
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
    expect(speed).toBeLessThanOrEqual(bombTuning.speed + 1e-6);
    // A lob: well up from level.
    expect(velocity.y / speed).toBeGreaterThan(Math.sin((24 * Math.PI) / 180));
    const { landing } = predictArc(from, velocity, world(flat()));
    expect(landing).toBeDefined();
    expect(
      Math.hypot(landing!.point.x - mark.x, landing!.point.z - mark.z),
    ).toBeLessThan(0.5);
  },
);
it("throws as hard as it can at a mark out of reach", () => {
  const from = { x: 0, y: 1.9, z: 0 };
  const { velocity, reach } = solveLaunch(from, { x: 0, y: r, z: 40 }, 0);
  expect(reach).toBe(false);
  expect(Math.hypot(velocity.x, velocity.y, velocity.z)).toBeCloseTo(
    bombTuning.speed,
  );
  // About 22 m at most on the flat.
  const { landing } = predictArc(from, velocity, world(flat()));
  expect(landing!.point.z).toBeGreaterThan(20);
  expect(landing!.point.z).toBeLessThan(25);
});
it("bounces by the surface's restitution and comes to rest", () => {
  // Dropped from two metres: up again by about the square of the
  // restitution, livelier on stone than on soft ground.
  const rebound = (colour: string) => {
    const b = ball(2),
      cast = world(flat(colour));
    let top = 0,
      bounced = false,
      ticks = 0;
    for (; ticks < 600; ticks++) {
      const hit = stepBomb(b, cast);
      if (hit && !bounced) bounced = true;
      else if (hit) break;
      if (bounced) top = Math.max(top, b.origin.y - r);
    }
    for (let i = 0; i < 300; i++) stepBomb(b, cast);
    expect(b.resting).toBe(true);
    expect(Math.hypot(b.velocity.x, b.velocity.y, b.velocity.z)).toBe(0);
    expect(b.origin.y).toBeCloseTo(r, 3);
    return top / (2 - r);
  };
  const hard = rebound(stone),
    give = rebound(soft);
  expect(hard).toBeGreaterThan(0.35 ** 2);
  expect(hard).toBeLessThan(0.45 ** 2);
  expect(give).toBeLessThan(hard / 4);
});
it("reflects off a wall", () => {
  const wall = box(0, 2, 1, 4, 4, 0.4, stone),
    b = ball(1.5, { x: 0, y: 0, z: 6 });
  const cast = world(flat(), wall);
  let hit;
  for (let i = 0; i < 30 && !hit; i++) hit = stepBomb(b, cast);
  expect(hit?.normal).toEqual({ x: 0, y: 0, z: -1 });
  expect(b.velocity.z).toBeLessThan(-6 * 0.35);
  expect(b.velocity.z).toBeGreaterThan(-6 * 0.45);
  expect(b.origin.z).toBeLessThan(0.8 - r + 0.01);
});
it("rolls to a stop, turning by the distance over its radius", () => {
  const b = ball(r, { x: 0, y: 0, z: 0.8 }),
    cast = world(flat());
  b.turn = [0, 0, 0, 1];
  stepBomb(b, cast);
  expect(b.resting).toBe(true);
  for (let i = 0; i < 300; i++) stepBomb(b, cast);
  expect(b.velocity.z).toBe(0);
  const rolled = b.origin.z,
    angle = 2 * Math.acos(Math.min(1, Math.abs(b.turn![3])));
  expect(rolled).toBeGreaterThan(0.2);
  expect(rolled).toBeLessThan(1);
  // About +X: its top goes forward.
  expect(b.turn![0]).toBeGreaterThan(0.5);
  expect(angle).toBeCloseTo(rolled / r, 1);
});
it("rolls down a slope and off the end of a roof", () => {
  // A roof pitched 25 degrees, falling away to +Z, over open ground.
  const pitch = (25 * Math.PI) / 180,
    roof = box(0, 4, 0, 4, 0.2, 4, stone, pitch),
    cast = world(flat(), roof);
  const top = 4 + 0.1 / Math.cos(pitch);
  const b = ball(top + 0.6, { x: 0, y: 0, z: 0 });
  let rolled = false,
    off = false;
  for (let i = 0; i < 400; i++) {
    stepBomb(b, cast);
    if (b.resting && b.origin.y > 3) rolled = true;
    if (rolled && b.origin.y < 1) off = true;
  }
  expect(rolled).toBe(true);
  expect(off).toBe(true);
  expect(b.origin.z).toBeGreaterThan(1.8);
  expect(b.origin.y).toBeCloseTo(r, 2);
});

// The throw in play, from an open spot of the yard.
const before = solids.length;
const at = (): Player => ({ ...spawn(), x: 30, y: 0, z: 40, facing: 0 });
const yaw = 0,
  pitch = 0.15;
const eyeOf = (p: Player) => ({ x: p.x, y: p.y + 2, z: p.z - 4 });
function hold(c: Combat, p: Player, keys: string[]) {
  c.step(p, new Set(keys), yaw, pitch, eyeOf(p));
}
it("throws a tapped bomb after the shortest wind-up, at the release frame, from the hand", () => {
  expect(solids.length).toBe(before);
  const c = new Combat(),
    p = at(),
    d = new PlayerDriver();
  c.pack.give(ids.bomb, 1);
  hold(c, p, ["KeyK"]);
  expect(c.lit).toBeDefined();
  expect(d.motion(1 / 60, p, c, pitch).upper).toBe("windup");
  let wound = 1;
  while (!c.lob) {
    hold(c, p, []);
    wound++;
  }
  expect(wound).toBe(bombTuning.minWindup);
  let into = 0;
  while (!c.bombs.length) {
    hold(c, p, []);
    into++;
  }
  // Into the throw clip by its release frame, the clip there.
  expect(into).toBe(releaseTick);
  const m = d.motion(1 / 60, p, c, pitch);
  expect(m.upper).toBe("throw");
  const release = clips.throw.events.find(([, e]) => e === "release")![0];
  expect(m.scrub).toBeCloseTo(release, 5);
  // From the hand at that frame: high, in front, right of the head.
  const hand = releasePoint(p, yaw),
    o = c.bombs[0].origin;
  expect(o).toEqual(hand);
  const [x, y, z] = releaseOffset();
  expect(y).toBeGreaterThan(1.75);
  expect(z).toBeGreaterThan(0.2);
  expect(x).toBeGreaterThan(0);
  expect(c.lit).toBeUndefined();
});
it("flies the arc shown while winding up", () => {
  const c = new Combat(),
    p = at();
  c.pack.give(ids.bomb, 1);
  for (let i = 0; i < 30; i++) hold(c, p, ["KeyK"]);
  const arc = c.arc.map((q) => ({ ...q })),
    landing = c.landing;
  expect(arc.length).toBeGreaterThan(20);
  expect(landing).toBeDefined();
  while (!c.bombs.length) hold(c, p, []);
  expect(c.arc).toEqual([]);
  for (let i = 0; i < arc.length; i++) {
    hold(c, p, []);
    expect(c.bombs[0].origin.x).toBeCloseTo(arc[i].x, 6);
    expect(c.bombs[0].origin.y).toBeCloseTo(arc[i].y, 6);
    expect(c.bombs[0].origin.z).toBeCloseTo(arc[i].z, 6);
  }
});
it("cooks the bomb held: the fuse burns from lighting", () => {
  const thrown = (held: number) => {
    const c = new Combat(),
      p = at();
    c.pack.give(ids.bomb, 1);
    for (let i = 0; i < held; i++) hold(c, p, ["KeyK"]);
    while (!c.bombs.length) hold(c, p, []);
    return c.bombs[0].fuse;
  };
  const tap = thrown(1),
    cooked = thrown(75);
  // Let go of on the next tick, the throw starts then.
  expect(tap).toBe(fuseTicks - bombTuning.minWindup - releaseTick);
  expect(cooked).toBe(fuseTicks - 76 - releaseTick);
});
it("throws a bomb still held with a second of fuse left", () => {
  const c = new Combat(),
    p = at();
  c.pack.give(ids.bomb, 1);
  let ticks = 0;
  while (!c.lob && ticks < 400) {
    hold(c, p, ["KeyK"]);
    ticks++;
  }
  expect(c.lit!.fuse).toBe(bombTuning.autoThrow);
  expect(ticks).toBe(fuseTicks - bombTuning.autoThrow);
  while (!c.bombs.length) hold(c, p, ["KeyK"]);
  expect(c.bombs[0].fuse).toBe(bombTuning.autoThrow - releaseTick);
  // It goes off out of the hand.
  while (c.bombs.length) hold(c, p, ["KeyK"]);
  expect(c.blasts.length).toBe(1);
  expect(Math.hypot(c.blasts[0].x - p.x, c.blasts[0].z - p.z)).toBeGreaterThan(
    4,
  );
});
it("throws at once on a sprint and blocks blows while a bomb is held", () => {
  const c = new Combat(),
    p = at();
  c.pack.give(ids.bomb, 1);
  for (let i = 0; i < 20; i++) hold(c, p, ["KeyK", "Fire"]);
  expect(c.swing).toBe(0);
  expect(c.lob).toBe(0);
  p.state = "Sprint";
  hold(c, p, ["KeyK"]);
  expect(c.lob).toBe(bombTuning.throwTicks);
});
