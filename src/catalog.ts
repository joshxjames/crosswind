type Weapon = {
  name: string;
  mode: "melee" | "arrow" | "ray";
  damage: number;
  range: number;
  interval: number;
  capacity: number;
  reload: number;
  auto?: boolean;
};
export const weapons: Weapon[] = [
  {
    name: "Fists",
    mode: "melee",
    damage: 14,
    range: 1.5,
    interval: 17,
    capacity: 0,
    reload: 0,
  },
  {
    name: "Sword",
    mode: "melee",
    damage: 32,
    range: 2.6,
    interval: 28,
    capacity: 0,
    reload: 0,
  },
  {
    name: "Dagger",
    mode: "melee",
    damage: 19,
    range: 1.85,
    interval: 13,
    capacity: 0,
    reload: 0,
  },
  {
    name: "Bow",
    mode: "arrow",
    damage: 55,
    range: 42,
    interval: 38,
    capacity: 1,
    reload: 32,
  },
  {
    name: "Pistol",
    mode: "ray",
    damage: 35,
    range: 32,
    interval: 16,
    capacity: 8,
    reload: 66,
  },
  {
    name: "Rifle",
    mode: "ray",
    damage: 22,
    range: 55,
    interval: 6,
    capacity: 24,
    reload: 96,
    auto: true,
  },
];
// Multipliers and offsets earned through progression. The defaults are neutral.
export type Perks = {
  reload: number;
  noise: number;
  heal: number;
  reach: number;
  loot: number;
  damage: number[];
  structure: number;
  cost: number;
};
export const basePerks = (): Perks => ({
  reload: 1,
  noise: 1,
  heal: 1,
  reach: 0,
  loot: 1,
  damage: weapons.map(() => 1),
  structure: 1,
  cost: 1,
});
// Gameplay systems report what happened. Missions and progression consume it.
export type GameEvent =
  | { type: "defeat"; kind: string; role?: string }
  | { type: "takedown"; method: string }
  | { type: "collect"; id: number; qty: number }
  | { type: "build"; slot: number; mat: number }
  | { type: "distract" }
  | { type: "deliver" };
// Moments that make a sound, drained once per tick by the audio layer.
export type SoundCue = {
  name: string;
  at?: { x: number; y: number; z: number };
  gain?: number;
};
export const pickups = [
  { slot: 2, x: -21, z: -16.4 },
  { slot: 3, x: -19, z: -15.9 },
  { slot: 5, x: -17, z: -16.4 },
];
export const materials = [
  { name: "Wood", colour: "#cb854d", hp: 1, stock: 180 },
  { name: "Stone", colour: "#a5b1c5", hp: 1.7, stock: 120 },
  { name: "Metal", colour: "#497c93", hp: 2.5, stock: 90 },
];
