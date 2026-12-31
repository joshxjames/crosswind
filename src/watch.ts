// The city watch: watchmen who keep the streets for the city but lord it
// over the townsfolk, and how the watch and the patrol react to a weapon
// drawn in the street. The behaviour itself is in src/patrol.ts; these are
// its numbers, its lines and where the watch walks.

// Rates are per decision, about ten a second (src/patrol.ts decides for each
// agent every sixth tick); times are in ticks of 1/60 s; distances in metres.
export const watchTuning = {
  // Everyone's walk about their business, metres a second, before their own
  // pace (src/locomotion.ts, the stroll).
  stroll: 1.35,
  // A drawn weapon is noticed within this range, in view.
  notice: 12,
  // Closer than this it unsettles faster.
  close: 4,
  // Unease a drawn weapon adds per decision, close and further off, and the
  // factor while it is being swung or drawn. It brings a warning and a
  // stand-off, never an attack: only a crime does that (Patrol.crime).
  near: 0.026,
  far: 0.016,
  swing: 4,
  // Unease lost per decision once the weapon is away or out of sight: a
  // watchman settles back to its rounds about four seconds after a warning.
  calm: 0.012,
  // Unease at which a watchman shouts a warning, comes over to stand off at
  // `standoff`, and below which it goes back to its rounds.
  bark: 0.25,
  approach: 0.4,
  standoff: 2.6,
  settle: 0.04,
  // Guards this near a townsperson the player hurts hear of it and attack,
  // as does any who sees the player then.
  rally: 14,
  // A barked line is shown only to a player this close.
  earshot: 20,
  // How far, compared with a sheathed one, a drawn weapon in view speeds a
  // patrol guard's suspicion (within `notice`).
  drawn: 1.6,
  // Townsfolk back away from a drawn weapon this close in view (from four
  // metres otherwise), and step out of a watchman's way this close.
  shy: 7,
  avoid: 2.8,
  // Harassment: the first comes after `first` ticks, each watchman rests
  // `rest` ticks between its own, and the whole watch at least `lull` between
  // any two. It picks on a townsperson within `reach` on its level, walks up
  // to `arm`, and lands `blows` shoves or cuffs, `gap` ticks apart after a
  // `windup`. Each takes `damage` but never leaves the townsperson below
  // `floor` HP. The last may knock the victim down (stunned `down` ticks)
  // with chance `knockdown`. Victims cower within `cower` of it and flee
  // when it is done or after `give` ticks.
  first: [420, 1200] as const,
  rest: [1500, 2700] as const,
  lull: 1200,
  reach: 11,
  arm: 1.4,
  blows: [1, 3] as const,
  windup: 26,
  gap: 48,
  damage: 7,
  floor: 32,
  knockdown: 0.5,
  down: 80,
  cower: 5,
  give: 900,
  // A watchman gives up on a victim it has not reached after this long.
  chase: 900,
};

// After an alarm (a body found, a cry, a guard engaging) every guard is on
// alert for `ticks`: they see and hear `sense` times as far, grow sure of
// what they see `sure` times as fast, and search `search` times as long.
export const alarmTuning = { ticks: 3600, sense: 1.3, sure: 1.6, search: 2 };

export const barks = {
  warn: [
    "Put that away!",
    "Sheathe it, or I'll take it off you.",
    "No blades drawn in the street!",
  ],
  hostile: ["Murderous dog!", "Seize that one!", "Watch, to me!"],
  harass: [
    "Out of my way, peasant!",
    "Pay your toll!",
    "Did I say you could pass?",
    "Watch where you walk.",
  ],
  guard: ["Drop your weapon!", "Who goes there, armed?"],
  // A roof sentry warning someone off the rooftops.
  roof: [
    "Get down off the roofs!",
    "You there, off the rooftops!",
    "No one walks the roofs. Down!",
  ],
} as const;

type Route = readonly (readonly [number, number])[];
// Explore city: a pair walking the Spice Market lanes side by side, one on
// rounds through Bell Court, and townsfolk shopping the stalls, crossing the
// Exchange Hall and the court.
export const cityWatch: { watchmen: Route[]; townsfolk: Route[] } = {
  watchmen: [
    [
      [62, -50],
      [62, -32],
      [65, -32],
      [65, -50],
    ],
    [
      [63, -50],
      [63, -32],
      [66, -32],
      [66, -50],
    ],
    [
      [60, 2],
      [68, 2],
      [68, 10],
      [60, 10],
    ],
  ],
  townsfolk: [
    [
      [62, -42],
      [66, -42],
      [66, -37],
      [62, -37],
    ],
    [
      [60, -48],
      [60, -34],
    ],
    [
      [61, 3],
      [67, 9],
    ],
    [
      [65, -20],
      [65, -4],
    ],
  ],
};
// Patrol district: a pair on rounds about the start line and a townsperson
// crossing behind them, north of the fighting.
export const yardWatch: { watchmen: Route[]; townsfolk: Route[] } = {
  watchmen: [
    [
      [-6, -2],
      [6, -2],
      [6, 2],
      [-6, 2],
    ],
    [
      [-5, -1],
      [5, -1],
      [5, 1],
      [-5, 1],
    ],
  ],
  townsfolk: [
    [
      [-4, 3],
      [3, 3],
      [3, 0],
    ],
  ],
};
