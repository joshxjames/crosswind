import type { Player } from "./controller";
import { box, decor, solids, type Box } from "./world";

// Interactive props: a locked vault north-west of the yard with a breakable
// window, explosive barrels, a pushable crate, and the pressure plate that
// opens the vault gate.
const wall = "#6f8496",
  roof = "#475f74";
const structure = [
  box(-29.15, 1.5, 26.5, 0.3, 3, 5.6, wall),
  box(-26.5, 1.5, 29.15, 5.6, 3, 0.3, wall),
  // South wall around a window opening.
  box(-28.25, 1.5, 23.85, 2.1, 3, 0.3, wall),
  box(-24.75, 1.5, 23.85, 2.1, 3, 0.3, wall),
  box(-26.5, 0.45, 23.85, 1.4, 0.9, 0.3, wall),
  box(-26.5, 2.95, 23.85, 1.4, 0.1, 0.3, wall),
  // East wall around the gate.
  box(-23.85, 1.5, 24.6, 0.3, 3, 1.8, wall),
  box(-23.85, 1.5, 28.4, 0.3, 3, 1.8, wall),
  box(-26.5, 3.1, 26.5, 5.9, 0.2, 5.9, roof),
];
export const glass = [box(-26.5, 1.9, 23.85, 1.4, 2, 0.08, "#9fe6f2")];
export const barrels = [
  box(-22.5, 0.55, 20.5, 0.8, 1.1, 0.8, "#c8402f"),
  box(-30, 0.55, 22, 0.8, 1.1, 0.8, "#c8402f"),
  box(-28.3, 0.55, 24.8, 0.8, 1.1, 0.8, "#c8402f"),
];
// Destructible prop bodies, in the order combat lists their targets.
export const breakables = [...glass, ...barrels];
const crateStart = { x: -21.5, y: 0.6, z: 28.5 };
export const pushables = [
  box(crateStart.x, crateStart.y, crateStart.z, 1.2, 1.2, 1.2, "#b9834d"),
];
const gateShut = 1.5,
  travel = 3.2;
export const plate = { x: -21.5, z: 23, radius: 0.75 };
export const gate = box(-23.85, gateShut, 26.5, 0.3, 3, 2, "#ffcf70");
// How far the gate has opened, 0 to 1.
export const puzzle = { open: 0, pressed: false };
const pad = box(plate.x, 0.03, plate.z, 1.6, 0.06, 1.6, "#ffcf70");
// Boxes that move during play. They are drawn each frame and have no static
// physics body.
export const shifting = [...pushables, gate];
// The space the gate moves through.
export const gateTravel = () => ({
  ...gate,
  y: gateShut - travel / 2,
  h: gate.h + travel,
});
export function installProps() {
  for (const b of [...structure, ...breakables, ...shifting])
    if (!solids.includes(b)) solids.push(b);
  if (!decor.includes(pad)) decor.push(pad);
}
export function resetProps() {
  for (const b of breakables) if (!solids.includes(b)) solids.push(b);
  Object.assign(pushables[0], crateStart);
  puzzle.open = 0;
  puzzle.pressed = false;
  gate.y = gateShut;
}
const overlaps = (a: Box, x: number, z: number, b: Box) =>
  Math.abs(x - b.x) < (a.w + b.w) / 2 - 0.001 &&
  Math.abs(z - b.z) < (a.d + b.d) / 2 - 0.001 &&
  Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 0.001;
const reach = 0.47;
// Shove a loose crate along the ground by up to (dx, dz), as a blast does.
// It goes as far as it can in short steps and stops at anything solid.
export function nudge(b: Box, dx: number, dz: number) {
  const steps = Math.ceil(Math.hypot(dx, dz) / 0.05);
  for (let i = 0; i < steps; i++) {
    const x = b.x + dx / steps,
      z = b.z + dz / steps;
    if (
      Math.abs(x) > 125 ||
      Math.abs(z) > 125 ||
      solids.some((s) => s !== b && overlaps(b, x, z, s))
    )
      return;
    b.x = x;
    b.z = z;
  }
}
// Push a crate by walking into one of its faces. Returns true while pushing.
function push(p: Player, keys: Set<string>, yaw: number) {
  const side = +keys.has("KeyD") - +keys.has("KeyA"),
    forward = +keys.has("KeyW") - +keys.has("KeyS");
  if (!p.grounded || p.tr.action || p.tr.grip || !(side || forward))
    return false;
  const length = Math.hypot(side, forward);
  const dx = (side * Math.cos(yaw) + forward * Math.sin(yaw)) / length,
    dz = (forward * Math.cos(yaw) - side * Math.sin(yaw)) / length;
  // Crates slide along one axis at a time.
  const alongX = Math.abs(dx) > Math.abs(dz);
  const sign = Math.sign(alongX ? dx : dz);
  if (Math.abs(alongX ? dx : dz) < 0.7) return false;
  for (const b of pushables) {
    if (Math.abs(p.y - (b.y - b.h / 2)) > 0.3) continue;
    const gap = alongX
      ? (b.x - p.x) * sign - b.w / 2
      : (b.z - p.z) * sign - b.d / 2;
    const off = alongX
      ? Math.abs(p.z - b.z) - b.d / 2
      : Math.abs(p.x - b.x) - b.w / 2;
    if (gap < 0.2 || gap > reach || off > 0.1) continue;
    const step = (sign * 1.8) / 60;
    const x = b.x + (alongX ? step : 0),
      z = b.z + (alongX ? 0 : step);
    // A crate with something built on it stays put.
    const loaded = solids.some(
      (s) =>
        s.built &&
        Math.abs(s.y - s.h / 2 - (b.y + b.h / 2)) < 0.01 &&
        Math.abs(s.x - b.x) < (s.w + b.w) / 2 &&
        Math.abs(s.z - b.z) < (s.d + b.d) / 2,
    );
    if (
      loaded ||
      Math.abs(x) > 125 ||
      Math.abs(z) > 125 ||
      solids.some((s) => s !== b && overlaps(b, x, z, s))
    )
      return false;
    b.x = x;
    b.z = z;
    return true;
  }
  return false;
}
// One simulation tick: pushing, the pressure plate and the gate.
export function stepProps(p: Player, keys: Set<string>, yaw: number) {
  const pushing = push(p, keys, yaw);
  const on = (x: number, z: number) =>
    Math.hypot(x - plate.x, z - plate.z) < plate.radius;
  puzzle.pressed =
    pushables.some((b) => on(b.x, b.z)) ||
    (p.grounded && p.y < 0.2 && on(p.x, p.z));
  // The gate will not close on someone standing in the gateway.
  const inGateway =
    Math.abs(p.x - gate.x) < gate.w / 2 + 0.45 &&
    Math.abs(p.z - gate.z) < gate.d / 2 + 0.1 &&
    p.y < 3;
  if (puzzle.pressed) puzzle.open = Math.min(1, puzzle.open + 1 / 45);
  else if (!inGateway) puzzle.open = Math.max(0, puzzle.open - 1 / 45);
  gate.y = gateShut - travel * puzzle.open;
  return pushing;
}
