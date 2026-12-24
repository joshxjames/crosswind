import { materials } from "./catalog";
import type { Combat } from "./combat";
import { bombCap, ids } from "./inventory";

// Notices stack for a few seconds each instead of replacing one another.
export class Toasts {
  items: { text: string; until: number }[] = [];
  constructor(
    readonly seconds = 2.6,
    readonly limit = 4,
  ) {}
  // Returns true when the visible list changed.
  push(text: string, now: number) {
    if (!text) return false;
    const until = now + this.seconds * 1000,
      same = this.items.find((t) => t.text === text);
    if (same) {
      same.until = until;
      return false;
    }
    this.items.push({ text, until });
    if (this.items.length > this.limit) this.items.shift();
    return true;
  }
  expire(now: number) {
    const before = this.items.length;
    this.items = this.items.filter((t) => t.until > now);
    return this.items.length !== before;
  }
  clear() {
    const had = this.items.length > 0;
    this.items = [];
    return had;
  }
}
// Building materials and consumables carried, for the counters on the HUD.
export function resources(
  c: Combat,
): { name: string; count: number | string }[] {
  return [
    ...materials.map((m, i) => ({ name: m.name, count: c.pack.stock[i] })),
    { name: "Bandage", count: c.pack.count(ids.bandage) },
    { name: "Medkit", count: c.pack.count(ids.medkit) },
    // Bombs are capped, so the counter shows the cap: BOMB 1/3.
    { name: "Bomb", count: c.pack.count(ids.bomb) + "/" + bombCap },
    { name: "Silver", count: c.pack.count(ids.silver) },
  ];
}
