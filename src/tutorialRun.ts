// The tutorial in play: what it reads from the simulation each tick, how
// a station is set up, and its panel on the HUD. The steps themselves are
// in src/tutorial.ts.
import type { GameEvent } from "./catalog";
import type { Combat } from "./combat";
import type { Player } from "./controller";
import { strained } from "./archery";
import { coverStatus } from "./stealth";
import { bowSlot, ids } from "./inventory";
import { traversal } from "./traversal";
import { Tutorial, type Gear, type Look } from "./tutorial";

export function observe(
  p: Player,
  c: Combat,
  yaw: number,
  pitch: number,
  keys: ReadonlySet<string>,
  events: readonly GameEvent[],
  map: boolean,
): Look {
  return {
    x: p.x,
    y: p.y,
    z: p.z,
    yaw,
    pitch,
    state: p.state,
    grounded: p.grounded,
    keys,
    notes: c.notes,
    events,
    slot: c.slot,
    armed: c.armed,
    guard: c.guard,
    combo: c.combo,
    heavy: c.heavy && c.swing > 0,
    flying: c.arrows.length,
    strain: strained(c.draw),
    concealed: coverStatus(p) === "Concealed",
    building: c.build.active,
    map,
  };
}
export function equip(c: Combat, gear: Gear | undefined) {
  if (!gear) return;
  for (const slot of gear.own ?? []) {
    const g = c.bag[slot];
    if (!g || g.owned) continue;
    g.owned = true;
    if (slot === bowSlot) {
      g.loaded = Math.max(1, g.loaded);
      if (c.pack.count(ids.arrows) < 8) c.pack.give(ids.arrows, 12);
    }
  }
  if (gear.equip !== undefined && c.slot !== gear.equip) c.equip(gear.equip);
  // The bomb lesson's bombs are lent, so they do not follow into the city.
  const short = (gear.bombs ?? 0) - c.pack.count(ids.bomb);
  if (short > 0) c.pack.lend(ids.bomb, short);
}
// After the area has been reset for a (re)start: put the player at the
// station the walk had reached and hand back the gear of every step so far.
// Returns the view to start with, when the station sets one.
export function seat(t: Tutorial, p: Player, c: Combat) {
  t.again();
  const s = t.station.at;
  if (s) {
    const y = s.y ?? 0;
    Object.assign(p, {
      x: s.x,
      y,
      z: s.z,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: y < 0.05,
      facing: s.yaw ?? p.facing,
    });
    p.tr = traversal();
  }
  for (let i = 0; i <= t.index; i++) equip(c, t.list[i].gear);
  return { yaw: s?.yaw, pitch: s?.pitch };
}
// The marker for a walk step: a ring and a column of light at its spot,
// drawn by the challenge markers (src/challengeVisuals.ts).
export function lessonMarks(t: Tutorial | undefined) {
  const g = t && !t.praise ? t.step.goal : undefined;
  return g ? [{ x: g.x, y: g.y ?? 0, z: g.z, fire: false, actor: false }] : [];
}
// The panel: the section and count, the instruction with how far along it
// is, and how to move on. "Done" for a moment once a step is finished.
export function lessonPanel(root: HTMLElement) {
  let shown = "";
  return (
    t: Tutorial | undefined,
    visible: boolean,
    label: (id: string) => string,
    at?: { x: number; z: number },
    touch = false,
  ) => {
    root.hidden = !visible || !t;
    if (!t || root.hidden) return;
    const s = t.step,
      { reps, times } = t.count;
    let body = t.text(label, touch);
    if (t.praise) body = "\u2713  Done!  " + body;
    else if (times > 1) body += "  (" + reps + "/" + times + ")";
    else if (s.goal && at)
      body +=
        "  " + Math.round(Math.hypot(s.goal.x - at.x, s.goal.z - at.z)) + " m";
    // A touch screen has a Skip button instead of the footer's first line.
    // Either way the menu ends the tutorial.
    const end = label("pause") + "  Menu, to end the tutorial";
    const text = [
      t.heading(),
      body,
      ...(touch
        ? [end]
        : ["Enter  Skip step   /   " + label("reset") + "  Restart here", end]),
    ].join("\n");
    if (text !== shown) root.textContent = shown = text;
    root.classList.toggle("praised", t.praise > 0);
  };
}
