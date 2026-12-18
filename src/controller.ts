import { solids, waters, type Box, type Water } from "./world";
import { tick, traversal, surface, timed, rollTuning } from "./traversal";
export { camera } from "./camera";
export const dt = 1 / 60;
const radius = 0.32;
export const spawn = () => ({
  x: 0,
  y: 0,
  z: -2,
  vx: 0,
  vy: 0,
  vz: 0,
  grounded: true,
  height: 1.81,
  facing: 0,
  health: 100,
  stamina: 100,
  breath: 100,
  // Ticks spent without air. Drowning costs a whole point every sixth.
  choke: 0,
  exhausted: false,
  recovery: 0,
  state: "Idle",
  tr: traversal(),
  respawns: 0,
  // Ticks before another ground slide may start.
  slideCool: 0,
  // Ticks in the air since leaving the ground on foot, 0 otherwise; ticks
  // left of the automatic front flip, and whether this airtime had one.
  air: 0,
  flip: 0,
  flipped: false,
});
export type Player = ReturnType<typeof spawn>;
export type Point = { x: number; y: number; z: number };
export type View = {
  draw: (
    p: Player,
    eye: Point,
    yaw: number,
    pitch: number,
    fov: number,
    combat: import("./combat").Combat,
    seconds?: number,
  ) => void;
  anim?: () => string;
  assets?: string;
  quality?: (q: import("./quality").Quality) => void;
  // Where the held gun's barrel ends, relative to the player, as last drawn.
  muzzle?: () => Point | undefined;
  // Change only the render resolution, for adaptive resolution.
  scale?: (level: number) => void;
  software?: boolean;
  // Renderer counters for the telemetry panel. `gpu` asks for GPU timing.
  stats?: (gpu: boolean) => {
    calls: number;
    meshes: number;
    active: number;
    chunks: number;
    gpu: number;
    scale: number;
    renderer: string;
  };
  ground?: (p: Player) => number | undefined;
  // Draw debug line segments, one colour per layer. Empty clears them.
  debug?: (shapes: import("./debugShapes").Shapes) => void;
  sync?: (build: import("./building").Builder) => void;
  dispose: () => void;
  name: string;
};

// Vertical range of capsule foot positions excluded by each solid.
// Round ends reduce contact reach at corners. Ramp height follows its inclined plane.
function bounds(p: Player, b: Box, h = p.height) {
  const side = b.cross ? p.z - b.z : p.x - b.x,
    run = b.cross ? p.x - b.x : p.z - b.z;
  const dx = Math.max(0, Math.abs(side) - b.w / 2);
  const dz = Math.max(0, Math.abs(run) - (b.d * Math.cos(b.angle)) / 2);
  const r2 = radius * radius - dx * dx - dz * dz;
  if (r2 <= 0) return;
  const inset = radius - Math.sqrt(r2);
  const centre = b.y - Math.tan(b.angle) * run;
  const half = b.h / (2 * Math.cos(b.angle));
  return { low: centre - half - h + inset, high: centre + half - inset };
}
function blocked(p: Player, y: number, h = p.height) {
  return solids.some((b) => {
    const span = bounds(p, b, h);
    return span && y > span.low + 0.00001 && y < span.high - 0.00001;
  });
}
function slide(p: Player, axis: "x" | "z", amount: number) {
  const old = p[axis];
  p[axis] += amount;
  let step = p.y;
  for (const b of solids) {
    const span = bounds(p, b);
    if (span && p.y > span.low + 0.00001 && span.high > step) step = span.high;
  }
  if (step > p.y + 0.00001) {
    if (p.grounded && step - p.y <= 0.29 && !blocked(p, step)) p.y = step;
    else {
      p[axis] = old;
      if (axis === "x") p.vx = 0;
      else p.vz = 0;
    }
  }
}
// Swimming replaces walking and falling while the player is in deep water.
// The body floats at the surface. C sinks, Space rises, and the breath runs
// down while the head is under.
const afloat = 1.45,
  breathSeconds = 20;
function swim(p: Player, keys: Set<string>, yaw: number, pool: Water) {
  const t = p.tr;
  t.swim = true;
  t.dive = t.blinked = false;
  t.roll = 0;
  p.grounded = false;
  p.height = 1.81;
  const side = +keys.has("KeyD") - +keys.has("KeyA"),
    forward = +keys.has("KeyW") - +keys.has("KeyS");
  const float = pool.surface - afloat,
    under = p.y + 1.6 < pool.surface;
  const pace =
    (under ? 2.6 : 3.2) *
    (keys.has("ShiftLeft") && p.stamina > 0 && !t.carry ? 1.35 : 1) *
    (t.carry ? 0.75 : 1);
  const scale = pace / Math.max(1, Math.hypot(side, forward));
  const wantX = scale * (side * Math.cos(yaw) + forward * Math.sin(yaw)),
    wantZ = scale * (forward * Math.cos(yaw) - side * Math.sin(yaw));
  p.vx += (wantX - p.vx) * 0.12;
  p.vz += (wantZ - p.vz) * 0.12;
  // Water takes the speed out of a fall, then buoyancy lifts to the surface.
  const wantY = keys.has("KeyC")
    ? -2.2
    : keys.has("Space")
      ? 2.4
      : Math.max(-1.2, Math.min(1.6, (float - p.y) * 3));
  p.vy += (wantY - p.vy) * 0.14;
  // Feet can find a submerged step, which is how the swimmer walks out.
  p.grounded = true;
  slide(p, "x", p.vx * dt);
  slide(p, "z", p.vz * dt);
  p.grounded = false;
  let bed = pool.floor,
    next = p.y + p.vy * dt;
  for (const b of solids) {
    const span = bounds(p, b);
    if (!span) continue;
    if (span.high <= p.y + 0.3) bed = Math.max(bed, span.high);
    if (p.y <= span.low + 0.00001 && next > span.low) next = span.low;
  }
  p.y = Math.max(bed, Math.min(Math.max(float, bed), next));
  if (p.y === bed || p.y === float) p.vy = 0;
  const moving = Math.hypot(p.vx, p.vz) > 0.4;
  if (moving) p.facing += shortest(Math.atan2(p.vx, p.vz) - p.facing) * 0.2;
  breathe(p, under);
  if (keys.has("ShiftLeft") && moving && !t.carry)
    p.stamina = Math.max(0, p.stamina - 8 * dt);
  else p.stamina = Math.min(100, p.stamina + 10 * dt);
  p.state = under ? "Underwater" : moving ? "Swim" : "Tread";
  if (!p.health) Object.assign(p, spawn(), { respawns: p.respawns + 1 });
}
// Air runs out while the head is under water, then health drains in whole
// points, ten a second, until the player surfaces or drowns.
function breathe(p: Player, under: boolean) {
  if (!under) {
    p.breath = Math.min(100, p.breath + 2);
    p.choke = 0;
    return;
  }
  p.breath = Math.max(0, p.breath - 100 / (breathSeconds * 60));
  if (!p.breath && ++p.choke % 6 === 0) p.health = Math.max(0, p.health - 1);
}
const headUnder = (p: Player) =>
  waters.some(
    (w) =>
      Math.abs(p.x - w.x) < w.w / 2 &&
      Math.abs(p.z - w.z) < w.d / 2 &&
      p.y + 1.6 < w.surface &&
      p.y > w.floor - 0.5,
  );
// A soft pad under any part of the player's footprint, not just the centre,
// matching what collision lets the player stand on.
const softUnder = (p: Player) =>
  solids.some(
    (b) =>
      b.feature === "soft" &&
      // On the rounded edge the feet settle up to 0.32 m below the top.
      b.y + b.h / 2 >= p.y - 0.035 &&
      b.y + b.h / 2 <= p.y + 0.33 &&
      Math.abs(p.x - b.x) <= b.w / 2 + radius &&
      Math.abs(p.z - b.z) <= b.d / 2 + radius,
  );
// Blink: press jump while already in the air to vanish in a mist and
// reappear up to this far ahead where the camera faces, once per jump.
// The way is swept in short steps, so it stops short of walls.
export const blinkRange = 5,
  blinkCost = 15;
function blink(p: Player, yaw: number) {
  const t = p.tr;
  if (t.blinked || t.action || t.dive || t.carry || p.stamina < blinkCost)
    return;
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw),
    from = { x: p.x, y: p.y, z: p.z };
  let moved = 0;
  for (let d = 0.1; d <= blinkRange + 1e-9; d += 0.1) {
    const at = { ...p, x: from.x + dx * d, z: from.z + dz * d };
    if (Math.abs(at.x) > 125 || Math.abs(at.z) > 125 || blocked(at, at.y))
      break;
    moved = d;
  }
  p.x = from.x + dx * moved;
  p.z = from.z + dz * moved;
  // Arrive with a little forward speed and no fall yet built up.
  p.vx = dx * 6;
  p.vz = dz * 6;
  p.vy = Math.max(p.vy, 0);
  p.facing = yaw;
  p.stamina -= blinkCost;
  p.recovery = 0.65;
  t.blinked = true;
  t.warps++;
  t.warpFrom = from;
  t.blink = 10;
}
const shortest = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// Ground slide: tap crouch while sprinting to drop low and skid. The entry
// speed is the sprint plus a boost, friction takes it down to `stop`, a
// downhill run gains speed back, and `frames` is the longest a slide lasts.
// Speeds in m/s, rates in m/s², times in ticks.
export const slideTuning = {
  boost: 1.5,
  top: 11,
  friction: 8.5,
  // Speed gained per metre of descent, as v² += 2 * downhill * drop.
  downhill: 12,
  stop: 3,
  frames: 150,
  // Radians a second the slide can be steered by the movement keys.
  steer: 1.1,
  cost: 8,
  cooldown: 30,
  // Slower than this, crouch is just a crouch.
  entry: 6.5,
};
function endSlide(p: Player) {
  if (p.tr.action !== "Slide") return;
  p.tr.action = "";
  p.tr.frames = 0;
  p.slideCool = slideTuning.cooldown;
}
// Off a high edge the figure front-flips on its own: within `window` ticks
// of leaving the ground on foot, once the floor below both where the player
// is and where they will be `ahead` seconds on is at least `drop` metres
// down. The flip lasts `ticks`. It is only for show and never changes the
// path, and a blink cuts it short.
export const flipTuning = {
  drop: 4.5,
  ahead: 0.5,
  window: 30,
  ticks: 40,
};
// The highest surface under (x, z) that is below the player's feet.
function floorUnder(
  p: Player,
  x: number,
  z: number,
  ground?: (p: Player) => number | undefined,
) {
  const at = { ...p, x, z };
  let floor = ground?.(at) ?? -Infinity;
  for (const b of solids) {
    const span = bounds(at, b);
    if (span && span.high <= p.y + 0.01) floor = Math.max(floor, span.high);
  }
  return floor;
}
// Back on the ground, holding on or swimming: the next airtime starts afresh.
function settle(p: Player) {
  p.air = p.flip = 0;
  p.flipped = false;
}
export function move(
  p: Player,
  keys: Set<string>,
  yaw: number,
  jump: boolean,
  ground?: (p: Player) => number | undefined,
) {
  if (p.tr.blink) p.tr.blink--;
  if (p.flip > 0) p.flip--;
  const wasGrounded = p.grounded;
  // Read the crouch tap before the traversal tick records this tick's keys.
  const crouchTap = keys.has("KeyC") && !p.tr.pressed.has("KeyC");
  const wasSliding = p.tr.action === "Slide";
  if (!wasSliding && p.slideCool > 0) p.slideCool--;
  const held = tick(p, keys, yaw, jump, blocked);
  // The traversal tick ends a slide that reached its longest time.
  if (wasSliding && p.tr.action !== "Slide") p.slideCool = slideTuning.cooldown;
  if (held) {
    endSlide(p);
    settle(p);
    // Holding on or riding gives the blink back for the next jump.
    p.tr.blinked = false;
    // Holding a wall or riding: not swimming, but the lungs still count.
    p.tr.swim = false;
    breathe(p, headUnder(p));
    if (!p.health) Object.assign(p, spawn(), { respawns: p.respawns + 1 });
    return;
  }
  const t = p.tr;
  // Deep enough to float: the surface is above the chest.
  const pool = waters.find(
    (w) =>
      Math.abs(p.x - w.x) < w.w / 2 &&
      Math.abs(p.z - w.z) < w.d / 2 &&
      p.y < w.surface - 1.05 &&
      p.y > w.floor - 0.5,
  );
  if (pool) {
    endSlide(p);
    settle(p);
    return swim(p, keys, yaw, pool);
  }
  t.swim = false;
  breathe(p, false);
  // Already in the air, a jump press is a blink. It cuts a flip short.
  if (!p.grounded && jump) {
    const warps = t.warps;
    blink(p, yaw);
    if (t.warps !== warps) p.flip = 0;
  }
  const side = +keys.has("KeyD") - +keys.has("KeyA");
  const forward = +keys.has("KeyW") - +keys.has("KeyS");
  const moving = !!(side || forward);
  const S = slideTuning,
    entry = Math.hypot(p.vx, p.vz);
  // Crouch tapped at sprint speed on the ground drops into a slide.
  if (
    crouchTap &&
    p.grounded &&
    !t.action &&
    !t.grip &&
    !t.ride &&
    !t.dive &&
    !t.carry &&
    p.slideCool <= 0 &&
    keys.has("ShiftLeft") &&
    !p.exhausted &&
    entry > S.entry &&
    p.stamina >= S.cost
  ) {
    const v = Math.min(S.top, entry + S.boost);
    p.vx *= v / entry;
    p.vz *= v / entry;
    p.facing = Math.atan2(p.vx, p.vz);
    t.action = "Slide";
    t.frames = S.frames;
    p.stamina -= S.cost;
    p.recovery = 0.6;
  }
  const sliding = t.action === "Slide";
  // Dive and landing rolls carry their speed through the roll.
  const flowing = t.action === "DiveRoll" || t.action === "LandRoll";
  const rolling = sliding || flowing || t.action === "Roll";
  const carried = Math.hypot(p.vx, p.vz);
  const beam = p.grounded && surface(p)?.feature === "beam";
  const crouch = rolling || keys.has("KeyC") || blocked(p, p.y, 1.81);
  p.height = crouch ? 1.12 : 1.81;
  const aiming = keys.has("Aim");
  const walking = keys.has("KeyX") || aiming;
  if (p.stamina >= 25) p.exhausted = false;
  const sprint =
    moving &&
    !crouch &&
    !walking &&
    !t.carry &&
    keys.has("ShiftLeft") &&
    !p.exhausted;
  const speed =
    t.action === "HardLand"
      ? 0
      : beam
        ? 3
        : crouch
          ? 2
          : walking
            ? 3
            : sprint
              ? 9
              : 6;
  const ahead = forward,
    pace = speed * (t.carry ? 0.75 : 1);
  const scale = pace / Math.max(1, Math.hypot(side, ahead));
  const dx = scale * (side * Math.cos(yaw) + ahead * Math.sin(yaw)) - p.vx;
  const dz = scale * (ahead * Math.cos(yaw) - side * Math.sin(yaw)) - p.vz;
  const rate = Math.min(
    1,
    ((p.grounded ? 42 : 17) * dt) / Math.max(0.00001, Math.hypot(dx, dz)),
  );
  if (sliding) {
    // Friction slows the skid. The movement keys only bend its line.
    let v = Math.hypot(p.vx, p.vz),
      heading = Math.atan2(p.vx, p.vz);
    if (moving) {
      const want = Math.atan2(
        side * Math.cos(yaw) + forward * Math.sin(yaw),
        forward * Math.cos(yaw) - side * Math.sin(yaw),
      );
      const turn = shortest(want - heading),
        most = S.steer * dt;
      heading += Math.max(-most, Math.min(most, turn));
    }
    v = Math.max(0, v - S.friction * dt);
    p.vx = v * Math.sin(heading);
    p.vz = v * Math.cos(heading);
  } else {
    p.vx += dx * rate;
    p.vz += dz * rate;
  }
  if (flowing) {
    const R = rollTuning,
      v = Math.min(
        R.top,
        Math.max(R.least, carried - (p.grounded ? R.friction * dt : 0)),
      );
    p.vx = v * Math.sin(p.facing);
    p.vz = v * Math.cos(p.facing);
  } else if (rolling && !sliding) {
    p.vx = 5.8 * Math.sin(p.facing);
    p.vz = 5.8 * Math.cos(p.facing);
  } else if (t.dive) {
    p.vx = 6 * Math.sin(p.facing);
    p.vz = 6 * Math.cos(p.facing);
  }
  const canJump = !t.action && jump && p.grounded && !crouch && p.stamina >= 10;
  // Jumping out of a slide keeps its speed, given room to stand.
  const slideJump =
    sliding && jump && p.grounded && p.stamina >= 10 && !blocked(p, p.y, 1.81);
  if (slideJump) {
    endSlide(p);
    p.height = 1.81;
    p.vy = 8;
    p.grounded = false;
    p.stamina -= 10;
  }
  if (canJump) {
    p.vy = walking ? 6.8 : 8;
    if (walking && moving) {
      p.vx = scale * (side * Math.cos(yaw) + forward * Math.sin(yaw));
      p.vz = scale * (forward * Math.cos(yaw) - side * Math.sin(yaw));
    }
    p.grounded = false;
    p.stamina -= 10;
  }
  const skid = Math.hypot(p.vx, p.vz),
    startY = p.y;
  slide(p, "x", p.vx * dt);
  slide(p, "z", p.vz * dt);
  // A wall square across the slide stops it dead.
  if (t.action === "Slide" && Math.hypot(p.vx, p.vz) < skid * 0.5) {
    endSlide(p);
    p.vx = p.vz = 0;
  }
  const travelling = Math.hypot(p.vx, p.vz) > 0.1;
  if (aiming || travelling) {
    const delta = (aiming ? yaw : Math.atan2(p.vx, p.vz)) - p.facing;
    p.facing += Math.atan2(Math.sin(delta), Math.cos(delta)) * 0.26;
  }
  if ((sprint && travelling && p.grounded) || canJump || slideJump) {
    if (!canJump && !slideJump) p.stamina = Math.max(0, p.stamina - 22 * dt);
    p.recovery = 0.65;
    if (p.stamina <= 0) p.exhausted = true;
  } else if ((p.recovery -= dt) <= 0)
    p.stamina = Math.min(100, p.stamina + 17 * dt);

  p.vy -= 20 * dt;
  let next = p.y + p.vy * dt;
  let floor = ground?.(p) ?? -Infinity;
  for (const b of solids) {
    const span = bounds(p, b);
    if (!span) continue;
    if (span.high <= p.y + 0.00001) floor = Math.max(floor, span.high);
    if (p.y <= span.low + 0.00001 && next > span.low) {
      next = span.low;
      p.vy = 0;
    }
  }
  p.grounded = p.vy <= 0 && next <= floor + (p.grounded ? 0.28 : 0);
  if (p.grounded) t.blinked = false;
  if (p.grounded) {
    const impact = -p.vy;
    p.y = floor;
    if (impact > 4) {
      const soft = softUnder(p);
      const brace = t.roll > 0 && !soft;
      // Coming down from a moderate height on the move, the figure rolls
      // out of it like a tap of F would: a parkour landing that keeps its
      // speed. Bigger falls are not softened, so they stay as deadly.
      const R = rollTuning,
        diving = t.action === "DiveRoll",
        tumble =
          !soft &&
          !brace &&
          !t.dive &&
          !t.carry &&
          (!t.action || diving) &&
          impact >= R.landMin &&
          impact <= R.landMax &&
          Math.hypot(p.vx, p.vz) > R.landSpeed;
      const damage = Math.ceil(
        Math.max(0, impact - 12) *
          13 *
          (soft ? 0.08 : brace || tumble ? 0.5 : 1),
      );
      p.health = Math.max(0, p.health - damage);
      if (soft) timed(p, "SoftLanding", 24);
      else if (brace) timed(p, "Roll", 25);
      else if (tumble) {
        // A dive roll already rolls out of its landing.
        if (!diving) {
          p.facing = Math.atan2(p.vx, p.vz);
          timed(p, "LandRoll", R.landFrames);
        }
      } else if (damage) timed(p, "HardLand", 22);
      else if (impact > 9) timed(p, "Land", 4);
      t.roll = 0;
    }
    t.dive = false;
    p.vy = 0;
    settle(p);
  } else {
    p.y = next;
    // Left the ground on foot: watch for a drop worth a flip.
    if (wasGrounded) p.air = 0;
    if (wasGrounded || p.air > 0) p.air++;
    const F = flipTuning;
    if (
      p.air > 0 &&
      p.air <= F.window &&
      !p.flipped &&
      !t.action &&
      !t.dive &&
      !t.blinked &&
      !t.carry &&
      p.y - floorUnder(p, p.x, p.z, ground) >= F.drop &&
      p.y - floorUnder(p, p.x + p.vx * F.ahead, p.z + p.vz * F.ahead, ground) >=
        F.drop
    ) {
      p.flip = F.ticks;
      p.flipped = true;
    }
  }
  if (t.action === "Slide") {
    if (!p.grounded) endSlide(p);
    else {
      // Downhill keeps the slide going, uphill takes it out sooner.
      const v = Math.hypot(p.vx, p.vz),
        after = Math.sqrt(Math.max(0, v * v + 2 * S.downhill * (startY - p.y)));
      if (v > 0) {
        p.vx *= Math.min(S.top, after) / v;
        p.vz *= Math.min(S.top, after) / v;
      }
      if (after < S.stop) endSlide(p);
    }
  }
  p.state = !p.grounded
    ? p.vy > 0
      ? "Jump"
      : "Fall"
    : crouch
      ? travelling
        ? "Sneak"
        : "Crouch"
      : !travelling
        ? "Idle"
        : sprint
          ? "Sprint"
          : walking
            ? "Walk"
            : "Run";
  if (t.action) p.state = t.action;
  else if (t.dive) p.state = "Dive";
  else if (t.blink) p.state = "Blink";
  else if (p.flip > 0 && !p.grounded) p.state = "Flip";
  else if (beam && p.grounded) p.state = "Balance";
  else if (!p.grounded && p.vy > 0 && walking) p.state = "PrecisionJump";
  if (!p.health || p.y < -15)
    Object.assign(p, spawn(), { respawns: p.respawns + 1 });
}
