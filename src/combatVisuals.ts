import { sites, colours, ids, items, type Drop } from "./inventory";
import {
  Matrix,
  Mesh as Meshes,
  MeshBuilder,
  PhysicsAggregate,
  PhysicsShapeType,
  Quaternion,
  TransformNode,
  Vector3,
  VertexData,
  type Material,
  type Scene,
  type Mesh,
} from "@babylonjs/core";
import { box, type Box } from "./world";
import {
  bombRadius,
  bots,
  burning,
  crates,
  fuseTicks,
  type Combat,
} from "./combat";
import { fuseLength, gripBall, inHand } from "./bombThrow";
import { breakables, glass } from "./props";
import type { Library } from "./assets";
import type { Player, Point } from "./controller";
import {
  conjugate,
  euler,
  multiply,
  rotate,
  type Quat,
  type Vec,
} from "./skeleton";
import { bowPlacement, slingBlend, slungApex, slungBow } from "./sling";
import { fist, sheaths, type Blade } from "./holster";
import type { baldric } from "./baldric";
import { assetInfo } from "./assets";
import { bowString, stuckArrows } from "./archery";
import { figureJoints, type FigureJoints } from "./figureJoints";
import { names, parents } from "./skeleton";
import type { Stuck } from "./stuckArrows";
import { signal as heraldry } from "./materials";

// The sword's scabbard and the dagger's sheath, worn whenever the blade
// is in hand: dark leather over a wooden core, from the mouth to the
// point along +Z as the blade lies in it (src/holster.ts), with an iron
// locket round the mouth and a chape on the point. The scabbard has a
// leather band where the baldric holds it low down (`band`, set as it is
// worn); the dagger's sheath hangs from the belt by a short leather strap
// up the hip from a band round its locket. Three draws each.
export function sheathMesh(
  scene: Scene,
  blade: Blade,
  paint: (colour: string) => Material,
) {
  const k = sheaths[blade],
    root = new TransformNode(blade + "Sheath", scene);
  const oval = (
    name: string,
    length: number,
    wide: number,
    deep: number,
    z: number,
    narrow = wide,
  ) => {
    const m = MeshBuilder.CreateCylinder(
      name,
      {
        height: length,
        diameterTop: narrow,
        diameterBottom: wide,
        tessellation: 10,
      },
      scene,
    );
    // Along +Z, flattened across the blade: its depth along the sheath's Y.
    m.rotation.x = Math.PI / 2;
    m.scaling.z = deep / wide;
    m.position.z = z;
    return m;
  };
  const body = oval(
    blade + "Scabbard",
    k.length,
    k.width,
    k.thick,
    k.guard + k.length / 2,
    k.width * 0.55,
  );
  body.material = paint("#3b2a1d");
  const locket = oval(
    blade + "Locket",
    0.05,
    k.width * 1.12,
    k.thick * 1.25,
    k.guard + 0.025,
  );
  const chape = oval(
    blade + "Chape",
    0.08,
    k.width * 0.62,
    k.thick,
    k.guard + k.length + 0.035,
    0.004,
  );
  const iron = Meshes.MergeMeshes([locket, chape], true)!;
  iron.material = paint("#57534c");
  // Leather: a band below the locket, and the low band or the hanger.
  const bands = [
    oval(blade + "Band", 0.028, k.width * 1.1, k.thick * 1.35, k.guard + 0.07),
  ];
  let low: Mesh | undefined;
  if (blade === "sword") {
    low = oval(blade + "LowBand", 0.034, k.width * 0.98, k.thick * 1.4, 0);
    low.material = paint("#4a3324");
  } else {
    // Up the side of the hip between the sheath and the body, to the belt.
    const hanger = MeshBuilder.CreateBox(
      blade + "Hanger",
      { width: 0.026, height: 0.004, depth: 0.1 },
      scene,
    );
    hanger.position.set(0, -k.thick / 2 - 0.003, k.guard + 0.03);
    bands.push(hanger);
  }
  const leather = Meshes.MergeMeshes(bands, true)!;
  leather.material = paint("#4a3324");
  for (const m of [body, iron, leather, low])
    if (m) {
      m.parent = root;
      m.isPickable = false;
    }
  root.setEnabled(false);
  return Object.assign(root, {
    // Where the baldric holds the scabbard, metres down from the mouth.
    band(at: number) {
      if (low) low.position.z = k.guard + at;
    },
  });
}
// The baldric's strap (src/baldric.ts), skinned to the figure's skeleton so
// it moves with the body as the clothing does.
export function strapMesh(
  scene: Scene,
  figure: Mesh,
  geometry: ReturnType<typeof baldric>,
  paint: (colour: string) => Material,
) {
  const m = new Meshes("baldric", scene);
  const data = new VertexData();
  data.positions = geometry.positions;
  data.indices = geometry.indices;
  data.matricesIndices = geometry.joints;
  data.matricesWeights = geometry.weights;
  const normals: number[] = [];
  VertexData.ComputeNormals(geometry.positions, geometry.indices, normals);
  data.normals = normals;
  data.applyToMesh(m);
  // Seen from both sides, as it turns over the shoulder.
  const leather = paint("#4a3324").clone("baldric");
  if (leather) {
    leather.backFaceCulling = false;
    if ("twoSidedLighting" in leather) leather.twoSidedLighting = true;
  }
  m.material = leather;
  m.skeleton = figure.skeleton;
  m.numBoneInfluencers = 4;
  m.parent = figure.parent;
  m.isPickable = false;
  // The bind-pose bounds do not follow the figure.
  m.alwaysSelectAsActiveMesh = true;
  m.setEnabled(false);
  return m;
}

const gold = "#ffac37",
  aqua = "#24dcc2";
// Held and dropped weapons come from the asset pipeline. Slot 0 is bare hands.
const models = ["", "weapon.sword", "weapon.dagger", "weapon.bow"];
// Harvest piles by what they yield: logs, dressed stone and iron scrap,
// one layer per harvest left.
const piles: { [id: number]: string } = {
  [ids.wood]: "prop.logs",
  [ids.stone]: "prop.stones",
  [ids.metal]: "prop.ingots",
};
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
  // A round rod along +Y, one metre long unless given, for strings, fuses
  // and shafts.
  const rod = (name: string, d: number, colour: string, height = 1) => {
    const m = MeshBuilder.CreateCylinder(
      name,
      { height, diameter: d, tessellation: 6 },
      scene,
    );
    m.material = paint(colour);
    m.isPickable = false;
    return m;
  };
  // A war arrow along +Z from its nock at the origin: an ash shaft, a
  // square iron bodkin on its socket, and three grey goose feathers, one
  // of them the paler cock feather. Three draws: wood, iron, feather.
  function arrow(parent?: TransformNode) {
    const root = new TransformNode("arrow", scene);
    root.parent = parent ?? null;
    const shaft = rod("arrowShaft", 0.009, "#a7865a", 0.745);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.3725;
    const socket = rod("arrowSocket", 0.012, "#6c6a66", 0.03);
    socket.position.y = -0.015;
    const point = MeshBuilder.CreateCylinder(
      "arrowPoint",
      { height: 0.06, diameterTop: 0, diameterBottom: 0.016, tessellation: 4 },
      scene,
    );
    point.position.y = 0.03;
    const head = Meshes.MergeMeshes([socket, point], true)!;
    head.material = paint("#6c6a66");
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.75;
    const vanes = [0, 1, 2].map((i) => {
      const v = MeshBuilder.CreateBox(
        "vane",
        { width: 0.0015, height: 0.02, depth: 0.12 },
        scene,
      );
      // Out from the shaft, a third of a turn apart.
      const turn = (i * 2 * Math.PI) / 3;
      v.position.set(Math.sin(turn) * 0.013, Math.cos(turn) * 0.013, 0.085);
      v.rotation.z = -turn;
      return v;
    });
    const fletch = Meshes.MergeMeshes(vanes, true)!;
    fletch.material = paint("#8f8b84");
    for (const m of [shaft, head, fletch]) {
      m.parent = root;
      m.isPickable = false;
    }
    return root;
  }
  // On the bow: the nocked arrow, resting on the string or drawn back with
  // it, and the string bent to the nock while drawn. Bow frame: the string
  // runs between the limb tips 0.215 m behind the grip, the arrow along +Z.
  const bowModel = held[models.indexOf("weapon.bow")];
  const stringZ = -0.215,
    tipY = 0.635,
    pullLength = 0.36;
  const nocked = arrow(bowModel);
  // The drawn string, in the bow model's linen.
  const limbs = [-1, 1].map(() => {
    const m = rod("bowString", 0.006, "#e6dcc4");
    m.parent = bowModel;
    return m;
  });
  // The arrow rests on the bow's right side, by the hand that holds it.
  const rest = 0.02;
  // The model's own straight string, hidden while the drawn one shows.
  let straight: TransformNode | undefined;
  const findString = () =>
    bowModel.getChildMeshes().find((m) => {
      const e = m.getBoundingInfo().boundingBox.extendSize;
      return e.y > 0.55 && e.x < 0.02 && e.z < 0.02;
    });
  // `back`: how far behind the grip the archer's form has the nock.
  // `worn`: how far the bow has settled across the body, where the chest
  // bends the string into a shallow V (src/sling.ts); the bow model is
  // flexed deeper by then, by `flex`, so the apex is set in its own frame.
  function stringUp(c: Combat, back?: number, worn = 0) {
    const { arrow, pull } = bowString(c);
    let nock = back === undefined ? stringZ - pull * pullLength : -back,
      apex = 0;
    if (worn > 0) {
      const v = slungApex();
      nock += (v[2] / slungBow.flex - nock) * worn;
      apex = v[1] * worn;
    }
    nocked.setEnabled(arrow);
    nocked.position.set(0, 0, nock);
    nocked.rotation.y = Math.atan2(rest, -nock);
    const bent = stringZ - nock > 0.005;
    limbs.forEach((m, i) => {
      const y = (i ? 1 : -1) * tipY,
        dz = nock - stringZ;
      m.setEnabled(bent);
      m.position.set(0, (y + apex) / 2, stringZ + dz / 2);
      m.scaling.y = Math.hypot(y - apex, dz);
      // A Y-aligned bar turned about X lies along (0, cos, sin).
      m.rotation.x = Math.atan2(-dz, y - apex);
    });
    straight ??= findString();
    straight?.setEnabled(!bent);
  }
  const worn = {
    sword: sheathMesh(scene, "sword", paint),
    dagger: sheathMesh(scene, "dagger", paint),
  };
  // The bow's turn against the palm while it is held, to carry it with the
  // hand as the hand takes it over the head.
  let palmHold: Quat | undefined;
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
    // The dummy model has its own straw arms; the whole dummy rocks back
    // on its foot on a wind-up and lurches forward as it strikes.
    let dummy: TransformNode | undefined;
    if (!prop) {
      root.isVisible = false;
      const dress = library.spawn(bot ? "prop.dummy" : "prop.butt");
      dress.parent = root;
      dress.position.y = -b.h / 2;
      if (bot) dummy = dress;
    }
    const parts: Mesh[] = [];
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
      dummy,
      aggregate: undefined as PhysicsAggregate | undefined,
    };
  });
  const lines: Mesh[] = [],
    shells: ReturnType<typeof shell>[] = [];
  // An old black iron bomb: a ball with a collar and a short fuse that
  // burns down, its lit end glowing.
  function shell() {
    const root = new TransformNode("bomb", scene);
    const ball = MeshBuilder.CreateSphere(
      "bombBall",
      { diameter: bombRadius * 2, segments: 14 },
      scene,
    );
    ball.material = paint("#22262b");
    ball.parent = root;
    // The iron neck the fuse is set in, and the tarred cord.
    const collar = rod("bombNeck", 0.075, "#22262b", 0.05);
    collar.position.y = bombRadius * 0.93;
    collar.parent = root;
    const fuse = rod("bombFuse", 0.016, "#8f6238");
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
  // Arrows in flight, drawn whole: the nock behind `head` along `dir`.
  const flights: TransformNode[] = [];
  function fly(index: number, head: Point, dir: Point) {
    const m = (flights[index] ??= arrow());
    const l = Math.hypot(dir.x, dir.y, dir.z) || 1,
      x = dir.x / l,
      y = dir.y / l,
      z = dir.z / l;
    m.setEnabled(true);
    m.position.set(head.x - x * 0.8, head.y - y * 0.8, head.z - z * 0.8);
    m.rotation.set(-Math.atan2(y, Math.hypot(x, z)), Math.atan2(x, z), 0);
  }
  // Arrows left where they struck (src/stuckArrows.ts): the arrow's three
  // parts as one thin-instanced mesh each, so however many stay it is
  // three draws.
  const keep = stuckArrows.keep,
    stuckData = new Float32Array(16 * keep);
  const stuckParts = (() => {
    const whole = arrow();
    const parts = whole.getChildMeshes(true) as Mesh[];
    for (const m of parts) {
      m.parent = null;
      m.bakeCurrentTransformIntoVertices();
      m.thinInstanceSetBuffer("matrix", stuckData, 16, false);
      m.thinInstanceCount = 0;
      // Spread over the whole map, the bounds of the source mean nothing.
      m.alwaysSelectAsActiveMesh = true;
      m.setEnabled(false);
    }
    whole.dispose();
    return parts;
  })();
  // One in a patrol figure is fixed to the joint nearest its line, with
  // its point moved in to that bone: `local` is its matrix in the joint's.
  const fixed = new WeakMap<Stuck, { node: TransformNode; local: Matrix }>();
  const jointNodes = new WeakMap<FigureJoints, TransformNode[]>();
  // A node's world matrix from the pose set this frame, not the last
  // render's: its parents first.
  const fresh = (node: TransformNode) => {
    const chain: TransformNode[] = [];
    for (let n: TransformNode | null = node; n; n = n.parent as TransformNode)
      chain.push(n);
    for (let i = chain.length - 1; i >= 0; i--)
      chain[i].computeWorldMatrix(true);
    return node.getWorldMatrix();
  };
  const turnOf = new Quaternion(),
    world = new Matrix(),
    inverse = new Matrix(),
    one = new Vector3(1, 1, 1),
    nock = new Vector3();
  // The arrow's matrix with its point at `tip` along `dir` (a unit vector),
  // turned about its shaft by `roll`.
  function shaft(tip: Point, dir: Point, roll: number, out: Matrix) {
    Quaternion.RotationYawPitchRollToRef(
      Math.atan2(dir.x, dir.z),
      -Math.atan2(dir.y, Math.hypot(dir.x, dir.z)),
      roll,
      turnOf,
    );
    const l = stuckArrows.length;
    nock.set(tip.x - dir.x * l, tip.y - dir.y * l, tip.z - dir.z * l);
    return Matrix.ComposeToRef(one, turnOf, nock, out);
  }
  // Where a stuck arrow is drawn this frame, into `out`; false if hidden.
  function stuckMatrix(c: Combat, s: Stuck, out: Matrix) {
    const roll = (s.id * 2.39996) % (2 * Math.PI);
    const figure = s.agent && figureJoints.get(s.agent);
    if (!figure) {
      // A body no longer drawn takes its arrows with it.
      if (s.target?.kind === "npc" && s.target.hp <= 0) return false;
      const { at, dir } = c.stuck.place(s);
      shaft(at, dir, roll, out);
      return true;
    }
    if (!figure.root.isEnabled()) return false;
    let hold = fixed.get(s);
    if (!hold) {
      const nodes =
        jointNodes.get(figure) ??
        jointNodes
          .set(
            figure,
            names.map((b) => figure.socket(b)),
          )
          .get(figure)!;
      const joints = nodes.map((n) => fresh(n).getTranslation());
      const { at, dir } = c.stuck.place(s);
      // The bone the line of flight passes closest, owned by the joint at
      // its top: the arm held up with a shield for one in the shield.
      let best = -1,
        gap = 0.35,
        tip = at;
      parents.forEach((up, i) => {
        if (up < 0) return;
        if (s.shield && names[up] !== "LeftLowerArm") return;
        const near = closest(at, dir, joints[up], joints[i]);
        if (near.gap < gap || (s.shield && best < 0)) {
          gap = near.gap;
          best = up;
          // Just past the bone, inside the body.
          tip = {
            x: near.on.x + dir.x * 0.04,
            y: near.on.y + dir.y * 0.04,
            z: near.on.z + dir.z * 0.04,
          };
        }
      });
      // Clear of every bone: kept on the hips where the box put it.
      const node = nodes[Math.max(0, best)];
      fresh(node).invertToRef(inverse);
      const local = new Matrix();
      shaft(tip, dir, roll, world).multiplyToRef(inverse, local);
      hold = { node, local };
      fixed.set(s, hold);
    }
    hold.local.multiplyToRef(fresh(hold.node), out);
    return true;
  }
  const drawn = new Matrix();
  function stuckDraw(c: Combat) {
    let n = 0;
    for (const s of c.stuck.list) {
      if (n >= keep) break;
      if (!stuckMatrix(c, s, drawn)) continue;
      drawn.copyToArray(stuckData, n * 16);
      n++;
    }
    for (const m of stuckParts) {
      m.setEnabled(n > 0);
      m.thinInstanceCount = n;
      if (n) m.thinInstanceBufferUpdated("matrix");
    }
  }
  // Where the hand closes on the shaft of a stuck arrow as it is drawn
  // this frame: on the bone it rides, for one in a body.
  const gripAt = new Matrix(),
    gripPoint = new Vector3();
  function stuckGrip(c: Combat, s: Stuck): Point | undefined {
    if (!stuckMatrix(c, s, gripAt)) return undefined;
    Vector3.TransformCoordinatesFromFloatsToRef(
      0,
      0,
      stuckArrows.length - stuckArrows.grip,
      gripAt,
      gripPoint,
    );
    return { x: gripPoint.x, y: gripPoint.y, z: gripPoint.z };
  }
  // The slow match held in the left hand while a bomb is lit: a cord of
  // tow, its end smouldering.
  const match = (() => {
    const root = new TransformNode("slowMatch", scene);
    const cord = rod("slowMatchCord", 0.012, "#6b5236", 1);
    cord.position.y = 0.5;
    cord.parent = root;
    const glow = flare(box(0, 0, 0, 0.02, 0.02, 0.02, gold));
    glow.position.y = 1;
    glow.parent = root;
    root.setEnabled(false);
    return Object.assign(root, { cord, glow });
  })();
  // Blades sit angled in the fist (src/holster.ts). The bow points where
  // the player aims.
  const draw = (
    p: Player,
    c: Combat,
    pitch: number,
    // `scale` shrinks the held weapon with the figure, as in a blink.
    // `back` is where a bow slung for the run rides, `nock` how far
    // behind the grip the drawn string is, `sheath` where a blade and its
    // sheath are.
    palm: {
      at: Point;
      turn: Quat;
      scale?: number;
      back?: { at: Point; turn: Quat };
      nock?: number;
      sheath?: {
        blade: { at: Point; turn: Quat };
        seat: { at: Point; turn: Quat };
        // Where the baldric holds the scabbard down from its mouth.
        band?: number;
      };
      // The baldric, worn with the sword's scabbard.
      strap?: TransformNode;
      // The slow match lighting a bomb: from the left hand's grip to its
      // smouldering end.
      match?: { from: Point; to: Point };
    },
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
    const lobbing = !!c.lit || c.lob > 0;
    const hidden =
      c.build.active ||
      !!p.tr.grip ||
      !!p.tr.action ||
      !!p.tr.dive ||
      !!p.tr.swim ||
      !!p.tr.carry ||
      // The right hand holds a lit bomb, or is pulling an arrow out: a
      // blade goes in its sheath and the bow over the shoulder (below).
      ((lobbing || !!c.pluck) && c.weapon.mode !== "arrow");
    const melee = c.weapon.mode === "melee";
    // A blade has its sheath on whenever it is the weapon, and goes back in
    // it whenever the hands are wanted for something else.
    const blade =
      melee && c.sling.weapon !== "bow" ? c.sling.weapon : undefined;
    const sheath = blade && palm.sheath;
    for (const [name, m] of Object.entries(worn)) {
      const on = !!sheath && name === blade;
      m.setEnabled(on);
      if (name === "sword") palm.strap?.setEnabled(on);
      if (on) {
        m.band(sheath.band ?? 0.4);
        const { at, turn } = sheath.seat;
        m.position.set(at.x, at.y, at.z);
        m.scaling.setAll(palm.scale ?? 1);
        (m.rotationQuaternion ??= new Quaternion()).set(
          turn[0],
          turn[1],
          turn[2],
          turn[3],
        );
      }
    }
    held.forEach((m, i) => m.setEnabled(i === c.slot && (!hidden || !!sheath)));
    const hand = held[c.slot];
    const bow = c.weapon.mode === "arrow";
    const slung = lobbing && bow && palm.back ? 1 : c.sling.pos;
    const k = bow && palm.back ? slingBlend(slung).place : 0;
    stringUp(c, palm.nock, k);
    const q = melee
      ? multiply(palm.turn, fist)
      : euler(
          ((c.reload ? 0.72 : pitch) * 180) / Math.PI,
          (p.facing * 180) / Math.PI,
        );
    // Held, the bow keeps its turn against the palm, so the hand carries it
    // with it over the head when it goes across the body.
    if (bow && slung <= 0) palmHold = multiply(conjugate(palm.turn), q);
    // The bow goes over the head and across the body to run, and a blade
    // into its sheath (src/sling.ts, src/holster.ts).
    const placed =
      bow && palm.back && slung > 0
        ? bowPlacement(
            slung,
            {
              at: [palm.at.x, palm.at.y, palm.at.z],
              turn: palmHold ? multiply(palm.turn, palmHold) : q,
            },
            {
              at: [palm.back.at.x, palm.back.at.y, palm.back.at.z],
              turn: palm.back.turn,
            },
          )
        : sheath && (hidden || c.sling.pos > 0)
          ? {
              at: [
                (hidden ? sheath.seat : sheath.blade).at.x,
                (hidden ? sheath.seat : sheath.blade).at.y,
                (hidden ? sheath.seat : sheath.blade).at.z,
              ] as Vec,
              turn: (hidden ? sheath.seat : sheath.blade).turn,
            }
          : { at: [palm.at.x, palm.at.y, palm.at.z] as Vec, turn: q };
    const [x, y, z] = placed.at,
      turn = placed.turn;
    hand.position.set(x, y, z);
    hand.scaling.setAll(palm.scale ?? 1);
    // Worn across the body the bow bends a little deeper.
    if (bow) hand.scaling.z *= 1 + (slungBow.flex - 1) * k;
    (hand.rotationQuaternion ??= new Quaternion()).set(
      turn[0],
      turn[1],
      turn[2],
      turn[3],
    );
    // The arrow's place on the bow, relative to the player, to shoot from.
    const tip = rotate(turn, muzzles[c.slot] as [number, number, number]);
    muzzle = melee
      ? undefined
      : { x: x + tip[0] - p.x, y: y + tip[1] - p.y, z: z + tip[2] - p.z };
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
      if (obj.dummy)
        obj.dummy.rotation.x = t.flash ? -0.22 : t.windup ? 0.16 : 0;
    }
    let i = 0,
      f = 0;
    for (const e of c.traces) {
      if (!e.arrow) {
        line(i++, e.from, e.to);
        continue;
      }
      // An archer's arrow, flying from the bow to the mark.
      const k = Math.min(1, (10 - e.life) / 9),
        dir = {
          x: e.to.x - e.from.x,
          y: e.to.y - e.from.y,
          z: e.to.z - e.from.z,
        };
      fly(
        f++,
        {
          x: e.from.x + dir.x * k,
          y: e.from.y + dir.y * k,
          z: e.from.z + dir.z * k,
        },
        dir,
      );
    }
    for (const { origin, velocity } of c.arrows) fly(f++, origin, velocity);
    for (; i < lines.length; i++) lines[i].setEnabled(false);
    for (; f < flights.length; f++) flights[f].setEnabled(false);
    stuckDraw(c);
    // Lit bombs, their fuses burning down. Blasts are drawn by the effects
    // (src/effects.ts blast). Each turns as it tumbles and rolls, the fuse
    // going round with it; one lit in the hand sits in the palm.
    const still: Quat = [0, 0, 0, 1];
    const place = (
      m: ReturnType<typeof shell>,
      at: Point,
      turn: Quat,
      fuse: number,
      lit = true,
    ) => {
      m.setEnabled(true);
      m.ember.setEnabled(lit);
      m.position.set(at.x, at.y, at.z);
      (m.rotationQuaternion ??= new Quaternion()).set(
        turn[0],
        turn[1],
        turn[2],
        turn[3],
      );
      const length = fuseLength(fuse, fuseTicks);
      m.fuse.scaling.y = length;
      m.fuse.position.y = bombRadius + length / 2;
      m.ember.position.y = bombRadius + length;
      m.ember.scaling.setAll(0.8 + 0.4 * Math.random());
    };
    c.bombs.forEach((bomb, n) =>
      place(
        (shells[n] ??= shell()),
        bomb.origin,
        bomb.turn ?? still,
        bomb.fuse,
      ),
    );
    let shown = c.bombs.length;
    if (c.lit) {
      const held = inHand(palm.at, palm.turn, palm.scale, gripBall);
      place(
        (shells[shown] ??= shell()),
        held.at,
        held.turn,
        c.lit.fuse,
        burning(c.lit),
      );
      shown++;
    }
    for (let n = shown; n < shells.length; n++) shells[n].setEnabled(false);
    const m = palm.match;
    match.setEnabled(!!m);
    if (m) {
      const x = m.to.x - m.from.x,
        y = m.to.y - m.from.y,
        z = m.to.z - m.from.z,
        l = Math.hypot(x, y, z) || 1;
      match.position.set(m.from.x, m.from.y, m.from.z);
      // Along +Y, turned onto the line from the grip to the end.
      match.rotation.set(Math.acos(Math.min(1, Math.max(-1, y / l))), 0, 0);
      match.rotation.y = Math.atan2(x, z);
      match.rotationQuaternion = null;
      match.scaling.set(1, l, 1);
      match.glow.scaling.set(1, 1 / l, 1);
      match.glow.scaling.scaleInPlace(0.8 + 0.5 * Math.random());
    }
    return muzzle;
  };
  return Object.assign(draw, { grip: stuckGrip });
}
// Where the line through `at` along `dir` (a unit vector), over the
// arrow's length back from its point and a little past it, comes nearest
// the bone from `a` to `b`: the point on the line and the gap.
function closest(at: Point, dir: Point, a: Vector3, b: Vector3) {
  const len = stuckArrows.length;
  let best = { gap: Infinity, on: at };
  // Coarse but plenty for a handful of bones once per arrow.
  for (let i = 0; i <= 16; i++) {
    const u = -len + ((len + 0.3) * i) / 16,
      p = { x: at.x + dir.x * u, y: at.y + dir.y * u, z: at.z + dir.z * u };
    const ex = b.x - a.x,
      ey = b.y - a.y,
      ez = b.z - a.z,
      e2 = ex * ex + ey * ey + ez * ez || 1;
    const k = Math.min(
      1,
      Math.max(
        0,
        ((p.x - a.x) * ex + (p.y - a.y) * ey + (p.z - a.z) * ez) / e2,
      ),
    );
    const gap = Math.hypot(
      p.x - a.x - ex * k,
      p.y - a.y - ey * k,
      p.z - a.z - ez * k,
    );
    if (gap < best.gap) best = { gap, on: p };
  }
  return best;
}
