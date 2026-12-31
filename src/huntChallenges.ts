import { at, define, giver, use, type Challenge } from "./challenges";
import { ids } from "./inventory";
import type { Objective } from "./missions";

// Errands for a hunter (src/hunt.ts), given in Crosswind and settled there
// like its other challenges (src/challenges.ts). What they ask for can be got
// in any order and may be in the pack already.
const hold = (item: number, count: number, text: string): Objective => ({
  on: "hold",
  item,
  count,
  text,
  checkpoint: true,
});
const pot = at("West Arcade", -16, 4),
  shop = at("West Arcade", 8, -10),
  gate = at("North Gate", 9, -6);

export const huntChallenges: Challenge[] = [
  define({
    id: "h-pot",
    name: "For the pot",
    quarter: "West Arcade",
    moral: "good",
    category: "Hunting",
    brief:
      "Marta's larder is bare and the drovers are in tonight. Bring her three cuts of game from the hills outside the gates. A deer or a boar yields three, a rabbit one. Go low, keep the wind in your face and aim behind the shoulder.",
    giver: giver(
      pot,
      "Marta the landlady",
      "Forty for supper, and I've got turnips. Can you use that bow?",
    ),
    xp: 200,
    silver: 30,
    renown: 4,
    objectives: [
      hold(ids.game, 3, "Hunt three cuts of game outside the city"),
      use(pot, "Hand over the game", "Take the game to Marta", {
        stage: 1,
        brings: { id: ids.game, qty: 3 },
      }),
      {
        on: "hunt",
        clean: true,
        text: "Bring one down cleanly",
        side: true,
        bonus: 40,
      },
    ],
  }),
  define({
    id: "h-pelt",
    name: "Not a mark on it",
    quarter: "West Arcade",
    moral: "neutral",
    category: "Hunting",
    brief:
      "Wynn the fletcher has an order for a quiver fit for a magistrate and nothing to make it from but holes. A pelt is whole only if the first arrow does it, behind the shoulder, in the neck or the head. Deer, boar or fox will do.",
    giver: giver(
      shop,
      "Wynn the fletcher",
      "One arrow. If it takes you two, I don't want to see it.",
    ),
    requires: "h-pot",
    xp: 260,
    silver: 45,
    renown: 4,
    objectives: [
      hold(ids.pelt, 1, "Take a fine pelt with a single clean shot"),
      use(shop, "Hand over the pelt", "Take the pelt to Wynn", {
        stage: 1,
        brings: { id: ids.pelt, qty: 1 },
      }),
    ],
  }),
  define({
    id: "h-boar",
    name: "The boar in the wood",
    quarter: "North Gate",
    moral: "good",
    category: "Hunting",
    brief:
      "Boar have been at Dunstan's charcoal stacks, and put him up a tree twice this week. Find them in the woods outside the gates and bring one down. A boar that is only hurt will come for you: roll out of its way, and have a second arrow ready.",
    giver: giver(
      gate,
      "Dunstan the charcoal burner",
      "It looked at me. I've been looked at by bailiffs, and it was worse.",
    ),
    requires: "h-pot",
    xp: 320,
    silver: 55,
    renown: 6,
    objectives: [
      {
        on: "hunt",
        tribe: "boar",
        text: "Hunt a boar in the woods",
        checkpoint: true,
      },
      use(gate, "Tell Dunstan", "Tell Dunstan it is done", { stage: 1 }),
    ],
  }),
];
