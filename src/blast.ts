import { intersect } from "./combat";
import type { Box } from "./world";
import type { Point } from "./controller";

// The push and the feel of a black powder blast, kept apart from the
// renderer so it can be tested. Black powder deflagrates rather than
// detonates: a short flash, a shove of hot gas and flung grit, and a heavy
// white cloud (over half its products are solid potassium salts).
export const blastTuning = {
  // Speed, metres a second, given to a body at the very centre. It falls off
  // with the square of (1 - distance / reach).
  push: 11,
  // The push reaches this many times the damage radius.
  reach: 1.6,
  // The share of the push and the hurt that still gets round cover.
  shelter: 0.25,
  // Within this share of the damage radius the player is thrown off the
  // feet (a hard landing); within `stagger` they reel a moment.
  down: 0.45,
  stagger: 0.8,
  // Upward share of the push, so the body lifts off and flies.
  lift: 0.45,
};
// The speed of sound, metres a second.
export const soundSpeed = 343;
// Seconds before a sound made at `at` reaches the ear.
export const travelDelay = (at: Point, ear: Point) =>
  Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z) / soundSpeed;
// True when a solid stands between the two points. Boxes holding either end
// do not count: a barrel blowing up is not cover from itself.
export function covered(from: Point, to: Point, solids: Iterable<Box>) {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    dz = to.z - from.z,
    length = Math.hypot(dx, dy, dz);
  if (length < 1e-6) return false;
  const d = { x: dx / length, y: dy / length, z: dz / length };
  for (const b of solids) {
    const k = intersect(from, d, b);
    // Starting inside a box gives zero; that box holds the blast.
    if (k > 1e-4 && k < length - 0.05) {
      // The far end inside the box: it holds the target (a crate it pushes).
      const back = intersect(to, { x: -d.x, y: -d.y, z: -d.z }, b);
      if (back > 1e-4) return true;
    }
  }
  return false;
}
export type Push = {
  // Velocity to add, metres a second.
  x: number;
  y: number;
  z: number;
  // 0 at the edge of reach, 1 at the centre, before cover.
  strength: number;
  blocked: boolean;
  // How the body takes it: "down" off its feet, "stagger" reeling, or ""
  // a shove only.
  effect: "down" | "stagger" | "";
};
// The shove a blast gives a body whose centre is at `to`.
export function blastPush(
  at: Point,
  to: Point,
  radius: number,
  solids: Iterable<Box>,
): Push {
  const T = blastTuning,
    reach = radius * T.reach;
  const dx = to.x - at.x,
    dy = to.y - at.y,
    dz = to.z - at.z,
    distance = Math.hypot(dx, dy, dz);
  const none: Push = {
    x: 0,
    y: 0,
    z: 0,
    strength: 0,
    blocked: false,
    effect: "",
  };
  if (distance >= reach) return none;
  const strength = (1 - distance / reach) ** 2,
    blocked = covered(at, to, solids),
    speed = T.push * strength * (blocked ? T.shelter : 1);
  // Level direction away from the blast, then a share upward.
  const level = Math.hypot(dx, dz);
  const ax = level > 1e-3 ? dx / level : 0,
    az = level > 1e-3 ? dz / level : 1;
  const effect = blocked
    ? ""
    : distance < radius * T.down
      ? "down"
      : distance < radius * T.stagger
        ? "stagger"
        : "";
  return {
    x: ax * speed,
    y: speed * T.lift,
    z: az * speed,
    strength,
    blocked,
    effect,
  };
}
// How hard the camera shakes for a blast `distance` metres off, 0 to 1. In
// the open it carries further; behind cover it is mostly felt through the
// ground.
export function shake(distance: number, open: boolean, reduced = false) {
  const k = Math.max(0, 1 - distance / (open ? 45 : 25)) ** 2;
  return Math.min(1, k * (open ? 1 : 0.5) * (reduced ? 0.3 : 1));
}
