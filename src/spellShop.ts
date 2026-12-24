import type { Challenge } from "./challenges";
import type { Choice, Counter } from "./shopScreen";
import type { Mission } from "./missions";
import { counters } from "./interiors";
import {
  lacking,
  learn,
  spells,
  veilDeed,
  type Spell,
  type SpellId,
} from "./spells";

// Mother Hesk's grimoire: the black magic she teaches at her counter once
// her draught is drunk (src/trade.ts opens it, src/spells.ts is the magic).
// Each spell costs silver; some ask a deed of her first, or a name in the
// city. The one deed is a hidden city challenge like her draught: soot
// from two chimney tops, for the smoke.

const counter = counters.find((c) => c.shop === "witch")!.customer;
// The chimney tops, on roofs at their heights (checked in the tests).
export const soot = [
  {
    name: "soot from the Bell Court chimneys",
    x: 68.78,
    y: 5.65,
    z: 7.47,
  },
  {
    name: "soot from the Spice Market roofs",
    x: 57.07,
    y: 6,
    z: -35.08,
  },
];
export const sootMission: Challenge = {
  id: veilDeed,
  name: "Soot for the veil",
  kind: "Side",
  category: "Gathering",
  quarter: "West Arcade",
  moral: "neutral",
  hidden: true,
  silver: 0,
  brief:
    "Mother Hesk will teach the Smoke Veil, but the smoke must be fed. Bring her soot scraped from two chimney tops across the city.",
  mode: "city",
  xp: 150,
  giver: {
    x: counter.x,
    z: counter.z,
    name: "Mother Hesk",
    line: "Smoke wants feeding. Soot, from the high chimneys.",
  },
  objectives: [
    ...soot.map((s) => ({
      on: "reach" as const,
      x: s.x,
      y: s.y,
      z: s.z,
      radius: 1.8,
      text: "Scrape " + s.name,
    })),
    {
      on: "reach",
      x: counter.x,
      z: counter.z,
      radius: 2.4,
      stage: 1,
      text: "Bring the soot back to Mother Hesk",
    },
  ],
};
export const spellDeeds: Mission[] = [sootMission];

type Hooks = {
  profile: () => Parameters<typeof lacking>[0];
  silver: () => number;
  spend: (n: number) => boolean;
  factor: () => number;
  // The challenge running now, if any.
  active: () => string | undefined;
  // Take on her deed: false if another challenge runs.
  accept: (m: Mission) => boolean;
  learned: (s: Spell) => void;
  back: () => void;
  leave: () => void;
};
export const priceOfSpell = (s: Spell, factor = 1) =>
  Math.max(1, Math.round(s.silver * factor));
// What she says over the grimoire.
export const grimoireLine =
  "So the mist took to you. There is more in the book, for those who pay. Black magic costs, child: silver now, and something of you later.";
// The grimoire page of her counter.
export function grimoire(h: Hooks, message = ""): Counter {
  const p = h.profile(),
    f = h.factor(),
    running = h.active();
  const choices: Choice[] = spells.map((s) => {
    const why = lacking(p, s),
      cost = priceOfSpell(s, f),
      poor = !why && h.silver() < cost;
    return {
      label: (why === "Learned" ? "Known: " : "Learn ") + s.name,
      note:
        why === "Learned"
          ? s.text
          : cost +
            " silver  /  " +
            (why || (poor ? "Not enough silver" : s.text)),
      disabled: !!why || poor,
      act: () => {
        if (learn(p, { count: h.silver, spend: h.spend }, s.id as SpellId, f))
          h.learned(s);
      },
    };
  });
  // Her deed, offered while the Smoke Veil waits on it.
  const veil = spells.find((s) => s.need.deed === veilDeed)!;
  if (lacking(p, veil) === "A deed for her first")
    choices.push({
      label:
        running === veilDeed
          ? "Soot: " + soot.map((s) => s.name).join(", ")
          : "Agree to fetch her soot",
      note:
        running === veilDeed
          ? "Under way"
          : running
            ? "Finish your challenge first"
            : "For the Smoke Veil",
      disabled: !!running,
      act: () => void h.accept(sootMission),
    });
  choices.push(
    { label: "Back to her shelves", act: h.back },
    { label: "Leave", act: h.leave },
  );
  return {
    title: "The Crooked Cauldron",
    speaker: "Mother Hesk's grimoire",
    text: grimoireLine,
    aside:
      "Purse: " +
      h.silver() +
      " silver   /   Renown " +
      p.renown +
      "   Infamy " +
      p.infamy,
    message,
    choices,
  };
}
