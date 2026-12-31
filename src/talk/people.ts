import { hash } from "./text";
import { tradesFor } from "./trades";
import {
  places,
  type Kind,
  type Person,
  type Ref,
  type Temper,
  type Town,
} from "./scene";

// Who everybody is. A person is worked out from which one of the town's
// people they are, so the same person is the same every time the game is
// played, and nothing about them needs keeping but what they remember
// (src/talk/book.ts).

const women =
  "Tamsin Orla Bettrys Ysolt Merrin Hesper Jennet Linnet Averil Rosamund Edony Thessaly Marjory Sabeth Idony Corisande Philippa Hawise Ottilie Damaris Perrin Sunniva Ingrith Maud Elspet Kerensa Tibby Lettice Muriel Alis Beatrix Cicely Dorcas Emmot Frideswide Greta Hilda Ibb Joan Katrin Lora Mabel Nesta Olwen Petronel Quenby Rohese Sidony Tilda Ursel Verity Winifred Annot Bridget Clemence Dulcie Effie Floria Gwenda Harriet Isemay Jocosa Keziah Lowena Milicent Nan Oriel Peg Rhoda Selby Thomasin Una Viola Wilmot Agace Barbary Constance Delphine Ede Goodeth".split(
    " ",
  );
const men =
  "Osric Aldous Barnaby Cuthbert Dunstan Edric Fulk Gervase Hamond Ivo Jasper Kit Lambert Matthew Nicol Oswin Piers Quentin Rafe Silas Tancred Ulric Victor Warin Alban Bartle Clement Drogo Everard Florian Gil Hugh Ingram Joss Kenelm Lucan Miles Noll Osbert Perkin Ralf Simon Tobias Umfrey Walter Adam Bevis Crispin Denzil Eustace Ferris Godfrey Harry Isaac Jankin Leofric Martin Ned Otho Percival Roland Stephen Theobald Wat Abel Benet Colin Diggory Emery Francis Gregory Hodge Jerome Luke Mungo Norris Oliver Patrick Randal Sampson Thurstan Vincent Wilfred".split(
    " ",
  );
const surnames =
  "Reed Ashby Bramble Cotter Dunmore Eastlake Fallow Garland Harrow Inch Jessop Kettle Larkin Marlow Nettle Oakes Pinder Quill Rudge Sallow Thorne Underhill Vane Winter Yarrow Applegarth Birch Coldwell Dray Elder Fennimore Goss Hartley Ivers Jarrow Kemble Lovell Mossop Nye Orchard Pellow Quarry Rainbird Skelton Tarrant Upton Vickery Wainwright Yates Arkwright Bellamy Crake Dimmock Ember Flint Gale Hobday Ironmonger Jolly Kestrel Lightfoot Midwinter Noakes Otter Peabody Ragwort Stillwater Truelove Unwin Verger Whitlock Barley Catchpole Dove Everley Finch Greenaway Hollin Jupe Knapper Loveday Merriweather Nightingale Overy Pepperell Ransome Sparrow Tallow Vetch Warboys Askew Bunting Cope Drinkwater Eldridge Furrow Gathercole Haywain Kindle Larch Mudge Nutley Osgood Penhallow Rushton Swift Tansy Wold Blackwood Clay Dabney Fairweather Gooch Halfpenny Loam Makepeace Nunn Pike Rowan Smallbone Trapp Weatherby".split(
    " ",
  );
export const namePools = { women, men, surnames };
const tempers: Temper[] = [
  "warm",
  "blunt",
  "gloomy",
  "merry",
  "sly",
  "grand",
  "shy",
];
// How many ways of talking there are (src/talk/manner.ts).
export const quirkCount = 12;
// Those whom the whole town knows by name already.
export const known: {
  [shop: string]: {
    first: string;
    last: string;
    female: boolean;
    temper: Temper;
    known: string;
  };
} = {
  tavern: {
    first: "Marta",
    last: "Wick",
    female: true,
    temper: "warm",
    known: "Marta the landlady",
  },
  provisioner: {
    first: "Tobin",
    last: "Hollow",
    female: false,
    temper: "sly",
    known: "Old Tobin",
  },
  smithy: {
    first: "Brannoc",
    last: "Ironhand",
    female: false,
    temper: "blunt",
    known: "Brannoc the smith",
  },
  fletcher: {
    first: "Wynn",
    last: "Grey",
    female: true,
    temper: "merry",
    known: "Wynn the fletcher",
  },
  witch: {
    first: "Mother",
    last: "Hesk",
    female: true,
    temper: "sly",
    known: "Mother Hesk",
  },
};
export type Seed = {
  // Which of the people of the town, or of the road, this is.
  town: Town;
  group: "town" | "road" | "river" | "quay" | "shop";
  index: number;
  kind: Kind;
  female: boolean;
  carry?: string;
  stall?: boolean;
  home?: string;
  shop?: string;
};
// Steps through a list so that neighbours in it are far apart and nobody
// shares both names with anybody else in their group.
const stride = (i: number, step: number, length: number) =>
  (((i * step) % length) + length) % length;
const offset = { town: 0, road: 311, river: 401, quay: 431, shop: 0 };
export function person(s: Seed): Person {
  const key = s.shop
      ? "shop:" + s.shop
      : s.town[0] + s.group[0] + (s.group === "road" ? "r" : "") + s.index,
    h = hash(key, 7),
    star = s.shop ? known[s.shop] : undefined;
  const n = s.index + offset[s.group] + (s.town === "leeward" ? 617 : 0),
    firsts = s.female ? women : men;
  const choice = tradesFor(s.kind, s.town, s.carry ?? "", s.stall),
    list = places[s.town];
  return {
    key,
    first: star?.first ?? firsts[stride(n, 31, firsts.length)],
    // Every name has come round once before the pairs begin to repeat.
    last:
      star?.last ??
      surnames[
        stride(n * 53 + Math.floor(n / surnames.length), 1, surnames.length)
      ],
    female: star?.female ?? s.female,
    kind: s.kind,
    town: s.town,
    // Gone round in turn, so that every trade there is has somebody at it.
    trade: choice[n % choice.length],
    temper: star?.temper ?? tempers[h % tempers.length],
    home: s.home ?? list[hash(key, 5) % list.length],
    quirk: hash(key, 11) % quirkCount,
    ...(star ? { known: star.known } : {}),
  };
}
// How somebody stands to somebody else, the same from both ends: people are
// paired off across the town, so that if one says "my cousin" of another, so
// does the other.
const ties = [
  "cousin",
  "neighbour",
  "oldest friend",
  "sister",
  "cousin",
] as const;
export function tieOf(a: Person, folk: readonly Person[]) {
  const around = folk.filter((p) => p.kind === "folk" && p.town === a.town);
  const i = around.findIndex((p) => p.key === a.key);
  if (i < 0) return;
  const b = around[around.length - 1 - i];
  if (!b || b.key === a.key) return;
  const kind = ties[Math.min(i, around.length - 1 - i) % ties.length],
    rel =
      kind === "sister" ? (b.female ? "sister" : "brother") : (kind as string);
  return { person: b, rel };
}
// Whoever a person calls their own: one of the town's people if they are
// tied to one, or else somebody out of sight, always the same.
export function kinOf(me: Person, folk: readonly Person[]): Ref {
  const tie = tieOf(me, folk);
  if (tie) return refOf(tie.person, tie.rel);
  const h = hash(me.key, 23),
    ref = stranger(h, "nobody"),
    ways = ref.female
      ? ["sister", "aunt", "cousin", "wife", "mother"]
      : ["brother", "uncle", "cousin", "husband", "father"];
  const rel = ways[(h >>> 5) % ways.length];
  if (
    rel === "mother" ||
    rel === "father" ||
    rel === "wife" ||
    rel === "husband"
  )
    return { ...ref, rel, full: "my " + rel };
  return { ...ref, rel, full: "my " + rel + " " + ref.first };
}
export const surnameOf = (h: number) => surnames[h % surnames.length];
export const refOf = (p: Person, rel?: string): Ref => ({
  key: p.key,
  first: p.first,
  last: p.last,
  female: p.female,
  trade: p.trade.n,
  home: p.home,
  ...(rel ? { rel } : {}),
  full: rel ? "my " + rel + " " + p.first : p.first + " " + p.last,
});
// Somebody nobody will ever meet: over in the other town, or long gone.
export function stranger(h: number, trade: string): Ref {
  const female = h % 2 === 0,
    list = female ? women : men,
    first = list[(h >>> 3) % list.length],
    last = surnames[(h >>> 11) % surnames.length];
  return {
    first,
    last,
    female,
    trade,
    home: "the pump",
    full: first + " " + last,
  };
}
