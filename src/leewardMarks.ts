// Leeward's landmarks, by name. Apart from src/leeward.ts, which builds the
// town, so that the guards, the crowd and the challenges can point at a
// place without importing its walls.
import { leeward } from "./realm";
export { leeward };
const { x: X, z: Z } = leeward;
const at = (x: number, z: number) => ({ x: X + x, z: Z + z });
export const leewardLandmarks = [
  { name: "Toll Gate", ...at(0, -88), kind: "guard" },
  { name: "Cross Market", ...at(0, 0), kind: "plaza" },
  { name: "Warden Hall", ...at(0, 32), kind: "guard" },
  { name: "The Beacon", ...at(-58, -48), kind: "plaza" },
  { name: "Lantern Row", ...at(58, -30), kind: "plaza" },
  { name: "Slate Yard", ...at(57, 53), kind: "plaza" },
  { name: "Pilgrims' Rest", ...at(-56, 44), kind: "park" },
];
export const leewardMark = (name: string) =>
  leewardLandmarks.find((l) => l.name === name)!;
// The street inside the gate, which its people can reach from everywhere.
export const leewardStreet = { x: X, y: 0, z: Z - 72 };
// Where someone who falls to the Wardens comes round: on the road outside.
export const leewardSpawn = { x: X + 1.5, y: 0, z: Z - 99 };
