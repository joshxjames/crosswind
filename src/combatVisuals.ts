import { sites, colours, items, type Drop } from "./inventory";
import {
  PhysicsAggregate,
  PhysicsShapeType,
  Quaternion,
  TransformNode,
  type Scene,
  type Mesh,
} from "@babylonjs/core";
import { box, type Box } from "./world";
import { bots, crates, type Combat } from "./combat";
import { breakables, glass } from "./props";
import type { Library } from "./assets";
import type { Player, Point } from "./controller";
import { euler, multiply, rotate, type Quat } from "./skeleton";
import { assetInfo } from "./assets";

const ink = "#192e40",
  steel = "#c0e1eb",
  gold = "#ffac37",
  aqua = "#24dcc2";
// Held and dropped weapons come from the asset pipeline. Slot 0 is bare hands.
const models = [
  "",
  "weapon.sword",
  "weapon.dagger",
  "weapon.bow",
  "weapon.pistol",
  "weapon.rifle",
];
export function combatVisuals(
  mesh: (b: Box) => Mesh,
  scene: Scene,
  library: Library,
  flare: (b: Box) => Mesh,
) {
  function model(slot: number) {
    return models[slot]
      ? library.spawn(models[slot])
      : new TransformNode("unarmed", scene);
  }
  const held = models.map((_, i) => model(i));
  // Where each weapon's shots leave it, in the model's own frame.
  const muzzles = models.map(
    (id) =>
      (assetInfo(id)?.sockets as { muzzle?: number[] } | undefined)?.muzzle ?? [
        0, 0, 0.3,
      ],
  );
  const drops = new Map<Drop, { item: TransformNode; pad: Mesh }>();
  let muzzle: Point | undefined;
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
  const targets = [...bots, ...crates, ...breakables].map((b, i) => {
    const root = mesh(b);
    const bot = i < 3,
      prop = i >= bots.length + crates.length;
    if (glass.includes(b)) root.visibility = 0.4;
    // A barrel is its collision box dressed with the pipeline's model.
    if (prop && !glass.includes(b)) {
      root.isVisible = false;
      const dress = library.spawn("prop.barrel");
      dress.parent = root;
      dress.position.y = -b.h / 2;
    }
    const details = prop
      ? []
      : bot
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
    const bar = flare(box(0, b.h / 2 + 0.22, 0, 1, 0.075, 0.08, aqua));
    bar.parent = root;
    const signal = flare(box(0, 0.24, -0.41, 0.76, 0.14, 0.1, gold));
    signal.parent = root;
    bar.setEnabled(!prop);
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
  const lines: Mesh[] = [],
    shells: Mesh[] = [],
    flashes: Mesh[] = [];
  function line(index: number, a: Point, b: Point) {
    const m =
      lines[index] ??
      (lines[index] = flare(box(0, 0, 0, 0.025, 0.025, 1, gold)));
    m.setEnabled(true);
    const x = b.x - a.x,
      y = b.y - a.y,
      z = b.z - a.z;
    m.position.set(a.x + x / 2, a.y + y / 2, a.z + z / 2);
    m.scaling.z = Math.hypot(x, y, z);
    m.rotation.set(-Math.atan2(y, Math.hypot(x, z)), Math.atan2(x, z), 0);
  }
  // Blades sit angled in the fist. Firearms point where the player aims.
  const fist = euler(38);
  return (
    p: Player,
    c: Combat,
    pitch: number,
    palm: { at: Point; turn: Quat },
  ) => {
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
          !p.tr.dive &&
          !p.tr.swim &&
          !p.tr.carry,
      ),
    );
    const hand = held[c.slot];
    const melee = c.weapon.mode === "melee";
    const q = melee
      ? multiply(palm.turn, fist)
      : euler(
          ((c.reload ? 0.72 : pitch) * 180) / Math.PI,
          (p.facing * 180) / Math.PI,
        );
    hand.position.set(palm.at.x, palm.at.y, palm.at.z);
    (hand.rotationQuaternion ??= new Quaternion()).set(q[0], q[1], q[2], q[3]);
    // The barrel tip, relative to the player, for combat to fire from.
    const tip = rotate(q, muzzles[c.slot] as [number, number, number]);
    muzzle = melee
      ? undefined
      : {
          x: palm.at.x + tip[0] - p.x,
          y: palm.at.y + tip[1] - p.y,
          z: palm.at.z + tip[2] - p.z,
        };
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
      obj.bar.scaling.x = Math.min(1, t.hp / (obj.bot ? 100 : 60));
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
    // Grenades in flight and the flash of each blast.
    c.bombs.forEach((bomb, n) => {
      const m = (shells[n] ??= mesh(box(0, 0, 0, 0.16, 0.16, 0.16, ink)));
      m.setEnabled(true);
      m.position.set(bomb.origin.x, bomb.origin.y, bomb.origin.z);
      m.rotation.x = m.rotation.z = performance.now() * 0.01;
    });
    for (let n = c.bombs.length; n < shells.length; n++)
      shells[n].setEnabled(false);
    c.blasts.forEach((blast, n) => {
      const m = (flashes[n] ??= flare(box(0, 0, 0, 1, 1, 1, gold)));
      const grow = 1 - blast.life / 14;
      m.setEnabled(true);
      m.position.set(blast.x, blast.y, blast.z);
      m.scaling.setAll(blast.radius * (0.4 + 1.2 * grow));
      m.rotation.y = grow * 2;
      m.visibility = 0.75 * (1 - grow);
    });
    for (let n = c.blasts.length; n < flashes.length; n++)
      flashes[n].setEnabled(false);
    return muzzle;
  };
}
