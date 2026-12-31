import type { Combat } from "./combat";
import type { Player, Point } from "./controller";
import { Agent, type Patrol } from "./patrol";
import { Cart, Horse, horseTuning, saddleOf, type Coat } from "./horses";
import { along, crosswind, leeward, outOf, road, type Way } from "./realm";
import { groundAt } from "./terrain";
import { steerTuning } from "./steering";

// The road between the towns and who is on it: townsfolk on foot, on
// horseback and driving carts, on their way from the streets of one city to
// the market of the other and back again. They walk one line, kept to its
// right hand side, that is known to be clear from end to end (the tests see
// to that), so nobody has to find a way across a kilometre of moor. Shot at,
// robbed or threatened they behave as townsfolk do: they run, and once it is
// quiet they come back to the road and go on.
//
// They belong to neither town: whichever patrol is in play has them among
// its people (src/place.ts), so they are seen, drawn, hit and robbed as
// anybody else is.

export const roadTuning = {
  // How many are on the road, each way there is of going.
  walkers: 16,
  riders: 4,
  carts: 3,
  // Metres to the right of the middle of the road each keeps.
  walk: 2.05,
  ride: 1.35,
  // Speeds, metres a second.
  stroll: [1.3, 1.65] as const,
  hack: 3.4,
  haul: 2.3,
  // Ticks they stay in a town before setting off again.
  stay: [900, 2700] as const,
  // Ticks they run for when frightened.
  flight: 420,
};
// How somebody on the road is getting on. `at` is metres along the line of
// the way they are going, `way` 1 from Crosswind and -1 from Leeward.
export type Trek = {
  way: 1 | -1;
  at: number;
  side: number;
  pace: number;
  // Ticks to go of a stay in town, or of running away.
  stay: number;
  flee: number;
  held: number;
};
// Where the road's people turn round: up Crosswind's north street, and in
// Leeward's market.
const top = -27,
  streets = { from: { x: top, z: 46 }, to: { x: leeward.x, z: leeward.z - 8 } };
// The line for one way of going, `side` metres right of the middle, with how
// far along it each point is.
type Line = { points: Way[]; at: number[]; length: number };
const lines = new Map<number, Line>();
export function lineOf(way: 1 | -1, side: number): Line {
  const key = way * (1 + side);
  let line = lines.get(key);
  if (line) return line;
  const south = streets.from.z,
    north = streets.to.z,
    points: Way[] = [
      ...(way > 0
        ? [
            { x: streets.from.x + side, y: 0, z: south },
            { x: streets.from.x + side, y: 0, z: road.from - 14 },
          ]
        : [
            { x: streets.to.x - side, y: 0, z: north },
            { x: streets.to.x - side, y: 0, z: road.to + 14 },
          ]),
      ...(way > 0
        ? along(road.from, road.to, side, 6)
        : along(road.to, road.from, side, 6)),
      ...(way > 0
        ? [
            { x: streets.to.x + side, y: 0, z: road.to + 14 },
            { x: streets.to.x + side, y: 0, z: north },
          ]
        : [
            { x: streets.from.x - side, y: 0, z: road.from - 14 },
            { x: streets.from.x - side, y: 0, z: south },
          ]),
    ];
  // Through a gate the piers stand closer than the road is wide.
  for (const p of points)
    if (p.z < road.from + 4) p.x = squeeze(p.x, top);
    else if (p.z > road.to - 4 && p.z < road.to + 16)
      p.x = squeeze(p.x, leeward.x);
  const at = [0];
  for (let i = 1; i < points.length; i++)
    at.push(at[i - 1] + flat(points[i], points[i - 1]));
  line = { points, at, length: at[at.length - 1] };
  lines.set(key, line);
  return line;
}
const squeeze = (x: number, middle: number) =>
  middle + Math.max(-2.1, Math.min(2.1, x - middle));
// The point `d` metres along a line, and the way it runs there.
export function pointOn(line: Line, d: number) {
  const { points, at } = line;
  let lo = 0,
    hi = at.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (at[mid] <= d) lo = mid;
    else hi = mid;
  }
  const a = points[lo],
    b = points[hi],
    k = Math.max(0, Math.min(1, (d - at[lo]) / (at[hi] - at[lo] || 1)));
  return {
    x: a.x + (b.x - a.x) * k,
    z: a.z + (b.z - a.z) * k,
    yaw: Math.atan2(b.x - a.x, b.z - a.z),
  };
}
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Travellers {
  agents: Agent[] = [];
  private horses: { h: Horse; trek: Trek }[] = [];
  private seed = 0x3c91;
  private frame = 0;
  constructor(readonly combat: Combat) {}
  private rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  private between([lo, hi]: readonly [number, number]) {
    return lo + this.rand() * (hi - lo);
  }
  // Sets them out along the road, evenly but for a little, half each way,
  // and stands the horses and carts at the gates.
  begin() {
    const T = roadTuning,
      kinds = [
        ...Array<"walk">(T.walkers).fill("walk"),
        ...Array<"ride">(T.riders).fill("ride"),
        ...Array<"cart">(T.carts).fill("cart"),
      ],
      patrol = this.combat.patrol!,
      stable = this.combat.horses!;
    const counts = { walk: T.walkers, ride: T.riders, cart: T.carts },
      seen = { walk: 0, ride: 0, cart: 0 };
    for (const kind of kinds) {
      const n = seen[kind]++,
        way = n % 2 ? -1 : 1,
        side = kind === "walk" ? T.walk + (n % 3) * 0.25 : T.ride,
        line = lineOf(way, side),
        trek: Trek = {
          way,
          side,
          at:
            (line.length * ((n >> 1) + 0.25 + this.rand() * 0.5)) /
            Math.ceil(counts[kind] / 2),
          pace:
            kind === "walk"
              ? this.between(T.stroll)
              : kind === "ride"
                ? T.hack * (0.85 + this.rand() * 0.3)
                : T.haul,
          stay: 0,
          flee: 0,
          held: 0,
        },
        spot = pointOn(line, trek.at),
        at = { x: spot.x, y: groundAt(spot.x, spot.z), z: spot.z },
        a = new Agent("Civilian", [at, { ...at, z: at.z + way }]);
      a.trek = trek;
      a.look =
        15485863 * (n + 2) + kind.length * 7919 + (kind === "ride" ? 1 : 0);
      a.yaw = spot.yaw;
      a.state = "Patrol";
      if (kind === "walk" && this.rand() < 0.45)
        a.carry = ["prop.sack", "prop.crate", "prop.bucket"][n % 3];
      this.agents.push(a);
      patrol.agents.push(a);
      this.combat.targets.push(a.target);
      if (kind === "walk") continue;
      const h = new Horse(
        300 + this.horses.length,
        at,
        spot.yaw,
        (["bay", "dun", "chestnut", "grey", "black"] as Coat[])[
          this.horses.length % 5
        ],
      );
      if (kind === "cart") h.cart = new Cart(h);
      h.trek = true;
      h.tied = false;
      h.owner = h.rider = a;
      a.mount = h;
      stable.list.push(h);
      stable.haul(h);
      stable.carry(h);
      this.horses.push({ h, trek });
    }
    for (const s of stations)
      for (const p of s.stalls)
        stable.post(p.x, p.z, p.yaw, p.coat, p.cart);
    this.moved();
  }
  // They have come among another town's people (src/place.ts).
  moved() {
    const patrol: Patrol = this.combat.patrol!;
    patrol.travel = (a, p) => this.travel(a, p);
  }
  // The ones in the saddle or on a cart, each tick.
  step(p: Point) {
    this.frame++;
    const stable = this.combat.horses!;
    this.horses = this.horses.filter(({ h }) => h.trek && h.rider);
    for (const { h, trek } of this.horses) {
      if (trek.stay > 0) {
        h.speed = Math.max(0, h.speed - 0.05);
        if (--trek.stay <= 0) this.turn(h.rider!, trek, h);
        continue;
      }
      const line = lineOf(trek.way, trek.side),
        player = p as Player,
        busy =
          trek.held >= 0 && this.close(h.pos, p) && stable.ahead(h, player);
      trek.held = trek.held < 0 ? trek.held + 1 : busy ? trek.held + 1 : 0;
      if (trek.held > 200) trek.held = -240;
      // Reined in for a word with the player (src/parley.ts).
      const halt = !!h.rider?.talking,
        want = busy || halt ? 0 : trek.pace,
        rate = (want < h.speed ? horseTuning.rein : 2) / 60;
      h.speed += Math.max(-rate, Math.min(rate, want - h.speed));
      trek.at += h.speed / 60;
      if (trek.at >= line.length) {
        this.arrive(trek, line);
        continue;
      }
      const to = pointOn(line, trek.at),
        ahead = pointOn(line, trek.at + 2.5),
        yaw = Math.atan2(ahead.x - to.x, ahead.z - to.z),
        by = wrap(yaw - h.yaw);
      h.yaw = wrap(h.yaw + Math.max(-0.03, Math.min(0.03, by * 0.12)));
      h.turning += (by * 1.2 - h.turning) * 0.1;
      h.pos.x = to.x;
      h.pos.z = to.z;
      h.pos.y += (groundAt(to.x, to.z) - h.pos.y) * 0.3;
      h.travelled += h.speed / 60;
      stable.haul(h);
      stable.carry(h);
    }
  }
  private close = (a: { x: number; z: number }, p: Point) =>
    Math.abs(a.x - p.x) < 40 && Math.abs(a.z - p.z) < 40;
  // Someone on foot, each tick. True while the road is all they have on
  // their mind; otherwise the patrol does with them as with anyone.
  private travel(a: Agent, p: Player) {
    const t = a.trek!;
    if (a.thrown || a.target.stun || a.staggered) return false;
    a.age++;
    const near = this.close(a.pos, p);
    // Far off they need moving only now and then.
    const ticks = near ? 1 : 4;
    if (!near && (this.frame + a.look) % 4) return true;
    if (near && (this.frame + a.look) % 6 === 0) this.mind(a, t, p);
    a.noise = undefined;
    a.injured = false;
    if (t.flee > 0) {
      t.flee -= ticks;
      this.run(a, t, ticks);
      if (t.flee <= 0) {
        a.enter("Patrol");
        this.rejoin(a, t);
      }
      return true;
    }
    if (a.talking) {
      a.going = 0;
      a.state = "Idle";
      a.heading = Math.atan2(a.talking.x - a.pos.x, a.talking.z - a.pos.z);
      a.turn(steerTuning.still);
      return true;
    }
    if (t.stay > 0) {
      a.going = 0;
      if ((t.stay -= ticks) <= 0) this.turn(a, t);
      return true;
    }
    const line = lineOf(t.way, t.side),
      speed = t.pace,
      to = pointOn(line, t.at),
      off = flat(a.pos, to);
    // Off the road after a fright, back to it first.
    let step = (speed / 60) * ticks,
      x: number,
      z: number;
    if (off > 0.6) {
      const k = Math.min(1, step / off);
      x = a.pos.x + (to.x - a.pos.x) * k;
      z = a.pos.z + (to.z - a.pos.z) * k;
    } else {
      const next = pointOn(line, t.at + step);
      x = next.x;
      z = next.z;
    }
    const yaw = Math.atan2(x - a.pos.x, z - a.pos.z);
    if (near && t.held < 90 && this.barred(a, p, x, z, yaw)) {
      t.held++;
      a.going = 0;
      a.state = "Idle";
      return true;
    }
    t.held = t.held > 0 ? t.held - 1 : 0;
    a.state = "Patrol";
    if (off <= 0.6) t.at += step;
    else step = Math.min(step, off);
    a.going = speed;
    a.travelled += step;
    a.heading = yaw;
    if (near) a.turn(steerTuning.routine);
    else a.yaw = yaw;
    this.stand(a, x, z);
    if (t.at >= line.length) {
      this.arrive(t, line);
      a.state = "Idle";
    }
    return true;
  }
  private stand(a: Agent, x: number, z: number) {
    a.pos = { x, y: groundAt(x, z), z };
    Object.assign(a.target.body, { x, y: a.pos.y + 0.91, z });
  }
  // Someone or something right in front of them.
  private barred(a: Agent, p: Player, x: number, z: number, yaw: number) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      front = (o: { x: number; z: number }, room: number) => {
        const dx = o.x - x,
          dz = o.z - z;
        return (
          Math.abs(dx * c - dz * s) < 0.55 &&
          dx * s + dz * c > 0 &&
          dx * s + dz * c < room
        );
      };
    if (Math.abs(p.y - a.pos.y) < 1.2 && front(p, 1)) return true;
    return this.combat.horses!.blocking(a.pos, {
      x: x + s * 0.4,
      y: a.pos.y,
      z: z + c * 0.4,
    });
  }
  // Whether the player has given them cause to run.
  private mind(a: Agent, t: Trek, p: Player) {
    const c = this.combat,
      d = flat(a.pos, p);
    if (
      a.injured ||
      a.target.flash > 0 ||
      (a.noise && c.swing > 0) ||
      (d < (c.armed ? 7 : 3) &&
        (c.armed || c.swing > 0) &&
        c.patrol!.canSee(a, p))
    ) {
      t.flee = roadTuning.flight;
      t.stay = 0;
      a.threat = { x: p.x, y: p.y, z: p.z };
      a.enter("Retreat");
      a.threat = { x: p.x, y: p.y, z: p.z };
    }
  }
  private run(a: Agent, _: Trek, ticks: number) {
    const from = a.threat ?? a.last,
      away = Math.atan2(a.pos.x - from.x, a.pos.z - from.z),
      step = (a.profile.speed / 60) * ticks,
      open = [0, 0.7, -0.7, 1.4, -1.4]
        .map((by) => away + by)
        .find((yaw) => {
          const x = a.pos.x + Math.sin(yaw) * step * 3,
            z = a.pos.z + Math.cos(yaw) * step * 3;
          return (
            outOf(crosswind, x, z) > 0 &&
            outOf(leeward, x, z) > 0 &&
            !this.combat.horses!.blocking(a.pos, { x, y: a.pos.y, z }) &&
            Math.abs(groundAt(x, z) - a.pos.y) < step * 3 * 1.1 + 0.1
          );
        });
    if (open === undefined) {
      a.going = 0;
      return;
    }
    a.going = a.profile.speed;
    a.travelled += step;
    a.heading = open;
    a.turn(steerTuning.engaged);
    this.stand(
      a,
      a.pos.x + Math.sin(open) * step,
      a.pos.z + Math.cos(open) * step,
    );
  }
  // Back to the nearest part of the way they were going.
  private rejoin(a: Agent, t: Trek) {
    const line = lineOf(t.way, t.side);
    let best = Infinity;
    for (const [i, q] of line.points.entries()) {
      const d = flat(q, a.pos);
      if (d < best) {
        best = d;
        t.at = line.at[i];
      }
    }
  }
  private arrive(t: Trek, line: Line) {
    t.at = line.length;
    t.stay = Math.round(this.between(roadTuning.stay));
  }
  // Off again, back the way they came.
  private turn(a: Agent, t: Trek, h?: Horse) {
    t.way = t.way > 0 ? -1 : 1;
    t.at = 0;
    t.stay = 0;
    if (!h) return;
    // Out of sight of the player a cart comes about as it stands; there is
    // no room to turn one in the street.
    const to = pointOn(lineOf(t.way, t.side), 0);
    h.yaw = to.yaw;
    h.pos = { x: to.x, y: groundAt(to.x, to.z), z: to.z };
    if (h.cart) h.cart = new Cart(h);
    const at = saddleOf(h);
    a.pos = { x: at.x, y: at.y, z: at.z };
  }
}

// Where horses and carts wait to be taken, by the gates of both towns: the
// stalls along a rail, and which way each stands.
export type Stall = {
  x: number;
  z: number;
  yaw: number;
  coat: Coat;
  cart?: boolean;
};
export type Station = {
  name: string;
  x: number;
  y: number;
  z: number;
  // The way the rail runs, and the side of it the horses stand.
  yaw: number;
  stalls: Stall[];
};
function station(
  name: string,
  x: number,
  z: number,
  yaw: number,
  coats: Coat[],
): Station {
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    at = (along: number, out: number) => ({
      x: x + s * along + c * out,
      z: z + c * along - s * out,
    });
  return {
    name,
    x,
    y: groundAt(x, z),
    z,
    yaw,
    stalls: [
      // Noses to the rail.
      ...coats.map((coat, i) => ({
        ...at((i - 1) * 2.1 - 2.4, 1.65),
        yaw: yaw - Math.PI / 2,
        coat,
      })),
      // The cart stands along the way out, ready to go.
      { ...at(6.6, 2.2), yaw, coat: "bay" as Coat, cart: true },
    ],
  };
}
export const stations: Station[] = [
  station("North Gate stables", -15.5, 146, 0, ["chestnut", "grey", "black"]),
  station("West Gate stables", -152, 9.5, -Math.PI / 2, [
    "dun",
    "bay",
    "black",
  ]),
  station("East Gate stables", 152, -8.5, Math.PI / 2, [
    "grey",
    "chestnut",
    "dun",
  ]),
  station("Leeward stables", 140, 742, Math.PI, ["black", "dun", "chestnut"]),
];
