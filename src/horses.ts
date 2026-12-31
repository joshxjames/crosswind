import { gaitFor } from "./horseFigure";
import type { Motion } from "./animator";
import type { Combat } from "./combat";
import type { Player, Point } from "./controller";
import type { Agent } from "./patrol";
import { clearAt } from "./controller";
import { solids } from "./world";
import { waterAt } from "./waterBody";
import { girthOf, treesAbout, trunkAt } from "./nature";
import { rockIn } from "./rocks";
import { inRealm, leeward, play, type Settlement } from "./realm";
import { groundAt, terrainAt, terrainSlope } from "./terrain";

// The city's horses: some tied up by their owners, some ridden about the
// main roads. The player can take any of them, pulling a rider off if there
// is one, and ride away. Pure simulation; src/horseVisuals.ts draws them.
export const horseTuning = {
  // How many wait tied up, and how many are out with a rider.
  tied: 7,
  // Speeds in m/s: held to a walk, the trot, the canter (running) and the
  // gallop (sprinting), and backing up.
  walk: 1.8,
  trot: 4.4,
  canter: 8,
  gallop: 13,
  back: 1.1,
  gain: 5,
  rein: 9,
  // Radians a second it turns, standing and at the gallop.
  turn: 2.9,
  turnFast: 1.15,
  // The leap: fast enough for it, up at this speed, and down at this rate.
  leapFrom: 3.5,
  leap: 5.6,
  fall: 17,
  // The highest step it takes in its stride.
  step: 0.4,
  // The steepest hillside it will go on, in metres up to the metre along.
  climb: 0.85,
  // Stamina a second for the gallop, out of the rider's bar, and back.
  effort: 4.5,
  rest: 9,
  // How near its flank the player has to be to mount, from its middle line.
  reach: 1.35,
  // Slow enough to get down.
  halt: 1.2,
  // Infamy for a theft that is seen.
  infamy: 4,
  // Riders of the city keep to these.
  amble: 1.9,
  hack: 3.6,
};
// Horses with a cart behind them: how much slower than on their own, and how
// quickly they can be turned with it.
export const cartTuning = { pace: 0.72, turn: 0.6 };
// A light two wheeled cart (src/cartVisuals.ts). It is drawn by a point
// behind the horse, `hitch` from its middle; the axle is `pole` behind that,
// and follows it round. The bed is `long` and `wide`, the driver's bench
// `ahead` of the axle and `bench` off the ground.
export const cartShape = {
  hitch: 1.05,
  pole: 2.55,
  long: 2.1,
  wide: 1.5,
  ahead: 0.72,
  bench: 1.02,
  wheel: 0.56,
  // As far as the horse can turn against it, radians.
  lock: 1.2,
};
// Ticks to get up, to get down, and that someone pulled off lies there.
export const mountTicks = 56,
  dismountTicks = 44,
  thrownTicks = 110;
// Half the length of its body, how wide it is and how far to its side a
// rider stands to mount.
export const horseShape = { half: 0.78, radius: 0.36, flank: 0.78 };
// How far the figure is lifted to sit in the saddle.
export const seat = 0.63;
export const coats = ["bay", "chestnut", "black", "grey", "dun"] as const;
export type Coat = (typeof coats)[number];
export class Cart {
  // Its axle, on the ground, and the way it points.
  pos: Point;
  yaw: number;
  // The rise of its shafts, radians, and how far its wheels have rolled.
  pitch = 0;
  rolled = 0;
  constructor(h: { pos: Point; yaw: number }) {
    const back = cartShape.hitch + cartShape.pole;
    this.yaw = h.yaw;
    this.pos = {
      x: h.pos.x - Math.sin(h.yaw) * back,
      y: h.pos.y,
      z: h.pos.z - Math.cos(h.yaw) * back,
    };
  }
  // Where it would come to behind a horse standing there.
  after(x: number, z: number, yaw: number) {
    const S = cartShape,
      hx = x - Math.sin(yaw) * S.hitch,
      hz = z - Math.cos(yaw) * S.hitch,
      off = wrap(Math.atan2(hx - this.pos.x, hz - this.pos.z) - yaw),
      way = yaw + Math.max(-S.lock, Math.min(S.lock, off));
    return {
      x: hx - Math.sin(way) * S.pole,
      z: hz - Math.cos(way) * S.pole,
      yaw: wrap(way),
    };
  }
  // The middle of the driver's bench.
  get seat() {
    return {
      x: this.pos.x + Math.sin(this.yaw) * cartShape.ahead,
      z: this.pos.z + Math.cos(this.yaw) * cartShape.ahead,
    };
  }
}
export class Horse {
  // The town it lives in, or none for the horses of the road, which wait by
  // the gates of both (src/place.ts), and the cart it draws, if any.
  town?: Settlement;
  cart?: Cart;
  // Out on the road between the towns with its rider (src/travellers.ts).
  trek = false;
  // Where it is kept, for one anybody may take, and ticks left standing
  // away from there with nobody about.
  post?: { x: number; z: number; yaw: number };
  loose = 0;
  // Ground speed, below zero backing up, and the climb of a leap.
  speed = 0;
  vy = 0;
  grounded = true;
  travelled = 0;
  // How fast it is turning, radians a second, for the lean.
  turning = 0;
  // How it is going as it is drawn (src/horseVisuals.ts), for whoever rides
  // it to go with: its pace and how far through a stride it is.
  gait = "";
  stride = 0;
  // Ticks since it last did anything, and until it is calm again.
  age = 0;
  startled = 0;
  // Who is on it: one of the city's, or the player.
  rider?: Agent;
  owner?: Agent;
  ridden = false;
  tied = true;
  stolen = false;
  // The round its rider keeps, the next corner of it, and ticks held up.
  round: Point[] = [];
  next = 0;
  held = 0;
  pace = horseTuning.amble;
  private rear = 0;
  constructor(
    readonly id: number,
    public pos: Point,
    public yaw: number,
    readonly coat: Coat,
  ) {}
  // Up on its hind legs, 0 to 1, when startled.
  get rearing() {
    const t = this.rear / rearTicks;
    return t ? Math.sin(Math.PI * t) : 0;
  }
  startle() {
    if (this.speed < 3 && this.grounded) this.rear = rearTicks;
    this.startled = 240;
  }
  calm() {
    this.age++;
    if (this.rear) this.rear--;
    if (this.startled) this.startled--;
  }
}
const rearTicks = 62;
type Act = {
  kind: "mount" | "dismount";
  side: number;
  tick: number;
  from: Point & { facing: number };
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
// Where a point is about a horse: ahead of its middle, and out to its right.
function about(h: Horse, p: { x: number; z: number }) {
  const dx = p.x - h.pos.x,
    dz = p.z - h.pos.z,
    s = Math.sin(h.yaw),
    c = Math.cos(h.yaw);
  return { ahead: dx * s + dz * c, right: dx * c - dz * s };
}
// How far a point is from the bed of its cart.
function cartGap(h: Horse, p: { x: number; z: number }) {
  const c = h.cart;
  if (!c) return Infinity;
  const dx = p.x - c.pos.x,
    dz = p.z - c.pos.z,
    s = Math.sin(c.yaw),
    k = Math.cos(c.yaw);
  return Math.hypot(
    Math.max(0, Math.abs(dx * s + dz * k) - cartShape.long / 2),
    Math.max(0, Math.abs(dx * k - dz * s) - cartShape.wide / 2),
  );
}
// Where whoever has the reins sits, and which way they face.
export const saddleOf = (h: Horse) =>
  h.cart
    ? { ...h.cart.seat, y: h.cart.pos.y, yaw: h.cart.yaw, flank: 1.3 }
    : { ...h.pos, yaw: h.yaw, flank: horseShape.flank };
// How far a point is from its body's middle line.
function gap(h: Horse, p: { x: number; z: number }) {
  const q = about(h, p);
  return Math.hypot(Math.max(0, Math.abs(q.ahead) - horseShape.half), q.right);
}
// The three circles its body covers, along it from the middle.
const body = [0.86, 0, -0.82];
// And the two a cart's bed does, about its axle.
const wheels = [0.55, -0.55];
// The ground under a horse, no higher than it can step, or nothing when a
// wall, a beam too low for the rider or a pool is in the way.
export function footing(
  x: number,
  z: number,
  yaw: number,
  y: number,
  circles = body,
  r = 0.4,
) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  // Out in the open country it keeps to ground it can climb, clear of
  // trees and inside the edge of the world (src/terrain.ts).
  let floor = -Infinity;
  if (!inRealm(x, z, 2)) return;
  // What is under each part of it.
  const under = circles.map(() => -Infinity);
  for (const [i, k] of circles.entries()) {
    const cx = x + s * k,
      cz = z + c * k,
      h = terrainAt(cx, cz);
    if (h === -Infinity) continue;
    under[i] = h;
    if (h > y + horseTuning.step + Math.abs(k) * horseTuning.climb) return;
    const t = trunkAt(cx, cz, r);
    if (t && y < t.y + 5) return;
    if (rockIn(cx, cz, r, y + horseTuning.step + Math.abs(k) * horseTuning.climb))
      return;
    if (i !== 1) continue;
    const slope = terrainSlope(cx, cz);
    if (Math.hypot(slope.x, slope.z) > horseTuning.climb) return;
    floor = h;
  }
  for (const b of solids) {
    if (Math.abs(b.x - x) + Math.abs(b.z - z) > b.w + b.d + 3) continue;
    for (const [i, k] of circles.entries()) {
      const cx = x + s * k,
        cz = z + c * k,
        side = b.cross ? cz - b.z : cx - b.x,
        run = b.cross ? cx - b.x : cz - b.z,
        dx = Math.max(0, Math.abs(side) - b.w / 2),
        dz = Math.max(0, Math.abs(run) - (b.d * Math.cos(b.angle)) / 2);
      if (dx * dx + dz * dz >= r * r) continue;
      const half = b.h / (2 * Math.cos(b.angle)),
        mid =
          b.y - Math.tan(b.angle) * Math.max(-b.d / 2, Math.min(b.d / 2, run)),
        top = mid + half,
        low = mid - half;
      if (low >= y + 2.35) continue;
      if (top > y + horseTuning.step) return;
      if (top > floor) floor = top;
      if (top > under[i]) under[i] = top;
    }
  }
  // A horse wades into shallows but will not go in over its belly.
  const wet = waterAt(x, z, y, 0.6);
  if (wet && y < wet.surface && (wet.tank || wet.surface - wet.floor > 0.9))
    return;
  // Nor will it step off a quay or a bank into deep water.
  for (const [i, k] of circles.entries()) {
    const deep = waterAt(x + s * k, z + c * k);
    if (deep && y >= deep.surface && under[i] < deep.surface - 0.9) return;
  }
  return floor;
}
// How far a horse asked to go along `yaw` leans from it to pass the stems of
// a wood, which it does of itself: one that is ridden at a tree goes round.
export function berth(at: { x: number; z: number }, yaw: number, speed: number) {
  const reach = 2.4 + Math.max(0, speed) * 0.55,
    stems: { x: number; z: number; r: number }[] = [];
  treesAbout(at.x, at.z, reach + 1.5, (t) => {
    const g = girthOf(t);
    if (g) stems.push({ x: t.x - at.x, z: t.z - at.z, r: g + 0.62 });
  });
  if (!stems.length) return 0;
  // How far it would get, a little to either side in turn.
  const run = (a: number) => {
    const s = Math.sin(a),
      c = Math.cos(a);
    let far = reach;
    for (const t of stems) {
      const along = t.x * s + t.z * c;
      if (along < 0 || along > far + t.r) continue;
      const aside = Math.abs(t.x * c - t.z * s);
      if (aside < t.r)
        far = Math.min(far, along - Math.sqrt(t.r * t.r - aside * aside));
    }
    return far;
  };
  const straight = run(yaw);
  if (straight >= reach) return 0;
  let best = 0,
    most = straight;
  for (let i = 1; i <= 7; i++)
    for (const side of [1, -1]) {
      const a = side * i * 0.14,
        far = run(yaw + a) - i * 0.12;
      if (far > most + 0.4) {
        most = far;
        best = a;
      }
    }
  return best;
}
// Whether a horse can walk straight from `a` to `b`.
export function passable(a: Point, b: Point) {
  const length = flat(a, b),
    yaw = Math.atan2(b.x - a.x, b.z - a.z),
    steps = Math.max(1, Math.ceil(length / 0.7));
  for (let i = 0; i <= steps; i++) {
    const f = footing(
      a.x + ((b.x - a.x) * i) / steps,
      a.z + ((b.z - a.z) * i) / steps,
      yaw,
      0,
    );
    if (f === undefined || f > 0.3) return false;
  }
  return true;
}
// The roads riders keep to: round the yard, and out along the main roads
// and back.
const rounds: [number, number][][] = [
  [
    [-35, 35],
    [35, 35],
    [35, -35],
    [-35, -35],
  ],
  [
    [-27, 42],
    [-27, 118],
  ],
  [
    [0, -42],
    [0, -118],
  ],
  [
    [64, -68],
    [64, -118],
  ],
  [
    [-104, 0],
    [-119, 0],
  ],
];
// Leeward's (src/leeward.ts), from the middle of the town: the Wardens' beat
// round the edge of it, two of them on it, and its two main streets.
const leewardRounds: [number, number][][] = [
  [
    [-94.2, -94.4],
    [94.2, -94.4],
    [94.2, 94.2],
    [-94.2, 94.2],
  ],
  [
    [94.2, 94.2],
    [-94.2, 94.2],
    [-94.2, -94.4],
    [94.2, -94.4],
  ],
  [
    [1.6, -78],
    [1.6, -24],
  ],
  [
    [26, 1.6],
    [90, 1.6],
  ],
];
export class Horses {
  list: Horse[] = [];
  // The one the player is on or getting onto or off.
  mine?: Horse;
  act?: Act;
  private leaving = false;
  private stuck = 0;
  private winded = false;
  private beat = 0;
  constructor(readonly combat: Combat) {}
  get mounted() {
    return !!this.mine && !this.act;
  }
  // How far up into the saddle the player is, 0 to 1.
  get lift() {
    if (!this.mine) return 0;
    if (!this.act) return 1;
    const { kind, tick } = this.act;
    return kind === "mount"
      ? ease((tick / mountTicks - 0.22) / 0.5)
      : 1 - ease((tick / dismountTicks - 0.25) / 0.5);
  }
  populate(from: Point) {
    const patrol = this.combat.patrol!,
      crowd = patrol.crowd!,
      town = play.town,
      away = town === leeward,
      first = this.list.length;
    // Tied up along the walls, spread over the city, with one near where
    // the player sets out.
    const places: { x: number; z: number; yaw: number }[] = [],
      spots = [...crowd.spots]
        .filter((s) => s.kind === "wall" || s.kind === "street")
        .sort((a, b) => flat(a, from) - flat(b, from));
    const stride = Math.max(1, Math.floor(spots.length / 400));
    for (let i = 0; i < spots.length;) {
      const s = spots[i];
      i += places.length ? stride : 1;
      if (places.length >= (away ? 4 : horseTuning.tied)) break;
      if (flat(s, from) < 7 || places.some((q) => flat(q, s) < 32)) continue;
      // Along the wall it stands by, not across the street.
      const yaw = [s.face + Math.PI / 2, s.face - Math.PI / 2].find((y) => {
        const dx = Math.sin(y),
          dz = Math.cos(y),
          a = { x: s.x - dx * 0.6, y: 0, z: s.z - dz * 0.6 };
        return (
          passable(a, { x: s.x + dx * 4, y: 0, z: s.z + dz * 4 }) &&
          // Room on one side at least to get up.
          [-1, 1].some((k) =>
            clearAt({ x: s.x + dz * k * 0.9, y: 0.02, z: s.z - dx * k * 0.9 }),
          )
        );
      });
      if (yaw === undefined) continue;
      places.push({ x: s.x, z: s.z, yaw });
    }
    for (const [i, q] of places.entries()) {
      const h = new Horse(
          first + i,
          { x: q.x, y: 0, z: q.z },
          q.yaw,
          coats[(i + (away ? 2 : 0)) % coats.length],
        ),
        // The owner stands by its head on whichever side is open.
        side = [1, -1].map((k) => ({
          x: q.x + Math.sin(q.yaw) * 1.1 + Math.cos(q.yaw) * k * 1.25,
          y: 0,
          z: q.z + Math.cos(q.yaw) * 1.1 - Math.sin(q.yaw) * k * 1.25,
        })),
        at = side.find((s) => clearAt({ ...s, y: 0.02 })) ?? side[0],
        owner = patrol.recruit("Civilian", [
          at,
          {
            ...at,
            x: at.x + 0.7 * Math.sin(q.yaw),
            z: at.z + 0.7 * Math.cos(q.yaw),
          },
        ]);
      owner.dwell = 1500 + i * 130;
      owner.look = 7919 * (i + 3);
      owner.yaw = Math.atan2(q.x - at.x, q.z - at.z) + (i % 3) * 2;
      h.owner = owner;
      h.town = town;
      this.list.push(h);
    }
    for (const [i, line] of (away ? leewardRounds : rounds).entries()) {
      const pts = line.map(([x, z]) => ({
          x: x + town.x,
          y: 0,
          z: z + town.z,
        })),
        open =
          pts.length === 2
            ? passable(pts[0], pts[1])
            : pts.every((a, k) => passable(a, pts[(k + 1) % pts.length]));
      if (!open) continue;
      const a = pts[0],
        b = pts[1],
        h = new Horse(
          this.list.length,
          { x: (a.x + b.x) / 2, y: 0, z: (a.z + b.z) / 2 },
          Math.atan2(b.x - a.x, b.z - a.z),
          coats[(i * 2 + 1) % coats.length],
        ),
        rider = patrol.recruit(away && i < 2 ? "Watchman" : "Civilian", [a, b]);
      rider.look = 104729 * (i + 2);
      h.round = pts;
      h.next = 1;
      h.pace = i % 2 ? horseTuning.hack : horseTuning.amble;
      h.tied = false;
      h.owner = h.rider = rider;
      h.town = town;
      rider.mount = h;
      this.carry(h);
      this.list.push(h);
    }
    return this;
  }
  // Whether a step would take someone on foot into a horse.
  blocking(o: Point, next: Point) {
    const near = horseShape.radius + 0.34;
    for (const h of this.list) {
      if (h.cart) {
        const d = cartGap(h, next);
        if (d < 0.32 && d < cartGap(h, o) && Math.abs(h.pos.y - next.y) < 1.5)
          return true;
      }
      if (Math.abs(h.pos.x - next.x) > 2 || Math.abs(h.pos.z - next.z) > 2)
        continue;
      if (Math.abs(h.pos.y - next.y) > 1.2) continue;
      const d = gap(h, next);
      if (d < near && d < gap(h, o)) return true;
    }
    return false;
  }
  // The horse the player could take from where they stand.
  opening(p: Player, yaw: number) {
    if (
      this.mine ||
      !p.health ||
      !p.grounded ||
      p.tr.action ||
      p.tr.grip ||
      p.tr.ride ||
      p.tr.carry ||
      p.tr.swim ||
      p.height < 1 ||
      this.combat.build.active ||
      this.combat.lit ||
      this.combat.patrol?.takedowns.busy
    )
      return;
    let best: Horse | undefined,
      near = horseTuning.reach;
    for (const h of this.list) {
      if (Math.abs(h.pos.y - p.y) > 1 || h.speed > 5) continue;
      // By its flank, or by the side of its cart.
      const cart = cartGap(h, p) < gap(h, p),
        d = cart ? cartGap(h, p) : gap(h, p),
        to = cart ? h.cart!.pos : h.pos,
        dx = to.x - p.x,
        dz = to.z - p.z,
        l = Math.hypot(dx, dz) || 1;
      if (d >= near || dx * Math.sin(yaw) + dz * Math.cos(yaw) < 0.1 * l)
        continue;
      near = d;
      best = h;
    }
    return best;
  }
  prompt(p: Player, yaw: number) {
    if (this.mounted)
      return this.mine!.cart
        ? "G  Get down   /   Hold Shift to hurry the horse"
        : "G  Dismount   /   Space  Jump   /   Hold Shift to gallop";
    const h = this.opening(p, yaw);
    if (!h) return "";
    if (h.rider)
      return h.cart
        ? "G  Pull the driver off and take the cart"
        : "G  Pull the rider off and take the horse";
    const free = h.stolen || !h.owner?.target.hp;
    if (h.cart)
      return free ? "G  Climb up and drive the cart" : "G  Steal the cart";
    return free ? "G  Mount the horse" : "G  Steal the horse";
  }
  private take(p: Player, h: Horse) {
    const c = this.combat,
      patrol = c.patrol!,
      at = saddleOf(h),
      // Up on the side the player is on.
      side =
        (p.x - at.x) * Math.cos(at.yaw) - (p.z - at.z) * Math.sin(at.yaw) > 0
          ? 1
          : -1;
    this.mine = h;
    this.act = {
      kind: "mount",
      side,
      tick: 0,
      from: { x: p.x, y: p.y, z: p.z, facing: p.facing },
    };
    this.leaving = false;
    this.stuck = 0;
    h.ridden = true;
    h.tied = h.trek = false;
    h.loose = 0;
    p.tr.action = "Ride";
    const rider = h.rider,
      owner = h.owner;
    if (rider) {
      this.unseat(h, -side);
      rider.thrown = thrownTicks;
      h.startle();
      c.cue("thud", rider.pos, 0.7);
      c.cue("neigh", h.pos);
    } else c.cue("snort", h.pos);
    if (h.stolen || !owner?.target.hp) return;
    h.stolen = true;
    const known =
      owner === rider ||
      (!owner.inside && flat(owner.pos, h.pos) < 12 && patrol.canSee(owner, p));
    if (known) patrol.cry(owner, p, "Thief! That's my horse!");
    if (known || patrol.witnesses(owner, p).length) {
      patrol.theft(owner, p, known);
      c.infamy += horseTuning.infamy;
    } else c.notify("Nobody saw you take the horse");
  }
  // Its rider comes off to one side and is on foot again.
  private unseat(h: Horse, side: number) {
    const a = h.rider;
    if (!a) return;
    h.rider = a.mount = undefined;
    h.round = [];
    h.trek = false;
    const at = saddleOf(h),
      spot = [side, -side]
        .map((k) => ({
          x: at.x + Math.cos(at.yaw) * k * (at.flank + 0.27),
          y: at.y,
          z: at.z - Math.sin(at.yaw) * k * (at.flank + 0.27),
        }))
        .find((q) => clearAt({ ...q, y: q.y + 0.02 }));
    a.pos = spot ?? { ...h.pos };
    a.yaw = h.yaw;
    a.path = [];
    a.destination = undefined;
    a.points.splice(
      0,
      a.points.length,
      { ...a.pos },
      {
        ...a.pos,
        x: a.pos.x + 0.7,
      },
    );
    a.waypoint = 0;
    Object.assign(a.target.body, { ...a.pos, y: a.pos.y + 0.91 });
  }
  // A rider gets down of their own accord, to see to something on foot.
  alight(a: Agent) {
    const h = a.mount;
    if (h) this.unseat(h, 1);
  }
  // Puts its rider in the saddle for everything that looks at them.
  carry(h: Horse) {
    const a = h.rider!,
      at = saddleOf(h);
    a.pos = { x: at.x, y: at.y, z: at.z };
    a.yaw = at.yaw;
    a.travelled = h.travelled;
    Object.assign(a.target.body, {
      x: at.x,
      y: at.y + 0.91 + (h.cart ? 0.2 : seat),
      z: at.z,
    });
  }
  // A horse with nobody on it for anyone to take, standing where it is kept.
  post(x: number, z: number, yaw: number, coat: Coat, cart = false) {
    const y = groundAt(x, z),
      h = new Horse(200 + this.list.length, { x, y, z }, yaw, coat);
    h.post = { x, z, yaw };
    if (cart) {
      h.cart = new Cart(h);
      this.haul(h);
    }
    this.list.push(h);
    return h;
  }
  // Brings its cart round behind it.
  haul(h: Horse) {
    const c = h.cart;
    if (!c) return;
    const next = c.after(h.pos.x, h.pos.z, h.yaw),
      gone =
        (next.x - c.pos.x) * Math.sin(next.yaw) +
        (next.z - c.pos.z) * Math.cos(next.yaw),
      // What its wheels stand on. The road's own carts keep to the road and
      // the streets; the player's may be up on a quay or a bridge.
      y =
        (h === this.mine
          ? footing(next.x, next.z, next.yaw, c.pos.y + 0.1, wheels, 0.5)
          : undefined) ?? groundAt(next.x, next.z);
    c.rolled += gone;
    c.yaw = next.yaw;
    c.pos = {
      x: next.x,
      y: Number.isFinite(y) ? c.pos.y + (y - c.pos.y) * 0.5 : c.pos.y,
      z: next.z,
    };
    c.pitch = Math.atan2(c.pos.y - h.pos.y, cartShape.pole + cartShape.hitch);
  }
  private free(p: Player, h: Horse, k: number) {
    const at = saddleOf(h),
      q = {
        x: at.x + Math.cos(at.yaw) * k * at.flank,
        y: at.y,
        z: at.z - Math.sin(at.yaw) * k * at.flank,
      };
    return clearAt({ ...q, y: q.y + 0.02 }, p.height) ? q : undefined;
  }
  private down(p: Player) {
    const h = this.mine!,
      side = [-1, 1].find((k) => this.free(p, h, k));
    if (!side) {
      this.combat.notify("No room to get down here");
      return;
    }
    h.speed = 0;
    this.act = {
      kind: "dismount",
      side,
      tick: 0,
      from: { ...saddleOf(h), facing: saddleOf(h).yaw },
    };
  }
  // Lets go of the horse at once: a death, a reset or a checkpoint.
  release(p: Player) {
    if (this.mine) this.mine.ridden = false;
    this.mine = this.act = undefined;
    this.leaving = false;
    if (p.tr.action === "Ride") p.tr.action = "";
  }
  // One tick. True while the player is in the saddle or on the way up or
  // down, when nothing else moves them. `use` is the interact key's press.
  step(
    p: Player,
    keys: ReadonlySet<string>,
    yaw: number,
    jump: boolean,
    use: boolean,
  ) {
    for (const h of this.list) {
      h.calm();
      if (h !== this.mine) this.live(h, p);
    }
    if (!this.mine) {
      const h = use && this.opening(p, yaw);
      if (!h) {
        this.shoulder(p);
        return false;
      }
      this.take(p, h);
    }
    const h = this.mine!;
    if (this.act) this.climb(p, h, this.act);
    else {
      if (use) this.leaving = true;
      this.steer(p, h, keys, yaw, jump);
      if (this.leaving && h.grounded && Math.abs(h.speed) < horseTuning.halt) {
        this.leaving = false;
        this.down(p);
      }
    }
    // Keys held now are not fresh presses once back on foot.
    p.tr.pressed = new Set(keys);
    if (this.mine) p.tr.action = "Ride";
    return true;
  }
  // Up into the saddle, or down out of it.
  private climb(p: Player, h: Horse, a: Act) {
    a.tick++;
    const up = a.kind === "mount",
      ticks = up ? mountTicks : dismountTicks,
      u = a.tick / ticks,
      at = saddleOf(h),
      flank = {
        x: at.x + Math.cos(at.yaw) * a.side * at.flank,
        z: at.z - Math.sin(at.yaw) * a.side * at.flank,
      };
    h.speed = 0;
    // To its side, then across; or across and off.
    const [m, across] = up
      ? [ease(u / 0.22), ease((u - 0.4) / 0.4)]
      : [1, 1 - ease((u - 0.15) / 0.5)];
    const side = {
      x: a.from.x + (flank.x - a.from.x) * m,
      z: a.from.z + (flank.z - a.from.z) * m,
    };
    if (!up) Object.assign(side, flank);
    p.x = side.x + (at.x - side.x) * across;
    p.z = side.z + (at.z - side.z) * across;
    p.y = at.y;
    p.facing = up ? a.from.facing + wrap(at.yaw - a.from.facing) * m : at.yaw;
    p.vx = p.vy = p.vz = 0;
    p.grounded = true;
    p.height = 1.81;
    p.state = "Mount";
    if (a.tick < ticks) return;
    this.act = undefined;
    if (up) {
      p.state = "Ride";
      return;
    }
    h.ridden = false;
    this.mine = undefined;
    p.tr.action = "";
    p.state = "Idle";
  }
  private steer(
    p: Player,
    h: Horse,
    keys: ReadonlySet<string>,
    yaw: number,
    jump: boolean,
  ) {
    const t = horseTuning,
      side = +keys.has("KeyD") - +keys.has("KeyA"),
      ahead = +keys.has("KeyW") - +keys.has("KeyS"),
      asked = !this.leaving && (side || ahead);
    let want = 0,
      off = 0;
    if (asked) {
      off = wrap(
        Math.atan2(
          side * Math.cos(yaw) + ahead * Math.sin(yaw),
          ahead * Math.cos(yaw) - side * Math.sin(yaw),
        ) - h.yaw,
      );
      if (Math.abs(off) < 1.2)
        off = wrap(off + berth(h.pos, h.yaw + off, h.speed));
      const galloping = keys.has("ShiftLeft") && !this.winded;
      want = keys.has("KeyX")
        ? t.walk
        : galloping
          ? t.gallop
          : keys.has("Run") || keys.has("ShiftLeft")
            ? t.canter
            : t.trot;
      // It slows to come round, and turns about on the spot.
      const round = Math.abs(off);
      if (round > 0.7) want = Math.min(want, round > 1.9 ? 0.9 : t.trot);
    }
    if (h.cart) want *= cartTuning.pace;
    // Against something, it backs off from where it was asked to go.
    if (this.stuck > 14 && asked) want = -t.back;
    if (h.grounded) {
      const rate =
        (Math.abs(want) < Math.abs(h.speed) || want * h.speed < 0
          ? t.rein
          : t.gain) / 60;
      h.speed += Math.max(-rate, Math.min(rate, want - h.speed));
    }
    const quick = Math.min(1, Math.abs(h.speed) / t.gallop),
      most =
        ((t.turn + (t.turnFast - t.turn) * Math.sqrt(quick)) / 60) *
        (h.grounded ? 1 : 0.3) *
        (h.cart ? cartTuning.turn : 1),
      by = asked ? Math.max(-most, Math.min(most, off * 0.16)) : 0;
    h.turning += (by * 60 - h.turning) * 0.15;
    if (h.speed > 10.5 * (h.cart ? cartTuning.pace : 1))
      p.stamina = Math.max(0, p.stamina - t.effort / 60);
    else p.stamina = Math.min(100, p.stamina + t.rest / 60);
    if (!p.stamina) this.winded = true;
    else if (p.stamina > 25) this.winded = false;
    if (
      jump &&
      !h.cart &&
      h.grounded &&
      h.speed > t.leapFrom &&
      !this.leaving
    ) {
      h.vy = t.leap;
      h.grounded = false;
      this.combat.cue("jump", h.pos, 0.8);
    }
    this.go(h, by);
    this.trample(h);
    const at = saddleOf(h);
    Object.assign(p, {
      x: at.x,
      y: at.y,
      z: at.z,
      vx: Math.sin(h.yaw) * h.speed,
      vy: h.vy,
      vz: Math.cos(h.yaw) * h.speed,
      facing: at.yaw,
      grounded: h.grounded,
      height: 1.81,
      state: "Ride",
      air: 0,
    });
  }
  // Turns and carries a horse on, stopping at walls and sliding along them.
  private go(h: Horse, turn: number) {
    const y = h.pos.y,
      before = h.speed;
    if (turn && footing(h.pos.x, h.pos.z, h.yaw + turn, y) !== undefined)
      h.yaw = wrap(h.yaw + turn);
    const d = h.speed / 60,
      dx = Math.sin(h.yaw) * d,
      dz = Math.cos(h.yaw) * d;
    let moved = 0,
      floor = footing(h.pos.x, h.pos.z, h.yaw, y);
    for (const [mx, mz] of [
      [dx, dz],
      [dx, 0],
      [0, dz],
    ]) {
      if (!mx && !mz) continue;
      const f = footing(h.pos.x + mx, h.pos.z + mz, h.yaw, y);
      if (f === undefined || this.jostles(h, mx, mz)) continue;
      if (h.cart && !this.follows(h, mx, mz)) continue;
      h.pos.x += mx;
      h.pos.z += mz;
      floor = f;
      moved = Math.hypot(mx, mz);
      break;
    }
    if (Math.abs(d) > 1e-6 && moved < Math.abs(d) * 0.9)
      // A glancing wall takes some of the pace; a square one, all of it.
      h.speed =
        Math.sign(before) * Math.min(Math.abs(before), moved * 60 + 0.3);
    h.travelled += moved;
    if (h.cart) this.haul(h);
    if (h === this.mine) {
      if (h.speed < 0 && moved) this.stuck -= 0.35;
      else if (!moved && Math.abs(d) > 1e-6) this.stuck++;
      else this.stuck = Math.max(0, this.stuck - (moved > 0.01 ? 4 : 0));
    }
    const under = Math.max(0, floor ?? y);
    if (h.grounded && under < y - horseTuning.step - 0.05) h.grounded = false;
    if (h.grounded) {
      h.pos.y += (under - h.pos.y) * 0.35;
      h.vy = 0;
      this.hooves(h, moved);
      return;
    }
    h.vy -= horseTuning.fall / 60;
    h.pos.y += h.vy / 60;
    if (h.vy <= 0 && h.pos.y <= under) {
      h.pos.y = under;
      h.grounded = true;
      h.vy = 0;
      this.combat.cue("land", h.pos);
    }
  }
  // Whether its cart can come after it: its bed clear of walls and trees, or
  // no further into them than it is.
  private follows(h: Horse, mx: number, mz: number) {
    const c = h.cart!,
      n = c.after(h.pos.x + mx, h.pos.z + mz, h.yaw),
      fits = (x: number, z: number, yaw: number) =>
        footing(x, z, yaw, c.pos.y + 0.1, wheels, 0.62) !== undefined;
    return fits(n.x, n.z, n.yaw) || !fits(c.pos.x, c.pos.z, c.yaw);
  }
  // Whether a move would press a horse further into another.
  private jostles(h: Horse, mx: number, mz: number) {
    const from = { x: h.pos.x + mx, z: h.pos.z + mz };
    return this.list.some((o) => {
      if (o === h) return false;
      if (o.cart && Math.abs(o.pos.y - h.pos.y) < 1.5) {
        const ahead = Math.sign(h.speed || 1) * 0.8,
          nose = (q: { x: number; z: number }) => ({
            x: q.x + Math.sin(h.yaw) * ahead,
            z: q.z + Math.cos(h.yaw) * ahead,
          }),
          then = cartGap(o, nose(from));
        if (then < 0.4 && then < cartGap(o, nose(h.pos))) return true;
      }
      if (flat(o.pos, from) > 2.6) return false;
      if (Math.abs(o.pos.y - h.pos.y) > 1.5) return false;
      let now = Infinity,
        then = Infinity;
      for (const k of body) {
        const x = Math.sin(h.yaw) * k,
          z = Math.cos(h.yaw) * k;
        now = Math.min(now, gap(o, { x: h.pos.x + x, z: h.pos.z + z }));
        then = Math.min(then, gap(o, { x: from.x + x, z: from.z + z }));
      }
      return then < 0.74 && then < now;
    });
  }
  // Hoofbeats, one a beat of the gait.
  private hooves(h: Horse, moved: number) {
    if (h === this.mine) {
      this.beat += moved;
      const v = Math.abs(h.speed),
        apart = v < 2.6 ? 0.45 : v < 6 ? 1.35 : 1.25;
      if (this.beat < apart) return;
      this.beat = 0;
      this.combat.cue("hoof", h.pos, Math.min(1, 0.4 + v * 0.05));
    }
  }
  // Nobody stands their ground before a horse at speed.
  private trample(h: Horse) {
    if (h.speed < 0.5) return;
    const patrol = this.combat.patrol!;
    for (const a of patrol.agents) {
      if (
        !a.target.hp ||
        a.inside ||
        a.mount ||
        a.climb ||
        a.roof ||
        Math.abs(a.pos.x - h.pos.x) > 3 ||
        Math.abs(a.pos.z - h.pos.z) > 3 ||
        Math.abs(a.pos.y - h.pos.y) > 1
      )
        continue;
      const q = about(h, a.pos);
      if (
        q.ahead < -0.8 ||
        q.ahead > 1 + h.speed * 0.12 ||
        Math.abs(q.right) > 0.8
      )
        continue;
      const k = (q.right < 0 ? -1 : 1) * Math.min(0.16, 0.03 + h.speed * 0.012),
        x = a.pos.x + Math.cos(h.yaw) * k,
        z = a.pos.z - Math.sin(h.yaw) * k;
      if (clearAt({ x, y: a.pos.y + 0.02, z })) {
        a.pos.x = x;
        a.pos.z = z;
        a.path = [];
        a.destination = undefined;
        a.target.body.x = x;
        a.target.body.z = z;
      }
      if (h.speed > 6 && a.role !== "Civilian")
        a.staggered = Math.max(a.staggered, 45);
      else if (a.role === "Civilian" && a.group === "Routine" && !a.thrown) {
        a.threat = { ...h.pos };
        a.enter("Avoid");
      }
    }
  }
  // Left standing out of the way, it finds its own way back to its post
  // while nobody is looking.
  private stray(h: Horse, p: Player) {
    const post = h.post!;
    if (flat(h.pos, post) < 6) return;
    if (flat(h.pos, p) < 130) {
      h.loose = 0;
      return;
    }
    if (++h.loose < 3600 || flat(post, p) < 130) return;
    h.loose = 0;
    h.pos = { x: post.x, y: groundAt(post.x, post.z), z: post.z };
    h.yaw = post.yaw;
    h.speed = 0;
    if (h.cart) {
      h.cart = new Cart(h);
      this.haul(h);
    }
  }
  // A horse going about its own business.
  private live(h: Horse, p: Player) {
    const a = h.rider;
    if (!a && h.post) this.stray(h, p);
    if (!a) {
      // Rider killed or gone, or left standing: it stays where it is.
      h.speed = Math.max(0, h.speed - 0.1);
      h.turning = 0;
      if (h.speed || !h.grounded) this.go(h, 0);
      return;
    }
    if (!a.target.hp || a.target.flash === 7) {
      // Struck, they come off, and the horse shies.
      this.unseat(h, h.id % 2 ? 1 : -1);
      if (a.target.hp) {
        a.thrown = thrownTicks;
        a.threat = { x: p.x, y: p.y, z: p.z };
      }
      h.startle();
      this.combat.cue("neigh", h.pos);
      return;
    }
    // The road's own keep it moving (src/travellers.ts).
    if (h.trek || !h.round.length) return;
    const goal = h.round[h.next],
      d = flat(h.pos, goal);
    if (d < 1.6) {
      h.next = (h.next + 1) % h.round.length;
      return;
    }
    const off = wrap(Math.atan2(goal.x - h.pos.x, goal.z - h.pos.z) - h.yaw),
      // Someone in the way ahead: it waits for them a while, and
      // then it comes on and they step aside.
      busy = !!a.talking || (h.held >= 0 && this.ahead(h, p));
    h.held = h.held < 0 ? h.held + 1 : busy ? h.held + 1 : 0;
    if (h.held > 200) h.held = a.talking ? 1 : -240;
    if (h.held < 0) this.trample(h);
    const want = busy ? 0 : Math.abs(off) > 0.8 ? 1 : h.pace,
      rate = (want < h.speed ? horseTuning.rein : 2.5) / 60;
    h.speed += Math.max(-rate, Math.min(rate, want - h.speed));
    const by = busy ? 0 : Math.max(-0.024, Math.min(0.024, off * 0.08));
    h.turning += (by * 60 - h.turning) * 0.15;
    // The round was proved clear when it set out: it needs no feeling for.
    h.yaw = wrap(h.yaw + by);
    h.pos.x += (Math.sin(h.yaw) * h.speed) / 60;
    h.pos.z += (Math.cos(h.yaw) * h.speed) / 60;
    h.travelled += h.speed / 60;
    this.carry(h);
  }
  ahead(h: Horse, p: Player) {
    const near = (q: Point) => {
      if (Math.abs(q.x - h.pos.x) > 4 || Math.abs(q.z - h.pos.z) > 4)
        return false;
      const r = about(h, q);
      return r.ahead > 0.4 && r.ahead < 3 && Math.abs(r.right) < 0.85;
    };
    if (near(p)) return true;
    if (this.list.some((o) => o !== h && near(o.pos))) return true;
    for (const list of this.combat.patrol?.crowd?.around({
      x: h.pos.x + Math.sin(h.yaw) * 2,
      z: h.pos.z + Math.cos(h.yaw) * 2,
    }) ?? [])
      if (list.some((a) => a !== h.rider && !a.mount && near(a.pos)))
        return true;
    return false;
  }
  // Nor through a cart: out by the nearest side of it.
  private fend(p: Player, c: Cart) {
    const dx = p.x - c.pos.x,
      dz = p.z - c.pos.z;
    if (Math.abs(dx) > 2.5 || Math.abs(dz) > 2.5) return;
    if (p.y > c.pos.y + 1.3 || p.y < c.pos.y - 1.5) return;
    const s = Math.sin(c.yaw),
      k = Math.cos(c.yaw),
      ahead = dx * s + dz * k,
      right = dx * k - dz * s,
      long = cartShape.long / 2 + 0.32 - Math.abs(ahead),
      wide = cartShape.wide / 2 + 0.32 - Math.abs(right);
    if (long <= 0 || wide <= 0) return;
    const a = long < wide ? Math.sign(ahead || 1) * long : 0,
      r = long < wide ? 0 : Math.sign(right || 1) * wide,
      x = p.x + a * s + r * k,
      z = p.z + a * k - r * s;
    if (!clearAt({ x, y: p.y + 0.01, z }, p.height)) return;
    p.x = x;
    p.z = z;
  }
  // Someone on foot cannot walk through one.
  private shoulder(p: Player) {
    if (p.tr.grip || p.tr.ride) return;
    const r = horseShape.radius + 0.3;
    for (const h of this.list) {
      if (h.cart) this.fend(p, h.cart);
      if (Math.abs(h.pos.x - p.x) > 2 || Math.abs(h.pos.z - p.z) > 2) continue;
      if (p.y > h.pos.y + 1.45 || p.y < h.pos.y - 1.5) continue;
      const q = about(h, p),
        along = Math.max(-horseShape.half, Math.min(horseShape.half, q.ahead)),
        dx = p.x - (h.pos.x + Math.sin(h.yaw) * along),
        dz = p.z - (h.pos.z + Math.cos(h.yaw) * along),
        d = Math.hypot(dx, dz);
      if (d >= r) continue;
      const k = d > 0.01 ? (r - d) / d : 0,
        x = p.x + (k ? dx * k : Math.cos(h.yaw) * r),
        z = p.z + (k ? dz * k : -Math.sin(h.yaw) * r);
      if (!clearAt({ x, y: p.y + 0.01, z }, p.height)) continue;
      p.x = x;
      p.z = z;
    }
  }
}
// What a rider's figure does, by the horse's pace.
// Seated at the walk, rising to the trot, sitting down to the canter and up
// off the saddle at the gallop and over a jump, each in time with the horse.
export function riderMotion(h: Horse): Motion {
  const v = Math.abs(h.speed);
  if (v < 0.3 && h.grounded) return { state: "Ride", speed: v };
  const gait = h.gait || gaitFor(v);
  return {
    state:
      !h.grounded || gait === "gallop"
        ? "RideGallop"
        : gait === "canter"
          ? "RideCanter"
          : gait === "trot"
            ? "RideTrot"
            : "RideWalk",
    speed: v,
    step: h.stride,
  };
}
export function playerRide(s?: Horses): Motion | undefined {
  if (!s?.mine) return;
  if (!s.act) return riderMotion(s.mine);
  const { kind, side, tick } = s.act;
  return {
    state:
      (kind === "mount" ? "Mount" : "Dismount") + (side < 0 ? "Left" : "Right"),
    speed: 0,
    step: tick / (kind === "mount" ? mountTicks : dismountTicks),
  };
}
