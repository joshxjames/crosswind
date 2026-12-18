import type { Player } from "./controller";
import { box, decor, solids, waters, type Box } from "./world";

// A raised water tank west of the yard, with stairs up to its rim, steps
// out of the water, a rope hanging over it and a power cell on the bottom.
const stone = "#8ca0af",
  dark = "#475f74",
  gold = "#ffcf70";
export const tank = { x: -26, z: 8, w: 8, d: 12, surface: 2.6, floor: 0 };
const rim = 2.8;
const fixtures: Box[] = [
  box(-30.2, rim / 2, 8, 0.4, rim, 12.8, stone),
  box(-21.8, rim / 2, 8, 0.4, rim, 12.8, stone),
  box(-26, rim / 2, 1.8, 8, rim, 0.4, stone),
  box(-26, rim / 2, 14.2, 8, rim, 0.4, stone),
  // Deck beside the east wall, level with the rim.
  box(-20.8, rim / 2, 9.5, 1.6, rim, 4, dark),
  // Launch platforms for the rope, south of the tank and standing in it.
  box(-26, 1.8, 0.9, 3, 3.6, 1.4, dark),
  box(-26, 1.8, 12.4, 3, 3.6, 1.6, dark),
];
for (let i = 0; i < 11; i++) {
  const h = (i + 1) * 0.25;
  fixtures.push(
    // Outside stairs up to the deck, then steps out of the water.
    box(-20.8, h / 2, 2.25 + i * 0.5, 1.6, h, 0.5, stone),
    box(-22.6, h / 2, 13.75 - i * 0.5, 1.2, h, 0.5, stone),
  );
}
// Where the carried cell belongs.
export const pedestal = box(-19, 0.4, 5, 0.8, 0.8, 0.8, dark);
fixtures.push(pedestal);
const cellStart = { x: -28.5, y: 0.25, z: 9 };
// The carried object. It is drawn but is not a collision box.
export const cell = {
  box: box(cellStart.x, cellStart.y, cellStart.z, 0.4, 0.5, 0.4, gold),
  held: false,
  placed: false,
};
const trim = [
  box(-25.2, 9.6, 6.5, 11.4, 0.2, 0.2, dark),
  box(-30.8, 4.8, 6.5, 0.25, 9.6, 0.25, dark),
  box(-19.6, 4.8, 6.5, 0.25, 9.6, 0.25, dark),
  box(pedestal.x, 0.82, pedestal.z, 0.5, 0.04, 0.5, gold),
];
export function installPool() {
  for (const b of fixtures) if (!solids.includes(b)) solids.push(b);
  for (const b of trim) if (!decor.includes(b)) decor.push(b);
  if (!waters.includes(tank)) waters.push(tank);
}
export function resetPool() {
  Object.assign(cell.box, cellStart);
  cell.held = cell.placed = false;
  wasLifting = false;
}
let wasLifting = false;
const reach = 1.5;
// Pick the cell up or put it down with the lift key. Returns "delivered"
// on the tick it is set on the pedestal.
export function stepCarry(p: Player, keys: Set<string>) {
  const lift = keys.has("KeyL"),
    tap = lift && !wasLifting;
  wasLifting = lift;
  const b = cell.box;
  if (cell.held && (p.tr.grip || p.tr.ride || !p.health)) drop(p);
  if (tap && !cell.placed) {
    if (cell.held) {
      drop(p);
      if (Math.hypot(b.x - pedestal.x, b.z - pedestal.z) < reach && p.y < 1) {
        Object.assign(b, { x: pedestal.x, y: 1.09, z: pedestal.z });
        cell.placed = true;
        return "delivered" as const;
      }
    } else if (
      !p.tr.grip &&
      !p.tr.ride &&
      !p.tr.action &&
      Math.hypot(b.x - p.x, b.z - p.z) < reach &&
      Math.abs(b.y - 0.25 - p.y) < 0.6
    )
      cell.held = true;
  }
  p.tr.carry = cell.held;
  if (cell.held)
    Object.assign(b, {
      x: p.x + 0.42 * Math.sin(p.facing),
      y: p.y + 1.1,
      z: p.z + 0.42 * Math.cos(p.facing),
    });
}
// The cell comes to rest on whatever is below it, so letting go in the air
// or in the water never leaves it hanging.
function drop(p: Player) {
  cell.held = false;
  const x = p.x + 0.5 * Math.sin(p.facing),
    z = p.z + 0.5 * Math.cos(p.facing);
  let floor = 0;
  for (const s of solids) {
    if (s === cell.box || s.angle) continue;
    const top = s.y + s.h / 2;
    if (
      top <= Math.max(0, p.y) + 0.05 &&
      top > floor &&
      Math.abs(x - s.x) <= s.w / 2 &&
      Math.abs(z - s.z) <= s.d / 2
    )
      floor = top;
  }
  Object.assign(cell.box, { x, y: floor + 0.25, z });
}
// Where the lift key would set the cell down: on the pedestal if it is in
// reach, as stepCarry decides.
const onPedestal = (p: Player) =>
  Math.hypot(
    p.x + 0.5 * Math.sin(p.facing) - pedestal.x,
    p.z + 0.5 * Math.cos(p.facing) - pedestal.z,
  ) < reach && p.y < 1;
export function carryPrompt(p: Player) {
  if (cell.placed) return "";
  const b = cell.box;
  if (cell.held)
    return onPedestal(p) ? "L  Set the cell on the pedestal" : "L  Put down";
  return Math.hypot(b.x - p.x, b.z - p.z) < reach &&
    Math.abs(b.y - 0.25 - p.y) < 0.6
    ? "L  Lift power cell"
    : "";
}
