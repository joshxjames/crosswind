import {
  actor,
  at,
  define,
  down,
  escort,
  giver,
  meet,
  reach,
  up,
  use,
  type Challenge,
} from "./challenges";
import { roadX } from "./realm";

// Leeward's own challenges, given by its own people about its own streets
// (src/leeward.ts). They are the same kind of thing as Crosswind's
// (src/challenges.ts) and settled the same way, but they are a second
// city's: none counts towards Crosswind's writ of passage, and what they ask
// is of the place, its Wardens, its lamps and the road over the moor.
export const leewardQuarter = "Leeward";
const make = (
  c: Omit<Parameters<typeof define>[0], "quarter" | "town">,
): Challenge => define({ ...c, quarter: leewardQuarter, town: "leeward" });

const moor = { x: Math.round(roadX(470)), z: 470 };
const pilgrim = actor(
  "aldith",
  "Aldith",
  "Civilian",
  at("Pilgrims' Rest", 6, -6),
);
const bravos = [
  actor("bravo1", "Hob", "Melee", at("Slate Yard", -3, 2)),
  actor("bravo2", "Rusk", "Guard", at("Slate Yard", 3, -4)),
  actor("bravo3", "Senna", "Archer", at("Slate Yard", 4, 6)),
];
const reeve = actor(
  "reeve",
  "Reeve Oswin",
  "Civilian",
  at("Cross Market", -6, 14),
);
const crier = actor(
  "crier",
  "Pell the crier",
  "Civilian",
  at("Lantern Row", 0, 6),
);

export const leewardChallenges: Challenge[] = [
  make({
    id: "l-beacon",
    name: "Light over the moor",
    moral: "good",
    category: "Climbing",
    brief:
      "The Beacon has been dark a week and carts are missing the road. Climb the tower by any way you can find and set the basket alight.",
    giver: giver(
      at("The Beacon", 8, 6),
      "Marl the beacon keeper",
      "My leg's broke and the moor's black as pitch. Can you climb?",
    ),
    xp: 260,
    silver: 30,
    renown: 5,
    objectives: [
      reach(up("The Beacon", 2.6, 0, 20), "Climb to the top of The Beacon"),
      use(
        up("The Beacon", 2.6, 0, 20),
        "Light the beacon",
        "Light the beacon",
        { stage: 1 },
      ),
    ],
  }),
  make({
    id: "l-post",
    name: "Post rider",
    moral: "neutral",
    category: "Riding against the clock",
    brief:
      "The post is late and the rider is drunk. Take the bag from Leeward out over the moor to Crosswind's Spice Market inside five minutes. There are horses outside the Toll Gate.",
    giver: giver(
      at("Toll Gate", 5, 14),
      "Wenna the postmistress",
      "Five minutes to the Spice Market. The grey's the quick one.",
    ),
    seconds: 300,
    xp: 320,
    silver: 55,
    renown: 3,
    objectives: [
      // Out on the road at the top of the rise, on foot or in the saddle.
      {
        on: "reach",
        x: moor.x,
        z: moor.z,
        radius: 45,
        text: "Ride over the moor",
      },
      {
        on: "reach",
        ...at("Spice Market"),
        radius: 6,
        text: "Bring the post to the Spice Market",
        stage: 1,
      },
    ],
  }),
  make({
    id: "l-ledger",
    name: "The second ledger",
    moral: "choice",
    category: "Stealth infiltration",
    brief:
      "The Warden captain keeps two ledgers of the toll, and only one is honest. Lift the other from the court of Warden Hall without being seen. Then give it to the reeve, who will put it right, or sell it to the crier, who will put it about.",
    giver: giver(
      at("Cross Market", 8, -14),
      "Isolde the weaver",
      "Twenty silver a head, and the town sees twelve. Ask me where the rest goes.",
    ),
    actors: [reeve, crier],
    xp: 360,
    silver: 35,
    objectives: [
      use(
        at("Warden Hall", 7, 9),
        "Take the ledger",
        "Take the second ledger",
        { crouch: true, unseen: true, checkpoint: true },
      ),
      meet(reeve, "Hand it over", "Give the ledger to Reeve Oswin", {
        stage: 1,
        branch: "good",
        renown: 8,
      }),
      meet(crier, "Sell it", "Or sell it to Pell the crier", {
        stage: 1,
        branch: "bad",
        infamy: 6,
        silver: 45,
      }),
    ],
  }),
  make({
    id: "l-pilgrim",
    name: "Safe to the gate",
    moral: "good",
    category: "Escort",
    brief:
      "Aldith came to the shrine on foot and is afraid of the streets back. See her from Pilgrims' Rest to the Toll Gate. She keeps up with you while you stay close.",
    giver: giver(
      at("Pilgrims' Rest", -6, 8),
      "Brother Anselm",
      "She'll not ask, so I will. Walk with her?",
    ),
    actors: [pilgrim],
    keep: ["aldith"],
    xp: 280,
    silver: 20,
    renown: 7,
    objectives: [
      meet(pilgrim, "Offer your arm", "Speak to Aldith by the shrine"),
      escort(pilgrim, at("Toll Gate", 0, 12), "Walk Aldith to the Toll Gate", {
        stage: 1,
      }),
    ],
  }),
  make({
    id: "l-lamps",
    name: "A dark hour",
    moral: "bad",
    category: "Sabotage",
    brief:
      "Something is coming through Lantern Row tonight that would rather not be looked at. Put out its three lamps, crouched and out of the Wardens' sight.",
    giver: giver(
      at("Lantern Row", -9, -9),
      "A man with no name",
      "Three lamps. I never saw you, you never saw me.",
    ),
    xp: 260,
    silver: 60,
    infamy: 7,
    objectives: [
      [-8, 2, "Put out the west lamp"],
      [1, -9, "Put out the south lamp"],
      [9, 3, "Put out the east lamp"],
    ].map(([x, z, text]) =>
      use(
        at("Lantern Row", x as number, z as number),
        "Put out the lamp",
        text as string,
        { crouch: true, unseen: true },
      ),
    ),
  }),
  make({
    id: "l-yard",
    name: "Trouble at the Slate Yard",
    moral: "good",
    category: "Combat",
    brief:
      "Three hired blades have taken over the Slate Yard and nobody can cut stone. The Wardens say it is not their business. Make it yours.",
    giver: giver(
      at("Slate Yard", -13, -10),
      "Garrow the mason",
      "Three of them, and one's got a bow. Watch the stacks.",
    ),
    actors: bravos,
    xp: 380,
    silver: 65,
    renown: 6,
    objectives: [down(bravos, "Clear the hired blades out of the Slate Yard")],
  }),
];
