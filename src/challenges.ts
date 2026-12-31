// The city's challenges: deeds the player picks up from givers about
// Crosswind, honourable and dishonourable, which pay silver and XP and move
// the player's standing (src/standing.ts). They are ordinary missions
// (src/missions.ts), played in the city without a reset; the runtime that
// places their givers and actors and starts them is src/challengeWorld.ts.
//
// Places. Every spot is written as an offset from a landmark by name and is
// settled when this module loads against the solids the city has then: a
// ground spot moves to the nearest clear footing, a roof spot to the nearest
// flat top high enough. So the layout can change under the challenges. If a
// landmark is renamed, `anchors` keeps where it used to be.
//
// Adding more. Another module may add challenges of its own (the witch's,
// say): build a `Challenge` and push it onto `missions` with a spread
// (`missions.push(...mine)`). Anything in `missions` with a `quarter` and a
// `giver` is a challenge: it gets a giver in the world, a place on the city
// map and the missions board. A challenge with `grant` names a power or a
// key item; finishing it calls the listeners registered with `whenGranted`.
import type { Mission, Objective } from "./missions";
import { city, landmarks } from "./district";
import { sites } from "./inventory";
import { leewardSolids } from "./leeward";
import { leewardLandmarks } from "./leewardMarks";
import { crosswind, leeward, outOf } from "./realm";
import { box, solids, type Box } from "./world";

export type Moral = "good" | "bad" | "choice" | "neutral";
export type Role =
  "Civilian" | "Watchman" | "Guard" | "Melee" | "Archer" | "Elite";
export type Spot = { x: number; z: number; y?: number };
// Someone the challenge needs in the street: put into the patrol when the
// challenge is taken up (src/challengeWorld.ts).
export type ActorSpec = {
  tag: string;
  name: string;
  role: Role;
  route: Spot[];
};
export type Challenge = Mission & {
  quarter: string;
  moral: Moral;
  // On the story chain to the writ of passage.
  story?: boolean;
  giver: Spot & { name: string; line: string };
  silver: number;
  renown?: number;
  infamy?: number;
  actors?: ActorSpec[];
  grant?: string;
  // Another city's: its actors are put among that town's people, and it does
  // not count towards Crosswind's writ (src/leewardChallenges.ts).
  town?: "leeward";
  // Not counted towards the gate nor listed until found (the witch's).
  hidden?: boolean;
};
export const isChallenge = (m: Mission | undefined): m is Challenge =>
  !!m && "quarter" in m && "giver" in m;

// The quarters, each about a landmark.
export const quarters = [
  { name: "Market Quarter", landmark: "Spice Market" },
  { name: "Bell Court", landmark: "Bell Court" },
  { name: "North Gate", landmark: "North Gate" },
  { name: "Watch Keep", landmark: "Watch Keep" },
  { name: "Cedar Park", landmark: "Cedar Park" },
  { name: "Glass Gardens", landmark: "Glass Gardens" },
  { name: "South Works", landmark: "South Works" },
  { name: "West Arcade", landmark: "West Arcade" },
  { name: "Salt Tower", landmark: "Salt Tower" },
] as const;
// Where each landmark stood when the challenges were written.
const anchors: { [name: string]: Spot } = {
  "Spice Market": { x: 64, z: -40 },
  "Exchange Hall": { x: 64, z: -12 },
  Skywalk: { x: 64, z: -30, y: 6 },
  "Bell Court": { x: 64, z: 6 },
  "North Gate": { x: 64, z: 39 },
  "Watch Keep": { x: -64, z: 64 },
  "Cedar Park": { x: -64, z: -64 },
  "Glass Gardens": { x: 64, z: 80 },
  "South Works": { x: 0, z: -88 },
  "West Arcade": { x: -64, z: 0 },
  "Salt Tower": { x: 0, z: 80 },
};
export function anchor(name: string): Spot {
  const l = [...landmarks, ...leewardLandmarks].find((l) => l.name === name) as
    { x: number; z: number; height?: number } | undefined;
  return l ? { x: l.x, z: l.z, y: l.height } : anchors[name];
}

// ---- Settling spots against the city's solids ----
// A coarse grid of the solids, built once, for the searches below.
const cell = 8;
let grid: Map<string, Box[]> | undefined;
const key = (i: number, j: number) => i + "," + j;
function index() {
  if (grid) return grid;
  grid = new Map();
  const all = new Set<Box>([
    ...solids,
    ...[...city.values()].flatMap((c) => c.solid),
    ...leewardSolids,
  ]);
  // The loot sites leave their bases in the street.
  for (const s of sites)
    all.add(box(s.x, s.y + 0.175, s.z, 1.6, 0.35, 1.3, ""));
  for (const b of all) {
    if (b.w >= 200 || b.d >= 200) continue;
    const r = b.angle ? Math.hypot(b.w, b.h, b.d) / 2 : 0,
      w = (b.cross ? b.d : b.w) / 2 + r,
      d = (b.cross ? b.w : b.d) / 2 + r;
    for (let i = Math.floor((b.x - w) / cell); i <= (b.x + w) / cell; i++)
      for (let j = Math.floor((b.z - d) / cell); j <= (b.z + d) / cell; j++) {
        const k = key(i, j);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k)!.push(b);
      }
  }
  return grid;
}
const around = (x: number, z: number) =>
  index().get(key(Math.floor(x / cell), Math.floor(z / cell))) ?? [];
// Whether a box's footprint, grown by `r`, covers a point. Tilted boxes
// count by their bounding circle.
function covers(b: Box, x: number, z: number, r: number) {
  if (b.angle)
    return Math.hypot(b.x - x, b.z - z) < Math.hypot(b.w, b.d) / 2 + r;
  const w = (b.cross ? b.d : b.w) / 2 + r,
    d = (b.cross ? b.w : b.d) / 2 + r;
  return Math.abs(b.x - x) <= w && Math.abs(b.z - z) <= d;
}
const inside = (x: number, z: number) =>
  outOf(crosswind, x, z) < -8 || outOf(leeward, x, z) < 0;
// Clear footing on the street: nothing from ankle to head height within
// `r` of the point.
export function clear(x: number, z: number, r = 0.75) {
  if (!inside(x, z)) return false;
  for (const b of [
    ...around(x - r, z - r),
    ...around(x + r, z + r),
    ...around(x - r, z + r),
    ...around(x + r, z - r),
  ])
    if (b.y + b.h / 2 > 0.06 && b.y - b.h / 2 < 2.1 && covers(b, x, z, r))
      return false;
  return true;
}
// The top a player can stand on at a point, at least `min` up, well in from
// its edges and with headroom, or undefined.
export function top(x: number, z: number, min: number) {
  if (!inside(x, z)) return undefined;
  const here = around(x, z);
  let best: Box | undefined;
  for (const b of here)
    if (!b.angle && covers(b, x, z, 0))
      if (!best || b.y + b.h / 2 > best.y + best.h / 2) best = b;
  if (!best) return undefined;
  const y = best.y + best.h / 2;
  if (y < min || !covers(best, x, z, -0.9)) return undefined;
  for (const b of here)
    if (
      b !== best &&
      b.y - b.h / 2 >= y - 0.01 &&
      b.y - b.h / 2 < y + 2.2 &&
      covers(b, x, z, 0.5)
    )
      return undefined;
  return y;
}
// Points in widening rings about a centre, nearest first.
function* rings(c: Spot, reach: number, step = 0.5) {
  yield c;
  for (let r = step; r <= reach; r += step) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / step));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      yield { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
    }
  }
}
const round = (n: number) => Math.round(n * 100) / 100;
export function ground(c: Spot, reach = 14): Spot {
  for (const s of rings(c, reach))
    if (clear(s.x, s.z)) return { x: round(s.x), z: round(s.z) };
  return { x: c.x, z: c.z };
}
export function roof(c: Spot, min = 4, reach = 12): Spot {
  for (const s of rings(c, reach)) {
    const y = top(s.x, s.z, min);
    if (y !== undefined) return { x: round(s.x), z: round(s.z), y: round(y) };
  }
  // No roof: the street below, so the challenge can still be finished.
  return ground(c, reach);
}
// A ground spot by a landmark, or a roof one.
export const at = (name: string, dx = 0, dz = 0) => {
  const a = anchor(name);
  return ground({ x: a.x + dx, z: a.z + dz });
};
export const up = (name: string, dx = 0, dz = 0, min = 4) => {
  const a = anchor(name);
  return roof({ x: a.x + dx, z: a.z + dz }, min);
};

// ---- Building blocks ----
type More = Partial<Objective>;
export const reach = (s: Spot, text: string, more: More = {}): Objective =>
  ({
    on: "reach",
    x: s.x,
    z: s.z,
    ...(s.y !== undefined ? { y: s.y } : {}),
    radius: s.y !== undefined ? 2.5 : 3,
    text,
    ...more,
  }) as Objective;
export const use = (s: Spot, verb: string, text: string, more: More = {}) =>
  ({
    on: "use",
    x: s.x,
    z: s.z,
    ...(s.y !== undefined ? { y: s.y } : {}),
    verb,
    text,
    ...more,
  }) as Objective;
// Use beside an actor: its first route point stands for it on the map.
export const meet = (a: ActorSpec, verb: string, text: string, more: More = {}) =>
  use(a.route[0], verb, text, { actor: a.tag, radius: 2.2, ...more });
export const down = (list: ActorSpec[], text: string, more: More = {}) =>
  ({
    on: "down",
    actors: list.map((a) => a.tag),
    count: list.length,
    text,
    ...more,
  }) as Objective;
export const escort = (a: ActorSpec, s: Spot, text: string, more: More = {}) =>
  ({
    on: "escort",
    actor: a.tag,
    x: s.x,
    z: s.z,
    radius: 3.5,
    text,
    ...more,
  }) as Objective;
const wait = (seconds: number, text: string, more: More = {}) =>
  ({ on: "wait", seconds, text, ...more }) as Objective;
// An actor walking a small round about a spot, or a given route.
export function actor(
  tag: string,
  name: string,
  role: Role,
  s: Spot,
  route: [number, number][] = [
    [0, 0],
    [1.2, 0.6],
  ],
): ActorSpec {
  return {
    tag,
    name,
    role,
    route: route.map(([dx, dz]) => ground({ x: s.x + dx, z: s.z + dz }, 6)),
  };
}
export const giver = (s: Spot, name: string, line: string) => ({ ...s, name, line });
type Draft = Omit<Challenge, "kind" | "mode"> & { kind?: "Main" | "Side" };
export const define = (c: Draft): Challenge => ({
  kind: c.story ? "Main" : "Side",
  mode: "city",
  ...c,
});

// ---- The challenges ----
const market = "Market Quarter";
// Market Quarter
const maren = actor("maren", "Maren", "Civilian", at("Spice Market", -2, -6));
const cutpurse = actor(
  "cutpurse",
  "the cutpurse",
  "Civilian",
  at("Spice Market", 2, 4),
  [
    [0, 0],
    [0, 12],
    [-4, 22],
    [4, 22],
    [5, 6],
    [4, -10],
    [-4, -10],
  ],
);
const keeper = actor(
  "keeper",
  "the stall keeper",
  "Civilian",
  at("Spice Market", 7, 1),
);
const thugs = [
  actor("thug1", "a market thug", "Melee", at("Spice Market", 9, 5)),
  actor("thug2", "a market thug", "Melee", at("Spice Market", 10, -3)),
];
const changer = actor(
  "changer",
  "the money-changer",
  "Civilian",
  at("Exchange Hall", 1, -3),
  [
    [0, 0],
    [0, 8],
  ],
);
const debtor = actor(
  "debtor",
  "Pell the debtor",
  "Civilian",
  at("Exchange Hall", -2, 10),
);
// Bell Court
const signers = [
  actor("signer1", "a cooper", "Civilian", at("Bell Court", -3, 3)),
  actor("signer2", "a laundress", "Civilian", at("Bell Court", 4, -2)),
  actor("signer3", "a chandler", "Civilian", at("Bell Court", 2, 6)),
];
const bully = actor(
  "bully",
  "a bullying watchman",
  "Watchman",
  at("Bell Court", 3, 9),
);
const cobbler = actor(
  "cobbler",
  "the cobbler",
  "Civilian",
  at("Bell Court", 1, 10),
);
const baker = actor(
  "baker",
  "Hob the baker",
  "Civilian",
  at("Bell Court", -4, -4),
);
const sergeant = actor(
  "sergeant",
  "Sergeant Brask",
  "Watchman",
  at("Bell Court", 6, 14),
);
// West Arcade
const clerk = actor(
  "clerk",
  "the captain's clerk",
  "Civilian",
  at("West Arcade", 1, -4),
  [
    [0, 0],
    [0, 8],
  ],
);
const odile = actor(
  "odile",
  "Magistrate Odile",
  "Civilian",
  at("Exchange Hall", 2, 4),
);
const weaver = actor(
  "weaver",
  "Agna the weaver",
  "Civilian",
  at("West Arcade", 4, 9),
);
const arcadeBully = actor(
  "arcadeBully",
  "a watchman on the take",
  "Watchman",
  at("West Arcade", -3, 14),
);
const tinker = actor(
  "tinker",
  "the tinker",
  "Civilian",
  at("West Arcade", -1, 15),
);
const dues = [
  actor("dues1", "a glover", "Civilian", at("West Arcade", -6, -9)),
  actor("dues2", "a potter", "Civilian", at("West Arcade", 6, 9)),
];
// Watch Keep, Cedar Park, Glass Gardens, Salt Tower
const child = actor("child", "little Wren", "Civilian", at("Cedar Park", 6, 4));
const odo = actor(
  "odo",
  "Odo Varr, tax-farmer",
  "Watchman",
  at("Cedar Park", -4, 8),
  [
    [0, 0],
    [8, 0],
    [8, -10],
    [0, -10],
  ],
);
const gardener = actor(
  "gardener",
  "the gardener",
  "Civilian",
  at("Glass Gardens", -3, -4),
);
const bloomThief = actor(
  "bloomThief",
  "the purse-snatcher",
  "Civilian",
  at("Glass Gardens", 4, 2),
  [
    [0, 0],
    [8, 8],
    [-6, 10],
    [-10, -4],
    [2, -10],
  ],
);
const shakedown = [
  actor("shake1", "a crooked guard", "Guard", at("Glass Gardens", 6, -8)),
  actor("shake2", "a crooked guard", "Guard", at("Glass Gardens", -7, -9)),
];
const grower = actor(
  "grower",
  "a glasshouse grower",
  "Civilian",
  at("Glass Gardens", 0, -10),
);
const informer = actor(
  "informer",
  "Sly Teodor",
  "Civilian",
  at("Salt Tower", 5, -12),
);

export const challenges: Challenge[] = [
  // ---- The story: five deeds that open the North Gate ----
  define({
    id: "c-ledger",
    name: "Maren's ledger",
    story: true,
    quarter: market,
    moral: "good",
    category: "Chase",
    brief:
      "A cutpurse has lifted Maren's ledger at the Spice Market and is strolling off through the stalls as if nothing happened. Run the thief down, seize the ledger with G and bring it back to her.",
    giver: giver(
      at("Spice Market", -3, -8),
      "Maren the spice seller",
      "My ledger! That one in grey, there!",
    ),
    actors: [maren, cutpurse],
    xp: 200,
    silver: 40,
    renown: 6,
    objectives: [
      meet(cutpurse, "Seize the cutpurse", "Seize the cutpurse", {
        checkpoint: true,
      }),
      meet(maren, "Return the ledger", "Return the ledger to Maren", {
        stage: 1,
      }),
      reach(at("Spice Market", 0, 16), "Cut through the market lanes", {
        side: true,
        bonus: 30,
      }),
    ],
  }),
  define({
    id: "c-petition",
    name: "The Bell Court petition",
    story: true,
    requires: "c-ledger",
    quarter: "Bell Court",
    moral: "good",
    category: "Gathering and parkour",
    brief:
      "Sister Avel is raising a petition against the watch. Gather three marks from the folk in Bell Court, then climb to a rooftop above the court and ring the alarm bell so the whole ward turns out.",
    giver: giver(
      at("Bell Court", -5, -2),
      "Sister Avel",
      "Three marks and a bell, and they cannot ignore us.",
    ),
    actors: signers,
    xp: 250,
    silver: 40,
    renown: 8,
    objectives: [
      ...signers.map((s) =>
        meet(s, "Ask for a mark", "Gather a mark from " + s.name),
      ),
      use(
        up("Bell Court", 12, 0, 5),
        "Ring the bell",
        "Ring the bell from the rooftop",
        {
          stage: 1,
          radius: 2.5,
        },
      ),
    ],
  }),
  define({
    id: "c-keys",
    name: "Keys of the Keep",
    story: true,
    requires: "c-petition",
    quarter: "Watch Keep",
    moral: "good",
    category: "Stealth rescue",
    brief:
      "The watch hold Sister Avel's petitioners in the Watch Keep. Slip in unseen, lift the turnkey's keys, unlock both cells and get out by the south gate. If a guard engages you the rescue is off.",
    giver: giver(
      at("Watch Keep", 0, -18),
      "Brother Hale",
      "Quietly, friend. If they raise the alarm, they hang them.",
    ),
    fail: ["detected"],
    xp: 350,
    silver: 50,
    renown: 10,
    objectives: [
      use(
        at("Watch Keep", -8, -4),
        "Lift the keys",
        "Lift the turnkey's keys unseen",
        {
          unseen: true,
          crouch: true,
          checkpoint: true,
        },
      ),
      use(at("Watch Keep", 7, 7), "Unlock the cell", "Unlock the east cell", {
        stage: 1,
      }),
      use(at("Watch Keep", -6, 9), "Unlock the cell", "Unlock the west cell", {
        stage: 1,
        checkpoint: true,
      }),
      reach(at("Watch Keep", 0, -16), "Get out by the south gate", {
        stage: 2,
      }),
    ],
  }),
  define({
    id: "c-captain",
    name: "The captain's ledger",
    story: true,
    requires: "c-keys",
    quarter: "West Arcade",
    moral: "choice",
    category: "Pickpocket and choice",
    brief:
      "Captain Voss's clerk carries the watch's real accounts through the West Arcade. Lift the ledger from him unseen. Then choose: hand it to Magistrate Odile by the Exchange Hall to break the captain, or sell it to Lark of the Crows for a fat purse.",
    giver: giver(
      at("West Arcade", 5, -10),
      "Lark of the Crows",
      "Voss's ledger is worth a fortune - to someone.",
    ),
    actors: [clerk, odile],
    xp: 350,
    silver: 0,
    objectives: [
      meet(clerk, "Lift the ledger", "Lift the ledger from the clerk", {
        crouch: true,
        unseen: true,
        checkpoint: true,
      }),
      meet(
        odile,
        "Hand over the ledger",
        "Honour: hand it to Magistrate Odile",
        {
          stage: 1,
          branch: "good",
          renown: 12,
          silver: 30,
        },
      ),
      use(
        at("West Arcade", 6, -11),
        "Sell the ledger",
        "Profit: sell it to Lark",
        {
          stage: 1,
          branch: "bad",
          infamy: 12,
          silver: 110,
        },
      ),
    ],
  }),
  define({
    id: "c-writ",
    name: "Writ of passage",
    story: true,
    requires: "c-captain",
    quarter: "North Gate",
    moral: "neutral",
    category: "Stealth infiltration",
    brief:
      "The road is open to anyone, but the Wardens of Leeward turn back whoever has no writ sealed at our gatehouse or silver to pay. Take a blank writ from the captain's table by the North Gate without being seen, then have Sergeant Brask in Bell Court stamp it - or lean on him with a blade drawn.",
    giver: giver(
      at("North Gate", 0, -12),
      "Tomas the gate clerk",
      "A writ, a seal, and Leeward has to let you in.",
    ),
    actors: [sergeant],
    xp: 400,
    silver: 60,
    objectives: [
      use(
        at("North Gate", 7, -4),
        "Take a writ",
        "Take a blank writ from the table",
        {
          unseen: true,
          checkpoint: true,
        },
      ),
      meet(sergeant, "Ask for the seal", "Ask Sergeant Brask for his seal", {
        stage: 1,
        branch: "good",
        renown: 4,
      }),
      meet(sergeant, "Force the seal", "Or force it from him, blade drawn", {
        stage: 1,
        branch: "bad",
        armed: true,
        infamy: 6,
        silver: 20,
      }),
    ],
  }),
  // ---- Market Quarter ----
  define({
    id: "c-courier",
    name: "Skywalk courier",
    quarter: market,
    moral: "good",
    category: "Rooftop courier",
    brief:
      "A sealed letter must reach Bell Court before the noon bell. Run it over the Skywalk and the Exchange Hall roof and down into the court inside ninety seconds.",
    giver: giver(
      at("Spice Market", -7, 3),
      "Dace the courier",
      "My knees are done. Ninety seconds, over the top!",
    ),
    seconds: 90,
    xp: 200,
    silver: 25,
    renown: 3,
    objectives: [
      reach(up("Skywalk", 0, 0, 5), "Cross the Skywalk"),
      reach(up("Exchange Hall", 0, 0, 5), "Run the Exchange Hall roof", {
        stage: 1,
      }),
      reach(at("Bell Court", 0, 0), "Deliver the letter in Bell Court", {
        stage: 2,
      }),
    ],
  }),
  define({
    id: "c-pepper",
    name: "Pepper for the pot",
    quarter: market,
    moral: "bad",
    category: "Theft",
    brief:
      "Old Jory will pay for a sack of long pepper, no questions asked. Crouch at the east pepper stall and take it while no watchman or guard has eyes on you, then slip away up the west stair.",
    giver: giver(
      at("Spice Market", -10, -6),
      "Old Jory",
      "The stall keeper never counts the back sacks.",
    ),
    xp: 150,
    silver: 30,
    infamy: 6,
    objectives: [
      use(
        at("Spice Market", 6, -3),
        "Take the pepper",
        "Take the pepper unseen",
        {
          crouch: true,
          unseen: true,
        },
      ),
      reach(at("Spice Market", -12, 2), "Slip away by the west stair", {
        stage: 1,
      }),
    ],
  }),
  define({
    id: "c-stall",
    name: "Stall under siege",
    quarter: market,
    moral: "good",
    category: "Combat defence",
    brief:
      "Two thugs are wrecking the east stalls for a rival. Put them both down, hold the stall until the market settles, and keep the stall keeper alive.",
    giver: giver(
      at("Spice Market", 8, -8),
      "Fen the fruiterer",
      "They'll have the awning down on her head!",
    ),
    actors: [keeper, ...thugs],
    keep: ["keeper"],
    xp: 250,
    silver: 35,
    renown: 6,
    objectives: [
      down(thugs, "Put down the thugs"),
      wait(25, "Hold the stall for 25 seconds"),
      meet(keeper, "Check on her", "Check on the stall keeper", { stage: 1 }),
      {
        on: "takedown",
        text: "Take one down from behind",
        side: true,
        bonus: 40,
      },
    ],
  }),
  define({
    id: "c-purse",
    name: "The money-changer's purse",
    quarter: market,
    moral: "bad",
    category: "Pickpocket",
    brief:
      "The money-changer walks the Exchange Hall with his purse on a string. Crouch close behind him and cut it while nobody watching is armed.",
    giver: giver(
      at("Exchange Hall", -8, -6),
      "Nell Quickhand",
      "He jingles when he walks. Be the silence.",
    ),
    actors: [changer],
    xp: 150,
    silver: 45,
    infamy: 5,
    objectives: [
      meet(changer, "Cut the purse", "Cut the money-changer's purse", {
        crouch: true,
        unseen: true,
      }),
    ],
  }),
  define({
    id: "c-debts",
    name: "Bad debts",
    quarter: market,
    moral: "choice",
    category: "Intimidation or mercy",
    brief:
      "Corvin the lender wants Pell squeezed for what he owes. Lean on Pell with your blade drawn for Corvin's cut, or burn Corvin's notes in the hall brazier and free half the street of him.",
    giver: giver(
      at("Exchange Hall", 8, 8),
      "Corvin the lender",
      "Pell owes. Remind him.",
    ),
    actors: [debtor],
    xp: 200,
    silver: 0,
    objectives: [
      meet(debtor, "Lean on Pell", "Squeeze Pell, blade drawn", {
        branch: "bad",
        armed: true,
        infamy: 8,
        silver: 45,
      }),
      use(
        at("Exchange Hall", -3, -5),
        "Burn the notes",
        "Or burn the lender's notes",
        {
          branch: "good",
          renown: 9,
        },
      ),
    ],
  }),
  // ---- Bell Court ----
  define({
    id: "c-cobbler",
    name: "The cobbler's rescue",
    quarter: "Bell Court",
    moral: "good",
    category: "Rescue",
    brief:
      "A watchman is beating the cobbler for a toll he cannot pay. Put the bully down - mind, the watch stand together - and help the cobbler to his feet.",
    giver: giver(
      at("Bell Court", -6, 8),
      "the cobbler's daughter",
      "Please, he'll break his hands!",
    ),
    actors: [bully, cobbler],
    xp: 200,
    silver: 20,
    renown: 8,
    objectives: [
      down([bully], "Stop the bullying watchman"),
      meet(cobbler, "Help him up", "Help the cobbler up", { stage: 1 }),
    ],
  }),
  define({
    id: "c-frame",
    name: "A loaf and a lie",
    quarter: "Bell Court",
    moral: "bad",
    category: "Frame-up",
    brief:
      "A rival baker wants Hob gone. Crouch and slip a stolen purse into Hob's apron unseen, then point Sergeant Brask at him.",
    giver: giver(
      at("Bell Court", 7, -6),
      "Gilda the rival baker",
      "One purse in the wrong apron, and the market's mine.",
    ),
    actors: [baker, sergeant],
    xp: 200,
    silver: 35,
    infamy: 10,
    objectives: [
      meet(baker, "Plant the purse", "Plant the purse on Hob", {
        crouch: true,
        unseen: true,
      }),
      meet(sergeant, "Point him out", "Point the sergeant at Hob", {
        stage: 1,
      }),
    ],
  }),
  define({
    id: "c-bellfire",
    name: "Smoke over the court",
    quarter: "Bell Court",
    moral: "good",
    category: "Timed rescue",
    brief:
      "A chimney fire has caught the court's west eaves. Fill a bucket at the trough and douse all three blazes inside two minutes.",
    giver: giver(
      at("Bell Court", -2, -9),
      "a frightened lamplighter",
      "Fire! Water, from the trough!",
    ),
    seconds: 120,
    xp: 200,
    silver: 30,
    renown: 7,
    objectives: [
      use(
        at("Bell Court", 0, -6),
        "Fill a bucket",
        "Fill a bucket at the trough",
      ),
      use(at("Bell Court", -7, 0), "Douse the fire", "Douse the first blaze", {
        stage: 1,
      }),
      use(at("Bell Court", -7, 6), "Douse the fire", "Douse the second blaze", {
        stage: 1,
      }),
      use(at("Bell Court", -6, 12), "Douse the fire", "Douse the third blaze", {
        stage: 1,
      }),
    ],
  }),
  // ---- North Gate ----
  define({
    id: "c-sabotage",
    name: "Spoil the gate post",
    quarter: "North Gate",
    moral: "bad",
    category: "Sabotage",
    brief:
      "The Crows want the gate guards blind on the next smuggling night. Crouch unseen to wet their powder keg and cut the alarm rope by the North Gate.",
    giver: giver(
      at("North Gate", -10, -10),
      "a Crow in a grey hood",
      "Wet powder, cut rope. Easy silver.",
    ),
    xp: 200,
    silver: 40,
    infamy: 8,
    objectives: [
      use(at("North Gate", -6, -2), "Wet the powder", "Wet the powder keg", {
        crouch: true,
        unseen: true,
      }),
      use(at("North Gate", 6, 2), "Cut the rope", "Cut the alarm rope", {
        crouch: true,
        unseen: true,
      }),
    ],
  }),
  define({
    id: "c-banner",
    name: "Banner on the tower",
    quarter: "North Gate",
    moral: "good",
    category: "Climb",
    brief:
      "Raise the townsfolk's banner where the whole city can see it: on top of a North Gate tower.",
    giver: giver(
      at("North Gate", 10, -10),
      "a banner-maker",
      "Higher than the watch's colours, if you dare.",
    ),
    xp: 250,
    silver: 30,
    renown: 5,
    objectives: [
      use(
        up("North Gate", -11, 1, 12),
        "Raise the banner",
        "Raise the banner on the gate tower",
        {
          radius: 2.5,
        },
      ),
    ],
  }),
  // ---- Watch Keep ----
  define({
    id: "c-letter",
    name: "A letter for the cells",
    quarter: "Watch Keep",
    moral: "good",
    category: "Delivery",
    brief:
      "Ilse's husband is held in the Keep for a debt. Slip her letter through the cell grate on the keep's east side.",
    giver: giver(
      at("Watch Keep", 14, -14),
      "Ilse",
      "Just so he knows we're waiting.",
    ),
    xp: 150,
    silver: 20,
    renown: 5,
    objectives: [
      use(
        at("Watch Keep", 10, 4),
        "Pass the letter",
        "Pass the letter through the grate",
      ),
    ],
  }),
  define({
    id: "c-paychest",
    name: "The watch's pay chest",
    quarter: "Watch Keep",
    moral: "bad",
    category: "Heist",
    brief:
      "The watch's wages sit in a chest in the Keep yard. Crack it unseen and get the silver out by the south gate without a guard engaging you.",
    giver: giver(
      at("Watch Keep", -14, -14),
      "Mags the fence",
      "Wages they squeezed from us. Squeeze back.",
    ),
    fail: ["detected"],
    xp: 300,
    silver: 80,
    infamy: 12,
    objectives: [
      use(
        at("Watch Keep", 2, 6),
        "Crack the chest",
        "Crack the pay chest unseen",
        {
          crouch: true,
          unseen: true,
          checkpoint: true,
        },
      ),
      reach(at("Watch Keep", 0, -16), "Out by the south gate", { stage: 1 }),
    ],
  }),
  define({
    id: "c-keeproofs",
    name: "Keep roof run",
    quarter: "Watch Keep",
    moral: "neutral",
    category: "Parkour, timed",
    brief:
      "The Keep's urchins say nobody can touch both keep-house roofs and be back in the lane inside two minutes.",
    giver: giver(
      at("Watch Keep", 22, 2),
      "a keep urchin",
      "Two roofs and back. Bet you can't.",
    ),
    seconds: 120,
    xp: 200,
    silver: 25,
    objectives: [
      reach(up("Watch Keep", -11, 12, 6), "Touch the west keep-house roof"),
      reach(up("Watch Keep", 11, 12, 6), "Touch the east keep-house roof", {
        stage: 1,
      }),
      reach(at("Watch Keep", 22, 2), "Back to the urchin", { stage: 2 }),
    ],
  }),
  // ---- Cedar Park ----
  define({
    id: "c-wren",
    name: "Little Wren",
    quarter: "Cedar Park",
    moral: "good",
    category: "Escort",
    brief:
      "Little Wren has lost her mother in Cedar Park. Find her among the trees and lead her north to the park gate, where her mother is searching. Stay close: she follows only while you are near.",
    giver: giver(
      at("Cedar Park", 0, 22),
      "Wren's mother",
      "Small, red hood. Please bring her to me!",
    ),
    actors: [child],
    xp: 200,
    silver: 25,
    renown: 8,
    objectives: [
      meet(child, "Take her hand", "Find little Wren"),
      escort(child, at("Cedar Park", 0, 22), "Lead Wren to her mother", {
        stage: 1,
      }),
    ],
  }),
  define({
    id: "c-herbs",
    name: "Herbs for the fever",
    quarter: "Cedar Park",
    moral: "good",
    category: "Gathering and delivery",
    brief:
      "Agna the weaver has the fever. Gather three bunches of feverfew in Cedar Park and carry the medicine to her in the West Arcade.",
    giver: giver(
      at("Cedar Park", 14, 12),
      "Mother Rook the herbalist",
      "Feverfew under the cedars. Quick now.",
    ),
    actors: [weaver],
    xp: 200,
    silver: 30,
    renown: 6,
    objectives: [
      use(
        at("Cedar Park", -8, -6),
        "Pick feverfew",
        "Pick feverfew by the west cedars",
      ),
      use(
        at("Cedar Park", 7, -9),
        "Pick feverfew",
        "Pick feverfew by the pond",
      ),
      use(
        at("Cedar Park", 2, 9),
        "Pick feverfew",
        "Pick feverfew by the north path",
      ),
      meet(weaver, "Give the medicine", "Bring the medicine to Agna", {
        stage: 1,
      }),
    ],
  }),
  define({
    id: "c-odo",
    name: "The tax-farmer",
    quarter: "Cedar Park",
    moral: "choice",
    category: "Assassination or warning",
    brief:
      "Master Selk pays well for Odo Varr's silence. Odo walks Cedar Park in watch livery. Assassinate him for the contract - or find him and warn him to leave the city.",
    giver: giver(
      at("Cedar Park", -16, 14),
      "Selk's go-between",
      "Odo Varr. Make it quiet. Make it final.",
    ),
    actors: [odo],
    xp: 300,
    silver: 0,
    objectives: [
      down([odo], "Assassinate Odo Varr", {
        branch: "bad",
        infamy: 14,
        silver: 100,
      }),
      meet(odo, "Warn him", "Or warn Odo of the contract", {
        branch: "good",
        renown: 7,
        silver: 10,
      }),
    ],
  }),
  // ---- Glass Gardens ----
  define({
    id: "c-gardener",
    name: "The gardener's purse",
    quarter: "Glass Gardens",
    moral: "good",
    category: "Chase",
    brief:
      "A purse-snatcher is ambling off through the Glass Gardens with a gardener's wages. Catch the thief and return the purse.",
    giver: giver(
      at("Glass Gardens", -6, -12),
      "a weeping gardener",
      "A whole month's pay!",
    ),
    actors: [gardener, bloomThief],
    xp: 200,
    silver: 25,
    renown: 6,
    objectives: [
      meet(bloomThief, "Seize the thief", "Seize the purse-snatcher"),
      meet(gardener, "Return the purse", "Return the purse", { stage: 1 }),
    ],
  }),
  define({
    id: "c-bloom",
    name: "The night lily",
    quarter: "Glass Gardens",
    moral: "bad",
    category: "Theft",
    brief:
      "Someone in the city pays in silver for a cut night lily, and the glasshouse keepers will not sell one. Take it, crouched and unseen.",
    giver: giver(
      at("Glass Gardens", 12, 4),
      "a veiled buyer",
      "Cut low on the stem. They say it smells of rain.",
    ),
    xp: 150,
    silver: 40,
    infamy: 5,
    objectives: [
      use(
        at("Glass Gardens", 8, 8),
        "Cut the lily",
        "Cut the night lily unseen",
        {
          crouch: true,
          unseen: true,
        },
      ),
    ],
  }),
  define({
    id: "c-shakedown",
    name: "Garden shakedown",
    quarter: "Glass Gardens",
    moral: "good",
    category: "Combat",
    brief:
      "Two crooked guards are shaking down the glasshouse growers. Put them down, and keep the grower alive.",
    giver: giver(
      at("Glass Gardens", 0, -16),
      "a grower's apprentice",
      "They take half, then they take more.",
    ),
    actors: [grower, ...shakedown],
    keep: ["grower"],
    xp: 250,
    silver: 35,
    renown: 6,
    objectives: [down(shakedown, "Put down the crooked guards")],
  }),
  // ---- South Works ----
  define({
    id: "c-worksfire",
    name: "Fire at the works",
    quarter: "South Works",
    moral: "good",
    category: "Timed rescue",
    brief:
      "The South Works dye-house is burning. Fill a bucket at the well and put out all three fires inside two minutes before it spreads.",
    giver: giver(
      at("South Works", -6, 12),
      "the works foreman",
      "The well, the well! Before the vats go up!",
    ),
    seconds: 120,
    xp: 200,
    silver: 35,
    renown: 8,
    objectives: [
      use(
        at("South Works", -4, 8),
        "Fill a bucket",
        "Fill a bucket at the well",
      ),
      use(
        at("South Works", -8, -2),
        "Douse the fire",
        "Douse the dye-house fire",
        { stage: 1 },
      ),
      use(at("South Works", 4, -6), "Douse the fire", "Douse the stack fire", {
        stage: 1,
      }),
      use(at("South Works", -2, -10), "Douse the fire", "Douse the yard fire", {
        stage: 1,
      }),
    ],
  }),
  define({
    id: "c-powder",
    name: "Spoiled powder",
    quarter: "South Works",
    moral: "bad",
    category: "Sabotage",
    brief:
      "The works send black powder to the watch. A rival wants it spoiled: wet two crates in the yard, crouched and unseen.",
    giver: giver(
      at("South Works", 10, 12),
      "a sour-faced chandler",
      "Damp powder makes a quiet watch.",
    ),
    xp: 200,
    silver: 40,
    infamy: 7,
    objectives: [
      use(
        at("South Works", 6, 4),
        "Wet the crate",
        "Wet the first powder crate",
        { crouch: true, unseen: true },
      ),
      use(
        at("South Works", -10, 4),
        "Wet the crate",
        "Wet the second powder crate",
        { crouch: true, unseen: true },
      ),
    ],
  }),
  define({
    id: "c-foundry",
    name: "Foundry tower",
    quarter: "South Works",
    moral: "neutral",
    category: "Climb, timed",
    brief:
      "The works' apprentices race up the foundry tower on feast days. Reach its top inside two minutes.",
    giver: giver(
      at("South Works", 2, 14),
      "a soot-black apprentice",
      "Top of the stack in two minutes. Go!",
    ),
    seconds: 120,
    xp: 250,
    silver: 30,
    renown: 2,
    objectives: [
      reach(up("South Works", 11, 0, 12), "Reach the top of the foundry tower"),
    ],
  }),
  // ---- West Arcade ----
  define({
    id: "c-cloth",
    name: "Stolen cloth",
    quarter: "West Arcade",
    moral: "good",
    category: "Retrieval",
    brief:
      "Thieves have stashed Agna's bolts of dyed cloth on the arcade roof. Climb up, recover them and carry them back to her.",
    giver: giver(
      at("West Arcade", 9, 6),
      "Agna's apprentice",
      "On the roof - we saw them haul it up!",
    ),
    actors: [weaver],
    xp: 200,
    silver: 30,
    renown: 6,
    objectives: [
      use(
        up("West Arcade", 0, 0, 5),
        "Take the cloth",
        "Recover the cloth from the arcade roof",
        { radius: 2.5 },
      ),
      meet(weaver, "Return the cloth", "Return the cloth to Agna", {
        stage: 1,
      }),
    ],
  }),
  define({
    id: "c-tinker",
    name: "The tinker's toll",
    quarter: "West Arcade",
    moral: "good",
    category: "Rescue",
    brief:
      "A watchman on the take is shaking the tinker for a toll at the arcade's north end. Put him down and see the tinker safe.",
    giver: giver(
      at("West Arcade", 7, 18),
      "a tinker's boy",
      "He takes our pots and then our pennies.",
    ),
    actors: [arcadeBully, tinker],
    xp: 200,
    silver: 20,
    renown: 7,
    objectives: [
      down([arcadeBully], "Stop the watchman"),
      meet(tinker, "See him safe", "See the tinker safe", { stage: 1 }),
    ],
  }),
  define({
    id: "c-dues",
    name: "Protection money",
    quarter: "West Arcade",
    moral: "bad",
    category: "Intimidation",
    brief:
      "The Crows collect 'protection' from the arcade stalls. Draw a blade and lean on the glover and the potter for this week's dues.",
    giver: giver(
      at("West Arcade", -9, -12),
      "a Crow collector",
      "Show them steel. They always pay.",
    ),
    actors: dues,
    xp: 150,
    silver: 50,
    infamy: 9,
    objectives: dues.map((d) =>
      meet(d, "Demand the dues", "Collect from " + d.name, { armed: true }),
    ),
  }),
  // ---- Salt Tower ----
  define({
    id: "c-saltlamp",
    name: "The signal lamp",
    quarter: "Salt Tower",
    moral: "good",
    category: "Climb",
    brief:
      "The salt barges come in at dusk and the signal lamp on Salt Tower has gone out. Climb the tower and light it.",
    giver: giver(
      at("Salt Tower", 6, 0),
      "a bargeman's wife",
      "No lamp, and they'll run aground on the weir.",
    ),
    xp: 250,
    silver: 35,
    renown: 4,
    objectives: [
      use(
        up("Salt Tower", 0, 10, 15),
        "Light the lamp",
        "Light the lamp atop Salt Tower",
        { radius: 2.5 },
      ),
    ],
  }),
  define({
    id: "c-smuggle",
    name: "Smuggler's run",
    quarter: "Salt Tower",
    moral: "bad",
    category: "Smuggling, stealth",
    brief:
      "Take a bale of untaxed salt from the Salt Tower yard to the Crows' drop by the North Gate. If a guard engages you, the run is blown.",
    giver: giver(
      at("Salt Tower", -8, -4),
      "a Crow smuggler",
      "Quiet roads, no watch. The drop's by the gate.",
    ),
    fail: ["detected"],
    xp: 300,
    silver: 70,
    infamy: 10,
    objectives: [
      use(
        at("Salt Tower", -6, -8),
        "Shoulder the bale",
        "Pick up the salt bale",
        { checkpoint: true },
      ),
      reach(at("North Gate", -14, 4), "Leave it at the Crows' drop", {
        stage: 1,
      }),
    ],
  }),
  define({
    id: "c-informer",
    name: "The informer",
    quarter: "Salt Tower",
    moral: "choice",
    category: "Takedown or mercy",
    brief:
      "Sly Teodor sells the names of the watch's critics. Silence him, or warn the families he named so they can get away first.",
    giver: giver(
      at("Salt Tower", 10, -8),
      "a frightened neighbour",
      "He's sold three families this month.",
    ),
    actors: [informer],
    xp: 250,
    silver: 0,
    objectives: [
      down([informer], "Silence Teodor", {
        branch: "bad",
        infamy: 7,
        silver: 45,
      }),
      use(
        at("Salt Tower", -12, -14),
        "Warn them",
        "Or warn the named families",
        { branch: "good", renown: 9, silver: 10 },
      ),
    ],
  }),
];

// ---- The way out ----
// The writ of passage, sealed once the story is done and enough other deeds
// are, good or bad: shown at Leeward's Toll Gate it is leave to walk its
// streets (src/wardens.ts). Nothing but the Wardens stands in the way of
// going without one.
export const gateRule = { side: 8 };
export const storyIds = challenges.filter((c) => c.story).map((c) => c.id);
export function gateProgress(
  done: (id: string) => boolean,
  all: Challenge[] = challenges,
) {
  const ours = all.filter((c) => !c.town),
    story = ours.filter((c) => c.story),
    side = ours.filter((c) => !c.story && !c.hidden);
  const s = story.filter((c) => done(c.id)).length,
    d = side.filter((c) => done(c.id)).length;
  return {
    story: s,
    stories: story.length,
    side: Math.min(d, gateRule.side),
    sides: gateRule.side,
    open: s === story.length && d >= gateRule.side,
  };
}
// Where the road out begins, for the map and the pillar of light over it:
// through the North Gate arch, on the street this side.
export const exit = () => {
  const g = anchor("North Gate");
  return ground({ x: g.x, z: g.z - 5 }, 6);
};
// ---- Grants ----
const granted: ((name: string, id: string) => void)[] = [];
export const whenGranted = (fn: (name: string, id: string) => void) =>
  void granted.push(fn);
export const grant = (name: string, id: string) => {
  for (const fn of granted) fn(name, id);
};
