import { materials, pickups, weapons } from "./catalog";
import type { Point, Player } from "./controller";
import { box, solids } from "./world";

export const rarity = ["Common", "Uncommon", "Rare", "Epic"];
export const colours = ["#c9d6df", "#54dbb1", "#72baff", "#c7a1ff"];
export const supplies = [
  ...materials.map((m, i) => ({ name: m.name, tier: i, drop: 10, heal: 0 })),
  { name: "Arrows", tier: 1, drop: 4, heal: 0 },
  { name: "Pistol rounds", tier: 0, drop: 8, heal: 0 },
  { name: "Rifle rounds", tier: 2, drop: 12, heal: 0 },
  { name: "Bandage", tier: 1, drop: 1, heal: 25 },
  { name: "Medkit", tier: 3, drop: 1, heal: 65 },
  { name: "Grenade", tier: 2, drop: 1, heal: 0 },
];
export const items = [
  ...weapons.map((w, i) => ({ name: w.name, tier: [0, 1, 1, 2, 0, 3][i] })),
  ...supplies,
];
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
const nodes: Site[] = materials.map((_, id) => ({
  name: ["Timber", "Stone pile", "Scrap metal"][id],
  kind: "node",
  x: 15 + id * 3,
  y: 0,
  z: -20.5,
  uses: 3,
  loot: [{ id: id + 6, qty: [12, 9, 6][id] }],
}));
export const sites = [
  cache(12, -20.5, [
    { id: 10, qty: 8 },
    { id: 13, qty: 1 },
    { id: 12, qty: 2 },
  ]),
  ...nodes,
  cache(-3, -1, [
    { id: 6, qty: 16 },
    { id: 9, qty: 6 },
    { id: 12, qty: 1 },
  ]),
  cache(-24, -16, [
    { id: 11, qty: 24 },
    { id: 13, qty: 1 },
  ]),
  cache(9, 7, [
    { id: 8, qty: 24 },
    { id: 13, qty: 2 },
    { id: 10, qty: 16 },
  ]),
];
sites[sites.length - 1].y = 4;
sites.push(
  ...nodes.map((n, i) => ({ ...n, x: 72, z: -46 + i * 2 })),
  cache(65.5, -52, [{ id: 10, qty: 12 }]),
  cache(66, -12, [{ id: 12, qty: 2 }]),
  { ...cache(74, -30, [{ id: 8, qty: 18 }]), y: 6 },
  cache(-64, 66, [{ id: 13, qty: 2 }]),
  // Inside the vault north-west of the yard.
  cache(-27.6, 27.6, [
    { id: 14, qty: 2 },
    { id: 11, qty: 24 },
    { id: 13, qty: 1 },
  ]),
);
// Bases persist after collection, leaving a physical empty container or pallet.
export function installSites() {
  for (const b of bases) if (!solids.includes(b)) solids.push(b);
}
const bases = sites.map((s) =>
  box(s.x, s.y + 0.175, s.z, 1.18, 0.35, 0.86, "#294659"),
);
const distance = (p: Point, q: Point) =>
  Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
// Field crafting: turn gathered materials into supplies.
export const recipes: { makes: number; qty: number; cost: Stack[] }[] = [
  { makes: 12, qty: 1, cost: [{ id: 6, qty: 10 }] },
  {
    makes: 13,
    qty: 1,
    cost: [
      { id: 12, qty: 2 },
      { id: 8, qty: 6 },
    ],
  },
  {
    makes: 9,
    qty: 4,
    cost: [
      { id: 6, qty: 4 },
      { id: 7, qty: 2 },
    ],
  },
  {
    makes: 10,
    qty: 8,
    cost: [
      { id: 8, qty: 4 },
      { id: 7, qty: 2 },
    ],
  },
  { makes: 11, qty: 12, cost: [{ id: 8, qty: 8 }] },
  {
    makes: 14,
    qty: 1,
    cost: [
      { id: 8, qty: 6 },
      { id: 7, qty: 4 },
    ],
  },
];
export const recipeText = (r: (typeof recipes)[number]) =>
  items[r.makes].name +
  " ×" +
  r.qty +
  "  /  " +
  r.cost.map((c) => c.qty + " " + items[c.id].name).join(" + ");
export class Inventory {
  stock = materials.map((m) => m.stock);
  other = [0, 32, 0, 2, 0, 1];
  remaining = sites.map((s) => s.uses);
  // Progression multipliers, set through Combat.apply.
  loot = 1;
  healing = 1;
  // Fractions of loot bonus not yet paid out, by item.
  carry: { [id: number]: number } = {};
  drops: Drop[] = pickups.map((p) => ({
    ...p,
    y: 0,
    id: p.slot,
    qty: 1,
    loaded: weapons[p.slot].capacity,
    bonus: weapons[p.slot].capacity * 4,
  }));
  gear = weapons.map((w, i) => {
    const ammo = this.other,
      owned = [0, 1, 4].includes(i);
    return {
      owned,
      loaded: owned ? w.capacity : 0,
      get reserve() {
        return w.capacity ? ammo[i - 3] : 0;
      },
      set reserve(q: number) {
        if (w.capacity && Number.isSafeInteger(q) && q >= 0) ammo[i - 3] = q;
      },
    };
  });
  count(id: number) {
    if (id < 6) return Number(this.gear[id]?.owned ?? false);
    return (id < 9 ? this.stock[id - 6] : this.other[id - 9]) ?? 0;
  }
  private change(id: number, qty: number) {
    const next = this.count(id) + qty;
    if (id < 6 || !items[id] || !Number.isSafeInteger(next) || next < 0)
      return false;
    if (id < 9) this.stock[id - 6] = next;
    else this.other[id - 9] = next;
    return true;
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
    const gain = supplies[id - 6]?.heal;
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
    if (id < 6) {
      const gun = this.gear[id];
      this.drops.push({
        ...position,
        id,
        qty: 1,
        loaded: gun.loaded,
        own: true,
      });
      gun.loaded = 0;
      gun.owned = false;
    } else {
      const qty = all
        ? this.count(id)
        : Math.min(this.count(id), supplies[id - 6].drop);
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
      if (obj.id < 6) {
        const gear = this.gear[obj.id];
        if (gear.owned) return { message: "Already equipped" };
        gear.owned = true;
        gear.loaded = obj.loaded ?? 0;
        gear.reserve += obj.bonus ?? 0;
      } else if (!this.change(obj.id, obj.qty))
        return { message: "Cannot collect" };
      this.drops.splice(this.drops.indexOf(obj), 1);
      return {
        message: "+" + obj.qty + " " + items[obj.id].name,
        slot: obj.id < 6 ? obj.id : undefined,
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
      return { id: s.id, qty };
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
