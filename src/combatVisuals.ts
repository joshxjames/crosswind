import { sites, colours, ids, items, type Drop } from "./inventory";
import {
  MeshBuilder,
  PhysicsAggregate,
  PhysicsShapeType,
  Quaternion,
  TransformNode,
  type Material,
  type Scene,
  type Mesh,
} from "@babylonjs/core";
import { box, type Box } from "./world";
import { bombRadius, bots, crates, fuseTicks, type Combat } from "./combat";
import { breakables, glass } from "./props";
import type { Library } from "./assets";
import type { Player, Point } from "./controller";
import { euler, multiply, rotate, type Quat } from "./skeleton";
import { assetInfo } from "./assets";
import { bowString } from "./archery";
import { signal as heraldry } from "./materials";

const ink = "#192e40",
  steel = "#c0e1eb",
  gold = "#ffac37",
  aqua = "#24dcc2";
// Held and dropped weapons come from the asset pipeline. Slot 0 is bare hands.
const models = ["", "weapon.sword", "weapon.dagger", "weapon.bow"];
// Harvest piles by what they yield: logs, dressed stone, iron scrap,
// sacks of saltpetre and heaps of sulfur, one layer per harvest left.
const piles: { [id: number]: string } = {
  [ids.wood]: "prop.logs",
  [ids.stone]: "prop.stones",
  [ids.metal]: "prop.ingots",
  [ids.saltpetre]: "prop.sacks",
  [ids.sulfur]: "prop.ore",
};
// Training dummies: leather pauldrons on the crossbar and straw-padded
// arms that swing up on a wind-up.
const leather = "#5b3a24",
  straw = "#b99d5c";
export function combatVisuals(
  mesh: (b: Box) => Mesh,
  scene: Scene,
  library: Library,
  flare: (b: Box) => Mesh,
  paint: (colour: string) => Material,
) {
  function model(slot: number) {
    return models[slot]
      ? library.spawn(models[slot])
      : new TransformNode("unarmed", scene);
  }
  const held = models.map((_, i) => model(i));
  // On the bow: the nocked arrow, resting on the string or drawn back with
  // it, and the string bent to the nock while drawn. Bow frame: the string
  // runs between the limb tips 0.215 m behind the grip, the arrow along +Z.
  const bowModel = held[models.indexOf("weapon.bow")];
  const stringZ = -0.215,
    tipY = 0.635,
    pullLength = 0.36;
  const strung = (b: Box) => {
    const m = mesh(b);
    m.parent = bowModel;
    m.isPickable = false;
    return m;
  };
  const shaft = strung(box(0, 0, 0, 0.012, 0.012, 0.78, "#d9c7a0"));
  const fletch = strung(box(0, 0, 0, 0.004, 0.05, 0.12, "#e4573d"));
  const head = strung(box(0, 0, 0, 0.022, 0.022, 0.05, steel));
  const limbs = [-1, 1].map(() => strung(box(0, 0, 0, 0.01, 1, 0.01, steel)));
  // The model's own straight string, hidden while the drawn one shows.
  let straight: TransformNode | undefined;
  const findString = () =>
    bowModel.getChildMeshes().find((m) => {
      const e = m.getBoundingInfo().boundingBox.extendSize;
      return e.y > 0.55 && e.x < 0.02 && e.z < 0.02;
    });
  function stringUp(c: Combat) {
    const { arrow, pull } = bowString(c);
    const nock = stringZ - pull * pullLength;
    for (const m of [shaft, fletch, head]) m.setEnabled(arrow);
    shaft.position.set(0, 0, nock + 0.39);
    fletch.position.set(0, 0, nock + 0.08);
    head.position.set(0, 0, nock + 0.78);
    const bent = pull > 0.02;
    limbs.forEach((m, i) => {
      const y = (i ? 1 : -1) * tipY,
        dz = nock - stringZ;
      m.setEnabled(bent);
      m.position.set(0, y / 2, stringZ + dz / 2);
      m.scaling.y = Math.hypot(y, dz);
      // A Y-aligned bar turned about X lies along (0, cos, sin).
      m.rotation.x = Math.atan2(-dz, y);
    });
    straight ??= findString();
    straight?.setEnabled(!bent);
  }
  // Where each weapon's arrows leave it, in the model's own frame.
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
    // The chest or pallet base is a solid box. Iron straps bind it.
    const place = (id: string, dy: number, turn = 0, scale = 1) => {
      const m = library.spawn(id);
      m.position.set(x, y + dy, z);
      m.rotation.y = turn;
      m.scaling.set(scale, 1, scale);
      return m;
    };
    if (site.kind === "cache") {
      place("prop.chest", 0);
      // The lid goes once the chest is emptied.
      return [place("prop.chestlid", 0.35)];
    }
    const id = piles[site.loot[0].id];
    return [0, 1, 2].map((i) =>
      place(id, 0.355 + i * 0.17, i % 2 ? Math.PI : 0, 1 - i * 0.08),
    );
  });
  const targets = [...bots, ...crates, ...breakables].map((b, i) => {
    const root = mesh(b);
    const bot = i < 3,
      prop = i >= bots.length + crates.length;
    // Leaded panes: solid enough to read as a window, still a glimpse in.
    if (glass.includes(b)) root.visibility = 0.85;
    // A barrel is its collision box dressed with the pipeline's model.
    if (prop && !glass.includes(b)) {
      root.isVisible = false;
      const dress = library.spawn("prop.barrel");
      dress.parent = root;
      dress.position.y = -b.h / 2;
    }
    // Dummies and archery butts are dressed with the pipeline's models.
    if (!prop) {
      root.isVisible = false;
      const dress = library.spawn(bot ? "prop.dummy" : "prop.butt");
      dress.parent = root;
      dress.position.y = -b.h / 2;
    }
    const details = prop
      ? []
      : bot
        ? [
            ...[-1, 1].map((s) =>
              box(s * 0.36, 0.43, 0, 0.26, 0.07, 0.3, leather),
            ),
            ...[-1, 1].map((s) =>
              box(s * 0.62, 0.1, 0, 0.15, 0.69, 0.18, straw),
            ),
          ]
        : [];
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
    shells: ReturnType<typeof shell>[] = [],
    flashes: Mesh[] = [];
  // An old black iron bomb: a ball with a collar and a short fuse that
  // burns down, its lit end glowing.
  function shell() {
    const root = new TransformNode("bomb", scene);
    const ball = MeshBuilder.CreateSphere(
      "bombBall",
      { diameter: bombRadius * 2, segments: 8 },
      scene,
    );
    ball.material = paint("#22262b");
    ball.parent = root;
    const collar = mesh(box(0, bombRadius * 0.95, 0, 0.07, 0.04, 0.07, ink));
    collar.parent = root;
    const fuse = mesh(box(0, 0, 0, 0.018, 1, 0.018, "#8f6238"));
    fuse.parent = root;
    const ember = flare(box(0, 0, 0, 0.035, 0.035, 0.035, gold));
    ember.parent = root;
    for (const m of [ball, collar, fuse, ember]) m.isPickable = false;
    return Object.assign(root, { fuse, ember });
  }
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
          d.id < ids.wood
            ? model(d.id)
            : mesh(box(0, 0, 0, 0.36, 0.29, 0.36, colour));
        item.position.set(d.x, d.y + 0.72, d.z);
        const pad = mesh(
          box(
            d.x,
            d.y + 0.04,
            d.z,
            0.92,
            0.08,
            0.92,
            // Weapons lie on a woad-dyed rug.
            d.id < ids.wood ? heraldry.rug : colour,
          ),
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
    stringUp(c);
    const q = melee
      ? multiply(palm.turn, fist)
      : euler(
          ((c.reload ? 0.72 : pitch) * 180) / Math.PI,
          (p.facing * 180) / Math.PI,
        );
    hand.position.set(palm.at.x, palm.at.y, palm.at.z);
    (hand.rotationQuaternion ??= new Quaternion()).set(q[0], q[1], q[2], q[3]);
    // The arrow's place on the bow, relative to the player, to shoot from.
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
    for (const e of c.traces) {
      if (!e.arrow) {
        line(i++, e.from, e.to);
        continue;
      }
      // An archer's arrow: a short shaft flying from the bow to the mark.
      const k = Math.min(1, (10 - e.life) / 9),
        at = (u: number) => ({
          x: e.from.x + (e.to.x - e.from.x) * u,
          y: e.from.y + (e.to.y - e.from.y) * u,
          z: e.from.z + (e.to.z - e.from.z) * u,
        }),
        span = Math.hypot(
          e.to.x - e.from.x,
          e.to.y - e.from.y,
          e.to.z - e.from.z,
        );
      line(i++, at(Math.max(0, k - 0.7 / Math.max(span, 0.7))), at(k));
    }
    for (const { origin: a, velocity: v } of c.arrows)
      line(i++, a, {
        x: a.x - v.x * 0.026,
        y: a.y - v.y * 0.026,
        z: a.z - v.z * 0.026,
      });
    for (; i < lines.length; i++) lines[i].setEnabled(false);
    // Lit bombs, their fuses burning down, and the flash of each blast.
    c.bombs.forEach((bomb, n) => {
      const m = (shells[n] ??= shell());
      m.setEnabled(true);
      m.position.set(bomb.origin.x, bomb.origin.y, bomb.origin.z);
      // A slight wobble in flight. The fuse stays on top.
      const wobble = bomb.resting ? 0 : Math.sin(performance.now() * 0.02);
      m.rotation.set(wobble * 0.3, 0, wobble * 0.2);
      const length = 0.03 + 0.09 * (bomb.fuse / fuseTicks);
      m.fuse.scaling.y = length;
      m.fuse.position.y = bombRadius + length / 2;
      m.ember.position.y = bombRadius + length;
      m.ember.scaling.setAll(0.8 + 0.4 * Math.random());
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
