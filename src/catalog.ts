type Weapon = {
  name: string;
  mode: "melee" | "arrow";
  damage: number;
  range: number;
  interval: number;
  capacity: number;
  // Ticks to nock the next arrow. Melee weapons have none.
  reload: number;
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
  | { type: "deliver" }
  // A wild animal brought down and taken up (src/hunt.ts).
  | { type: "hunt"; tribe: string; kind: string; clean: boolean };
// Moments that make a sound, drained once per tick by the audio layer.
export type SoundCue = {
  name: string;
  at?: { x: number; y: number; z: number };
  gain?: number;
  // Plays the whole sound higher or lower: 1 as written.
  pitch?: number;
};
export const pickups = [
  { slot: 2, x: -21, z: -16.4 },
  { slot: 3, x: -19, z: -15.9 },
];
export const materials = [
  { name: "Wood", colour: "#cb854d", hp: 1, stock: 180 },
  { name: "Stone", colour: "#a5b1c5", hp: 2.4, stock: 120 },
  { name: "Metal", colour: "#497c93", hp: 4, stock: 90 },
];
