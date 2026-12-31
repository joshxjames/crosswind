import { basePerks, weapons, type Perks } from "./catalog";
import { missions, type Mission, type Tracker } from "./missions";

export type Tally = { runs: number; best: number };
export type Profile = {
  xp: number;
  // Purchased ranks: one per weapon slot, then the two construction upgrades.
  weapons: number[];
  reinforced: number;
  thrift: number;
  missions: { [id: string]: Tally };
  found: string[];
  // The purse, carried between sessions, and the city's view of the player
  // (src/standing.ts), raised by honourable and dishonourable challenges.
  silver: number;
  // Bombs bought at the shops, kept between sessions like the purse.
  bombs?: number;
  renown: number;
  infamy: number;
  // The way each challenge with a choice was settled.
  choices: { [id: string]: "good" | "bad" };
  // Set when the player leaves Crosswind by the unlocked North Gate.
  region?: { complete: boolean; at: number };
  // How the player came by leave to walk Leeward's streets (src/wardens.ts).
  leave?: "writ" | "toll" | "stamp";
  // Set once the witch's draught is drunk: the blink is earned (src/witch.ts).
  mist?: boolean;
  // The black magic the witch has taught since (src/spells.ts).
  spells?: string[];
  // Hides, game and antlers not yet sold, in the order of `spoils`
  // (src/inventory.ts), and how many of each animal have been taken, and how
  // many of those cleanly (src/hunt.ts).
  spoils?: number[];
  hunted?: { [kind: string]: { taken: number; clean: number } };
};
export const fresh = (): Profile => ({
  xp: 0,
  weapons: weapons.map(() => 0),
  reinforced: 0,
  thrift: 0,
  missions: {},
  found: [],
  silver: 0,
  renown: 0,
  infamy: 0,
  choices: {},
});
export const maxLevel = 10,
  maxRank = 3,
  discoveryXp = 15;
// Total XP required to hold a level: 150, 450, 900, 1500, 2250 ...
export const need = (level: number) => 75 * level * (level - 1);
export function level(xp: number) {
  let n = 1;
  while (n < maxLevel && xp >= need(n + 1)) n++;
  return n;
}
// Abilities unlock automatically on reaching their level.
export const abilities = [
  { level: 2, name: "Quick hands", text: "Nock arrows 20% faster" },
  { level: 3, name: "Light feet", text: "Movement noise carries 40% less far" },
  { level: 4, name: "Field medic", text: "Healing supplies restore 40% more" },
  {
    level: 5,
    name: "Long reach",
    text: "Takedowns connect from 0.6 m further",
  },
  { level: 6, name: "Scavenger", text: "Chests and piles yield 25% more" },
];
// Each level after the first grants one point to spend on an upgrade rank.
export const upgrades = [
  ...weapons.map((w, slot) => ({
    id: "weapon" + slot,
    name: w.name,
    group: "Weapon",
    text: "+15% damage per rank",
    rank: (p: Profile) => p.weapons[slot],
    raise: (p: Profile) => void p.weapons[slot]++,
  })),
  {
    id: "reinforced",
    name: "Reinforced frames",
    group: "Construction",
    text: "+20% structure health per rank",
    rank: (p: Profile) => p.reinforced,
    raise: (p: Profile) => void p.reinforced++,
  },
  {
    id: "thrift",
    name: "Efficient cuts",
    group: "Construction",
    text: "-10% material cost per rank",
    rank: (p: Profile) => p.thrift,
    raise: (p: Profile) => void p.thrift++,
  },
];
export const spent = (p: Profile) =>
  upgrades.reduce((sum, u) => sum + u.rank(p), 0);
export const points = (p: Profile) => level(p.xp) - 1 - spent(p);
export function buy(p: Profile, id: string) {
  const u = upgrades.find((u) => u.id === id);
  if (!u || points(p) < 1 || u.rank(p) >= maxRank) return false;
  u.raise(p);
  return true;
}
export function perks(p: Profile): Perks {
  const n = level(p.xp),
    base = basePerks();
  return {
    reload: n >= 2 ? 0.8 : 1,
    noise: n >= 3 ? 0.6 : 1,
    heal: n >= 4 ? 1.4 : 1,
    reach: n >= 5 ? 0.6 : 0,
    loot: n >= 6 ? 1.25 : 1,
    damage: base.damage.map((_, i) => 1 + 0.15 * p.weapons[i]),
    structure: 1 + 0.2 * p.reinforced,
    cost: 1 - 0.1 * p.thrift,
  };
}
export const completed = (p: Profile, id: string) => !!p.missions[id]?.runs;
export const available = (p: Profile, m: Mission) =>
  !m.requires || completed(p, m.requires);
function grant(p: Profile, xp: number) {
  const before = level(p.xp);
  p.xp += xp;
  const now = level(p.xp);
  return {
    xp,
    level: now,
    levelled: now > before,
    unlocked: abilities
      .filter((a) => a.level > before && a.level <= now)
      .map((a) => a.name),
  };
}
// Repeat clears pay a fifth of the reward. The best time is always kept.
export function award(p: Profile, t: Tracker) {
  if (t.status !== "complete") return grant(p, 0);
  const record = (p.missions[t.mission.id] ??= { runs: 0, best: 0 });
  const xp = record.runs ? Math.round(t.reward * 0.2) : t.reward;
  record.runs++;
  if (!record.best || t.elapsed < record.best) record.best = t.elapsed;
  return grant(p, xp);
}
export function discover(p: Profile, name: string) {
  if (p.found.includes(name)) return;
  p.found.push(name);
  return grant(p, discoveryXp);
}
// XP for the first of each kind of animal taken cleanly.
export const huntXp = 30;
export function hunted(p: Profile, kind: string, clean: boolean) {
  const all = (p.hunted ??= {}),
    tally = (all[kind] ??= { taken: 0, clean: 0 });
  tally.taken++;
  if (!clean) return;
  if (!tally.clean++) return grant(p, huntXp);
}
export const next = (p: Profile) =>
  missions.find((m) => available(p, m) && !completed(p, m.id));
