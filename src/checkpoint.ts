import type { Combat } from "./combat";
import type { Player } from "./controller";
import type { Draft } from "./building";
import { ids, type Drop } from "./inventory";
import type { Progress, Tracker } from "./missions";
import { leeward, play } from "./realm";
import { solids } from "./world";

// Everything needed to put a mission back where its last checkpoint left it.
// Plain data only, so it can be stored and validated.
export type Run = Progress & {
  mission: string;
  // The town being played in (src/place.ts). Absent for Crosswind, and in
  // runs from before there was another.
  town?: "leeward";
  player: {
    x: number;
    y: number;
    z: number;
    health: number;
    stamina: number;
    facing: number;
  };
  yaw: number;
  pitch: number;
  slot: number;
  stock: number[];
  other: number[];
  gear: { owned: boolean; loaded: number }[];
  remaining: number[];
  drops: Drop[];
  // Health of the range bots and crates, then of each patrol agent.
  targets: number[];
  agents: number[];
  builds: (Draft & { health: number })[];
};
// The town's own, whose places in the list are the same every time. The
// people of the road come and go between the towns (src/travellers.ts).
const townsfolk = (c: Combat) => c.patrol?.agents.filter((a) => !a.trek) ?? [];
const fixed = (c: Combat) =>
  c.targets.filter(
    (t) => t.kind === "bot" || t.kind === "crate" || t.kind === "prop",
  );
export function capture(
  c: Combat,
  p: Player,
  yaw: number,
  pitch: number,
  t: Tracker,
): Run {
  return {
    mission: t.mission.id,
    ...t.snapshot(),
    ...(play.town === leeward ? { town: "leeward" as const } : {}),
    player: {
      x: p.x,
      y: p.y,
      z: p.z,
      // Whole points, never below one, as the save format expects.
      health: Math.min(100, Math.max(1, Math.ceil(p.health))),
      stamina: p.stamina,
      facing: p.facing,
    },
    yaw,
    pitch,
    slot: c.slot,
    stock: [...c.pack.stock],
    // Lent practice bombs are not the player's, so they are not kept.
    other: c.pack.other.map((n, i) =>
      i === ids.bomb - ids.arrows ? c.pack.owned(ids.bomb) : n,
    ),
    gear: c.bag.map((g) => ({ owned: g.owned, loaded: g.loaded })),
    remaining: [...c.pack.remaining],
    drops: c.pack.drops.map(({ x, y, z, id, qty, loaded, bonus, own }) => ({
      x,
      y,
      z,
      id,
      qty,
      ...(own ? { own: true } : {}),
      ...(id < c.bag.length ? { loaded: loaded ?? 0, bonus: bonus ?? 0 } : {}),
    })),
    targets: fixed(c).map((t) => t.hp),
    agents: townsfolk(c).map((a) => a.target.hp),
    builds: c.build.pieces.map((s) => ({
      x: s.x,
      y: s.y,
      z: s.z,
      slot: s.slot,
      mat: s.mat,
      turn: s.turn,
      open: !!s.open,
      health: s.target.hp / s.max,
    })),
  };
}
// Apply a run to a freshly reset session of the same mode, in its town.
export function restore(run: Run, c: Combat, p: Player) {
  Object.assign(p, run.player, { vx: 0, vy: 0, vz: 0, grounded: true });
  const pack = c.pack;
  pack.stock.splice(0, pack.stock.length, ...run.stock);
  // The fresh session lent its practice bombs; lend them again over the
  // player's own.
  const lent = pack.lent[ids.bomb] ?? 0;
  pack.other.splice(0, pack.other.length, ...run.other);
  pack.lent = {};
  pack.lend(ids.bomb, lent);
  pack.remaining = [...run.remaining];
  pack.drops = run.drops.map((d) => ({ ...d }));
  run.gear.forEach((g, i) => Object.assign(c.bag[i], g));
  if (!c.equip(run.slot)) c.equip(0);
  fixed(c).forEach((t, i) => {
    t.hp = Math.min(t.hp, run.targets[i] ?? t.hp);
    const at = solids.indexOf(t.body);
    if (!t.hp && at !== -1) solids.splice(at, 1);
  });
  townsfolk(c).forEach((a, i) => {
    a.target.hp = Math.min(a.target.hp, run.agents[i] ?? a.target.hp);
  });
  for (const { health, ...draft } of run.builds) c.build.add(draft, health);
}
