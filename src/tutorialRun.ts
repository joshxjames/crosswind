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
  const short = (gear.bombs ?? 0) - c.pack.count(ids.bomb);
  if (short > 0) c.pack.give(ids.bomb, short);
}
// After the area has been reset for the current station: put the player
// where it starts and hand over the gear of every step taken there so far.
// Returns the view to start with, when the station sets one.
export function seat(t: Tutorial, p: Player, c: Combat) {
  t.again();
  const s = t.station,
    first = t.list.indexOf(t.stationed);
  if (s.at) {
    Object.assign(p, {
      ...s.at,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: s.at.y < 0.05,
      facing: s.yaw ?? p.facing,
    });
    p.tr = traversal();
  }
  for (let i = first; i <= t.index; i++) equip(c, t.list[i].gear);
  return { yaw: s.yaw, pitch: s.pitch };
}
// The panel: the section and count, the instruction, and how to move on.
export function lessonPanel(root: HTMLElement) {
  let shown = "";
  return (
    t: Tutorial | undefined,
    visible: boolean,
    label: (id: string) => string,
  ) => {
    root.hidden = !visible || !t;
    if (!t || root.hidden) return;
    const text = [
      t.heading(),
      t.text(label),
      "Enter  Skip step   /   " + label("reset") + "  Restart here",
    ].join("\n");
    if (text !== shown) root.textContent = shown = text;
  };
}
