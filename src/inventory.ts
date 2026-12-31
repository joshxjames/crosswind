import { materials, pickups, weapons } from "./catalog";
import type { Point, Player } from "./controller";
import { box, solids } from "./world";

export const rarity = ["Common", "Uncommon", "Rare", "Epic"];
export const colours = ["#c9d6df", "#54dbb1", "#72baff", "#c7a1ff"];
// Carried supplies after the weapons: the three building materials, then the
// rest. `drop` is the bundle the pack drops at once.
export const supplies = [
  ...materials.map((m, i) => ({ name: m.name, tier: i, drop: 10, heal: 0 })),
  { name: "Arrows", tier: 1, drop: 4, heal: 0 },
  { name: "Bandage", tier: 1, drop: 1, heal: 25 },
  { name: "Medkit", tier: 3, drop: 1, heal: 65 },
  { name: "Bomb", tier: 2, drop: 1, heal: 0 },
  // Saltpetre, sulfur, charcoal and fuses were bomb ingredients when bombs
  // were crafted. They stay in the list so saved item ids keep their
  // meaning, but nothing gives them any more (see `retired`).
  { name: "Saltpetre", tier: 1, drop: 3, heal: 0 },
  { name: "Sulfur", tier: 1, drop: 2, heal: 0 },
  { name: "Charcoal", tier: 0, drop: 2, heal: 0 },
  { name: "Black powder", tier: 2, drop: 1, heal: 0 },
  { name: "Fuse", tier: 0, drop: 2, heal: 0 },
  // The purse: coin earned from challenges and spent in the city's shops.
  // Dropped a handful at a time.
  { name: "Silver", tier: 1, drop: 10, heal: 0 },
  // What the wild animals yield (src/hunt.ts), sold and cooked on Shop Row.
  // A pelt is a hide taken whole, by a clean shot.
  { name: "Game", tier: 0, drop: 1, heal: 0 },
  { name: "Hide", tier: 1, drop: 1, heal: 0 },
  { name: "Fine pelt", tier: 2, drop: 1, heal: 0 },
  { name: "Antlers", tier: 2, drop: 1, heal: 0 },
];
export const items = [
  ...weapons.map((w, i) => ({ name: w.name, tier: [0, 1, 1, 2][i] })),
  ...supplies,
];
export const bowSlot = weapons.findIndex((w) => w.mode === "arrow");
// Item ids are indices into items: the weapons, then the supplies in order.
// Saves store them, so a change here needs a save migration.
const first = weapons.length;
export const ids = {
  wood: first,
  stone: first + 1,
  metal: first + 2,
  arrows: first + 3,
  bandage: first + 4,
  medkit: first + 5,
  bomb: first + 6,
  saltpetre: first + 7,
  sulfur: first + 8,
  charcoal: first + 9,
  powder: first + 10,
  fuse: first + 11,
  silver: first + 12,
  game: first + 13,
  hide: first + 14,
  pelt: first + 15,
  antlers: first + 16,
};
// Everything hunting yields, in the order the profile keeps it.
export const spoils = [ids.game, ids.hide, ids.pelt, ids.antlers];
// The most bombs the pack holds. Bombs are bought on Shop Row, so this is
// what makes them precious.
export const bombCap = 3;
// How many of an item the pack can hold, Infinity for no limit.
const caps: { [id: number]: number } = {
  [ids.bomb]: bombCap,
  // A few animals' worth, and then it is time to go to market.
  [ids.game]: 12,
  [ids.hide]: 4,
  [ids.pelt]: 4,
  [ids.antlers]: 2,
};
export const capOf = (id: number) => caps[id] ?? Infinity;
// What the player is told when the pack is full of an item.
export const fullNotice = (id: number) => {
  const name = items[id].name.toLowerCase();
  return (
    "You can carry " +
    capOf(id) +
    " " +
    (id === ids.game
      ? "cuts of game"
      : id === ids.antlers
        ? "sets of antlers"
        : name + "s")
  );
};
// Old bomb ingredients nothing hands out any more. Older packs may still
// hold some; the pack screen hides them once there are none.
export const retired = [ids.saltpetre, ids.sulfur, ids.charcoal, ids.fuse];
type Stack = { id: number; qty: number };
type Site = Point & {
  name: string;
  kind: "cache" | "node";
  loot: Stack[];
  uses: number;
};
// `own` marks what the player dropped. Picking it back up is not gathering.
export type Drop = Point &
  Stack & { loaded?: number; bonus?: number; own?: boolean };
const cache = (x: number, z: number, loot: Stack[]): Site => ({
  name: "Supply chest",
  kind: "cache",
  x,
  y: 0,
  z,
  loot,
  uses: 1,
});
const node = (name: string, id: number, qty: number, x: number, z: number) =>
  ({ name, kind: "node", x, y: 0, z, uses: 3, loot: [{ id, qty }] }) as Site;
const nodes: Site[] = materials.map((_, i) =>
  node(
    ["Timber", "Stone pile", "Scrap metal"][i],
    ids.wood + i,
    [12, 9, 6][i],
    15 + i * 3,
    -20.5,
  ),
);
// Chests never hold bombs: they are bought on Shop Row (src/shops.ts). The
// order of this list is stored in saves, so new sites go on the end.
export const sites = [
  cache(12, -20.5, [
    { id: ids.arrows, qty: 6 },
    { id: ids.medkit, qty: 1 },
    { id: ids.bandage, qty: 2 },
  ]),
  ...nodes,
  cache(-3, -1, [
    { id: ids.wood, qty: 16 },
    { id: ids.arrows, qty: 6 },
    { id: ids.bandage, qty: 1 },
  ]),
  cache(-24, -16, [
    { id: ids.arrows, qty: 4 },
    { id: ids.medkit, qty: 1 },
  ]),
  cache(9, 7, [
    { id: ids.metal, qty: 24 },
    { id: ids.medkit, qty: 2 },
    { id: ids.stone, qty: 12 },
  ]),
];
sites[sites.length - 1].y = 4;
sites.push(
  ...nodes.map((n, i) => ({ ...n, x: 72, z: -46 + i * 2 })),
  cache(65.5, -52, [
    { id: ids.bandage, qty: 1 },
    { id: ids.arrows, qty: 8 },
  ]),
  cache(66, -12, [{ id: ids.bandage, qty: 2 }]),
  { ...cache(74, -30, [{ id: ids.metal, qty: 18 }]), y: 6 },
  cache(-64, 66, [{ id: ids.medkit, qty: 2 }]),
  // Inside the vault north-west of the yard: the black powder the Break in
  // mission is after.
  cache(-27.6, 27.6, [
    { id: ids.powder, qty: 2 },
    { id: ids.medkit, qty: 1 },
  ]),
);
// Saves from before the bomb cap list four more sites: the saltpetre and
// sulfur piles that used to end this list. src/save.ts drops them.
export const retiredSites = 4;
// Bases persist after collection, leaving a physical empty container or pallet.
export function installSites() {
  for (const b of bases) if (!solids.includes(b)) solids.push(b);
}
const bases = sites.map((s) =>
  box(s.x, s.y + 0.175, s.z, 1.18, 0.35, 0.86, "#4a3423"),
);
const distance = (p: Point, q: Point) =>
  Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
const of = (id: number, qty: number) => ({ id, qty });
// Field crafting: turn gathered materials into supplies. Bombs are not
// crafted; they are bought on Shop Row.
export const recipes: { makes: number; qty: number; cost: Stack[] }[] = [
  { makes: ids.bandage, qty: 1, cost: [of(ids.wood, 10)] },
  {
    makes: ids.medkit,
    qty: 1,
    cost: [of(ids.bandage, 2), of(ids.metal, 6)],
  },
  { makes: ids.arrows, qty: 4, cost: [of(ids.wood, 4), of(ids.stone, 2)] },
  // Soft leather, cut into strips.
  { makes: ids.bandage, qty: 2, cost: [of(ids.hide, 1)] },
];
export const recipeText = (r: (typeof recipes)[number]) =>
  items[r.makes].name +
  " ×" +
  r.qty +
  "  /  " +
  r.cost.map((c) => c.qty + " " + items[c.id].name).join(" + ");
export class Inventory {
  stock = materials.map((m) => m.stock);
  // Carried supplies after the materials, in item order from Arrows.
  other: number[] = supplies
    .slice(materials.length)
    .map((s) => (s.name === "Bandage" ? 2 : 0));
  remaining = sites.map((s) => s.uses);
  // Progression multipliers, set through Combat.apply.
  loot = 1;
  healing = 1;
  // Fractions of loot bonus not yet paid out, by item.
  carry: { [id: number]: number } = {};
  // Items lent for practice (the range's and the yard's bombs), by id. They
  // are used up first and taken back by `settle` on the way out, so they
  // never reach the city or a save.
  lent: { [id: number]: number } = {};
  drops: Drop[] = pickups.map((p) => ({
    ...p,
    y: 0,
    id: p.slot,
    qty: 1,
    loaded: weapons[p.slot].capacity,
    // The bow comes with a quiver.
    bonus: weapons[p.slot].mode === "arrow" ? 12 : 0,
  }));
  gear = weapons.map((w, i) => {
    const other = this.other,
      arrow = w.mode === "arrow",
      // Arrows lead the other supplies.
      quiver = 0,
      owned = i < 2;
    return {
      owned,
      loaded: owned ? w.capacity : 0,
      // The bow draws from the carried arrows.
      get reserve() {
        return arrow ? other[quiver] : 0;
      },
      set reserve(q: number) {
        if (arrow && Number.isSafeInteger(q) && q >= 0) other[quiver] = q;
      },
    };
  });
  count(id: number) {
    if (id < ids.wood) return Number(this.gear[id]?.owned ?? false);
    return (
      (id < ids.arrows
        ? this.stock[id - ids.wood]
        : this.other[id - ids.arrows]) ?? 0
    );
  }
  private change(id: number, qty: number) {
    const next = this.count(id) + qty;
    if (id < ids.wood || !items[id] || !Number.isSafeInteger(next) || next < 0)
      return false;
    if (id < ids.arrows) this.stock[id - ids.wood] = next;
    else this.other[id - ids.arrows] = next;
    // What leaves the pack is the lent stock first.
    if (qty < 0 && this.lent[id])
      this.lent[id] = Math.max(0, this.lent[id] + qty);
    return true;
  }
  // How many more of an item the pack can take.
  room(id: number) {
    return Math.max(0, capOf(id) - this.count(id));
  }
  // Add carried supplies, as a grant rather than a find. Stops at the
  // item's cap; false if nothing could be added. `force` (the developer
  // panel) goes past the cap.
  give(id: number, qty: number, force = false) {
    if (qty > 0 && !force) qty = Math.min(qty, this.room(id));
    if (!qty) return false;
    return this.change(id, qty);
  }
  // Give for practice: up to the cap, and taken back by `settle`.
  lend(id: number, qty: number) {
    const before = this.count(id);
    this.give(id, qty);
    const added = this.count(id) - before;
    if (added) this.lent[id] = (this.lent[id] ?? 0) + added;
    return added;
  }
  // Take back what is left of everything lent.
  settle() {
    for (const [id, qty] of Object.entries(this.lent)) {
      const n = Math.min(qty, this.count(Number(id)));
      if (n) this.change(Number(id), -n);
    }
    this.lent = {};
  }
  // The count of an item that is the player's own, not lent.
  owned(id: number) {
    return Math.max(0, this.count(id) - (this.lent[id] ?? 0));
  }
  // Use up carried supplies. Fails without spending if there are too few.
  spend(id: number, qty = 1) {
    return this.count(id) >= qty && this.change(id, -qty);
  }
  canCraft(index: number) {
    const r = recipes[index];
    return !!r && r.cost.every((c) => this.count(c.id) >= c.qty);
  }
  // All costs are checked before anything is spent.
  craft(index: number) {
    const r = recipes[index];
    if (!this.canCraft(index)) return "Not enough materials";
    for (const c of r.cost) this.change(c.id, -c.qty);
    this.change(r.makes, r.qty);
    return "Crafted " + r.qty + " " + items[r.makes].name;
  }
  heal(p: Player, id: number) {
    const gain = supplies[id - ids.wood]?.heal;
    if (!gain || !this.count(id)) return "No healing supply";
    // Health is shown rounded up, so judge and heal by that.
    const shown = Math.ceil(p.health);
    if (shown >= 100) return "Health full";
    if (p.health <= 0) return "Cannot heal";
    const restored = Math.min(Math.round(gain * this.healing), 100 - shown);
    this.change(id, -1);
    p.health = shown + restored;
    return "+" + restored + " HP";
  }
  drop(p: Player, id: number, all = false) {
    if (!id || !this.count(id) || !p.grounded) return false;
    const position = { x: p.x, y: p.y, z: p.z };
    if (id < ids.wood) {
      const weapon = this.gear[id];
      this.drops.push({
        ...position,
        id,
        qty: 1,
        loaded: weapon.loaded,
        own: true,
      });
      weapon.loaded = 0;
      weapon.owned = false;
    } else {
      const qty = all
        ? this.count(id)
        : Math.min(this.count(id), supplies[id - ids.wood].drop);
      if (!this.change(id, -qty)) return false;
      const existing = this.drops.find(
        (d) => d.id === id && distance(d, p) < 0.45,
      );
      if (existing) {
        existing.qty += qty;
        existing.own = true;
      } else this.drops.push({ ...position, id, qty, own: true });
    }
    return true;
  }
  nearby(p: Point) {
    let near: Drop | Site | undefined,
      limit = 1.85;
    for (const d of this.drops) {
      const dist = distance(p, d);
      if (dist < Math.min(limit, 1.35)) {
        near = d;
        limit = dist;
      }
    }
    for (const [i, site] of sites.entries()) {
      const dist = distance(p, site);
      if (this.remaining[i] && dist < limit) {
        near = site;
        limit = dist;
      }
    }
    return near;
  }
  prompt(p: Point) {
    const obj = this.nearby(p);
    if (!obj) return "";
    if ("id" in obj) return "G  Pick up " + items[obj.id].name + " ×" + obj.qty;
    return obj.kind === "cache"
      ? "G  Open supply chest"
      : "G  Harvest " +
          obj.name +
          "  /  " +
          this.remaining[sites.indexOf(obj)] +
          " left";
  }
  collect(p: Point): { message: string; slot?: number; gained?: Stack[] } {
    const obj = this.nearby(p);
    if (!obj) return { message: "Nothing nearby" };
    if ("id" in obj) {
      if (obj.id < ids.wood) {
        const gear = this.gear[obj.id];
        if (gear.owned) return { message: "Already equipped" };
        gear.owned = true;
        gear.loaded = obj.loaded ?? 0;
        gear.reserve += obj.bonus ?? 0;
      } else {
        // A full pack takes what it has room for and leaves the rest.
        const qty = Math.min(obj.qty, this.room(obj.id));
        if (!qty) return { message: fullNotice(obj.id) };
        if (!this.change(obj.id, qty)) return { message: "Cannot collect" };
        if (qty < obj.qty) {
          obj.qty -= qty;
          return {
            message:
              "+" +
              qty +
              " " +
              items[obj.id].name +
              "  /  " +
              fullNotice(obj.id),
            gained: obj.own ? [] : [{ id: obj.id, qty }],
          };
        }
      }
      this.drops.splice(this.drops.indexOf(obj), 1);
      return {
        message: "+" + obj.qty + " " + items[obj.id].name,
        slot: obj.id < ids.wood ? obj.id : undefined,
        gained: obj.own ? [] : [{ id: obj.id, qty: obj.qty }],
      };
    }
    const index = sites.indexOf(obj);
    this.remaining[index]--;
    // The loot bonus adds up across chests instead of rounding every
    // stack up, so a single medkit does not become two.
    const gained = obj.loot.map((s) => {
      const raw = s.qty * this.loot + (this.carry[s.id] ?? 0),
        qty = Math.floor(raw + 1e-9);
      this.carry[s.id] = raw - qty;
      return { id: s.id, qty: Math.min(qty, this.room(s.id)) };
    });
    for (const stack of gained) this.change(stack.id, stack.qty);
    return {
      message: gained
        .map((s) => "+" + s.qty + " " + items[s.id].name)
        .join(" / "),
      gained,
    };
  }
}
