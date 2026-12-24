// The movement stick on touch screens: a thumb's offset from where it went
// down becomes the movement keys gameplay already reads, and how far it is
// pushed sets the pace. No browser dependencies, so it is unit tested; the
// on-screen controls live in src/touch.ts.
export const stickTuning = {
  // Of the stick's reach: under `dead` nothing moves, past `run` the player
  // runs and past `sprint` sprints.
  dead: 0.2,
  run: 0.62,
  sprint: 0.94,
  // A key is down when the push points within about 67 degrees of it, so
  // diagonals press two keys and the four main directions one.
  lean: 0.38,
};
export type Pace = "still" | "walk" | "run" | "sprint";
// x to the right and y down the screen, in reaches of the stick; a push past
// the rim counts as at the rim.
export function stickKeys(x: number, y: number) {
  const T = stickTuning,
    length = Math.min(1, Math.hypot(x, y));
  if (length < T.dead) return { keys: [] as string[], pace: "still" as Pace };
  const ux = x / Math.hypot(x, y),
    uy = y / Math.hypot(x, y);
  const keys: string[] = [];
  if (-uy > T.lean) keys.push("KeyW");
  if (uy > T.lean) keys.push("KeyS");
  if (-ux > T.lean) keys.push("KeyA");
  if (ux > T.lean) keys.push("KeyD");
  const pace: Pace =
    length >= T.sprint ? "sprint" : length >= T.run ? "run" : "walk";
  return { keys, pace };
}
// The tokens a pace adds to what the gait passes to gameplay
// (src/gait.ts): "Run" while running, and the sprint key's own token too
// while sprinting.
export function paceTokens(pace: Pace) {
  return pace === "sprint"
    ? ["Run", "ShiftLeft"]
    : pace === "run"
      ? ["Run"]
      : [];
}
