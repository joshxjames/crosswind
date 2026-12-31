import type { Trade } from "./trades";

// What a conversation is made from: who is speaking, where, when, and what
// they can see and have heard of the player. Plain facts, gathered by
// src/parley.ts in the game and made up by the tests.

// What somebody is, as far as talking to them goes.
export type Kind =
  // Townsfolk on their errands, those who keep a counter, and those riding
  // about the streets.
  | "folk"
  | "keeper"
  | "horseman"
  // Crosswind's watch, its other guards and the archers on its roofs.
  | "watch"
  | "guard"
  | "sentry"
  // Leeward's Wardens, on the ground and up on its roofs.
  | "warden"
  | "lookout"
  // Out on the road between the towns.
  | "walker"
  | "rider"
  | "carter"
  // On the river and beside it.
  | "angler"
  | "paddler";
export type Town = "crosswind" | "leeward";
export type Temper =
  "warm" | "blunt" | "gloomy" | "merry" | "sly" | "grand" | "shy";
export type Person = {
  // The same for the same person every time the game is played.
  key: string;
  first: string;
  last: string;
  female: boolean;
  kind: Kind;
  town: Town;
  trade: Trade;
  temper: Temper;
  // Where they live, as it is said: "the Spice Market".
  home: string;
  // Which way of talking of their own they have (src/talk/manner.ts).
  quirk: number;
  // A name everybody knows them by, for the shopkeepers.
  known?: string;
};
// Somebody spoken of.
export type Ref = {
  key?: string;
  first: string;
  last: string;
  female: boolean;
  trade: string;
  home?: string;
  // How they stand to the speaker, "my cousin", if they do.
  rel?: string;
  // How they are first mentioned.
  full: string;
};
export type Scene = {
  // Where the talk is: which town, or out on the road, and the nearest place
  // with a name.
  town: Town;
  road: boolean;
  here: string;
  // Metres along the road from Crosswind to Leeward, 0 to 1, out on it.
  way: number;
  hour: number;
  rain: number;
  speaker: {
    // What is in their arms, whether they stand at a stall, are up on a
    // horse, and its colour, and where someone on the road is bound.
    carry: "" | "sack" | "crate" | "bucket";
    stall: boolean;
    coat: string;
    bound?: Town;
    // Who they were standing about with.
    with?: Person;
  };
  player: {
    mounted: boolean;
    hood: boolean;
    hurt: boolean;
    wet: boolean;
    roof: boolean;
    sword: boolean;
    bow: boolean;
    renown: number;
    infamy: number;
    silver: number;
    leave: "" | "writ" | "toll" | "stamp";
    found: string[];
    // Challenges done, by id, and how those with a choice were settled.
    deeds: string[];
    choices: { [id: string]: "good" | "bad" };
    mist: boolean;
  };
  // Whether the guards were out after somebody a little while ago.
  alarm: boolean;
  // Work being offered about the town: who by, and where.
  offers: { name: string; quarter: string; id: string }[];
  // The other people of the town, who may be spoken of by name and then met.
  folk: Person[];
  // Where one of them is to be found now, if they are about.
  whereabouts?(key: string): string | undefined;
};
export const places: { [t in Town]: string[] } = {
  crosswind: [
    "the Spice Market",
    "the Exchange Hall",
    "Bell Court",
    "the North Gate",
    "the Yard",
    "the Watch Keep",
    "Cedar Park",
    "the Glass Gardens",
    "the South Works",
    "the West Arcade",
    "the Salt Tower",
  ],
  leeward: [
    "the Toll Gate",
    "the Cross Market",
    "Warden Hall",
    "the Beacon",
    "Lantern Row",
    "the Slate Yard",
    "Pilgrims' Rest",
  ],
};
// A landmark as it is spoken of.
export const spoken = (name: string) =>
  /^(Bell Court|Cedar Park|Warden Hall|Lantern Row|Pilgrims' Rest)$/.test(name)
    ? name
    : "the " + name.replace(/^The /, "");
export const townName = (t: Town) =>
  t === "crosswind" ? "Crosswind" : "Leeward";
export const other = (t: Town): Town =>
  t === "crosswind" ? "leeward" : "crosswind";
export type Part = "dawn" | "morning" | "noon" | "afternoon" | "evening" | "night";
export const partOf = (hour: number): Part =>
  hour < 5 || hour >= 21
    ? "night"
    : hour < 7.5
      ? "dawn"
      : hour < 11.5
        ? "morning"
        : hour < 13.5
          ? "noon"
          : hour < 17.5
            ? "afternoon"
            : "evening";
export const isGuard = (k: Kind) =>
  k === "watch" ||
  k === "guard" ||
  k === "sentry" ||
  k === "warden" ||
  k === "lookout";
export const onRoad = (k: Kind) =>
  k === "walker" || k === "rider" || k === "carter";

// ---- Topics ----
// What a topic is about, which is also what the player can ask after.
export type About =
  | "news"
  | "work"
  | "place"
  | "road"
  | "law"
  | "self"
  | "you"
  | "deed"
  | "tale"
  | "time"
  | "word";
export type Reply = {
  // What the player says, and what they are answered.
  say: string | string[];
  answer: string | string[];
  // What that leads on to; without it the topic is done with.
  then?: Reply[];
  // How it leaves the person feeling about the player.
  mood?: number;
  // Something the player has told them about themselves.
  tell?: [string, string];
  // Taking a message to somebody.
  carry?: boolean;
};
// A list to choose from for a slot. An entry in parts is read as {x}, {x.1},
// {x.2} and so on, so that what goes together stays together.
export type Pool = readonly (string | readonly string[])[];
export type Topic = {
  id: string;
  about: About;
  // Whether it can come up here. A number above one makes it likelier than
  // others: the more it has to do with the moment, the higher.
  when?: (s: Scene, me: Person) => boolean | number;
  with?: { [slot: string]: Pool };
  open: string | string[];
  // What it was about, for "the last time we spoke": "that business with
  // the goose".
  thing?: string;
  // What was said of {who}, put to them: "you lost your goose".
  gist?: string;
  // A message for {who}, as the player would put it to them.
  message?: string;
  replies: Reply[];
};
export const r = (
  say: string | string[],
  answer: string | string[],
  then?: Reply[],
  more?: Omit<Reply, "say" | "answer" | "then">,
): Reply => ({ say, answer, ...(then ? { then } : {}), ...more });
