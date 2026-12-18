import type { Player, Point } from "./controller";
import { solids, type Box } from "./world";
import { candidate, rideTick, type Ride } from "./rides";
import { climbGap, holds, reachUp } from "./holds";
// `hold` is the height of the ledge in the hands: the box top when unset.
type Face = { b: Box; x: number; z: number; hold?: number };
type Grip = Face & {
  kind: "wall" | "swing" | "path" | "pendulum";
  path: Point[];
  pivot: Point;
  angle: number;
  omega: number;
  reach: number;
};
export function traversal() {
  return {
    grip: null as Grip | null,
    ride: null as Ride | null,
    // The mid-air blink: used once per jump, a count of every blink for
    // the renderer and sound, where the last one started, and how many
    // more ticks it shows.
    blinked: false,
    warps: 0,
    warpFrom: null as Point | null,
    blink: 0,
    swim: false,
    carry: false,
    lock: 0,
    action: "",
    frames: 0,
    roll: 0,
    dive: false,
    pressed: new Set<string>(),
  };
}
const top = (b: Box) => b.y + b.h / 2;
export function surface(p: Player) {
  return solids.find(
    (b) =>
      Math.abs(top(b) - p.y) < 0.035 &&
      Math.abs(p.x - b.x) <= b.w / 2 + 0.1 &&
      Math.abs(p.z - b.z) <= b.d / 2 + 0.1,
  );
}
// The plane of a box's face that a grip facing (x, z) holds.
const front = (a: Box, x: number, z: number) =>
  x * a.x + z * a.z - Math.abs(x * a.w + z * a.d) / 2;
// Every hold on the wall in front: on the gripped box and on any box flush
// with it above or below at the player's position, lowest first.
function wallHolds(b: Box, p: Point, x: number, z: number) {
  const plane = front(b, x, z),
    out: { h: number; b: Box }[] = [];
  for (const a of solids) {
    if (a.angle || a.feature || a.w >= 100 || a.d >= 100) continue;
    if (Math.abs(front(a, x, z) - plane) > 0.05) continue;
    if (
      Math.abs((p.x - a.x) * z - (p.z - a.z) * x) >
      Math.abs(z * a.w + x * a.d) / 2 + 0.05
    )
      continue;
    for (const h of holds(a)) out.push({ h, b: a });
  }
  out.sort((m, n) => m.h - n.h);
  return out.filter((m, i) => !i || m.h - out[i - 1].h > 0.05);
}
// The highest hold on that wall the hands can reach from here.
function reachable(b: Box, p: Point, x: number, z: number) {
  return wallHolds(b, p, x, z)
    .filter((m) => m.h - p.y >= 0.31 && m.h - p.y <= reachUp)
    .at(-1);
}
// Another box flush with the gripped face, with a hold at the same height,
// that carries on past the end of it: the next piece of a built wall, or
// the next building along a street.
function continuing(
  b: Box,
  p: Point,
  x: number,
  z: number,
  dir: number,
  h: number,
) {
  const qx = p.x + z * dir * 0.12,
    qz = p.z - x * dir * 0.12;
  return solids.find(
    (a) =>
      a !== b &&
      !a.angle &&
      !a.feature &&
      holds(a).some((k) => Math.abs(k - h) < 0.005) &&
      Math.abs(front(a, x, z) - front(b, x, z)) < 0.005 &&
      Math.abs((qx - a.x) * z - (qz - a.z) * x) <
        Math.abs(z * a.w + x * a.d) / 2,
  );
}
// Whether there is a real drop below an edge: nothing stands within 1.6 m
// under the point just past it.
const sheer = (b: Box, out: Point) =>
  !solids.some(
    (a) =>
      a !== b &&
      top(a) < top(b) - 0.01 &&
      top(a) > top(b) - 1.6 &&
      Math.abs(out.x - a.x) <= a.w / 2 &&
      Math.abs(out.z - a.z) <= a.d / 2,
  );
const point = (p: Point, x: number, y: number, z: number) => ({
  x: p.x + x,
  y,
  z: p.z + z,
});
// The wall in front, within arm's length, with a hold in reach. With
// `blank` set, a wall at body height without a hold in reach counts too:
// that is enough to run along it.
function face(p: Player, yaw: number, blank = false) {
  let nearest = 0.93,
    result: Face | undefined;
  for (const b of solids) {
    if (
      b.angle ||
      b.feature ||
      top(b) < p.y + 0.31 ||
      b.y - b.h / 2 > p.y + reachUp
    )
      continue;
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      if (x * Math.sin(yaw) + z * Math.cos(yaw) < 0.55) continue;
      const gap =
        (b.x - p.x) * x + (b.z - p.z) * z - Math.abs(x * b.w + z * b.d) / 2;
      const side = Math.abs((p.x - b.x) * z - (p.z - b.z) * x);
      if (
        gap >= 0.28 &&
        gap < nearest &&
        side <= Math.abs(z * b.w + x * b.d) / 2 + 0.05
      ) {
        // Only a wall with a hold in reach can be grabbed.
        const hold = reachable(b, p, x, z);
        if (!hold && !(blank && b.y - b.h / 2 <= p.y + 1.8)) continue;
        nearest = gap;
        result = hold ? { x, z, b: hold.b, hold: hold.h } : { x, z, b };
      }
    }
  }
  return result;
}
// The fixture the grab key would use here. Climbing a wall takes priority
// over a distant grapple anchor.
export function fixture(p: Player, yaw: number) {
  const found = candidate(p, yaw);
  return found?.kind === "grapple" && face(p, yaw, true) ? undefined : found;
}
export function timed(p: Player, name: string, frames: number) {
  p.tr.action = name;
  p.tr.frames = frames;
  p.state = name;
}
export function tick(
  p: Player,
  keys: Set<string>,
  yaw: number,
  jump: boolean,
  blocked: (p: Player, y: number, h?: number) => boolean,
) {
  const t = p.tr,
    hold = keys.has("KeyE"),
    forward = +keys.has("KeyW") - +keys.has("KeyS"),
    side = +keys.has("KeyD") - +keys.has("KeyA");
  const tap = (k: string) => keys.has(k) && !t.pressed.has(k);
  const roll = tap("KeyF"),
    slide = tap("KeyC"),
    dive = tap("KeyV"),
    use = tap("KeyE");
  t.pressed = new Set(keys);
  t.lock = Math.max(0, t.lock - 1);
  t.roll = Math.max(0, t.roll - 1);
  if (t.frames > 0 && !--t.frames) t.action = "";
  const speed = Math.hypot(p.vx, p.vz);
  // Sweep each constrained motion in increments no larger than 4 cm.
  function advance(dest: Point, limit = Infinity) {
    const dx = dest.x - p.x,
      dy = dest.y - p.y,
      dz = dest.z - p.z;
    const distance = Math.hypot(dx, dy, dz);
    const length = Math.min(distance, limit);
    const n = Math.ceil(length / 0.04);
    for (let i = 0; i < n; i++) {
      const step = length / distance / n;
      const next = {
        ...p,
        x: p.x + dx * step,
        z: p.z + dz * step,
        y: p.y + dy * step,
      };
      if (blocked(next, next.y)) return -1;
      p.x = next.x;
      p.y = next.y;
      p.z = next.z;
    }
    return distance <= limit ? 1 : 0;
  }
  function release(vx = 0, vy = 0, vz = 0) {
    t.grip = null;
    t.lock = 12;
    p.grounded = false;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.state = vy > 0 ? "WallJump" : "Fall";
    return true;
  }
  function attach(f: Face, kind: Grip["kind"]) {
    const g: Grip = {
      ...f,
      kind,
      path: [],
      pivot: { x: p.x, y: p.y + 1.58, z: p.z },
      angle: 0,
      omega: 0,
      reach: 0,
    };
    t.grip = g;
    p.grounded = false;
    p.vx = p.vy = p.vz = 0;
    p.facing = Math.atan2(f.x, f.z);
    return g;
  }
  if (
    rideTick(p, {
      use,
      forward,
      jump,
      yaw,
      wall: use && !!face(p, yaw),
      advance,
      release,
    })
  )
    return true;
  if (p.grounded && hold && forward < 0 && !t.grip && !t.lock && !t.action) {
    const b = surface(p);
    if (b && !b.feature && !b.angle && top(b) > 1.6) {
      const x = Math.abs(Math.sin(yaw)) > 0.707 ? Math.sign(Math.sin(yaw)) : 0;
      const z = x ? 0 : Math.sign(Math.cos(yaw));
      const edge =
        Math.abs(x * b.w + z * b.d) / 2 + (p.x - b.x) * x + (p.z - b.z) * z;
      // Step out far enough to clear anything below the edge that sticks
      // out past it, such as a wall under a built roof.
      let reach = edge + 0.4;
      for (const a of solids) {
        if (a.w >= 100 || a.d >= 100 || top(a) > top(b) + 0.01) continue;
        if (top(a) < top(b) - 3.4 || a.y - a.h / 2 >= top(b)) continue;
        if (
          Math.abs((p.x - a.x) * z - (p.z - a.z) * x) >=
          Math.abs(z * a.w + x * a.d) / 2 + 0.32
        )
          continue;
        // Only what starts at the edge, not something further out.
        const centre = (a.x - p.x) * -x + (a.z - p.z) * -z,
          half = Math.abs(x * a.w + z * a.d) / 2;
        if (centre - half > edge + 0.4) continue;
        reach = Math.max(reach, centre + half + 0.34);
      }
      const out = point(p, -x * reach, p.y, -z * reach);
      // Thin roofs and floors count too, as long as the drop is real.
      if (edge >= -0.1 && edge < 0.68 && sheer(b, out)) {
        const grip = attach({ b, x, z, hold: top(b) }, "wall");
        grip.path = [out, { ...out, y: top(b) - 1.58 }];
        p.state = "ControlledDrop";
      }
    }
  }
  if (
    !t.grip &&
    hold &&
    !t.lock &&
    !t.dive &&
    !t.action &&
    p.stamina > 4 &&
    p.height > 1.7
  ) {
    const wallRun = keys.has("ShiftLeft") && !!side && speed > 3;
    const bar = solids.find(
      (b) =>
        b.feature === "bar" &&
        Math.abs(p.x - b.x) < b.w / 2 - 0.22 &&
        b.y > p.y + 1.9 &&
        Math.hypot(b.y - p.y, b.z - p.z) < 3.1,
    );
    if (bar) {
      const g = attach({ b: bar, x: 0, z: 1 }, "swing");
      g.reach = Math.hypot(bar.y - p.y, p.z - bar.z);
      g.angle = Math.atan2(p.z - bar.z, bar.y - p.y);
      g.omega = (Math.sign(Math.cos(yaw)) * Math.max(4, speed)) / g.reach;
    } else {
      const f = face(p, yaw, wallRun);
      const h0 = f && top(f.b);
      // A blank wall is only for running along.
      if (f && (f.hold !== undefined || (wallRun && h0! - p.y > 1.8))) {
        const { x, z, b } = f,
          h = top(b),
          rise = h - p.y,
          depth = Math.abs(x * b.w + z * b.d);
        const vault = p.grounded && rise <= 1.55 && depth < 1.25;
        const g = attach(f, "wall");
        if (vault) {
          g.kind = "path";
          const span = (b.x - p.x) * x + (b.z - p.z) * z + depth / 2 + 0.44;
          g.path = [
            point(p, 0, h + 0.06, 0),
            point(p, x * span, h + 0.06, z * span),
          ];
          p.state =
            speed > 7
              ? "SprintVault"
              : rise < 0.55
                ? "StepOver"
                : rise < 1.1
                  ? "LowVault"
                  : "HighVault";
        } else if (wallRun && rise > 1.8) p.state = "WallRun";
        // Reach up to the hold.
        else if (f.hold !== undefined && f.hold - 1.58 > p.y + 0.01) {
          g.path = [point(p, 0, f.hold - 1.58, 0)];
          p.state = "Climb";
        }
      }
    }
  }
  const g = t.grip;
  if (g) {
    const { x, z, b } = g;
    if (!solids.includes(b) || keys.has("KeyC") || p.stamina <= 0)
      return release();
    p.stamina = Math.max(0, p.stamina - 0.14);
    if (g.kind === "pendulum") {
      const velocity = g.omega * 1.58;
      if (jump || !hold)
        return release(
          z * velocity * Math.cos(g.angle),
          velocity * Math.sin(g.angle) + (jump ? 4 : 0),
          -x * velocity * Math.cos(g.angle),
        );
      g.omega += (-12.66 * Math.sin(g.angle) + side * 5) / 60;
      g.angle += g.omega / 60;
      if (Math.abs(g.angle) > 1.16) g.omega *= -0.85;
      const offset = 1.58 * Math.sin(g.angle);
      p.state = "LedgeSwing";
      if (
        advance(
          point(
            g.pivot,
            z * offset,
            g.pivot.y - 1.58 * Math.cos(g.angle),
            -x * offset,
          ),
        ) < 0
      )
        return release();
      return true;
    }
    if (g.kind === "swing") {
      const v = g.reach * g.omega;
      if (!hold || jump)
        return release(
          0,
          Math.sin(g.angle) * v + (jump ? 2 : 0),
          Math.cos(g.angle) * v,
        );
      g.omega +=
        (-20 * Math.sin(g.angle) + forward * 5 * Math.cos(yaw)) / g.reach / 60;
      g.angle += g.omega / 60;
      p.state = "Swing";
      if (
        Math.abs(g.angle) > 1.36 ||
        advance({
          x: p.x,
          y: b.y - g.reach * Math.cos(g.angle),
          z: b.z + g.reach * Math.sin(g.angle),
        }) < 0
      )
        return release();
      return true;
    }
    if (g.path.length) {
      const status = advance(
        g.path[0],
        p.state === "SprintVault" ? 0.18 : 0.11,
      );
      if (status < 0) return release();
      if (status === 1) g.path.shift();
      if (!g.path.length && g.kind === "path")
        return release(x * speedAfter(p.state), 0, z * speedAfter(p.state));
      return true;
    }
    if (!hold) return release();
    if (jump) {
      const lateral = side * 5;
      return release(-x * 5 + z * lateral, 8, -z * 5 - x * lateral);
    }
    const h = g.hold ?? top(b),
      hang = h - 1.58;
    if (p.state === "WallRun" && side && g.angle++ < 40) {
      if (advance(point(p, z * side * 0.11, p.y + 0.035, -x * side * 0.11)) < 0)
        return release();
      if (
        Math.abs((p.x - b.x) * z - (p.z - b.z) * x) >
        Math.abs(z * b.w + x * b.d) / 2
      ) {
        const next = continuing(b, p, x, z, side, top(b));
        if (!next) return release(z * side * 6, 2, -x * side * 6);
        g.b = next;
      }
      return true;
    }
    // Below the hold, after a wall run for instance: catch one in reach or
    // fall.
    if (p.y < hang - 0.01) {
      const caught = reachable(b, p, x, z);
      if (!caught) return release();
      g.hold = caught.h;
      g.b = caught.b;
      g.path = [point(p, 0, caught.h - 1.58, 0)];
      p.state = "Climb";
      return true;
    }
    if (side && keys.has("ShiftLeft") && p.y >= hang - 0.001 && b.h > 1.65) {
      g.kind = "pendulum";
      g.pivot = { x: p.x, y: p.y + 1.58, z: p.z };
      g.angle = 0;
      g.omega = side * 3.1;
      p.state = "LedgeSwing";
      return true;
    }
    if (side) {
      p.state = "Shimmy";
      const span = Math.abs(z * b.w + x * b.d) / 2;
      const along = ((p.x - b.x) * z - (p.z - b.z) * x) * side;
      const next = along >= span - 0.06 && continuing(b, p, x, z, side, h);
      if (next) {
        // Carry straight on across the seam.
        g.b = next;
        if (advance(point(p, z * side * 0.045, p.y, -x * side * 0.045)) < 0)
          return release();
      } else if (along >= span) {
        const tx = z * side,
          tz = -x * side;
        const corner = point(
          p,
          tx * (span + 0.4 - along),
          p.y,
          tz * (span + 0.4 - along),
        );
        g.path = [corner, point(corner, x * 0.96, p.y, z * 0.96)];
        g.x = -tx;
        g.z = -tz;
        p.facing = Math.atan2(g.x, g.z);
      } else if (
        advance(point(p, z * side * 0.045, p.y, -x * side * 0.045)) < 0
      )
        return release();
    } else if (forward > 0) {
      // Up to the next hold, if one is in reach. At the last hold, pull up
      // onto the top. A blank wall above stops the climb.
      const above = wallHolds(b, p, x, z).filter((m) => m.h > h + 0.2);
      if (above.length) {
        if (above[0].h - h > climbGap) {
          p.state = "LedgeHang";
          return true;
        }
        g.hold = above[0].h;
        g.b = above[0].b;
        g.path = [point(p, 0, above[0].h - 1.58, 0)];
        p.state = "Climb";
        p.stamina = Math.max(0, p.stamina - 5);
        return true;
      }
      const depth = Math.abs(x * b.w + z * b.d);
      const gap = (b.x - p.x) * x + (b.z - p.z) * z - depth / 2;
      g.kind = "path";
      p.state = "Mantle";
      g.path = [
        point(p, 0, h + 0.02, 0),
        point(p, x * (gap + 0.35), h + 0.02, z * (gap + 0.35)),
      ];
    } else if (forward < 0) {
      // Down to the hold below, or let go when there is none near.
      const below = wallHolds(b, p, x, z)
        .filter((m) => m.h < h - 0.2 && m.h >= 1.6)
        .at(-1);
      if (!below || h - below.h > climbGap) return release();
      g.hold = below.h;
      g.b = below.b;
      g.path = [point(p, 0, below.h - 1.58, 0)];
      p.state = "Climb";
    } else p.state = "LedgeHang";
    return true;
  }
  if (roll && !p.grounded) t.roll = 18;
  if (
    !t.action &&
    p.grounded &&
    (roll || (slide && speed > 6.5)) &&
    p.stamina >= 8
  ) {
    timed(p, roll ? "Roll" : "Slide", roll ? 25 : 36);
    p.stamina -= 8;
    p.recovery = 0.6;
    if (speed < 1) p.facing = yaw;
  }
  if (dive && !t.action && p.y > 1.6 && !t.dive && (p.grounded || p.vy > 0)) {
    p.facing = yaw;
    t.dive = true;
    p.grounded = false;
    p.vy = Math.max(2, p.vy);
    p.vx = 6 * Math.sin(yaw);
    p.vz = 6 * Math.cos(yaw);
  }
  return false;
}
function speedAfter(state: string) {
  return state === "SprintVault" ? 8 : state === "Mantle" ? 0 : 4;
}
