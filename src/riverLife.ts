import { river, riverDistance, riverZ } from "./nature";
import { current, downstream, riverWater } from "./river";
import {
  inChannel as betweenQuays,
  quarter,
  riverObstacles,
  runAt,
} from "./riverside";

// Life on the river south of the town: schools of fish holding against the
// current, and townsfolk paddling canoes up and down the stretch below the
// walls. Pure simulation at the fixed 60 Hz step; src/riverLifeVisuals.ts
// draws it.
//
// Fish swim in the water's own frame: each steers a speed through the
// water, and the current carries it on top of that, so a fish that keeps
// its place faces upstream and works for it, as fish do. They keep below
// the surface and above the bed, stay loosely with their school, follow
// the school's slowly wandering home, and dart away from a swimmer or a
// canoe that comes close. Schools far from the player only drift along
// with their home, a few times a second.
//
// Canoes run in lanes: those going down the river ride the quick water
// in the middle, those coming up keep to the slower water off the south
// bank, as paddlers would. They turn round at the ends of the stretch,
// give each other room, slow behind one ahead, and steer round what stands
// in the water: the riverside quarter's bridge piers, landing stages and
// moored boats (src/riverside.ts `riverObstacles`), keeping between its
// quays. A swimmer who meets a hull is pushed off it; one deep enough
// passes under. Fish keep to their side of the quarter's water gates,
// whose grilles boats pass over.

// The stretch of river the canoes ply, in x (the river runs east to west):
// from the open river west of the riverside quarter to its east wall.
export const stretch = { west: -215, east: 214 };
export { riverObstacles };
// The water each school keeps to: below the quarter, and inside it.
export const reaches: [number, number][] = [
  [-235, quarter.x0],
  [quarter.x0, quarter.x1],
];

export const fishTuning = {
  schools: 8,
  // Fish in a school, fewest and most.
  fewest: 5,
  most: 12,
  // Metres per second through the water: cruising, and darting off.
  cruise: 1.9,
  dart: 3.8,
  // Within this of a swimmer, and of a canoe, a fish takes fright, and
  // stays frightened this many seconds.
  scareSwimmer: 4.5,
  scareCanoe: 3.2,
  fright: 1.6,
  // Kept this far under the surface and above the bed.
  under: 0.22,
  above: 0.14,
  // Water shallower than this is left for deeper.
  shallowest: 0.55,
  // Schools further than this from the player only drift with their home,
  // stepped every `lazy` ticks.
  near: 75,
  lazy: 12,
};
export const canoeTuning = {
  count: 5,
  // Paddling speed through the water, downstream and upstream.
  down: 1.25,
  up: 1.75,
  // The most a canoe turns, radians a second.
  turn: 0.55,
  // Lanes across the channel, as a share of its half width north (+) of
  // its middle: down the middle (through the Gate Bridge's middle arch),
  // up in the slack water by the south bank (through its south arch).
  downLane: 0,
  upLane: -0.66,
  // Out of the quarter the river shelves at its banks: nearer the middle.
  upOpen: -0.42,
  // Kept this far in from the bank, and in water this deep under the hull.
  bank: 3,
  draft: 0.32,
  // Room kept from another canoe, and the gap at which one slows behind
  // another going the same way.
  room: 7,
  follow: 11,
  // Strokes a second at full paddling.
  strokes: 0.75,
};
// The two hulls: a long one for two paddlers, a short one for one.
export const hulls = {
  double: { length: 5.2, beam: 0.86 },
  single: { length: 4.1, beam: 0.78 },
};

export type Fish = {
  x: number;
  y: number;
  z: number;
  // Velocity through the water, m/s.
  vx: number;
  vy: number;
  vz: number;
  // Heading and its turn rate (for the silver flash), radians a second.
  yaw: number;
  pitch: number;
  turn: number;
  // Tail beat phase, radians.
  tail: number;
  // Seconds of fright left.
  fright: number;
  size: number;
  // The bed under it, as last found.
  floor: number;
};
export type School = {
  fish: Fish[];
  // Home: where along the river, how far across, how deep (0 the bed, 1
  // the surface), and which way it drifts (+1 upstream, east).
  hx: number;
  lane: number;
  depth: number;
  drift: number;
  // Wander phase.
  phase: number;
  // Ticks owed to a school stepped lazily.
  owed: number;
  // Which of `reaches` it keeps to.
  reach: number;
};
export type Canoe = {
  id: number;
  x: number;
  z: number;
  yaw: number;
  // Paddling speed through the water.
  speed: number;
  // +1 going up the river (east), -1 going down.
  dir: 1 | -1;
  length: number;
  beam: number;
  crew: 1 | 2;
  // Paddle strokes taken, the fraction the phase of the one under way.
  stroke: number;
  // How hard the crew paddles, 0 to 1.
  effort: number;
  // Ground velocity, m/s.
  vx: number;
  vz: number;
  // Each canoe's own pace, a few percent either way.
  pace: number;
};
// Anyone in the water who may meet a canoe or frighten fish.
export type Body = { x: number; y: number; z: number; vx: number; vz: number };

// A small deterministic random source.
function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const inQuarter = (x: number) => x > quarter.x0 && x < quarter.x1;
// The open water across the river at x: between the quay faces in the
// riverside quarter, between the banks outside it.
export function channel(x: number) {
  if (inQuarter(x)) {
    const r = runAt(x);
    return { north: r.north, south: r.south };
  }
  const z = riverZ(x),
    t = downstream(x),
    half = river.half / Math.abs(t.x);
  return { north: z + half, south: z - half };
}
// Where on the river a lane is at x: a share of the channel's half width
// north of its middle, kept `bank` metres off either side.
export function lanePoint(x: number, lane: number, bank = 0) {
  const c = channel(x),
    mid = (c.north + c.south) / 2,
    half = (c.north - c.south) / 2;
  return { x, z: clamp(mid + lane * half, c.south + bank, c.north - bank) };
}
// How far a point is in from the nearer side of the channel.
export function inFrom(x: number, z: number) {
  const c = channel(x);
  if (!inQuarter(x)) return river.half - riverDistance(x, z);
  return Math.min(c.north - z, z - c.south);
}
// Water a fish can be in: the river deep enough, between the quays in the
// quarter, clear of piers and landing stages.
export function swimmable(x: number, z: number) {
  const w = riverWater(x, z);
  if (!w || w.surface - w.floor < fishTuning.shallowest) return;
  if (inQuarter(x) && !betweenQuays(x, z)) return;
  for (const o of riverObstacles)
    if (Math.hypot(x - o.x, z - o.z) < o.r + 0.15) return;
  return w;
}
const reachOf = (x: number) => reaches.findIndex(([a, b]) => x >= a && x < b);
// How deep the water is at a point, zero on dry ground.
export function depthAt(x: number, z: number) {
  const w = riverWater(x, z);
  return w ? w.surface - w.floor : 0;
}

// Closest distance between two segments in the ground plane.
export function segmentGap(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
) {
  const point = (
    px: number,
    pz: number,
    sx: number,
    sz: number,
    ex: number,
    ez: number,
  ) => {
    const ux = ex - sx,
      uz = ez - sz,
      l = ux * ux + uz * uz,
      t = l ? clamp(((px - sx) * ux + (pz - sz) * uz) / l, 0, 1) : 0;
    return Math.hypot(px - sx - ux * t, pz - sz - uz * t);
  };
  return Math.min(
    point(ax, az, cx, cz, dx, dz),
    point(bx, bz, cx, cz, dx, dz),
    point(cx, cz, ax, az, bx, bz),
    point(dx, dz, ax, az, bx, bz),
  );
}
// A canoe's keel line, bow to stern.
export function keel(c: Canoe) {
  const h = c.length / 2,
    sx = Math.sin(c.yaw) * h,
    sz = Math.cos(c.yaw) * h;
  return { bx: c.x + sx, bz: c.z + sz, sx: c.x - sx, sz: c.z - sz };
}
export function hullGap(a: Canoe, b: Canoe) {
  const p = keel(a),
    q = keel(b);
  return segmentGap(p.bx, p.bz, p.sx, p.sz, q.bx, q.bz, q.sx, q.sz);
}

export class RiverLife {
  schools: School[] = [];
  canoes: Canoe[] = [];
  time = 0;
  private rand: () => number;
  // Fewer schools may be asked for (the tests of the canoes ask for none).
  constructor(seed = 17, schools: number = fishTuning.schools) {
    this.rand = random(seed);
    const r = this.rand,
      f = fishTuning;
    for (let i = 0; i < schools; i++) {
      const hx =
          stretch.west +
          20 +
          ((i + r() * 0.6) / schools) * (stretch.east - stretch.west - 40),
        lane = (r() - 0.5) * 0.7,
        depth = 0.35 + r() * 0.3,
        school: School = {
          fish: [],
          hx,
          lane,
          depth,
          drift: r() < 0.5 ? 1 : -1,
          phase: r() * 100,
          owed: 0,
          reach: Math.max(0, reachOf(hx)),
        };
      const n = f.fewest + Math.floor(r() * (f.most - f.fewest + 1)),
        home = this.home(school);
      for (let k = 0; k < n; k++) {
        const near = swimmable(home.x + (r() - 0.5) * 3, home.z),
          x = near ? home.x + (r() - 0.5) * 3 : home.x,
          z = home.z + (r() - 0.5) * 2,
          w = swimmable(x, z) ?? riverWater(home.x, home.z)!,
          y = clamp(
            home.y + (r() - 0.5) * 0.5,
            w.floor + f.above,
            w.surface - f.under,
          );
        school.fish.push({
          x: swimmable(x, z) ? x : home.x,
          y,
          z: swimmable(x, z) ? z : home.z,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: Math.PI / 2,
          pitch: 0,
          turn: 0,
          tail: r() * 6,
          fright: 0,
          size: 0.8 + r() * 0.45,
          floor: (swimmable(x, z) ?? w).floor,
        });
      }
      this.schools.push(school);
    }
    const c = canoeTuning;
    for (let i = 0; i < c.count; i++) {
      const dir: 1 | -1 = i % 2 ? 1 : -1,
        crew: 1 | 2 = i % 3 === 2 ? 1 : 2,
        hull = crew === 2 ? hulls.double : hulls.single,
        x =
          stretch.west +
          30 +
          ((i + 0.5) / c.count) * (stretch.east - stretch.west - 60),
        at = lanePoint(
          x,
          dir < 0 ? c.downLane : inQuarter(x) ? c.upLane : c.upOpen,
          c.bank,
        ),
        t = downstream(x),
        yaw = Math.atan2(t.x * -dir, t.z * -dir);
      this.canoes.push({
        id: i,
        x: at.x,
        z: at.z,
        yaw,
        speed: dir > 0 ? c.up : c.down,
        dir,
        length: hull.length,
        beam: hull.beam,
        crew,
        stroke: r() * 4,
        effort: 1,
        vx: 0,
        vz: 0,
        pace: 0.92 + r() * 0.16,
      });
    }
  }
  // A school's home in the water now.
  home(s: School) {
    const lane = clamp(s.lane + 0.2 * Math.sin(s.phase * 0.07), -0.5, 0.5),
      p = lanePoint(s.hx, lane, 2.5),
      w = riverWater(p.x, p.z),
      y = w ? w.floor + (w.surface - w.floor) * s.depth : river.level - 1;
    return { x: p.x, y, z: p.z };
  }
  step(dt: number, body?: Body) {
    this.time += dt;
    const wet = body && inWater(body) ? body : undefined;
    for (const c of this.canoes) this.paddle(c, dt);
    this.keepApart();
    if (body) for (const c of this.canoes) pushOff(c, body);
    for (const s of this.schools) {
      const h = this.home(s),
        near =
          !body || Math.hypot(h.x - body.x, h.z - body.z) < fishTuning.near;
      if (near) {
        if (s.owed) {
          this.drift(s, s.owed * dt, false);
          s.owed = 0;
        }
        this.swim(s, dt, wet);
      } else if (++s.owed >= fishTuning.lazy) {
        this.drift(s, s.owed * dt, true);
        s.owed = 0;
      }
    }
  }
  // The home wanders: along the river with the drift, turning back at the
  // ends of the stretch, and across it. A school stepped lazily goes with
  // it, as it is.
  private drift(s: School, dt: number, carry: boolean) {
    const before = this.home(s);
    s.phase += dt;
    s.hx += s.drift * 0.14 * dt;
    const [west, east] = reaches[s.reach];
    if (s.hx > east - 12) s.drift = -1;
    if (s.hx < west + 12) s.drift = 1;
    if (!carry) return;
    const after = this.home(s);
    for (const f of s.fish) {
      const x = f.x + after.x - before.x,
        z = f.z + after.z - before.z,
        w = swimmable(x, z);
      if (!w || reachOf(x) !== s.reach) continue;
      f.x = x;
      f.z = z;
      f.floor = w.floor;
      f.y = clamp(
        f.y + after.y - before.y,
        w.floor + fishTuning.above,
        w.surface - fishTuning.under,
      );
    }
  }
  private swim(s: School, dt: number, swimmer: Body | undefined) {
    const t = fishTuning,
      r = this.rand;
    this.drift(s, dt, false);
    const home = this.home(s);
    let cx = 0,
      cy = 0,
      cz = 0,
      ax = 0,
      az = 0;
    for (const f of s.fish) {
      cx += f.x;
      cy += f.y;
      cz += f.z;
      ax += f.vx;
      az += f.vz;
    }
    const n = s.fish.length;
    cx /= n;
    cy /= n;
    cz /= n;
    ax /= n;
    az /= n;
    // Fright passes from fish to fish through the school.
    let alarm = 0;
    for (const f of s.fish) alarm = Math.max(alarm, f.fright);
    for (const f of s.fish) {
      // Where it wants to go over the ground: home, the school, room from
      // its neighbours.
      let gx = (home.x - f.x) * 0.25 + (cx - f.x) * 0.5,
        gy = (home.y - f.y) * 0.6 + (cy - f.y) * 0.4,
        gz = (home.z - f.z) * 0.25 + (cz - f.z) * 0.5;
      for (const o of s.fish) {
        if (o === f) continue;
        const dx = f.x - o.x,
          dy = f.y - o.y,
          dz = f.z - o.z,
          d = Math.hypot(dx, dy, dz);
        if (d < 0.55 && d > 1e-4) {
          const k = (0.55 - d) / d;
          gx += dx * k * 2.5;
          gy += dy * k * 1.5;
          gz += dz * k * 2.5;
        }
      }
      // A little wander of its own.
      gx += Math.sin(this.time * 0.9 + f.tail * 3) * 0.25;
      gz += Math.cos(this.time * 0.7 + f.size * 11) * 0.25;
      // Away from anything close: the swimmer, a hull, a pier.
      const threats: { x: number; y: number; z: number; r: number }[] = [];
      if (swimmer)
        threats.push({
          x: swimmer.x,
          y: swimmer.y + 0.9,
          z: swimmer.z,
          r: t.scareSwimmer,
        });
      for (const c of this.canoes)
        threats.push({
          x: c.x,
          y: river.level,
          z: c.z,
          r: t.scareCanoe + c.length / 2,
        });
      for (const o of riverObstacles)
        threats.push({ x: o.x, y: f.y, z: o.z, r: o.r + 0.6 });
      for (const q of threats) {
        const dx = f.x - q.x,
          dy = f.y - q.y,
          dz = f.z - q.z,
          d = Math.hypot(dx, dz, dy * 0.5);
        if (d < q.r) {
          f.fright = t.fright;
          const k = (t.dart * 2) / Math.max(0.3, d);
          gx += dx * k;
          gz += dz * k;
          // And down, away from the surface.
          gy -= 0.6;
        }
      }
      if (alarm > 0.5 && f.fright < alarm * 0.6) f.fright = alarm * 0.6;
      f.fright = Math.max(0, f.fright - dt);
      const scared = f.fright > 0,
        most = scared ? t.dart : t.cruise,
        ground = Math.hypot(gx, gz),
        g =
          ground > (scared ? t.dart : 0.7)
            ? (scared ? t.dart : 0.7) / ground
            : 1;
      gx *= g;
      gz *= g;
      gy = clamp(gy, -0.5, 0.5);
      // Through the water: what it wants over the ground, less the
      // current, keeping somewhat with the school's heading.
      const flow = current(f.x, f.z);
      let wx = gx - flow.x + (ax - f.vx) * 0.3,
        wz = gz - flow.z + (az - f.vz) * 0.3;
      const w = Math.hypot(wx, wz);
      if (w > most) {
        wx *= most / w;
        wz *= most / w;
      }
      const ease = Math.min(1, dt * (scared ? 9 : 2.5));
      f.vx += (wx - f.vx) * ease;
      f.vz += (wz - f.vz) * ease;
      f.vy += (gy - f.vy) * ease;
      // Moving, kept in water deep enough and off the banks.
      const nx = f.x + (f.vx + flow.x) * dt,
        nz = f.z + (f.vz + flow.z) * dt,
        water = reachOf(nx) === s.reach ? swimmable(nx, nz) : undefined;
      if (!water) {
        // Turned back towards home.
        const hx = home.x - f.x,
          hz = home.z - f.z,
          hn = Math.hypot(hx, hz) || 1;
        f.vx = (hx / hn) * t.cruise * 0.6 - flow.x;
        f.vz = (hz / hn) * t.cruise * 0.6 - flow.z;
      } else {
        f.x = nx;
        f.z = nz;
        f.floor = water.floor;
      }
      const low = f.floor + t.above,
        high = river.level - t.under;
      f.y = clamp(f.y + f.vy * dt, low, Math.max(low, high));
      if (f.y === low || f.y === high) f.vy = 0;
      // Faces the way it swims through the water.
      const speed = Math.hypot(f.vx, f.vz);
      if (speed > 0.05) {
        const want = Math.atan2(f.vx, f.vz),
          turn = wrap(want - f.yaw) * Math.min(1, dt * 8);
        f.yaw = wrap(f.yaw + turn);
        f.turn += (Math.abs(turn) / dt - f.turn) * Math.min(1, dt * 6);
      } else f.turn *= 1 - Math.min(1, dt * 6);
      f.pitch = clamp(Math.atan2(f.vy, Math.max(0.2, speed)), -0.6, 0.6);
      f.tail += dt * (5 + speed * 7 + (scared ? 8 : 0)) + r() * 0.01;
    }
  }
  private paddle(c: Canoe, dt: number) {
    const t = canoeTuning;
    // Round at the ends of the stretch.
    if (c.dir < 0 && c.x < stretch.west) c.dir = 1;
    if (c.dir > 0 && c.x > stretch.east) c.dir = -1;
    const lane = c.dir < 0 ? t.downLane : inQuarter(c.x) ? t.upLane : t.upOpen,
      ahead = c.x + c.dir * 12,
      aim = lanePoint(ahead, lane, t.bank),
      // The lane where it is too, so a quay stepping out ahead is seen.
      here = lanePoint(c.x + c.dir * 4, lane, t.bank);
    aim.z = Math.abs(here.z - aim.z) > 1.5 ? (aim.z + here.z) / 2 : aim.z;
    // Round what stands in its lane ahead: the way aimed for is moved
    // across to pass it on the side towards the middle of the channel.
    const ch = channel(c.x),
      mid = (ch.north + ch.south) / 2;
    // It aims for the point abreast of the nearest such thing, not beyond
    // it, so as not to cut the corner into it.
    let first = Infinity;
    for (let pass = 0; pass < 2; pass++)
      for (const o of riverObstacles) {
        const along = (o.x - c.x) * c.dir;
        if (along < -c.length / 2 || along > 18) continue;
        const clear = o.r + c.beam / 2 + 0.9;
        if (Math.abs(aim.z - o.z) >= clear - 0.02) continue;
        // Past on the side it is on (the canoe's own side once near), or
        // the other if there is no room between it and the bank.
        const from = along < 8 ? c.z : aim.z;
        let side = Math.sign(from - o.z) || Math.sign(mid - o.z) || 1;
        const room = (k: number) =>
          k > 0
            ? ch.north - 1.2 - (o.z + clear)
            : o.z - clear - (ch.south + 1.2);
        if (room(side) < 0 && room(-side) > room(side)) side = -side;
        aim.z = clamp(o.z + side * clear, ch.south + 1.2, ch.north - 1.2);
        first = Math.min(first, along);
      }
    if (first < Infinity)
      aim.x = c.x + c.dir * clamp(first - c.length / 2, 3, 12);
    let sx = aim.x - c.x,
      sz = aim.z - c.z;
    const sn = Math.hypot(sx, sz) || 1;
    sx /= sn;
    sz /= sn;
    // Room from other canoes, and slowing behind one ahead the same way.
    let slow = 1;
    const fx = Math.sin(c.yaw),
      fz = Math.cos(c.yaw);
    for (const o of this.canoes) {
      if (o === c) continue;
      const dx = o.x - c.x,
        dz = o.z - c.z,
        along = dx * fx + dz * fz,
        lat = dx * fz - dz * fx,
        wide = (c.beam + o.beam) / 2 + 1.4;
      // One in its way ahead: steered past on the side it is already off
      // to, harder the nearer it is, but never out of the way that is
      // clear of piers and stages. One in another lane is left be.
      if (
        along > -c.length / 2 &&
        along < t.room + c.length &&
        Math.abs(lat) < wide
      ) {
        const k =
            (1 - Math.abs(lat) / wide) *
            (1 - Math.max(0, along) / (t.room + c.length)) *
            1.6,
          away = -Math.sign(lat || 1),
          px = fz * away * k,
          pz = -fx * away * k,
          side = c.z + pz * 3;
        const blocked =
          side < ch.south + 1.6 ||
          side > ch.north - 1.6 ||
          riverObstacles.some(
            (b) =>
              Math.abs(b.x - c.x - c.dir * 3) < c.length / 2 + b.r + 1 &&
              Math.abs(b.z - side) < b.r + c.beam / 2 + 0.5,
          );
        if (!blocked) {
          sx += px;
          sz += pz;
        }
      }
      if (
        o.dir === c.dir &&
        along > 0 &&
        along < t.follow &&
        Math.abs(lat) < 2.5
      )
        slow = Math.min(slow, 0.35 + 0.65 * (along / t.follow));
    }
    // Back from the banks and the quays.
    const inside = inFrom(c.x, c.z);
    if (inside < 2) sz += Math.sign(mid - c.z) * (2 - inside) * 1.5;
    const want = Math.atan2(sx, sz),
      turn = clamp(wrap(want - c.yaw), -t.turn * dt, t.turn * dt);
    c.yaw = wrap(c.yaw + turn);
    // Easy while turning hard; full on a straight.
    const turning = Math.abs(wrap(want - c.yaw)),
      cruise =
        (c.dir > 0 ? t.up : t.down) *
        c.pace *
        slow *
        (turning > 1.2 ? 0.55 : 1);
    c.speed += (cruise - c.speed) * Math.min(1, dt * 0.8);
    c.effort = clamp(c.speed / (c.dir > 0 ? t.up : t.down), 0.3, 1.1);
    const flow = current(c.x, c.z);
    c.vx = Math.sin(c.yaw) * c.speed + flow.x;
    c.vz = Math.cos(c.yaw) * c.speed + flow.z;
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    this.inChannel(c);
    c.stroke += dt * t.strokes * c.effort;
  }
  // Never out of the channel: back across to the open water, and out of
  // anything standing in it.
  private inChannel(c: Canoe) {
    const margin = c.beam / 2 + 0.4,
      ch = channel(c.x);
    if (inQuarter(c.x)) c.z = clamp(c.z, ch.south + margin, ch.north - margin);
    else {
      const off = riverDistance(c.x, c.z),
        edge = river.half - canoeTuning.bank;
      const mid = riverZ(c.x);
      if (off > edge) c.z = mid + ((c.z - mid) * edge) / off;
      // And out of the shallows, where the bank shelves.
      for (
        let i = 0;
        i < 40 &&
        off > edge - 2.5 &&
        Math.abs(c.z - mid) > 1 &&
        depthAt(c.x, c.z) < canoeTuning.draft + 0.06;
        i++
      )
        c.z += Math.sign(mid - c.z) * 0.1;
    }
    // The hull's whole length is kept clear, not only its middle: the
    // canoe is moved by what its nearest point lacks, over again for
    // things side by side.
    for (let pass = 0; pass < 4; pass++)
      for (const o of riverObstacles) {
        if (Math.abs(o.x - c.x) > c.length / 2 + o.r + 1) continue;
        const k = keel(c),
          ux = k.sx - k.bx,
          uz = k.sz - k.bz,
          t = clamp(
            ((o.x - k.bx) * ux + (o.z - k.bz) * uz) / (ux * ux + uz * uz),
            0,
            1,
          ),
          dx = k.bx + ux * t - o.x,
          dz = k.bz + uz * t - o.z,
          d = Math.hypot(dx, dz),
          r = o.r + c.beam / 2 + 0.1;
        if (d < r && d > 1e-4) {
          c.x += (dx / d) * (r - d);
          c.z += (dz / d) * (r - d);
        }
      }
  }
  // Hulls never overlap: any two that come within their beam are put
  // apart.
  private keepApart() {
    const cs = this.canoes;
    for (let i = 0; i < cs.length; i++)
      for (let j = i + 1; j < cs.length; j++) {
        const a = cs[i],
          b = cs[j],
          need = (a.beam + b.beam) / 2 + 0.6,
          gap = hullGap(a, b);
        if (gap >= need) continue;
        let dx = a.x - b.x,
          dz = a.z - b.z;
        const d = Math.hypot(dx, dz) || 1;
        dx /= d;
        dz /= d;
        const push = (need - gap) / 2 + 0.01;
        a.x += dx * push;
        a.z += dz * push;
        b.x -= dx * push;
        b.z -= dz * push;
        this.inChannel(a);
        this.inChannel(b);
      }
  }
}

// In the river, low enough to meet a hull or frighten fish.
export function inWater(b: Body) {
  const w = riverWater(b.x, b.z);
  return !!w && b.y < w.surface - 0.3;
}
// How the swimmer meets a hull: within its outline (an ellipse, the
// swimmer's own breadth added) and at its height, they are put back on its
// edge and lose the speed they had into it, taking the canoe's along. A
// swimmer whose head is under the keel passes beneath.
export const swimmerBreadth = 0.35;
export function pushOff(c: Canoe, b: Body) {
  const w = riverWater(b.x, b.z);
  if (!w) return false;
  // The body's span against the hull's, from keel to gunwale.
  if (b.y + 1.75 < w.surface - 0.35 || b.y > w.surface + 0.3) return false;
  const fx = Math.sin(c.yaw),
    fz = Math.cos(c.yaw),
    dx = b.x - c.x,
    dz = b.z - c.z,
    along = dx * fx + dz * fz,
    side = dx * fz - dz * fx,
    a = c.length / 2 + swimmerBreadth,
    h = c.beam / 2 + swimmerBreadth,
    e = (along / a) ** 2 + (side / h) ** 2;
  if (e >= 1) return false;
  // Out to the edge along the way the ellipse is nearest, near enough.
  let nu = along / (a * a),
    nv = side / (h * h);
  const nn = Math.hypot(nu, nv);
  if (nn < 1e-6) {
    nu = 0;
    nv = 1;
  } else {
    nu /= nn;
    nv /= nn;
  }
  // From the middle along the normal until on the outline.
  const k = 1 / Math.sqrt((nu / a) ** 2 + (nv / h) ** 2),
    // A hair beyond it, so it is clear.
    s = Math.sqrt(e) / 1.0005,
    u = s > 1e-3 ? along / s : nu * k,
    v = s > 1e-3 ? side / s : nv * k;
  b.x = c.x + fx * u + fz * v;
  b.z = c.z + fz * u - fx * v;
  // World normal, and no speed into the hull beyond the canoe's own.
  const wx = fx * nu + fz * nv,
    wz = fz * nu - fx * nv,
    into = (b.vx - c.vx) * wx + (b.vz - c.vz) * wz;
  if (into < 0) {
    b.vx -= into * wx;
    b.vz -= into * wz;
  }
  return true;
}
// How a canoe rides the water when drawn: a slow bob, a roll with each
// stroke, a little yaw from side to side as the paddle pulls.
export function canoeSway(c: Canoe, time: number) {
  const stroke = c.stroke % 1,
    pull = stroke < 0.55 ? Math.sin((stroke / 0.55) * Math.PI) : 0,
    side = strokeSide(c, 0);
  return {
    lift:
      0.025 * Math.sin(time * 1.3 + c.id * 1.7) +
      0.012 * Math.sin(time * 3.1 + c.id),
    roll:
      0.025 * Math.sin(time * 0.9 + c.id * 2.3) + 0.02 * pull * side * c.effort,
    pitch: 0.012 * Math.sin(time * 1.1 + c.id * 0.6),
    yaw: 0.03 * pull * side * c.effort,
  };
}
// Which side a paddler pulls on (+1 right, -1 left) for a given stroke:
// a lone paddler changes sides every eight strokes; of two, the stern
// (seat 0) paddles on one side and the bow on the other, changing together.
export function strokeSide(c: Canoe, seat: number, stroke = c.stroke) {
  const turn = Math.floor(stroke / 8) % 2 ? -1 : 1;
  return (seat ? -1 : 1) * turn * (c.id % 2 ? -1 : 1);
}

// The river's life, shared by the game loop and the view.
export const riverLife = new RiverLife();
