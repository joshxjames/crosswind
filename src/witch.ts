import type { Mission } from "./missions";
import type { Challenge } from "./challenges";
import type { Profile } from "./progression";
import { counters } from "./interiors";
import { spellDeeds } from "./spellShop";

// Mother Hesk of the Crooked Cauldron, the witch's store down the crooked
// lane off the West Arcade, and the draught that gives the mist. The blink
// is hidden until it is earned (src/powers.ts): she asks for four herbs
// that grow only on rooftops about the city, and once they are brought
// back she brews them; drinking the draught gives the mist for good.

// Where the herbs grow: on top of the solids at these heights.
export const herbs = [
  {
    name: "nightshade",
    where: "on the West Arcade's roof",
    x: -64,
    y: 6,
    z: 0,
  },
  {
    name: "mallow",
    where: "on the Wind and Lantern's roof",
    x: -90,
    y: 6,
    z: 12,
  },
  {
    name: "wolfsbane",
    where: "atop the Watch Keep's gate",
    x: -64,
    y: 6.6,
    z: 55,
  },
  {
    name: "moonwort",
    where: "on the Exchange Hall's roof",
    x: 64,
    y: 6,
    z: -12,
  },
];
const counter = counters.find((c) => c.shop === "witch")!.customer;
export const draughtId = "witch-draught";
// A city challenge (src/challenges.ts) of the West Arcade, given by the
// witch herself at her counter (src/trade.ts) rather than in the street, so
// it is hidden from the board until she offers it. Finishing it grants the
// brewed draught; drinking it grants the mist (`whenGranted`).
export const witchMission: Challenge = {
  id: draughtId,
  name: "The witch's draught",
  kind: "Side",
  category: "Gathering",
  quarter: "West Arcade",
  moral: "neutral",
  hidden: true,
  grant: "draught",
  silver: 15,
  renown: 2,
  brief:
    "Mother Hesk keeps the Crooked Cauldron, down the crooked lane off the West Arcade. She will brew a draught of mist for anyone who climbs for her herbs: four of them, and they grow only on the rooftops.",
  mode: "city",
  xp: 300,
  giver: {
    x: counter.x,
    z: counter.z,
    name: "Mother Hesk",
    line: "A climber, are you? I have work for you.",
  },
  objectives: [
    {
      on: "reach",
      x: counter.x,
      z: counter.z,
      radius: 2.4,
      text: "Find Mother Hesk in the crooked lane off the West Arcade",
    },
    ...herbs.map((h) => ({
      on: "reach" as const,
      x: h.x,
      y: h.y,
      z: h.z,
      radius: 1.8,
      stage: 1,
      text: "Gather " + h.name + " " + h.where,
    })),
    {
      on: "reach",
      x: counter.x,
      z: counter.z,
      radius: 2.4,
      stage: 2,
      text: "Bring the herbs back to Mother Hesk",
    },
  ],
};
// Spread into the missions list (src/missions.ts).
// Her deed for the Smoke Veil (src/spellShop.ts) comes after it.
export const witchMissions: Mission[] = [witchMission, ...spellDeeds];

// Where the story stands: not yet asked, gathering, the herbs brought
// back and the draught brewed, or drunk and the mist earned.
export type Stage = "unmet" | "gathering" | "brewed" | "drunk";
export function stage(
  profile: Pick<Profile, "missions"> & { mist?: boolean },
  active?: string,
): Stage {
  if (profile.mist) return "drunk";
  if (active === draughtId) return "gathering";
  if (profile.missions[draughtId]) return "brewed";
  return "unmet";
}
// Which herbs to draw: those still to gather while the mission runs.
export function herbsShown(
  active: string | undefined,
  done: (i: number) => boolean,
) {
  return herbs.map((_, i) => active === draughtId && !done(i + 1));
}
// What she says, by stage.
export const lines: { [S in Stage]: string } = {
  unmet:
    "A climber, are you? Good. I need four herbs that grow only where the wind is: nightshade on the arcade roof, mallow on the tavern roof, wolfsbane atop the Watch Keep gate and moonwort on the Exchange Hall. Bring them and I'll brew you something that makes the air itself let you through.",
  gathering:
    "Four herbs, all on the rooftops. The arcade, the tavern, the Keep's gate and the Exchange Hall. Off you go.",
  brewed:
    "Nightshade, mallow, wolfsbane, moonwort. Into the pot... There. Drink it while it smokes, and mind it doesn't drink you.",
  drunk:
    "The mist sits well on you. Come back when you need a remedy, or when you want more than mist: I keep a book.",
};
// What the renderer shows of it (src/interiorVisuals.ts): the herbs still
// to gather, and the moment the draught was drunk, where and when.
export const brewing: {
  herbs: boolean[];
  moment?: { x: number; y: number; z: number; at: number };
} = { herbs: herbs.map(() => false) };
