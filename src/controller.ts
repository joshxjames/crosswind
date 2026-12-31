import type { Doing, Tribe } from "./animals";
import { solids, type Box } from "./world";
import { waterAt, type WaterHere } from "./waterBody";
import { barred, steepest, terrainAt, terrainSlope } from "./terrain";
import { tick, traversal, surface, timed, rollTuning } from "./traversal";
import { powers } from "./powers";
import { anticipation, gravity, jumpTuning, ticksTo } from "./jumpArc";
export { camera } from "./camera";
export const dt = 1 / 60;
// The capsule's radius. Its round foot rests on the corner of a top it has
// walked part way off (see bounds below).
export const radius = 0.32;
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
  // Ticks in the air since leaving the ground on foot, 0 otherwise, and the
  // height the feet left from; ticks left of the front flip, how many it
  // had to begin with, and whether this airtime had one.
  air: 0,
  leave: 0,
  flip: 0,
  flipTicks: 0,
  flipped: false,
  // The flip is an aerial, a cartwheel with no hands, turning this way: 1
  // to the right, -1 to the left, 0 for a front flip.
  aerial: 0,
  // Ticks into the belly skid after diving prone.
  lie: 0,
  // Jumping (src/jumpArc.ts): ticks left of the crouch before take-off, how
  // many it had, and whether it is the walk key's short jump; the arc of the
  // jump in the air ("" for a plain fall) and the height it left from; how
  // hard the feet last came down, m/s, and ticks since (src/jumpPose.ts).
  windup: 0,
  windupTicks: 0,
  windupPrecise: false,
  arc: "" as "" | "jump" | "precise",
  arcFrom: 0,
  impact: 0,
  landed: 600,
  // A flying attack holds the speed it was carried at through the air: the
  // steering leaves it be until the feet are down.
  coast: false,
  // Swimming, how steeply the body heads down (positive) or up, radians,
  // for the figure to pitch with it.
  swimPitch: 0,
  // Ticks left of having just been turned back at the edge of the world.
  edge: 0,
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
  // Where the bow's arrow sits, relative to the player, as last drawn.
  muzzle?: () => Point | undefined;
  // Change only the render resolution, for adaptive resolution.
  scale?: (level: number) => void;
  software?: boolean;
  // Renderer counters for the telemetry panel. `gpu` asks for GPU timing.
  stats?: (gpu: boolean) => {
    // Milliseconds choosing what to draw, and drawing shadows and mirrors.
    choosing: number;
    targets: number;
    calls: number;
    meshes: number;
    active: number;
    chunks: number;
    settled: boolean;
    programs: number;
    gpu: number;
    scale: number;
    renderer: string;
  };
  programs?: () => string[];
  // Puts a group of wild animals at a place, for the picture tour.
  animals?: (tribe: Tribe, at: { x: number; z: number }, doing: Doing) => void;
  // Squirrels and birds in the trees, whether they are to mind the player,
  // and one kind for the camera to go up to, for the picture tour.
  treeLife?: (
    calm: boolean,
    close?: { kind: string; on?: string; off: number },
  ) => {
    kind: string;
    on: string;
    doing: string;
    x: number;
    y: number;
    z: number;
    up: number;
  }[];
  drawnWith?: (program: string) => string[];
  // What the scene holds and drew, for the benchmark (src/census.ts).
  census?: () => import("./census").Tally[];
  ground?: (p: Player) => number | undefined;
  // Shader programs: whether all the scene would draw about the player are
  // compiled (starting any that are not), and how many of those made are
  // ready (src/warmup.ts).
  warm?: (p: Player) => { ready: boolean; done: number; total: number };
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
// Whether someone could stand at a point, clear of everything solid.
export const clearAt = (at: Point, height = 1.81) =>
  !blocked({ ...at, height } as Player, at.y);
function slide(p: Player, axis: "x" | "z", amount: number) {
  const x = p.x,
    z = p.z,
    old = p[axis];
  p[axis] += amount;
  // Trunks, crags and the edge of the world (src/terrain.ts).
  const bar = barred(x, z, p.x, p.z, p.y, radius);
  if (bar) {
    if (bar === "edge") p.edge = 90;
    p[axis] = old;
    if (axis === "x") p.vx = 0;
    else p.vz = 0;
    return;
  }
  // A hillside is walked up as it comes.
  const rise = terrainAt(p.x, p.z);
  if (rise > p.y && !blocked(p, rise)) p.y = rise;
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
// down while the head is under. With the head under, swimming forward
// follows the view: look down and W dives, look up and it surfaces. From
// the surface a steep enough look down dives too. A river carries the
// swimmer with its current.
const afloat = 1.45,
  breathSeconds = 20;
// The view's pitch (positive looks down) turned into the angle the body
// heads down at. Near the camera's resting pitch it swims level; past that
// slack the angle grows, to `most` at the steepest look.
export const diveTuning = {
  rest: 0.2,
  slack: 0.15,
  gain: 1.6,
  most: 1.2,
  // From the surface, the angle a look down must reach to dive.
  from: 0.45,
  // How much of the current reaches a swimmer under the surface.
  undertow: 0.8,
  // The buoyancy left while swimming along the look, metres a second.
  lift: 0.2,
};
export function diveAngle(pitch: number) {
  const D = diveTuning,
    off = pitch - D.rest;
  return (
    Math.sign(off) *
    Math.min(D.most, Math.max(0, Math.abs(off) - D.slack) * D.gain)
  );
}
function swim(
  p: Player,
  keys: Set<string>,
  yaw: number,
  pool: WaterHere,
  look?: number,
) {
  const t = p.tr;
  t.swim = true;
  t.dive = t.blinked = false;
  t.roll = 0;
  p.grounded = false;
  p.height = 1.81;
  const side = +keys.has("KeyD") - +keys.has("KeyA"),
    forward = +keys.has("KeyW") - +keys.has("KeyS");
  const float = pool.surface - afloat,
    under = p.y + 1.6 < pool.surface,
    sink = keys.has("KeyC") || keys.has("Prone"),
    rise = keys.has("Space");
  const pace =
    (under ? 2.6 : 3.2) *
    (keys.has("ShiftLeft") && p.stamina > 0 && !t.carry ? 1.35 : 1) *
    (t.carry ? 0.75 : 1);
  // Swimming forward along the look, under the surface or diving from it.
  const angle = look === undefined ? 0 : diveAngle(look),
    steer =
      forward > 0 &&
      !sink &&
      !rise &&
      !t.carry &&
      look !== undefined &&
      (under || angle > diveTuning.from);
  const scale = pace / Math.max(1, Math.hypot(side, forward)),
    ahead = forward * (steer ? Math.cos(angle) : 1);
  const wantX = scale * (side * Math.cos(yaw) + ahead * Math.sin(yaw)),
    wantZ = scale * (ahead * Math.cos(yaw) - side * Math.sin(yaw));
  p.vx += (wantX - p.vx) * 0.12;
  p.vz += (wantZ - p.vz) * 0.12;
  // Water takes the speed out of a fall, then buoyancy lifts to the surface.
  const wantY = sink
    ? -2.2
    : rise
      ? 2.4
      : steer
        ? // A little lift is left, so a level stroke drifts slowly up.
          diveTuning.lift - scale * Math.sin(angle)
        : Math.max(-1.2, Math.min(1.6, (float - p.y) * 3));
  p.vy += (wantY - p.vy) * 0.14;
  // The current carries the swimmer on top of their own stroke; a little
  // less of it reaches below the surface.
  const carry = under ? diveTuning.undertow : 1;
  // Feet can find a submerged step, which is how the swimmer walks out.
  p.grounded = true;
  slide(p, "x", (p.vx + pool.flow.x * carry) * dt);
  slide(p, "z", (p.vz + pool.flow.z * carry) * dt);
  p.grounded = false;
  // The bed where the stroke arrived: a river's rises towards its banks.
  const here = waterAt(p.x, p.z, p.y);
  let bed = here ? here.floor : pool.tank ? pool.floor : terrainAt(p.x, p.z),
    next = p.y + p.vy * dt;
  for (const b of solids) {
    const span = bounds(p, b);
    if (!span) continue;
    if (span.high <= p.y + 0.3) bed = Math.max(bed, span.high);
    if (p.y <= span.low + 0.00001 && next > span.low) next = span.low;
  }
  p.y = Math.max(bed, Math.min(Math.max(float, bed), next));
  if (p.y === bed || p.y === float) p.vy = 0;
  const level = Math.hypot(p.vx, p.vz),
    moving = level > 0.4;
  if (moving) p.facing += shortest(Math.atan2(p.vx, p.vz) - p.facing) * 0.2;
  // Under the surface and on the move the body pitches with its heading.
  const pitch =
    under && moving
      ? Math.max(-1.1, Math.min(1.1, Math.atan2(-p.vy, level)))
      : 0;
  p.swimPitch += (pitch - p.swimPitch) * 0.15;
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
const headUnder = (p: Player) => {
  const w = waterAt(p.x, p.z, p.y);
  return !!w && p.y + 1.6 < w.surface;
};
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
// Rolls that can be carried off an edge into the air. A blink cuts them
// short, as it does a flip.
const airRolls = ["DiveRoll", "LandRoll", "Roll"];
function blink(p: Player, yaw: number) {
  const t = p.tr;
  const rolling = airRolls.includes(t.action);
  if (
    t.blinked ||
    (t.action && !rolling) ||
    t.dive ||
    t.carry ||
    p.stamina < blinkCost
  )
    return;
  if (rolling) {
    t.action = "";
    t.frames = 0;
  }
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw),
    from = { x: p.x, y: p.y, z: p.z };
  let moved = 0,
    y = p.y;
  for (let d = 0.1; d <= blinkRange + 1e-9; d += 0.1) {
    const at = { ...p, x: from.x + dx * d, z: from.z + dz * d };
    const was = d - 0.1,
      x0 = from.x + dx * was,
      z0 = from.z + dz * was;
    // Over a hillside the mist follows the ground.
    if (barred(x0, z0, at.x, at.z, y, radius)) break;
    y = at.y = Math.max(y, terrainAt(at.x, at.z));
    if (blocked(at, at.y)) break;
    moved = d;
    p.y = y;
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
// Off a low edge, a wall or a stall roof say, the figure front-flips on its
// own: within `window` ticks of leaving the ground on foot, once the floor
// below both where the player is and where they will be `ahead` seconds on
// is between `dropMin` and `dropMax` metres under where the feet left. Off
// anything higher it is a plain jump or fall, where a blink is the move.
// The flip is timed to the fall: done `lead` ticks before the feet land,
// but no quicker than `least` ticks nor slower than `ticks`. It is only for
// show and never changes the path, and a blink cuts it short. The roll key
// in the air flips the same way, for `ticks`, once a jump is moving at
// least `airSpeed` m/s across the ground. Either way there is one flip an
// airtime, none after a blink, and a flip still turning when the feet land
// rolls out into a landing roll.
export const flipTuning = {
  dropMin: 1.8,
  dropMax: 4.2,
  ahead: 0.5,
  window: 30,
  ticks: 40,
  least: 24,
  lead: 3,
  airSpeed: 5,
  // The roll key in the air with a sidestep key held is an aerial instead,
  // from this ground speed up.
  aerialSpeed: 2,
};
// Diving prone: the prone key (Ctrl) tapped while running on the ground.
// A low hop forwards keeping the run's speed plus `boost`, up to `top`, and
// a belly landing that keeps `impact` of the speed and skids to a stop
// against `friction`. The skid lasts at least `skid` ticks and ends slower
// than `stop`; then the player lies flat, `height` metres tall, crawling
// at `crawl`. Getting up takes `rise` ticks. Speeds in m/s, rates in m/s².
export const proneTuning = {
  // Slower than this across the ground, the key is only a crouch.
  entry: 4.5,
  hop: 4.5,
  boost: 0.5,
  top: 9.5,
  impact: 0.55,
  friction: 12,
  skid: 18,
  stop: 0.3,
  crawl: 1.2,
  height: 0.5,
  rise: 30,
  cost: 6,
};
const proneActions = ["ProneDive", "ProneLand", "Prone", "ProneRise"];
// Any part of diving prone, lying or getting up.
export const prone = (p: Player) => proneActions.includes(p.tr.action);
// The highest surface under (x, z) that is below the player's feet.
function floorUnder(
  p: Player,
  x: number,
  z: number,
  ground?: (p: Player) => number | undefined,
) {
  const at = { ...p, x, z };
  let floor = Math.max(ground?.(at) ?? -Infinity, terrainAt(x, z));
  for (const b of solids) {
    const span = bounds(at, b);
    if (span && span.high <= p.y + 0.01) floor = Math.max(floor, span.high);
  }
  return floor;
}
// Floors that move and are not among the solids, the canoes on the river:
// their height comes in through `move`'s ground probe, and `keep`, set by
// the game loop, holds a walker on the standable part after each step.
// The mover carries its rider itself, after `move` (src/riverLife.ts).
export const footing: { keep?: (p: Player) => void } = {};
// Back on the ground, holding on or swimming: the next airtime starts afresh.
function settle(p: Player) {
  p.arc = "";
  p.air = p.flip = p.aerial = 0;
  p.flipped = false;
}
export function move(
  p: Player,
  keys: Set<string>,
  yaw: number,
  jump: boolean,
  ground?: (p: Player) => number | undefined,
  // The view's pitch, positive looking down: swimming under water heads
  // where the camera looks. Left out, swimming stays level.
  pitch?: number,
) {
  if (p.tr.blink) p.tr.blink--;
  if (p.flip > 0) p.flip--;
  if (p.landed < 600) p.landed++;
  if (p.edge > 0) p.edge--;
  const wasGrounded = p.grounded;
  // Read the taps before the traversal tick records this tick's keys.
  const tap = (k: string) => keys.has(k) && !p.tr.pressed.has(k);
  const crouchTap = tap("KeyC"),
    proneTap = tap("Prone"),
    rollTap = tap("KeyF");
  const wasSliding = p.tr.action === "Slide";
  if (!wasSliding && p.slideCool > 0) p.slideCool--;
  // The prone key lets go of a ledge as crouch does.
  const held = tick(
    p,
    p.tr.grip && keys.has("Prone") ? new Set([...keys, "KeyC"]) : keys,
    yaw,
    jump,
    blocked,
  );
  // The traversal tick ends a slide that reached its longest time.
  if (wasSliding && p.tr.action !== "Slide") p.slideCool = slideTuning.cooldown;
  if (held) {
    p.coast = false;
    p.windup = 0;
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
  const water = waterAt(p.x, p.z, p.y),
    pool = water && p.y < water.surface - 1.05 ? water : undefined;
  if (pool) {
    p.coast = false;
    p.windup = 0;
    endSlide(p);
    settle(p);
    if (prone(p)) t.action = "";
    return swim(p, keys, yaw, pool, pitch);
  }
  t.swim = false;
  p.swimPitch = 0;
  breathe(p, false);
  // Already in the air, a jump press is a blink, once the mist is earned
  // (src/powers.ts). It cuts a flip short.
  if (!p.grounded && jump && powers.mist) {
    p.coast = false;
    const warps = t.warps;
    blink(p, yaw);
    if (t.warps !== warps) {
      p.flip = 0;
      // Out of the mist the body falls plainly, with no float to come.
      p.arc = "";
    }
  }
  // The roll key in the air, moving fast enough, front flips. It is only
  // for show, like the flip off a high edge, and shares its one an airtime.
  // With A or D held it is an aerial to that side, a cartwheel turned in
  // the air with the hands kept clear of the ground (src/parkourPose.ts).
  const sidestep = +keys.has("KeyD") - +keys.has("KeyA");
  if (
    rollTap &&
    !p.grounded &&
    !p.flipped &&
    !t.action &&
    !t.dive &&
    !t.carry &&
    !t.blinked &&
    Math.hypot(p.vx, p.vz) >=
      (sidestep ? flipTuning.aerialSpeed : flipTuning.airSpeed)
  ) {
    p.flip = p.flipTicks = flipTuning.ticks;
    p.flipped = true;
    p.aerial = sidestep;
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
  const P = proneTuning;
  if (
    proneTap &&
    p.grounded &&
    !t.action &&
    !t.grip &&
    !t.ride &&
    !t.dive &&
    !t.carry &&
    entry >= P.entry &&
    p.stamina >= P.cost
  ) {
    // Running or sprinting: dive forwards onto the chest.
    const v = Math.min(P.top, entry + P.boost);
    p.facing = Math.atan2(p.vx, p.vz);
    p.vx = v * Math.sin(p.facing);
    p.vz = v * Math.cos(p.facing);
    p.vy = P.hop;
    p.grounded = false;
    t.action = "ProneDive";
    t.frames = 0;
    p.lie = 0;
    p.stamina -= P.cost;
    p.recovery = 0.6;
  } else if (t.action === "Prone" && (jump || crouchTap || proneTap)) {
    // Up onto the feet given room to stand, else up into a crouch given
    // room for that, else stay down.
    if (!blocked(p, p.y, 1.81)) timed(p, "ProneRise", P.rise);
    else if (!blocked(p, p.y, 1.12)) t.action = "";
  }
  const flatDive = t.action === "ProneDive",
    skidding = t.action === "ProneLand",
    lying = t.action === "Prone",
    rising = t.action === "ProneRise";
  const sliding = t.action === "Slide";
  // Dive and landing rolls carry their speed through the roll.
  const flowing = t.action === "DiveRoll" || t.action === "LandRoll";
  const rolling = sliding || flowing || t.action === "Roll";
  const carried = Math.hypot(p.vx, p.vz);
  const beam = p.grounded && surface(p)?.feature === "beam";
  // The prone key held is a crouch, as Ctrl always was.
  const crouch =
    rolling ||
    flatDive ||
    rising ||
    keys.has("KeyC") ||
    keys.has("Prone") ||
    blocked(p, p.y, 1.81);
  p.height = lying || skidding ? P.height : crouch ? 1.12 : 1.81;
  const aiming = keys.has("Aim");
  // The walk key or aiming forces the slow walk with its short, precise
  // jumps. Otherwise the gait (src/gait.ts) says run with "Run" and sprint
  // with the sprint key, and moving without either is a walk.
  const precise = keys.has("KeyX") || aiming;
  const walking = precise || !(keys.has("Run") || keys.has("ShiftLeft"));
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
      : lying
        ? P.crawl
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
  } else if (skidding) {
    // On the chest: friction slows the skid along its line.
    const v = Math.hypot(p.vx, p.vz),
      k = v > 0 ? Math.max(0, v - P.friction * dt) / v : 0;
    p.vx *= k;
    p.vz *= k;
  } else if (rising) {
    p.vx *= 0.8;
    p.vz *= 0.8;
  } else if (!flatDive && !(p.coast && !p.grounded) && !p.windup) {
    // A prone dive keeps its line through the air, as does a flying attack.
    // Crouching to jump, the feet stay planted at the pace they had.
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
  // A jump press crouches first (src/jumpArc.ts): a moment standing, less
  // walking, none from a run. The press is kept through the crouch, and if
  // the ground goes from under the feet meanwhile they still push off.
  const press = !t.action && jump && p.grounded && !crouch && p.stamina >= 10;
  let canJump = false;
  if (p.windup > 0) {
    // Something else took over, or the crouch gave way to a real one.
    if (t.action || t.grip || t.ride || crouch || p.stamina < 10) p.windup = 0;
    else if (--p.windup <= 0 || !p.grounded) {
      p.windup = 0;
      canJump = true;
    }
  } else if (press) {
    const ticks = anticipation(carried);
    if (ticks) {
      p.windup = p.windupTicks = ticks;
      p.windupPrecise = precise;
    } else {
      p.windupTicks = 0;
      p.windupPrecise = precise;
      canJump = true;
    }
  }
  const A = jumpTuning.arcs;
  // Jumping out of a slide keeps its speed, given room to stand.
  const slideJump =
    sliding && jump && p.grounded && p.stamina >= 10 && !blocked(p, p.y, 1.81);
  if (slideJump) {
    endSlide(p);
    p.height = 1.81;
    p.vy = A.jump.speed;
    p.arc = "jump";
    p.arcFrom = p.y;
    p.grounded = false;
    p.stamina -= 10;
  }
  if (canJump) {
    const short = p.windupPrecise;
    p.arc = short ? "precise" : "jump";
    p.arcFrom = p.y;
    p.vy = A[p.arc].speed;
    if (short && moving) {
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
  // Nobody stands on a crag: the feet go from under, down the slope.
  if (p.grounded && terrainAt(p.x, p.z) >= p.y - 0.05) {
    const s = terrainSlope(p.x, p.z),
      k = Math.hypot(s.x, s.z);
    if (k > steepest) {
      slide(p, "x", (-s.x / k) * 3.5 * dt);
      slide(p, "z", (-s.z / k) * 3.5 * dt);
    }
  }
  // On a floor that moves and is not a solid, a canoe's hull, the feet
  // are kept on its free part (src/riverLife.ts `keep`).
  if (p.grounded) footing.keep?.(p);
  // A wall square across the slide stops it dead.
  if (t.action === "Slide" && Math.hypot(p.vx, p.vz) < skid * 0.5) {
    endSlide(p);
    p.vx = p.vz = 0;
  }
  const travelling = Math.hypot(p.vx, p.vz) > 0.1;
  if (aiming || travelling) {
    const delta = (aiming ? yaw : Math.atan2(p.vx, p.vz)) - p.facing;
    // Lying down, the body turns slowly to the way it crawls.
    p.facing +=
      Math.atan2(Math.sin(delta), Math.cos(delta)) * (lying ? 0.08 : 0.26);
  }
  if ((sprint && travelling && p.grounded) || canJump || slideJump) {
    if (!canJump && !slideJump) p.stamina = Math.max(0, p.stamina - 22 * dt);
    p.recovery = 0.65;
    if (p.stamina <= 0) p.exhausted = true;
  } else if ((p.recovery -= dt) <= 0)
    p.stamina = Math.min(100, p.stamina + 17 * dt);

  // Plain gravity, or a jump's arc with its float at the top.
  p.vy -= gravity(p.arc, p.vy, p.y, p.arcFrom) * dt;
  let next = p.y + p.vy * dt;
  let floor = Math.max(ground?.(p) ?? -Infinity, terrainAt(p.x, p.z));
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
  if (p.grounded) t.blinked = p.coast = false;
  if (p.grounded) {
    const impact = -p.vy;
    p.y = floor;
    // Every landing is taken on bent knees, as deep as it was hard.
    if (!wasGrounded) {
      p.impact = impact;
      p.landed = 0;
    }
    // Still turning over in a flip when the feet land: roll out of it,
    // from any height a running landing roll takes.
    const flipRoll =
      p.flip > 0 &&
      !t.action &&
      !t.dive &&
      !t.carry &&
      impact <= rollTuning.landMax &&
      Math.hypot(p.vx, p.vz) > rollTuning.landSpeed &&
      !softUnder(p);
    if (t.action === "ProneDive") {
      // Down on the chest. A fall hurts as much as it would on the feet,
      // and the skid keeps part of the speed.
      p.health = Math.max(
        0,
        p.health - Math.ceil(Math.max(0, impact - 12) * 13),
      );
      t.action = "ProneLand";
      p.lie = 0;
      p.vx *= P.impact;
      p.vz *= P.impact;
      t.roll = 0;
    } else if (impact > 4 || flipRoll) {
      const soft = !flipRoll && softUnder(p);
      const brace = !flipRoll && t.roll > 0 && !soft;
      // Coming down from a moderate height on the move, the figure rolls
      // out of it like a tap of F would: a parkour landing that keeps its
      // speed. Bigger falls are not softened, so they stay as deadly.
      const R = rollTuning,
        diving = t.action === "DiveRoll",
        tumble =
          flipRoll ||
          (!soft &&
            !brace &&
            !t.dive &&
            !t.carry &&
            (!t.action || diving) &&
            impact >= R.landMin &&
            impact <= R.landMax &&
            Math.hypot(p.vx, p.vz) > R.landSpeed);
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
    // Left the ground on foot: watch for a drop worth a flip.
    if (wasGrounded) {
      p.air = 0;
      p.leave = p.y;
    }
    p.y = next;
    if (wasGrounded || p.air > 0) p.air++;
    const F = flipTuning;
    if (
      p.air > 0 &&
      p.air <= F.window &&
      !p.flipped &&
      !t.action &&
      !t.dive &&
      !t.blinked &&
      !t.carry
    ) {
      const below = floorUnder(p, p.x, p.z, ground),
        landing = floorUnder(
          p,
          p.x + p.vx * F.ahead,
          p.z + p.vz * F.ahead,
          ground,
        );
      const low = (floor: number) =>
        p.leave - floor >= F.dropMin && p.leave - floor <= F.dropMax;
      if (low(below) && low(landing)) {
        // Seconds until the feet reach the higher of the two floors.
        const d = Math.max(0, p.y - Math.max(below, landing)),
          left = p.arc
            ? ticksTo(p.arc, p.vy, p.y, p.arcFrom, p.y - d) / 60
            : (p.vy + Math.sqrt(p.vy * p.vy + 40 * d)) / 20;
        p.flip = p.flipTicks = Math.round(
          Math.min(F.ticks, Math.max(F.least, left * 60 - F.lead)),
        );
        p.flipped = true;
      }
    }
    // Skidding or crawling off an edge: falling flat until the ground.
    if (t.action === "ProneLand" || t.action === "Prone") {
      t.action = "ProneDive";
      p.height = 1.12;
    }
  }
  // The skid ends lying flat once it has nearly stopped.
  if (
    t.action === "ProneLand" &&
    ++p.lie >= P.skid &&
    Math.hypot(p.vx, p.vz) < P.stop
  ) {
    t.action = "Prone";
    p.vx = p.vz = 0;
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
  if (t.action === "Prone")
    p.state = Math.hypot(p.vx, p.vz) > 0.1 ? "ProneCrawl" : "Prone";
  else if (t.action) p.state = t.action;
  else if (t.dive) p.state = "Dive";
  else if (t.blink) p.state = "Blink";
  else if (p.flip > 0 && !p.grounded)
    p.state = p.aerial ? (p.aerial > 0 ? "AerialRight" : "Aerial") : "Flip";
  else if (beam && p.grounded) p.state = "Balance";
  else if (!p.grounded && p.vy > 0 && precise) p.state = "PrecisionJump";
  if (!p.health || p.y < -15)
    Object.assign(p, spawn(), { respawns: p.respawns + 1 });
}
