// How the mid-air blink looks, kept free of the renderer so it can be unit
// tested. The simulation moves the player at once and the camera follows,
// so the place they left is about where the camera now is. The show is
// where they arrive: mist and streaks of light rush in to a bright core,
// the core bursts in a flash and a ring of mist, and the figure grows back
// out of it.
//
// Times are seconds since the blink.
export const blinkTimes = {
  // The mist gathers into the core; the figure is not yet drawn.
  gather: 0.12,
  // Then the core bursts and the figure grows back out of it.
  grow: 0.15,
};
// Height of the body's core above the feet, where the mist gathers and
// bursts, and where the figure grows from.
export const blinkCore = 0.95;
// Scale across and up the body. The figure is taller than wide as it
// grows, a streak of light swelling into a body rather than a dwarf.
export type BlinkFigure = { wide: number; tall: number };
const clamp = (v: number) => Math.min(1, Math.max(0, v));
// Out of the core fast, overshooting a little before it settles.
export function easeOutBack(u: number, overshoot = 1.4) {
  const v = clamp(u) - 1;
  return 1 + (overshoot + 1) * v ** 3 + overshoot * v ** 2;
}
export function blinkFigure(age: number): BlinkFigure {
  const { gather, grow } = blinkTimes;
  if (age < 0 || !Number.isFinite(age)) return { wide: 1, tall: 1 };
  if (age < gather) return { wide: 0, tall: 0 };
  const u = (age - gather) / grow;
  if (u >= 1) return { wide: 1, tall: 1 };
  const s = Math.max(0, easeOutBack(u));
  return { wide: s, tall: Math.min(1.04, Math.sqrt(s)) };
}
// Where the player will be when the core bursts, from where they arrived
// and how they are moving, so the mist gathers there. Gravity in m/s², as the controller's.
export function blinkTarget(
  at: { x: number; y: number; z: number },
  v: { vx: number; vy: number; vz: number },
  gravity = 20,
) {
  const t = blinkTimes.gather;
  return {
    x: at.x + v.vx * t,
    y: at.y + v.vy * t - (gravity * t * t) / 2 + blinkCore,
    z: at.z + v.vz * t,
  };
}
