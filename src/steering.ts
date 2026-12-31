import type { Point } from "./controller";

// How townsfolk and guards turn and find their way past each other.
//
// Turning. Nobody spins on the instant: an agent has the way it faces and
// the way it means to face, and comes round to the second at a rate a
// person turns at, gathering and losing the turn smoothly. Walking, it goes
// the way it faces, so a corner is rounded rather than snapped, slowing for
// a sharp one and turning on the spot for a sharper one still. People
// turning on the spot do so at about 1.5 to 2.5 radians a second and slow
// in proportion to how tight the turn is.
//
// Passing. People look a few seconds ahead and shift their line a little
// early on, rather than stopping short of each other (Moussaid, Helbing &
// Theraulaz 2011, "How simple rules determine pedestrian behavior and crowd
// disasters", PNAS 108:6884). So an agent works out who it would come
// closest to if both kept on as they are, leans its line to the side that
// passes them, both to their own right when they meet head on, and slows
// behind someone going its way.
export const steerTuning = {
  // Fastest turn, radians a second, and how fast the turn itself builds.
  routine: 2.6,
  still: 2.3,
  alert: 5.5,
  engaged: 9,
  build: 9,
  // Heading error, radians, past which a walker stops to turn, and up to
  // which it keeps its full speed.
  halt: 1.25,
  free: 0.2,
  // Gathering and losing speed, metres a second squared.
  gather: 2.6,
  slow: 3.2,
  // Seconds and metres ahead that others are watched for, how wide a berth
  // they get between centres, the most the line is shifted for them,
  // radians, and how quickly it shifts (share a tick).
  ahead: 2.6,
  reach: 4.2,
  berth: 0.95,
  most: 0.75,
  ease: 0.09,
  // Standing room: closer than this, centre to centre, nobody steps.
  room: 0.56,
};
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

// One tick of turning from `yaw` towards `heading`, `spin` being the turn
// under way in radians a second. Comes to rest without overshooting.
export function turnTo(
  yaw: number,
  heading: number,
  spin: number,
  rate: number,
  dt = 1 / 60,
) {
  const left = wrap(heading - yaw);
  const build = steerTuning.build * Math.max(1, rate / steerTuning.routine);
  // Fast enough to get there, and no faster than it can still stop from.
  const want =
    Math.sign(left) *
    Math.min(rate, Math.sqrt(2 * build * 0.7 * Math.abs(left)));
  const next = spin + clamp(want - spin, -build * dt * 2, build * dt * 2);
  if (Math.abs(left) <= Math.abs(next) * dt || Math.abs(left) < 1e-4)
    return { yaw: heading, spin: 0 };
  return { yaw: yaw + next * dt, spin: next };
}
// The share of its speed someone keeps with this much of a turn to make.
export function corner(off: number) {
  const T = steerTuning;
  return clamp((T.halt - Math.abs(off)) / (T.halt - T.free), 0, 1);
}
// Someone to keep clear of: where they are and how they are moving.
export type Other = { x: number; z: number; vx: number; vz: number };
// How far to shift the line, radians (positive to the right), and the most
// speed there is room for, for someone at `at` making along `heading` at
// `speed`, with these others about.
export function passing(
  at: Point,
  heading: number,
  speed: number,
  others: Iterable<Other>,
) {
  const T = steerTuning,
    fx = Math.sin(heading),
    fz = Math.cos(heading);
  let shift = 0,
    worst = 0,
    room = Infinity;
  for (const o of others) {
    const dx = o.x - at.x,
      dz = o.z - at.z,
      d = Math.hypot(dx, dz);
    if (d > T.reach || d < 1e-3) continue;
    // Ahead and to the right, in the walker's own frame.
    const ahead = dx * fx + dz * fz,
      right = dx * fz - dz * fx;
    if (ahead < 0) continue;
    const rx = o.vx - fx * speed,
      rz = o.vz - fz * speed,
      closing = -(dx * rx + dz * rz),
      rel = rx * rx + rz * rz;
    if (closing > 0 && rel > 1e-4) {
      // When they would be closest, and how far apart then.
      const t = Math.min(T.ahead, closing / rel),
        mx = dx + rx * t,
        mz = dz + rz * t,
        miss = Math.hypot(mx, mz);
      if (closing / rel < T.ahead && miss < T.berth) {
        const side = mx * fz - mz * fx;
        // Past them on whichever side they would leave open; to the right
        // when it is nearly dead on, so two people meeting agree.
        const way = side > 0.12 ? -1 : 1;
        const near = 1 - t / T.ahead,
          much = (0.25 + 0.75 * near) * (1 - (miss / T.berth) * 0.7);
        if (much > worst) {
          worst = much;
          shift = way * much * T.most;
        }
      }
    }
    // Behind or up against someone in the way: no faster than they leave
    // room for.
    if (ahead > 0 && Math.abs(right) < 0.5) {
      const theirs = Math.max(0, o.vx * fx + o.vz * fz);
      room = Math.min(room, theirs + Math.max(0, d - T.room) * 1.6);
    }
  }
  return { shift, room };
}
