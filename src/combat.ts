import { takedown, distract } from "./stealth";
import { Patrol } from "./patrol";
import { Inventory } from "./inventory";
import type { Player, Point } from "./controller";
import { box, solids, type Box } from "./world";

import { weapons, basePerks, type GameEvent, type Perks } from "./catalog";
export { weapons, pickups } from "./catalog";
export const crates = [-22, -16].map((x) =>
  box(x, 0.72, -14, 1.45, 1.44, 1.45, "#aa6133"),
);
export const bots = [-23, -19, -15].map((x) => ({
  ...box(x, 1, -11.5, 1.08, 2, 0.72, "#ba394c"),
  feature: "bot" as const,
}));
export function restoreRange() {
  for (const b of [...crates, ...bots]) if (!solids.includes(b)) solids.push(b);
}
export type Target = {
  parts?: Box[];
  destroy?: () => void;
  body: Box;
  kind: "bot" | "crate" | "structure" | "npc";
  role?: string;
  hp: number;
  flash: number;
  windup: number;
  stun: number;
};
type Damage = { target: Target; amount: number };
type Shot = {
  origin: Point;
  velocity: Point;
  remaining: number;
  damage: number;
};
type Effect = { from: Point; to: Point; life: number };
function plus(a: Point, d: Point, k: number) {
  return { x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k };
}
function unit(a: Point, b: Point) {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = b.z - a.z;
  const s = Math.hypot(x, y, z) || 1;
  return { x: x / s, y: y / s, z: z / s };
}
// Intersect a finite ray against a box, including pitched ramp geometry.
function intersect(a: Point, d: Point, b: Box) {
  const c = Math.cos(b.angle),
    s = Math.sin(b.angle),
    y = a.y - b.y,
    z = b.cross ? a.x - b.x : a.z - b.z,
    run = b.cross ? d.x : d.z;
  let near = 0,
    far = Infinity;
  for (const [start, delta, size] of [
    [b.cross ? a.z - b.z : a.x - b.x, b.cross ? d.z : d.x, b.w],
    [y * c + z * s, d.y * c + run * s, b.h],
    [z * c - y * s, run * c - d.y * s, b.d],
  ]) {
    if (Math.abs(delta) < 1e-7) {
      if (Math.abs(start) > size / 2) return Infinity;
      continue;
    }
    const lo = (-size / 2 - start) / delta,
      hi = (size / 2 - start) / delta;
    near = Math.max(near, Math.min(lo, hi));
    far = Math.min(far, Math.max(lo, hi));
    if (far < near) return Infinity;
  }
  return near;
}
import { Builder } from "./building";
export class Combat {
  patrol?: Patrol;
  pack = new Inventory();
  build = new Builder(this);
  slot = 1;
  get bag() {
    return this.pack.gear;
  }
  targets: Target[] = [...bots, ...crates].map((body, i) => ({
    body,
    kind: i < 3 ? "bot" : "crate",
    hp: i < 3 ? 100 : 60,
    flash: 0,
    windup: 0,
    stun: 0,
  }));
  arrows: Shot[] = [];
  traces: Effect[] = [];
  cooldown = 0;
  reload = 0;
  combo = 0;
  window = 0;
  guard = 0;
  swing = 0;
  heavy = false;
  feedback = "";
  ttl = 0;
  hit = 0;
  previous = new Set<string>();
  // Presentation timers and flags read by the animation layer.
  finisher = 0;
  recoil = 0;
  aiming = false;
  perks = basePerks();
  // Drained once per simulation tick by the mission tracker.
  events: GameEvent[] = [];
  apply(perks: Perks) {
    this.perks = perks;
    this.pack.loot = perks.loot;
    this.pack.healing = perks.heal;
  }
  get power() {
    return this.weapon.damage * this.perks.damage[this.slot];
  }
  get weapon() {
    return weapons[this.slot];
  }
  get ammo() {
    return this.bag[this.slot];
  }
  get kills() {
    return this.targets.filter((t) => t.kind === "bot" && !t.hp).length;
  }
  equip(slot: number) {
    if (!this.bag[slot]?.owned) return false;
    this.slot = slot;
    this.reload = this.guard = this.combo = this.swing = this.window = 0;
    return true;
  }
  discard(p: Player, id: number, all = false) {
    if (!this.pack.drop(p, id, all)) return false;
    if (id === this.slot) this.equip(0);
    return true;
  }
  notify(message: string) {
    this.feedback = message;
    this.ttl = 48;
  }
  cast(origin: Point, d: Point, range: number, ignore?: Box) {
    let distance = range,
      body: Box | undefined;
    const check = (b: Box) => {
      const k = intersect(origin, d, b);
      if (k < distance) {
        body = b;
        distance = k;
      }
    };
    solids.forEach(check);
    for (const t of this.targets)
      if (t.hp && (t.kind === "bot" || t.kind === "npc") && t.body !== ignore)
        check(t.body);
    return {
      point: plus(origin, d, distance),
      body,
      target: this.targets.find(
        (t) => body && (t.body === body || t.parts?.includes(body)) && t.hp > 0,
      ),
    };
  }
  damage({ target: t, amount }: Damage) {
    if (!t.hp) return;
    t.hp = Math.max(0, t.hp - amount);
    t.flash = 8;
    this.hit = 8;
    let fallen = 0;
    if (!t.hp) {
      this.events.push({ type: "defeat", kind: t.kind, role: t.role });
      this.build.fallen = 0;
      t.destroy?.();
      fallen = this.build.fallen;
      const i = solids.indexOf(t.body);
      if (i !== -1) solids.splice(i, 1);
    }
    this.notify(
      t.hp
        ? "-" + amount + "   /   " + t.hp + " HP"
        : t.kind === "crate"
          ? "Cover broken"
          : t.kind === "structure"
            ? "Structure destroyed" +
              (fallen ? "  /  " + fallen + " collapsed" : "")
            : t.kind === "npc"
              ? "NPC down"
              : "Bot defeated",
    );
  }
  attack(p: Player, yaw: number, pitch: number, eye: Point, heavy: boolean) {
    const w = this.weapon,
      melee = w.mode === "melee";
    if (!melee && !this.ammo.loaded) {
      this.notify("Empty - press T");
      return;
    }
    const cost = melee ? (heavy ? 22 : 7) : 0;
    if (p.stamina < cost) {
      this.notify("Recover stamina");
      return;
    }
    if (cost) {
      p.stamina -= cost;
      p.recovery = 0.6;
    }
    this.patrol?.hear(p, melee ? 5 : w.mode === "arrow" ? 7 : 24);
    this.cooldown = Math.round(w.interval * (heavy ? 1.65 : 1));
    this.heavy = heavy;
    this.swing = heavy ? 24 : 12;
    p.facing = yaw;
    const start = { x: p.x, y: p.y + p.height * 0.66, z: p.z };
    const f = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) };
    if (melee) {
      this.combo = heavy ? 0 : this.window ? (this.combo % 3) + 1 : 1;
      this.window = w.interval + 30;
      this.notify(heavy ? "Heavy strike" : "Combo " + this.combo);
      const amount = Math.round(
        this.power * (heavy ? 2 : this.combo === 3 ? 1.6 : 1),
      );
      for (const target of this.targets) {
        const b =
            target.parts?.reduce(
              (closest, part) =>
                Math.hypot(part.x - p.x, part.y - start.y, part.z - p.z) <
                Math.hypot(
                  closest.x - p.x,
                  closest.y - start.y,
                  closest.z - p.z,
                )
                  ? part
                  : closest,
              target.body,
            ) ?? target.body,
          dir = unit(start, b);
        if (
          dir.x * f.x + dir.z * f.z < 0.58 &&
          Math.hypot(start.x - b.x, start.z - b.z) > 0.45
        )
          continue;
        if (this.cast(start, dir, w.range).target === target)
          this.damage({ target, amount });
      }
      return;
    }
    this.ammo.loaded--;
    this.recoil = 8;
    const aim = this.cast(
      eye,
      {
        x: f.x * Math.cos(pitch),
        y: -Math.sin(pitch),
        z: f.z * Math.cos(pitch),
      },
      w.range + 9,
    );
    const dir = unit(start, aim.point);
    if (w.mode === "arrow") {
      this.arrows.push({
        origin: start,
        velocity: plus({ x: 0, y: 0, z: 0 }, dir, 26),
        remaining: w.range,
        damage: Math.round(this.power),
      });
      if (this.ammo.reserve)
        this.reload = Math.round(w.reload * this.perks.reload);
    } else {
      const hit = this.cast(start, dir, w.range);
      this.traces.push({ from: start, to: hit.point, life: 4 });
      if (hit.target)
        this.damage({ target: hit.target, amount: Math.round(this.power) });
    }
  }
  projectiles() {
    this.traces = this.traces.filter((e) => --e.life > 0);
    this.arrows = this.arrows.filter((a) => {
      const v = a.velocity;
      const length = Math.min(Math.hypot(v.x, v.y, v.z) / 60, a.remaining);
      const hit = this.cast(a.origin, unit({ x: 0, y: 0, z: 0 }, v), length);
      if (hit.target) this.damage({ target: hit.target, amount: a.damage });
      a.origin = hit.point;
      v.y -= 9.81 / 60;
      a.remaining -= length;
      return !hit.body && a.remaining > 0;
    });
  }
  step(p: Player, keys: Set<string>, yaw: number, pitch: number, eye: Point) {
    const tap = (k: string) => keys.has(k) && !this.previous.has(k);
    for (const k of [
      "cooldown",
      "window",
      "swing",
      "ttl",
      "hit",
      "finisher",
      "recoil",
    ] as const)
      if (this[k]) this[k]--;
    this.projectiles();
    const free = !this.build.active && !p.tr.grip && !p.tr.dive && !p.tr.action;
    if (this.patrol && !this.build.active && tap("KeyJ"))
      takedown(this.patrol, p, yaw);
    else if (this.patrol && free && tap("KeyN")) distract(this.patrol, p, yaw);
    this.aiming = free && keys.has("Aim");
    if (!free) {
      this.reload = this.swing = this.guard = 0;
    } else {
      if (tap("KeyG")) {
        const result = this.pack.collect(p);
        if (result.slot !== undefined) this.equip(result.slot);
        for (const g of result.gained ?? [])
          this.events.push({ type: "collect", ...g });
        this.notify(result.message);
      } else if (tap("KeyY")) {
        this.notify(this.pack.heal(p, this.pack.count(12) ? 12 : 13));
      } else {
        const n = weapons.findIndex((_, i) => tap("Digit" + (i + 1)));
        if (n >= 0 && !this.equip(n))
          this.notify("Find " + weapons[n].name + " in the yard");
      }
      const w = this.weapon,
        a = this.ammo;
      if (this.reload && !--this.reload) {
        const add = Math.min(w.capacity - a.loaded, a.reserve);
        a.loaded += add;
        a.reserve -= add;
      }
      if (tap("KeyT") && !this.reload && a.loaded < w.capacity && a.reserve)
        this.reload = Math.round(w.reload * this.perks.reload);
      const melee = w.mode === "melee";
      this.guard =
        melee && keys.has("Aim") && !this.swing && p.stamina > 0
          ? this.guard + 1
          : 0;
      if (this.guard || this.swing || keys.has("Aim")) p.facing = yaw;
      const heavy = melee && tap("KeyH");
      if (
        !this.cooldown &&
        !this.reload &&
        !this.guard &&
        (tap("Fire") || heavy || (w.auto && keys.has("Fire")))
      )
        this.attack(p, yaw, pitch, eye, heavy);
    }
    this.previous = new Set(keys);
    for (const t of this.targets) {
      if (t.flash) t.flash--;
      if (!t.hp || t.kind !== "bot") continue;
      if (t.stun) {
        t.stun--;
        continue;
      }
      const dx = t.body.x - p.x,
        dz = t.body.z - p.z;
      const close = Math.hypot(dx, dz) < 2.25 && p.y < 1.65;
      if (!t.windup) {
        if (close) t.windup = 44;
        continue;
      }
      if (--t.windup) continue;
      t.stun = 56;
      if (!close || p.state === "Roll") continue;
      const facing = dx * Math.sin(yaw) + dz * Math.cos(yaw) > 0;
      const guard = this.guard && facing;
      if (guard && this.guard <= 12) {
        t.stun = 125;
        this.notify("Parry");
        continue;
      }
      if (guard) {
        p.stamina = Math.max(0, p.stamina - 12);
        p.recovery = 1;
      }
      const damage = guard ? 4 : 20;
      p.health = Math.max(0, p.health - damage);
      this.notify(guard ? "Block  -4 HP" : "Hit  -20 HP");
    }
    this.patrol?.step(p, yaw);
  }
}
