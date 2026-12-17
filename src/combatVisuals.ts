import { sites, colours, items, type Drop } from "./inventory";
import {
  PhysicsAggregate,
  PhysicsShapeType,
  TransformNode,
  type Scene,
  type Mesh,
} from "@babylonjs/core";
import { box, type Box } from "./world";
import { bots, crates, type Combat } from "./combat";
import type { Player, Point } from "./controller";

const ink = "#192e40",
  steel = "#c0e1eb",
  gold = "#ffac37",
  aqua = "#24dcc2";
const designs: Box[][] = [
  [],
  [
    box(0, 0, 0.59, 0.08, 0.095, 1.12, steel),
    box(0, 0, 0.08, 0.32, 0.07, 0.065, gold),
    box(0, 0, -0.08, 0.06, 0.07, 0.25, ink),
  ],
  [
    box(0, 0, 0.25, 0.07, 0.11, 0.43, steel),
    box(0, 0, 0.05, 0.18, 0.06, 0.055, gold),
  ],
  [
    box(0, 0, 0, 0.06, 0.65, 0.07, gold),
    ...[-1, 1].map((i) =>
      box(0, i * 0.46, -0.1, 0.06, 0.41, 0.06, gold, -i * 0.59),
    ),
    box(0, 0, -0.215, 0.014, 1.27, 0.014, steel),
  ],
  [
    box(0, 0, 0.13, 0.12, 0.14, 0.43, ink),
    box(0, -0.1, 0, 0.1, 0.25, 0.11, gold),
  ],
  [
    box(0, 0, 0.2, 0.14, 0.18, 0.71, ink),
    box(0, 0, 0.7, 0.07, 0.075, 0.39, steel),
    box(0, -0.13, 0.16, 0.115, 0.3, 0.14, gold),
    box(0, 0, -0.26, 0.11, 0.15, 0.24, ink),
  ],
];
export function combatVisuals(mesh: (b: Box) => Mesh, scene: Scene) {
  function model(slot: number) {
    const node = new TransformNode("weapon", scene);
    for (const part of designs[slot]) mesh(part).parent = node;
    return node;
  }
  const held = designs.map((_, i) => model(i));
  const drops = new Map<Drop, { item: TransformNode; pad: Mesh }>();
  const resources = sites.map((site) => {
    const { x, y, z } = site;
    if (site.kind === "cache") {
      const lid = mesh(box(x, y + 0.49, z, 1.2, 0.26, 0.9, gold));
      mesh(box(x, y + 0.25, z - 0.45, 0.26, 0.23, 0.06, gold));
      for (const side of [-1, 1])
        mesh(box(x + side * 0.42, y + 0.19, z - 0.45, 0.09, 0.31, 0.04, steel));
      return [lid];
    }
    const id = site.loot[0].id - 6;
    return [0, 1, 2].map((i) =>
      mesh(
        box(
          x,
          y + 0.44 + i * 0.17,
          z,
          1.05 - i * 0.09,
          0.16,
          0.73,
          ["#d78849", "#b7c1cd", "#478ba7"][id],
        ),
      ),
    );
  });
  const targets = [...bots, ...crates].map((b, i) => {
    const root = mesh(b);
    const bot = i < 3;
    const details = bot
      ? [
          box(0, 0.58, -0.37, 0.84, 0.23, 0.11, ink),
          box(0, 0.58, -0.44, 0.54, 0.06, 0.05, steel),
          ...[-1, 1].map((s) => box(s * 0.62, 0.1, 0, 0.2, 0.69, 0.44, ink)),
        ]
      : [-1, 1].map((s) => box(s * 0.48, 0, -0.73, 0.13, 1.44, 0.04, gold));
    const parts = details.map((d) => {
      const m = mesh(d);
      m.parent = root;
      return m;
    });
    const bar = mesh(box(0, b.h / 2 + 0.22, 0, 1, 0.075, 0.08, aqua));
    bar.parent = root;
    const signal = mesh(box(0, 0.24, -0.41, 0.76, 0.14, 0.1, gold));
    signal.parent = root;
    return {
      b,
      root,
      parts,
      bar,
      signal,
      bot,
      aggregate: undefined as PhysicsAggregate | undefined,
    };
  });
  const lines: Mesh[] = [];
  function line(index: number, a: Point, b: Point) {
    const m =
      lines[index] ??
      (lines[index] = mesh(box(0, 0, 0, 0.025, 0.025, 1, gold)));
    m.setEnabled(true);
    const x = b.x - a.x,
      y = b.y - a.y,
      z = b.z - a.z;
    m.position.set(a.x + x / 2, a.y + y / 2, a.z + z / 2);
    m.scaling.z = Math.hypot(x, y, z);
    m.rotation.set(-Math.atan2(y, Math.hypot(x, z)), Math.atan2(x, z), 0);
  }
  return (p: Player, c: Combat, pitch: number) => {
    resources.forEach((parts, i) =>
      parts.forEach((m, n) => m.setEnabled(c.pack.remaining[i] > n)),
    );
    for (const [d, m] of drops)
      if (!c.pack.drops.includes(d)) {
        m.item.dispose();
        m.pad.dispose();
        drops.delete(d);
      }
    for (const d of c.pack.drops) {
      let render = drops.get(d);
      if (!render) {
        const colour = colours[items[d.id].tier];
        const item =
          d.id < 6 ? model(d.id) : mesh(box(0, 0, 0, 0.36, 0.29, 0.36, colour));
        item.position.set(d.x, d.y + 0.72, d.z);
        const pad = mesh(
          box(d.x, d.y + 0.04, d.z, 0.92, 0.08, 0.92, d.id < 6 ? aqua : colour),
        );
        render = { item, pad };
        drops.set(d, render);
      }
      render.item.rotation.y = performance.now() * 0.001;
    }
    held.forEach((m, i) =>
      m.setEnabled(
        !c.build.active &&
          i === c.slot &&
          !p.tr.grip &&
          !p.tr.action &&
          !p.tr.dive,
      ),
    );
    const hand = held[c.slot];
    const melee = c.weapon.mode === "melee";
    const phase = c.swing / (c.heavy ? 24 : 12);
    const angle =
      p.facing + (c.guard ? -0.95 : melee && phase ? (phase - 0.5) * 2.7 : 0);
    const lateral = c.guard ? 0.23 : 0.41;
    const reach = c.guard
      ? 0.4
      : melee
        ? 0.6 * Math.sin(Math.PI * phase)
        : 0.48;
    hand.position.set(
      p.x + Math.cos(p.facing) * lateral + Math.sin(p.facing) * reach,
      p.y + p.height * (c.guard ? 0.73 : melee ? 0.54 : 0.67),
      p.z - Math.sin(p.facing) * lateral + Math.cos(p.facing) * reach,
    );
    hand.rotation.set(
      c.reload
        ? 0.72
        : melee
          ? c.guard
            ? -0.75
            : phase
              ? -0.3
              : -0.95
          : pitch,
      angle,
      0,
    );
    for (const [i, obj] of targets.entries()) {
      const t = c.targets[i];
      obj.root.setEnabled(!!t.hp);
      if (!t.hp) {
        obj.aggregate?.dispose();
        obj.aggregate = undefined;
        continue;
      }
      obj.aggregate ??= new PhysicsAggregate(
        obj.root,
        PhysicsShapeType.BOX,
        { mass: 0 },
        scene,
      );
      obj.bar.scaling.x = t.hp / (obj.bot ? 100 : 60);
      obj.signal.setEnabled(!!(t.windup || t.flash));
      obj.signal.scaling.y = t.flash ? 3 : 1;
      if (obj.bot)
        for (const arm of obj.parts.slice(2))
          arm.rotation.x = t.flash ? 0.8 : t.windup ? -1.35 : 0;
    }
    let i = 0;
    for (const e of c.traces) line(i++, e.from, e.to);
    for (const { origin: a, velocity: v } of c.arrows)
      line(i++, a, {
        x: a.x - v.x * 0.026,
        y: a.y - v.y * 0.026,
        z: a.z - v.z * 0.026,
      });
    for (; i < lines.length; i++) lines[i].setEnabled(false);
  };
}
