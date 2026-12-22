// The pace the player moves at, chosen with the one sprint key. Moving with
// no key is a walk. A tap of the key (down and up inside `tap` ticks) turns
// running on, and another tap turns it off. Holding the key past `tap`
// ticks sprints for as long as it stays down, and letting go of a sprint
// leaves the player running. Stopping for longer than `rest` ticks after
// moving drops back to the walk. A run tapped on while standing waits for
// the first step however long it takes.
//
// Gameplay sees the result as tokens, so nothing downstream times the key:
// "Run" while running or sprinting, and the sprint key's own token,
// "ShiftLeft", only while sprinting. The walk key (X) still forces the
// slow, precise walk while held, in the controller.
export const gaitTuning = {
  // 0.25 s: a press shorter than this is a tap, a longer one sprints.
  tap: 15,
  // 1 s without moving forgets the run.
  rest: 60,
};
export const gait = () => ({
  // Running was tapped on.
  run: false,
  // Ticks the sprint key has been down, 0 while it is up.
  held: 0,
  // Ticks without a movement key or the sprint key since the last move.
  still: 0,
  // A movement key has been down since the run was tapped on.
  moved: false,
});
export type Gait = ReturnType<typeof gait>;
const sprintKey = "ShiftLeft",
  movers = ["KeyW", "KeyA", "KeyS", "KeyD"];
// Advance one tick on the raw keys and return the keys gameplay reads.
export function stepGait(g: Gait, keys: ReadonlySet<string>): Set<string> {
  const G = gaitTuning,
    down = keys.has(sprintKey);
  if (down) g.held++;
  else if (g.held) {
    // A tap toggles the run. A sprint let go of carries on as a run.
    g.run = g.held < G.tap ? !g.run : true;
    g.held = 0;
    g.moved = false;
  }
  const moving = movers.some((k) => keys.has(k));
  if (moving) g.moved = true;
  if (down || moving || !g.moved) g.still = 0;
  else if (++g.still > G.rest) g.run = g.moved = false;
  const out = new Set(keys);
  out.delete(sprintKey);
  // The key is down but not yet long enough to be a hold: run meanwhile,
  // so a sprint starts from a run rather than a walk.
  if (g.run || down) out.add("Run");
  if (down && g.held >= G.tap) out.add(sprintKey);
  return out;
}
