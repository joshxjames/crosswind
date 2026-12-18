import { box, solids, type Box } from "./world";
import type { Point, Player } from "./controller";
import type { Combat, Target } from "./combat";

import { materials } from "./catalog";
import { sweeps } from "./rides";
import { gateTravel } from "./props";
export { materials } from "./catalog";
type Part = [number, number, number, number, number, number, number?];
type Plan = {
  name: string;
  cost: number;
  hp: number;
  rule: "surface" | "ground" | "bridge";
  height: number;
  parts: Part[];
  traversal: string;
};
const frame: Part[] = [
  [-1.32, 1.5, 0, 1.36, 3, 0.22],
  [1.32, 1.5, 0, 1.36, 3, 0.22],
  [0, 2.65, 0, 1.28, 0.7, 0.22],
];
const stairs: Part[] = Array.from({ length: 12 }, (_, i) => [
  0,
  (i + 1) / 8,
  -2 + (i + 0.5) / 3,
  4,
  (i + 1) / 4,
  1 / 3,
]);
export const plans: Plan[] = [
  {
    name: "Wall",
    cost: 8,
    hp: 100,
    rule: "surface",
    height: 3,
    parts: [[0, 1.5, 0, 4, 3, 0.22]],
    traversal: "climb",
  },
  {
    name: "Floor",
    cost: 6,
    hp: 85,
    rule: "bridge",
    height: 0.2,
    parts: [[0, 0.1, 0, 4, 0.2, 4]],
    traversal: "walk",
  },
  {
    name: "Ramp",
    cost: 9,
    hp: 90,
    rule: "surface",
    height: 3,
    parts: [[0, 1.5, 0, 4, 0.16, 4.78, -Math.atan(0.75)]],
    traversal: "slope",
  },
  {
    name: "Stairs",
    cost: 10,
    hp: 110,
    rule: "surface",
    height: 3,
    parts: stairs,
    traversal: "steps",
  },
  {
    name: "Roof",
    cost: 8,
    hp: 95,
    rule: "bridge",
    height: 0.24,
    parts: [[0, 0.12, 0, 4, 0.24, 4]],
    traversal: "rooftop",
  },
  {
    name: "Platform",
    cost: 14,
    hp: 135,
    rule: "surface",
    height: 3,
    parts: [
      [0, 2.89, 0, 4, 0.22, 4],
      [0, 1.39, -1.9, 1.6, 2.78, 0.2],
      ...[-1.75, 1.75].flatMap((x) =>
        [-1.75, 1.75].map((z) => [x, 1.39, z, 0.35, 2.78, 0.35] as Part),
      ),
    ],
    traversal: "mantle",
  },
  {
    name: "Pillar",
    cost: 5,
    hp: 120,
    rule: "surface",
    height: 3,
    parts: [[0, 1.5, 0, 0.65, 3, 0.65]],
    traversal: "climb",
  },
  {
    name: "Foundation",
    cost: 12,
    hp: 180,
    rule: "ground",
    height: 0.25,
    parts: [[0, 0.125, 0, 4, 0.25, 4]],
    traversal: "step",
  },
  {
    name: "Door",
    cost: 10,
    hp: 90,
    rule: "surface",
    height: 3,
    parts: [...frame, [0, 1.15, 0, 1.28, 2.3, 0.12]],
    traversal: "passage",
  },
  {
    name: "Window",
    cost: 7,
    hp: 80,
    rule: "surface",
    height: 3,
    parts: [...frame, [0, 0.42, 0, 1.28, 0.84, 0.22]],
    traversal: "climb",
  },
];
export type Draft = Point & {
  slot: number;
  mat: number;
  turn: number;
  open?: boolean;
};
export type Structure = Draft & {
  owner: string;
  bodies: Box[];
  target: Target;
  max: number;
};
export function geometry(d: Draft) {
  const c = [1, 0, -1, 0][d.turn],
    s = [0, 1, 0, -1][d.turn];
  return plans[d.slot].parts
    .filter((_, i) => !(d.slot === 8 && d.open && i === 3))
    .map(([x, y, z, w, h, l, a = 0], i) => {
      const b = box(
        d.x + c * x + s * z,
        d.y + y,
        d.z + c * z - s * x,
        s && !a ? l : w,
        h,
        s && !a ? w : l,
        d.slot === 8 && i === 3 ? "#72452f" : materials[d.mat].colour,
        a * (c || s),
      );
      b.built = true;
      if (a && s) b.cross = true;
      return b;
    });
}
// Conservative extents include the full rise of inclined parts.
function extents(b: Box) {
  const run =
    Math.abs(b.d * Math.cos(b.angle)) + b.h * Math.abs(Math.sin(b.angle));
  return [
    b.cross ? run : b.w,
    b.h * Math.cos(b.angle) + Math.abs(Math.sin(b.angle)) * b.d,
    b.cross ? b.w : run,
  ];
}
function overlap(a: Box, b: Box) {
  const [w, h, d] = extents(a),
    [u, v, l] = extents(b);
  return (
    Math.abs(a.x - b.x) < (w + u) / 2 - 0.001 &&
    Math.abs(a.y - b.y) < (h + v) / 2 - 0.001 &&
    Math.abs(a.z - b.z) < (d + l) / 2 - 0.001
  );
}
// Built pieces may cross where their overlap on the ground is no bigger
// than a wall's thickness squared: walls meeting at a corner, a T or a
// cross. Two pieces side by side in the same place still clash.
const joint = 0.25 * 0.25;
function clash(a: Box, b: Box) {
  if (!overlap(a, b)) return false;
  if (!b.built) return true;
  const [w, , d] = extents(a),
    [u, , l] = extents(b);
  // The length of the shared stretch along each axis.
  const shared = (p: number, q: number, r: number, t: number) =>
    Math.min(p + q / 2, r + t / 2) - Math.max(p - q / 2, r - t / 2);
  return shared(a.x, w, b.x, u) * shared(a.z, d, b.z, l) > joint;
}
export class Builder {
  active = false;
  slot = 0;
  mat = 0;
  turn = 0;
  owner = "local";
  get stock() {
    return this.combat.pack.stock;
  }
  pieces: Structure[] = [];
  revision = 0;
  focus?: Structure;
  draft?: Draft;
  cursor?: Point;
  reason = "";
  note = "";
  ticks = 0;
  snap = "Grid";
  constructor(readonly combat: Combat) {}
  cost(slot: number) {
    return Math.ceil(plans[slot].cost * this.combat.perks.cost);
  }
  notify(text: string) {
    this.note = text;
    this.ticks = 60;
  }
  lookup(b?: Box) {
    return b ? this.pieces.find((s) => s.bodies.includes(b)) : undefined;
  }
  sockets(s: Structure) {
    const y = s.y + plans[s.slot].height;
    return [
      { x: s.x, y, z: s.z },
      ...[
        [-4, 0],
        [4, 0],
        [0, -4],
        [0, 4],
      ].map(([dx, dz]) => ({
        x: s.x + dx,
        y: plans[s.slot].rule === "bridge" ? s.y : y,
        z: s.z + dz,
      })),
    ];
  }
  check(d: Draft, p: Player, old?: Structure) {
    const plan = plans[d.slot],
      parts = geometry(d);
    if (old && (!this.pieces.includes(old) || old.owner !== this.owner))
      return "Not yours";
    if (Math.hypot(p.x - d.x, p.z - d.z, p.y - d.y) > 11) return "Out of reach";
    if (
      d.y < 0 ||
      d.y + plan.height > 30 ||
      Math.abs(d.x) > 125 ||
      Math.abs(d.z) > 125
    )
      return "Outside yard";
    const { credit, charge } = this.exchange(d, old);
    if (this.stock[d.mat] + (old?.mat === d.mat ? credit : 0) < charge)
      return "Not enough " + materials[d.mat].name;
    const player = box(p.x, p.y + p.height / 2, p.z, 0.7, p.height, 0.7, "");
    if (parts.some((a) => overlap(a, player))) return "Move clear";
    if (
      this.combat.targets.some(
        (t) =>
          t.kind === "npc" && t.hp && parts.some((b) => overlap(b, t.body)),
      )
    )
      return "NPC in the way";
    const others = solids.filter((b) => !old?.bodies.includes(b));
    if (parts.some((a) => others.some((b) => clash(a, b))))
      return "Space occupied";
    // Nothing in the path of the lift, the ferry or the vault gate.
    if (
      parts.some((a) => [...sweeps(), gateTravel()].some((b) => overlap(a, b)))
    )
      return "In the way of moving parts";
    if (plan.rule === "ground" && d.y !== 0) return "Ground only";
    const onTop = others.some(
      (b) =>
        !b.angle &&
        !b.feature &&
        Math.abs(b.y + b.h / 2 - d.y) < 0.005 &&
        Math.abs(d.x - b.x) <= b.w / 2 + 0.001 &&
        Math.abs(d.z - b.z) <= b.d / 2 + 0.001,
    );
    const connected = this.pieces.some(
      (s) =>
        s !== old &&
        this.sockets(s).some(
          (q, i) =>
            Math.abs(d.x - q.x) < 0.005 &&
            Math.abs(d.z - q.z) < 0.005 &&
            Math.abs(d.y - q.y) < 0.005 &&
            (!i || plan.rule === "bridge" || s.slot === 2 || s.slot === 3),
        ),
    );
    return onTop || connected ? "" : "Needs support";
  }
  private unlink(s: Structure) {
    for (const b of s.bodies) {
      const i = solids.indexOf(b);
      if (i >= 0) solids.splice(i, 1);
    }
    this.pieces = this.pieces.filter((item) => item !== s);
    this.combat.targets = this.combat.targets.filter((t) => t !== s.target);
    if (this.focus === s) this.focus = undefined;
    this.revision++;
  }
  // Pieces brought down by the last removal.
  fallen = 0;
  // Structural support: a piece stands if it rests on the world, on a
  // standing piece, or on a socket of one. Anything else comes down.
  // What an edit refunds and costs. Health carries across an edit, so both
  // sides scale with it, which keeps editing from beating the half refund
  // for removal. Moving or turning a piece without changing it is free.
  exchange(d: Draft, old?: Structure) {
    if (!old) return { credit: 0, charge: this.cost(d.slot) };
    if (old.slot === d.slot && old.mat === d.mat)
      return { credit: 0, charge: 0 };
    const f = old.target.hp / old.max;
    return {
      credit: Math.floor(this.cost(old.slot) * f),
      charge: Math.ceil(this.cost(d.slot) * f),
    };
  }
  // With `dry` set, count what would fall without bringing anything down.
  settle(dry = false) {
    const built = new Set(this.pieces.flatMap((s) => s.bodies));
    const standing = new Set<Structure>(),
      firm = new Set<Box>();
    const rests = (s: Structure) =>
      solids.some(
        (b) =>
          !s.bodies.includes(b) &&
          (!built.has(b) || firm.has(b)) &&
          !b.angle &&
          !b.feature &&
          Math.abs(b.y + b.h / 2 - s.y) < 0.005 &&
          Math.abs(s.x - b.x) <= b.w / 2 + 0.001 &&
          Math.abs(s.z - b.z) <= b.d / 2 + 0.001,
      ) ||
      [...standing].some((host) =>
        this.sockets(host).some(
          (q, i) =>
            Math.abs(s.x - q.x) < 0.005 &&
            Math.abs(s.z - q.z) < 0.005 &&
            Math.abs(s.y - q.y) < 0.005 &&
            (!i ||
              plans[s.slot].rule === "bridge" ||
              host.slot === 2 ||
              host.slot === 3),
        ),
      );
    for (let grew = true; grew;) {
      grew = false;
      for (const s of this.pieces)
        if (!standing.has(s) && rests(s)) {
          standing.add(s);
          for (const b of s.bodies) firm.add(b);
          grew = true;
        }
    }
    const loose = this.pieces.filter((s) => !standing.has(s));
    if (dry) return loose.length;
    for (const s of loose) {
      s.target.hp = 0;
      this.unlink(s);
    }
    this.fallen = loose.length;
    if (loose.length)
      this.notify(
        loose.length + (loose.length > 1 ? " pieces" : " piece") + " collapsed",
      );
    return loose.length;
  }
  clear() {
    for (const s of this.pieces) this.unlink(s);
    this.active = false;
  }
  place(d: Draft, p: Player, old?: Structure) {
    const error = this.check(d, p, old);
    if (error) {
      this.notify(error);
      return;
    }
    const { credit, charge } = this.exchange(d, old);
    const health = old ? old.target.hp / old.max : 1;
    if (old) this.unlink(old);
    const s = this.add(d, health);
    // An edit may not pull support from under other pieces.
    if (old && this.settle(true)) {
      this.unlink(s);
      this.add(old, health);
      this.notify("Supports other pieces");
      return;
    }
    if (old) this.stock[old.mat] += credit;
    this.stock[d.mat] -= charge;
    this.notify((old ? "Edited " : "Built ") + plans[d.slot].name);
    this.combat.cue(old && d.slot === 8 ? "door" : "build", s.target.body);
    if (!old)
      this.combat.events.push({ type: "build", slot: d.slot, mat: d.mat });
    this.cursor = undefined;
    return s;
  }
  // Register a structure without validation or cost. Checkpoints restore with it.
  add(d: Draft, health = 1) {
    const bodies = geometry(d),
      max = Math.round(
        plans[d.slot].hp * materials[d.mat].hp * this.combat.perks.structure,
      );
    const target: Target = {
      kind: "structure",
      body: bodies[0],
      parts: bodies,
      hp: Math.max(1, Math.ceil(max * Math.min(1, health))),
      stun: 0,
      flash: 0,
      windup: 0,
    };
    const s: Structure = { ...d, bodies, max, target, owner: this.owner };
    target.destroy = () => {
      this.unlink(s);
      this.settle();
    };
    this.pieces.push(s);
    this.combat.targets.push(target);
    solids.push(...bodies);
    this.revision++;
    return s;
  }
  manage(s: Structure, action: string, p: Player) {
    if (
      s.owner !== this.owner ||
      !this.pieces.includes(s) ||
      Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) > 11
    )
      return;
    if (action === "KeyJ")
      return this.place(
        { ...s, slot: this.slot, mat: this.mat, turn: this.turn, open: false },
        p,
        s,
      );
    if (action === "KeyU" && s.slot === 8)
      return this.place({ ...s, open: !s.open }, p, s);
    if (action === "Delete") {
      this.unlink(s);
      this.settle();
      this.stock[s.mat] += Math.floor(
        (this.cost(s.slot) * 0.5 * s.target.hp) / s.max,
      );
      this.notify(
        this.fallen ? "Removed  /  " + this.fallen + " collapsed" : "Removed",
      );
      this.combat.cue(this.fallen ? "break" : "remove", s.target.body);
      return;
    }
    if (action === "KeyK") {
      const price = Math.ceil((1 - s.target.hp / s.max) * this.cost(s.slot));
      if (this.stock[s.mat] < price)
        return this.notify("Insufficient material");
      this.stock[s.mat] -= price;
      s.target.hp = s.max;
      this.notify(price ? "Repaired" : "Full health");
      if (price) this.combat.cue("repair", s.target.body);
    }
  }
  aim(p: Player, eye: Point, yaw: number, pitch: number) {
    const ray = {
      x: Math.sin(yaw) * Math.cos(pitch),
      z: Math.cos(yaw) * Math.cos(pitch),
      y: -Math.sin(pitch),
    };
    const hit = this.combat.cast(eye, ray, 15);
    this.focus = this.lookup(hit.body);
    // An open door has no centre collider. Retain an interaction plane only for the handle.
    let nearest = Math.hypot(
      hit.point.x - eye.x,
      hit.point.y - eye.y,
      hit.point.z - eye.z,
    );
    for (const door of this.pieces) {
      if (door.slot !== 8 || !door.open) continue;
      const along = door.turn % 2 ? "x" : "z",
        across = door.turn % 2 ? "z" : "x";
      if (Math.abs(ray[along]) < 1e-6) continue;
      const dist = (door[along] - eye[along]) / ray[along];
      const height = eye.y + dist * ray.y - door.y;
      if (
        dist > 0 &&
        dist < nearest &&
        height >= 0 &&
        height <= 2.3 &&
        Math.abs(eye[across] + dist * ray[across] - door[across]) < 0.64
      ) {
        nearest = dist;
        this.focus = door;
      }
    }
    const s = this.focus,
      b = hit.body;
    const at = b
      ? hit.point
      : { x: p.x + 5 * Math.sin(yaw), y: p.y, z: p.z + 5 * Math.cos(yaw) };
    let pos: Point = {
      x: Math.round(at.x / 2) * 2,
      z: Math.round(at.z / 2) * 2,
      y: b && !b.angle && !b.feature ? b.y + b.h / 2 : Math.max(0, p.y),
    };
    this.snap = b ? "Surface" : "Grid";
    if (s) {
      const [top, ...edges] = this.sockets(s);
      const closest = edges.sort(
        (a, b) =>
          Math.hypot(a.x - at.x, a.z - at.z) -
          Math.hypot(b.x - at.x, b.z - at.z),
      )[0];
      pos =
        plans[this.slot].rule === "bridge" &&
        Math.max(Math.abs(at.x - s.x), Math.abs(at.z - s.z)) > 1.6
          ? closest
          : top;
      this.snap = "Socket";
    }
    if (this.cursor) {
      pos = this.cursor;
      this.snap = "Manual";
    }
    this.draft = { ...pos, slot: this.slot, turn: this.turn, mat: this.mat };
    this.reason = this.check(this.draft, p);
  }
  input(code: string, p: Player, yaw: number) {
    if (code === "KeyM") this.mat = (this.mat + 1) % 3;
    if (code === "KeyQ") this.turn = (this.turn + 1) % 4;
    if (code.startsWith("Digit")) this.slot = (Number(code.slice(-1)) + 9) % 10;
    if (code === "PageUp") {
      const last = this.pieces.at(-1);
      if (last) this.cursor = this.sockets(last)[0];
    }
    if (code === "KeyL") this.cursor = undefined;
    const d = this.draft;
    if (d && code === "Fire") return this.place(d, p);
    if (d && code.startsWith("Arrow")) {
      const angle = (Math.round(yaw / (Math.PI / 2)) * Math.PI) / 2;
      const f = +(code === "ArrowUp") - +(code === "ArrowDown"),
        r = +(code === "ArrowRight") - +(code === "ArrowLeft");
      this.cursor = {
        x: d.x + 4 * Math.round(f * Math.sin(angle) + r * Math.cos(angle)),
        y: d.y,
        z: d.z + 4 * Math.round(f * Math.cos(angle) - r * Math.sin(angle)),
      };
    }
    if (this.focus && ["KeyU", "KeyK", "KeyJ", "Delete"].includes(code))
      this.manage(this.focus, code, p);
  }
}
