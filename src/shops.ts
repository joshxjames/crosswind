import { capOf, fullNotice, ids, items } from "./inventory";
import { weapons } from "./catalog";

// What the shops of Shop Row sell and what buying does (src/interiors.ts
// lays the shops out). Prices are list prices in silver; a shop asks the
// list price times a factor, the player's standing in the city (see
// src/standing.ts), rounded and never under one coin. Pure: the caller
// hands in the pack, the player and the purse.
//
// Bombs are only had here: the pack holds three (bombCap in
// src/inventory.ts) and a shop will not sell past that. One costs about
// what a city challenge pays (20 to 110 silver, most 30 to 40), so each
// throw is a choice. The smithy is cheapest, the provisioner asks a little
// more and the witch more again.
export const bombPrices = { smithy: 30, provisioner: 34, witch: 38 };

type Pack = {
  count(id: number): number;
  give(id: number, qty: number): boolean;
  spend(id: number, qty?: number): boolean;
  gear: { owned: boolean; loaded: number }[];
};
type Body = { health: number; stamina: number };
// Something on a shop's list. `item` and `qty` go into the pack; `weapon`
// is a weapon slot handed over, sold only to someone without one; `health`
// and `stamina` are eaten or drunk on the spot.
export type Ware = {
  name: string;
  price: number;
  note: string;
  item?: number;
  qty?: number;
  weapon?: number;
  health?: number;
  stamina?: number;
  // Something of the player's own handed over for it, as well as the silver
  // or, with a price of nothing, in place of any.
  takes?: { id: number; qty: number };
};
// What a shop will give for something the player brings in.
export type Offer = { id: number; price: number; note: string };
export type Shop = {
  id: string;
  name: string;
  keeper: string;
  greeting: string;
  wares: Ware[];
  buys?: Offer[];
};
const slot = (name: string) => weapons.findIndex((w) => w.name === name);
const goods = (id: number, qty: number, price: number, note: string): Ware => ({
  name: items[id].name + (qty > 1 ? " ×" + qty : ""),
  item: id,
  qty,
  price,
  note,
});
export const shops: Shop[] = [
  {
    id: "tavern",
    name: "The Wind and Lantern",
    keeper: "Marta the landlady",
    greeting: "Sit, eat, warm yourself. Coin first.",
    wares: [
      {
        name: "Bowl of mutton stew",
        price: 6,
        health: 35,
        note: "Eaten here. Restores 35 health",
      },
      {
        name: "Mug of dark ale",
        price: 3,
        stamina: 100,
        note: "Drunk here. Restores all stamina",
      },
      {
        name: "Your own game, roasted",
        price: 0,
        takes: { id: ids.game, qty: 1 },
        health: 60,
        stamina: 100,
        note: "Eaten here. 60 health and all stamina, for one cut of game",
      },
      goods(ids.bandage, 1, 9, "Carried. Heals 25 with the heal key"),
    ],
    buys: [{ id: ids.game, price: 4, note: "For the spit" }],
  },
  {
    id: "provisioner",
    name: "Hollow & Hearth Provisions",
    keeper: "Old Tobin",
    greeting: "Remedies, tonics, a bomb or two. All honest.",
    wares: [
      goods(ids.bandage, 2, 16, "Carried. Each heals 25"),
      goods(ids.medkit, 1, 32, "Carried. Heals 65"),
      {
        name: "Willowbark tonic",
        price: 5,
        stamina: 100,
        health: 10,
        note: "Drunk here. All stamina and 10 health",
      },
      goods(ids.bomb, 1, bombPrices.provisioner, "Thrown with the bomb key"),
    ],
  },
  {
    id: "smithy",
    name: "Ironhand Smithy",
    keeper: "Brannoc the smith",
    greeting: "Steel for those who can pay for it.",
    wares: [
      {
        name: "Sword",
        weapon: slot("Sword"),
        price: 80,
        note: "Weapon 2. Only if you have none",
      },
      {
        name: "Dagger",
        weapon: slot("Dagger"),
        price: 45,
        note: "Weapon 3. Quick and quiet",
      },
      goods(ids.bomb, 1, bombPrices.smithy, "Thrown with the bomb key"),
      goods(ids.metal, 12, 12, "Building"),
    ],
  },
  {
    id: "fletcher",
    name: "The Grey Goose",
    keeper: "Wynn the fletcher",
    greeting: "Goose-feathered, true as a plumb line.",
    wares: [
      goods(ids.arrows, 6, 9, "For the bow"),
      goods(ids.arrows, 20, 26, "For the bow, a full quiver"),
      {
        name: "Bow",
        weapon: slot("Bow"),
        price: 60,
        note: "Weapon 4. Only if you have none",
      },
      {
        ...goods(ids.arrows, 16, 0, "Tipped with horn, for a set of antlers"),
        takes: { id: ids.antlers, qty: 1 },
      },
      goods(ids.wood, 12, 6, "Building and arrows"),
    ],
    buys: [
      { id: ids.hide, price: 9, note: "Holed, but it'll make quivers" },
      { id: ids.pelt, price: 22, note: "Not a mark on it" },
      { id: ids.antlers, price: 18, note: "For nocks and handles" },
    ],
  },
  {
    id: "witch",
    name: "The Crooked Cauldron",
    keeper: "Mother Hesk",
    greeting: "Mind the cat. Mind the jars more.",
    wares: [
      {
        name: "Nettle draught",
        price: 8,
        health: 45,
        stamina: 100,
        note: "Drunk here. 45 health and all stamina",
      },
      goods(ids.medkit, 1, 30, "Carried. Heals 65"),
      goods(ids.bomb, 1, bombPrices.witch, "Thrown with the bomb key"),
    ],
  },
];
export const shop = (id: string) => shops.find((s) => s.id === id);
// What a ware costs at a standing factor.
export const priceOf = (w: Ware, factor = 1) =>
  w.takes && !w.price ? 0 : Math.max(1, Math.round(w.price * factor));
// What it pays for something brought in: more to somebody well thought of.
export const offerOf = (o: Offer, factor = 1) =>
  Math.max(1, Math.round(o.price / factor));
export function sell(o: Offer, pack: Pack, factor = 1) {
  if (!pack.spend(o.id))
    return { ok: false, message: "You have none to sell" };
  const pay = offerOf(o, factor);
  pack.give(ids.silver, pay);
  return {
    ok: true,
    message: "Sold " + items[o.id].name + " for " + pay + " silver",
  };
}
// Why a ware cannot be bought now, or "" if it can.
export function refusal(w: Ware, pack: Pack, body: Body, factor = 1) {
  if (w.weapon !== undefined && pack.gear[w.weapon]?.owned)
    return "Already carried";
  // Food and drink are taken on the spot, so they are not sold to someone
  // they would do nothing for.
  if (
    w.item === undefined &&
    w.weapon === undefined &&
    (!w.health || Math.ceil(body.health) >= 100) &&
    (!w.stamina || body.stamina >= 99.5)
  )
    return w.stamina && !w.health ? "Stamina full" : "No need of it now";
  if (w.takes && pack.count(w.takes.id) < w.takes.qty)
    return "Needs " + w.takes.qty + " " + items[w.takes.id].name.toLowerCase();
  // Nothing is sold past what the pack can hold.
  if (w.item !== undefined && pack.count(w.item) + (w.qty ?? 1) > capOf(w.item))
    return fullNotice(w.item);
  if (pack.count(ids.silver) < priceOf(w, factor)) return "Not enough silver";
  return "";
}
// Buy a ware: the silver is spent and the goods given, or nothing happens.
// Returns what to tell the player and whether it went through.
export function buy(w: Ware, pack: Pack, body: Body, factor = 1) {
  const why = refusal(w, pack, body, factor);
  if (why) return { ok: false, message: why };
  const cost = priceOf(w, factor);
  if (!pack.spend(ids.silver, cost))
    return { ok: false, message: "Not enough silver" };
  if (w.takes) pack.spend(w.takes.id, w.takes.qty);
  if (w.item !== undefined) pack.give(w.item, w.qty ?? 1);
  if (w.weapon !== undefined) {
    const g = pack.gear[w.weapon];
    g.owned = true;
    g.loaded = weapons[w.weapon].capacity;
  }
  const said: string[] = [];
  if (w.health) {
    const before = Math.ceil(body.health);
    body.health = Math.min(100, before + w.health);
    said.push("+" + (Math.ceil(body.health) - before) + " HP");
  }
  if (w.stamina) {
    body.stamina = Math.min(100, body.stamina + w.stamina);
    said.push("stamina restored");
  }
  return {
    ok: true,
    message:
      (cost ? "Bought " + w.name + " for " + cost + " silver" : w.name) +
      (said.length ? "  /  " + said.join(", ") : ""),
  };
}
