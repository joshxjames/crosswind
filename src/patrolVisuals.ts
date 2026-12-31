import { drawing, handToBelt, held, palm, Sidearm, worn } from "./sidearms";
import { sheathMesh } from "./combatVisuals";
import { usual } from "./manner";
import { rideAlong, sitting } from "./horseVisuals";
import { cartShape, seat } from "./horses";
import {
  Mesh,
  Quaternion,
  SubMesh,
  VertexData,
  type AbstractMesh,
  type Material,
  type MultiMaterial,
  type Scene,
  type TransformNode,
} from "@babylonjs/core";
import type { Agent, Patrol } from "./patrol";
import { box, type Box } from "./world";
import { createCharacter } from "./character";
import { outfits, townsfolk } from "./figure";
import { Animator } from "./animator";
import { AgentDriver, climber, gripHands } from "./characterMotion";
import { FootLock, lockable } from "./footLock";
import {
  index as boneIndex,
  makeRig,
  solve,
  type BoneName,
  type Pose,
  type Rig,
  type Vec,
} from "./skeleton";
import type { Library } from "./assets";
import {
  createModelCharacter,
  type LoadedModel,
  type Look,
} from "./characterModel";
import { modelRig } from "./characterRig";
import { dyes, type Dye } from "./clothTint";
import { wearHelm, type Helm } from "./armour";
import { lying, victimMotion } from "./takedown";
import { rigs, victimHands } from "./takedownPose";
import { bodyFalling, bodyReaction, restoreBody } from "./ragdollVisuals";
import { figureJoints } from "./figureJoints";
import { sight } from "./sight";
import { simplify } from "./simplify";
import { chores } from "./chores";
import { figureCloth } from "./clothVisuals";
import { AgentJumps, JumpPose } from "./jumpPose";

// Every role shares the player's clips. Only the proportions differ.
const builds = {
  Civilian: { height: 1.68, shoulders: 0.92 },
  Guard: { height: 1.81, shoulders: 1 },
  Melee: { height: 1.86, shoulders: 1.08 },
  Archer: { height: 1.76, shoulders: 0.96 },
  Elite: { height: 1.96, shoulders: 1.16 },
  Watchman: { height: 1.82, shoulders: 1.04 },
};
// Clothing by role comes from the imported outfits (src/characterModel.ts):
// the watch, the man-at-arms and the elite wear the ranger's outfit without
// its hood, dyed woad, madder and ochre, under their own helmets; the archer
// the ranger's in green; townsfolk the peasants'. If a model is missing the
// procedural figure (src/figure.ts) stands in. The weapons and the shield
// are the pipeline's models, the hero's own arms scaled to each role's hand.
// The city watch (src/watch.ts) wear the watch's mail and kettle helm under
// a murrey tabard, the city's livery, so they read apart from the patrol;
// its sentries on the roofs (src/crowd.ts) wear the murrey too.
const murrey = { hue: 0.83, saturation: 0.62, value: 0.85 };
const watchOutfit = {
  ...outfits.Guard,
  tabard: {
    ...outfits.Guard.tabard,
    tone: ["#5e2848", "wool"] as const,
  },
};
export type FigureModels = {
  [name in "ranger" | "rangerf" | "peasant" | "peasantf"]?: LoadedModel;
};
type Dress = { model: keyof FigureModels; look: Look; helm?: Helm };
const dress: { [role: string]: Dress } = {
  Guard: {
    model: "ranger",
    look: { wear: ["hair"], dye: dyes.woad },
    helm: "kettle",
  },
  Melee: {
    model: "ranger",
    look: { wear: ["hair"], dye: dyes.madder },
    helm: "nasal",
  },
  Elite: {
    model: "ranger",
    look: { wear: ["hair"], dye: dyes.ochre },
    helm: "sallet",
  },
  Archer: { model: "rangerf", look: { wear: ["hood"] } },
  Watchman: {
    model: "ranger",
    look: { wear: ["hair"], dye: murrey },
    helm: "kettle",
  },
  // Leeward's Wardens (src/wardens.ts): slate blue, visored.
  Warden: {
    model: "ranger",
    look: { wear: ["hair"], dye: { hue: 0.6, saturation: 0.6, value: 0.5 } },
    helm: "sallet",
  },
  // Their archers.
  Lookout: {
    model: "rangerf",
    look: { wear: ["hood"], dye: { hue: 0.6, saturation: 0.6, value: 0.5 } },
  },
  // The watch's archers on the roofs.
  Sentry: { model: "rangerf", look: { wear: ["hood"], dye: murrey } },
};
// Townsfolk take turns: hair, beards and hair colours vary.
const townsfolkDress: Dress[] = [
  {
    model: "peasant",
    look: { wear: ["hair", "beard"], hair: [0.12, 0.07, 0.035] },
  },
  { model: "peasantf", look: { wear: ["hair"], hair: [0.34, 0.13, 0.05] } },
  { model: "peasant", look: { wear: ["hair"], hair: [0.55, 0.4, 0.2] } },
  { model: "peasantf", look: { wear: ["buns"], hair: [0.05, 0.035, 0.025] } },
  {
    model: "peasant",
    look: { wear: ["hair", "beard"], hair: [0.32, 0.3, 0.28] },
  },
];
// The crowd (src/crowd.ts) wears its clothes dyed a few ways, the first
// as they come, and stands a few heights, as factors on the townsfolk's.
const crowdDyes: (Dye | undefined)[] = [
  undefined,
  { hue: 0.08, saturation: 0.7, value: 0.95 },
  { hue: 0.58, saturation: 0.55, value: 1.05 },
  { hue: 0.02, saturation: 0.8, value: 1.1 },
];
const crowdHeights = [0.94, 1, 1.05];
// Bodies stay where they fall (src/takedown.ts). Seconds before one that
// left no body, down before a checkpoint was restored, is cleared away.
const linger = 5;
// How a populated city's people are drawn by distance from the camera, in
// metres: the nearest `near` (within `close`) as full figures posed every
// frame; up to `skinned` within `mid` as full figures posed every other
// frame; the rest within `far` as stand-ins: a pose or two baked from the
// figures, drawn as thin instances, a few draw calls for everyone. Beyond
// that nobody is drawn. Full figures are pooled and handed from one person
// to the next who looks alike; at most `build` new ones are made a frame.
// A place without a crowd (the patrol district, stealth training) draws
// everyone in full, as before.
export const figureTiers = {
  near: 14,
  close: 30,
  skinned: 32,
  mid: 60,
  far: 170,
  build: 3,
  // Frames between sorting out who is drawn how.
  sort: 6,
  // Out of view, a full figure is posed once in this many frames.
  unseen: 8,
  // The finest detail kept in a stand-in, in metres: under two pixels where
  // the nearest of them stand.
  grain: 0.06,
  // How far from its middle a figure may reach, rolling or falling too.
  girth: 2,
};
// How many full figures have been made, are drawn now, and how many
// stand-ins, for the telemetry and the benchmarks.
export const figureStats = { made: 0, full: 0, standIns: 0 };
type Variant = {
  key: string;
  role: Agent["role"];
  dress: Dress;
  height: number;
  // Townsfolk drawn procedurally: the outfit's place in the list.
  n: number;
};
// What someone looks like: the dress, dye and height of a role, or of one
// of the townsfolk.
export function variantOf(a: Agent, n: number): Variant {
  if (a.role === "Civilian") {
    const look = a.look >= 0 ? a.look : n,
      which = look % townsfolkDress.length,
      base = townsfolkDress[which],
      hue = a.look >= 0 ? (look >> 3) % crowdDyes.length : 0,
      tall =
        a.look >= 0
          ? builds.Civilian.height *
            crowdHeights[(look >> 5) % crowdHeights.length] *
            (base.model === "peasantf" ? 0.96 : 1)
          : builds.Civilian.height;
    return {
      key: "C" + which + "." + hue + "." + tall.toFixed(2),
      role: a.role,
      dress: { ...base, look: { ...base.look, dye: crowdDyes[hue] } },
      height: tall,
      n: look,
    };
  }
  const d = a.warden
    ? a.role === "Archer"
      ? dress.Lookout
      : dress.Warden
    : a.civic && a.role === "Archer"
      ? dress.Sentry
      : a.civic && a.role === "Guard"
        ? dress.Watchman
        : dress[a.role];
  return {
    key: a.role + (a.warden ? ".warden" : a.civic ? ".civic" : ""),
    role: a.role,
    dress: d,
    height: builds[a.role].height,
    n,
  };
}
export function patrolVisuals(
  mesh: (b: Box) => Mesh,
  scene: Scene,
  flare: (b: Box) => Mesh,
  cast: (m: AbstractMesh) => void,
  library: Library,
  models: FigureModels = {},
  paint?: (colour: string) => Material,
) {
  function figureFor(v: Variant, civic: boolean) {
    const { shoulders } = builds[v.role];
    const model = models[v.dress.model];
    if (model) {
      const rig = modelRig(model.model, v.height);
      const figure = createModelCharacter(scene, rig, model, v.dress.look);
      const helm = v.dress.helm
        ? wearHelm(
            scene,
            v.dress.helm,
            figure.socket("Head"),
            rig.height / model.model.height,
          )
        : undefined;
      return { rig, figure, helm };
    }
    const rig = makeRig(v.height, shoulders);
    const figure = createCharacter(
      scene,
      rig,
      v.role === "Civilian"
        ? // The first townsperson wears the straw hat.
          townsfolk[(v.n + townsfolk.length - 1) % townsfolk.length]
        : v.role === "Watchman" || civic
          ? watchOutfit
          : outfits[v.role],
    );
    return { rig, figure, helm: undefined };
  }
  let made = 0;
  // A full figure for a look, handed between agents who share it.
  function build(v: Variant, civic: boolean, colour: string) {
    const { rig, figure, helm } = figureFor(v, civic);
    // Overlapping action (src/clothVisuals.ts): skirts and hair trail.
    const cloth = figureCloth(figure, rig, models[v.dress.model]);
    const id = made++;
    const gold = "#ffbc38";
    const root = figure.root;
    const extras: (Mesh | TransformNode)[] = [];
    if (helm) {
      extras.push(helm);
      cast(helm);
    }
    cast(figure.mesh);
    function part(b: Box, parent = root as typeof root, lit = true) {
      const m = lit ? mesh(b) : flare(b);
      m.parent = parent;
      extras.push(m);
      return m;
    }
    const hand = figure.socket("RightHand", 0, -0.07, 0.02);
    // Gear lies along the forearm, which the aim and strike clips point.
    hand.rotation.x = Math.PI / 2;
    function gear(id: string, parent: TransformNode, scale: number, z = 0) {
      const m = library.spawn(id);
      m.parent = parent;
      m.position.z = z;
      m.scaling.setAll(scale);
      extras.push(m);
      return m;
    }
    const role = v.role;
    // A yew longbow held upright across the forearm, its string behind.
    if (role === "Archer") gear("weapon.bow", hand, 0.85, 0.06);
    // The watch carry batons, and arming swords sheathed at the hip until
    // there is a fight (src/sidearms.ts); the melee fighter a round shield
    // too.
    const blade = {
      Guard: 0.78,
      Melee: 0.81,
      Elite: 0.86,
      Watchman: 0.78,
    } as const;
    const arms =
      role in blade ? sidearms(blade[role as keyof typeof blade]) : undefined;
    function sidearms(length: number) {
      const state = new Sidearm(),
        hip = figure.socket("Hips");
      const wear = (id: string, place: typeof worn.sword) => {
        const m = gear(id, hip, length);
        m.position.set(...(place.at.map((v) => v * rig.scale) as Vec));
        m.rotationQuaternion = new Quaternion(...place.turn);
        return m;
      };
      const belted = wear("weapon.sword", worn.sword),
        loop = wear("weapon.baton", worn.baton);
      loop.scaling.setAll(1);
      if (paint) {
        const sheath = sheathMesh(scene, "sword", paint);
        sheath.band(0.16);
        sheath.parent = hip;
        sheath.position.copyFrom(belted.position);
        sheath.rotationQuaternion = belted.rotationQuaternion!.clone();
        sheath.scaling.setAll(length);
        sheath.setEnabled(true);
        extras.push(sheath);
      }
      // In the hand: each with a node of its own, the blade's moved while it
      // is drawn.
      const drawn = figure.socket("RightHand"),
        fist = figure.socket("RightHand", ...palm);
      fist.rotation.x = held.baton;
      extras.push(drawn, fist);
      const sword = gear("weapon.sword", drawn, length),
        baton = gear("weapon.baton", fist, 1);
      return {
        start: (a: Agent) => state.start(a.group === "Engaged"),
        // After the clips and before the figure is posed.
        update(dt: number, a: Agent, pose: Pose, busy: boolean) {
          const riding = !!a.mount;
          state.step(
            dt,
            a.group === "Engaged" && a.target.hp > 0 && a.state !== "Retreat",
            !!a.target.windup,
            busy || !a.target.hp,
          );
          if (!busy && a.target.hp) handToBelt(rig, pose, state);
          const u = state.sword;
          belted.setEnabled(u <= 0);
          sword.setEnabled(u > 0);
          baton.setEnabled(state.baton === "hand" && !riding);
          loop.setEnabled(state.baton === "belt" || riding);
          if (u > 0) {
            const p = drawing(rig, pose, u);
            drawn.position.set(...p.at);
            drawn.rotationQuaternion = new Quaternion(...p.turn);
          }
        },
      };
    }
    if (role === "Melee")
      gear("prop.shield", figure.socket("LeftLowerArm", -0.08, -0.12, 0), 1);
    const top = v.height + 0.18;
    const marker = part(
      box(0, top + 0.24, 0, 0.16, 0.16, 0.16, gold),
      root,
      false,
    );
    const health = part(box(0, top, 0, 0.88, 0.06, 0.05, colour), root, false);
    const warning = part(
      box(0, top + 0.1, 0, 0.5, 0.05, 0.05, gold),
      root,
      false,
    );
    // For arrows that strike the body to stay in it.
    const joints = { root, socket: (b: BoneName) => figure.socket(b) };
    // A load held against the chest.
    const chest = figure.socket("Chest", 0, -0.05, 0.32);
    let agent: Agent | undefined,
      animator = new Animator(rig),
      driver = new AgentDriver(),
      footLock = new FootLock(),
      // The crouch before a leap and the bent knees after a drop.
      jumps = new AgentJumps(),
      jumpPose = new JumpPose(),
      load: TransformNode | undefined,
      pending = 0,
      // Frames a body has lain posed: once settled it is left as it is.
      still = 0;
    root.setEnabled(false);
    return {
      id,
      key: v.key,
      // Whether it was in view last frame.
      seen: false,
      bind(a: Agent) {
        agent = a;
        rigs.set(a, rig);
        figureJoints.set(a, joints);
        animator = new Animator(rig);
        driver = new AgentDriver();
        footLock = new FootLock();
        jumps = new AgentJumps();
        jumpPose = new JumpPose();
        pending = 1 / 60;
        still = 0;
        cloth?.reset();
        arms?.start(a);
        if (a.carry) {
          load = library.spawn(a.carry);
          load.parent = chest;
          load.scaling.setAll(a.carry === "prop.crate" ? 0.42 : 0.6);
          load.position.y = -0.2;
        }
        root.setEnabled(true);
      },
      release() {
        if (agent && figureJoints.get(agent) === joints)
          figureJoints.delete(agent);
        agent = undefined;
        load?.dispose();
        load = undefined;
        root.setEnabled(false);
      },
      // Posed only when `animate`; the time skipped is made up next time.
      // Out of view it is left out of the scene altogether.
      update(
        seconds: number,
        fallen: number,
        near: boolean,
        animate: boolean,
        seen: boolean,
      ) {
        const a = agent!,
          t = a.target,
          alive = t.hp > 0;
        // A takedown leaves its body lying where it fell.
        root.setEnabled(seen && (alive || fallen < linger || lying(a)));
        root.position.set(a.pos.x, a.pos.y, a.pos.z);
        root.rotation.set(0, a.yaw, 0);
        if (a.mount) {
          // In the saddle, going with the horse.
          const s = sitting(a.mount);
          root.position.x += Math.sin(a.yaw) * s.ahead;
          root.position.y += s.y;
          root.position.z += Math.cos(a.yaw) * s.ahead;
          root.rotation.x = s.tilt;
        }
        // The bind-pose bounds do not follow rolls and dives, so near
        // figures are always drawn; further out they are culled by them.
        figure.mesh.alwaysSelectAsActiveMesh = near;
        pending += seconds;
        still = lying(a) ? still + 1 : 0;
        // A body still falling limp is posed until it comes to rest.
        if (animate && (still < 90 || bodyFalling(t))) {
          // Stride warping and the lean into turns only close by
          // (src/stride.ts).
          animator.detail = near;
          const motion = driver.motion(pending, a),
            pose = animator.update(pending, motion);
          const dt = pending;
          pending = 0;
          // Jumping (src/jumpPose.ts): a crouch before a leap for a wall,
          // a landing on bent knees after a drop from it.
          jumpPose.update(dt, jumps.cue(dt, a));
          jumpPose.apply(rig, pose);
          // Held in a takedown, the hands go to the player's arm.
          victimHands(rig, pose, a, current);
          // On a wall, hands and feet go on its holds as the player's do.
          const wall = alive && climber(a);
          if (wall) gripHands(rig, pose, wall);
          if (a.mount && alive) rideAlong(rig, pose, a.mount);
          // Foot locking (src/footLock.ts), for the figures posed every
          // frame only: further out the feet slide unseen.
          if (near && alive)
            footLock.apply(
              rig,
              pose,
              dt,
              { x: a.pos.x, y: a.pos.y, z: a.pos.z, facing: a.yaw },
              !wall &&
                !a.mount &&
                !a.thrown &&
                !victimMotion(a) &&
                lockable.has(motion.state),
            );
          else footLock.clear();
          // Active ragdoll (src/ragdollVisuals.ts): the body folds round a
          // blow, or falls limp from a killing one; undone after drawing.
          const ragdolled = bodyReaction(
            t,
            rig,
            dt,
            { x: a.pos.x, y: a.pos.y, z: a.pos.z, facing: a.yaw },
            pose,
            {
              alive,
              held: !!wall || (alive && !!victimMotion(a)),
              fall: !a.mount,
            },
          );
          // The baton and the sword (src/sidearms.ts).
          arms?.update(
            dt,
            a,
            pose,
            !!wall || !!a.mount || !!a.thrown || !!victimMotion(a),
          );
          figure.apply(pose);
          // The clothes follow late, posed as drawn: every frame near,
          // every other frame (two sub-steps) further out.
          cloth?.update(
            dt,
            pose,
            root.position.x,
            root.position.y,
            root.position.z,
            a.yaw,
            root.rotation.x,
          );
          if (ragdolled) restoreBody(t, pose);
          // Weapon hands close round their grips; the others hang loose.
          if ("grip" in figure)
            figure.grip(
              a.mount ? 1 : 0.2,
              a.role === "Civilian" && !a.mount ? 0.2 : 1,
            );
        }
        marker.setEnabled(alive && a.group !== "Routine");
        marker.rotation.z = Math.PI / 4;
        marker.scaling.y = t.windup ? 2.8 : 1;
        // The crowd and the city watch show no bar about their business.
        health.setEnabled(
          alive && (!a.lod || a.group !== "Routine" || t.hp < a.profile.hp),
        );
        health.scaling.x = t.hp / a.profile.hp;
        warning.setEnabled(alive && !!t.windup);
      },
      dispose() {
        if (agent && figureJoints.get(agent) === joints)
          figureJoints.delete(agent);
        load?.dispose();
        for (const m of extras) m.dispose();
        figure.dispose();
      },
    };
  }
  type Slot = ReturnType<typeof build>;
  const standIn = models.peasant ? standIns(scene, models, cast) : undefined;
  let current: Patrol | undefined,
    slots: Slot[] = [],
    free = new Map<string, Slot[]>(),
    bound = new Map<Agent, Slot>(),
    variants = new Map<Agent, Variant>(),
    fallen = new Map<Agent, number>(),
    frame = 0,
    budget = 0,
    wanted = new Set<Agent>(),
    nearSet = new Set<Agent>(),
    distant: Agent[] = [];
  function reset(patrol: Patrol | undefined) {
    for (const s of slots) s.dispose();
    slots = [];
    free = new Map();
    bound = new Map();
    variants = new Map();
    fallen = new Map();
    wanted = new Set();
    nearSet = new Set();
    distant = [];
    current = patrol;
    standIn?.clear();
  }
  const fighting = (a: Agent) =>
    a.role !== "Civilian" && a.group === "Engaged" && a.target.hp > 0;
  function acquire(a: Agent) {
    const v = variants.get(a)!;
    let s = free.get(v.key)?.pop();
    if (!s) {
      // A guard in a fight does not wait its turn.
      if (made >= budget && !fighting(a)) return false;
      s = build(v, a.civic, a.profile.colour);
      slots.push(s);
    }
    s.bind(a);
    bound.set(a, s);
    return true;
  }
  function release(a: Agent) {
    const s = bound.get(a);
    if (!s) return;
    bound.delete(a);
    s.release();
    const list = free.get(s.key);
    if (list) list.push(s);
    else free.set(s.key, [s]);
  }
  const ranked: { a: Agent; d: number }[] = [];
  // Who is drawn how, from the camera.
  function sortOut(patrol: Patrol) {
    const eye = scene.activeCamera?.globalPosition;
    wanted = new Set();
    nearSet = new Set();
    distant = [];
    if (!patrol.crowd || !eye) {
      for (const a of patrol.agents) {
        wanted.add(a);
        nearSet.add(a);
      }
      return;
    }
    ranked.length = 0;
    for (const a of patrol.agents) {
      if (a.inside) continue;
      if (!a.target.hp && (fallen.get(a) ?? 0) >= linger && !lying(a)) continue;
      let d = Math.hypot(a.pos.x - eye.x, a.pos.y - eye.y, a.pos.z - eye.z);
      if (d > figureTiers.far) continue;
      // Anyone fighting, held or lying from a takedown is drawn in full.
      // Fleeing townsfolk are not: a crowd of them would crowd out the guards.
      if (
        (a.role !== "Civilian" && a.group !== "Routine") ||
        patrol.takedowns.holds(a)
      )
        d = 0;
      // Bodies come ahead of passers-by but behind the living in a fight,
      // and have no stand-ins.
      else if (lying(a)) d = d < figureTiers.mid ? d * 0.5 : Infinity;
      // Those already in full keep it a little longer, so nobody flickers
      // between the two at the edge.
      else if (bound.has(a)) d -= 5;
      ranked.push({ a, d });
    }
    ranked.sort((x, y) => x.d - y.d);
    for (const { a, d } of ranked)
      if (nearSet.size < figureTiers.near && d < figureTiers.close) {
        nearSet.add(a);
        wanted.add(a);
      } else if (wanted.size < figureTiers.skinned && d < figureTiers.mid)
        wanted.add(a);
      else if (a.target.hp) distant.push(a);
  }
  return (patrol: Patrol | undefined, seconds: number) => {
    if (patrol !== current) reset(patrol);
    if (!patrol) return;
    frame++;
    // Agents recruited later (a challenge's actors, src/challengeWorld.ts)
    // are taken in as they join.
    for (const [n, a] of patrol.agents.entries()) {
      if (!variants.has(a)) variants.set(a, variantOf(a, n));
      fallen.set(a, a.target.hp > 0 ? 0 : (fallen.get(a) ?? 0) + seconds);
    }
    // At once when a guard drawn as a stand-in joins a fight near by.
    const eye = scene.activeCamera?.globalPosition;
    if (
      !patrol.crowd ||
      frame % figureTiers.sort === 1 ||
      patrol.agents.some(
        (a) =>
          fighting(a) &&
          !wanted.has(a) &&
          !!eye &&
          Math.hypot(a.pos.x - eye.x, a.pos.z - eye.z) < figureTiers.mid,
      )
    )
      sortOut(patrol);
    // Figures of those no longer drawn in full go back to the pool; the
    // newly near take theirs, with a few new ones made a frame. Whoever
    // is still waiting is drawn as a stand-in meanwhile.
    for (const a of bound.keys()) if (!wanted.has(a)) release(a);
    budget = made + (patrol.crowd ? figureTiers.build : Infinity);
    const waiting: Agent[] = [];
    for (const a of wanted) if (!bound.has(a) && !acquire(a)) waiting.push(a);
    for (const [a, s] of bound) {
      // A body lies outside its standing bounds, so never cull it by them.
      const near = nearSet.has(a) || !a.target.hp,
        // Out of view nobody sees them move: they are kept roughly in step,
        // and posed afresh in the frame that they come into view.
        seen =
          !patrol.crowd ||
          !a.target.hp ||
          patrol.takedowns.holds(a) ||
          sight.shows(a.pos, 2, figureTiers.girth);
      s.update(
        seconds,
        fallen.get(a) ?? 0,
        near,
        seen
          ? near || !s.seen || (frame + s.id) % 2 === 0
          : (frame + s.id) % figureTiers.unseen === 0,
        seen,
      );
      s.seen = seen;
    }
    const stood = waiting.length ? [...distant, ...waiting] : distant;
    standIn?.draw(stood, variants);
    figureStats.made = made;
    figureStats.full = bound.size;
    figureStats.standIns = stood.length;
  };
}

// Stand-ins for people far off. Each look is baked standing and at both
// extremes of the walk's stride from the full figure, its skin applied once
// on the CPU, and drawn as thin instances: walkers swap stride every step.
// Helmets, weapons and loads are left off; at that distance they are dots.
type StandInLook = { model: keyof FigureModels; look: Look; height: number };
const standInOf = (v: Variant) =>
  v.dress.model +
  (v.role === "Civilian" ? "" : "." + (v.dress.look.dye?.hue ?? "plain"));
function standIns(
  scene: Scene,
  models: FigureModels,
  cast: (m: AbstractMesh) => void,
) {
  const looks = new Map<string, StandInLook>();
  for (const name of Object.keys(models) as (keyof FigureModels)[]) {
    const model = models[name];
    if (!model) continue;
    const look = { wear: [name === "rangerf" ? "hood" : "hair"] };
    looks.set(name, { model: name, look, height: model.model.height });
    looks.set(name + ".plain", {
      model: name,
      look,
      height: model.model.height,
    });
  }
  for (const d of Object.values(dress)) {
    const model = models[d.model];
    if (d.look.dye && model)
      looks.set(d.model + "." + d.look.dye.hue, {
        model: d.model,
        look: d.look,
        height: model.model.height,
      });
  }
  type Baked = {
    poses: Mesh[];
    height: number;
    buffers: Float32Array[];
    counts: number[];
  };
  const baked = new Map<string, Baked | null>();
  const capacity = 256;
  function bakeLook(id: string): Baked | null {
    const spec = looks.get(id),
      loaded = spec && models[spec.model];
    if (!spec || !loaded) {
      baked.set(id, null);
      return null;
    }
    const rig = modelRig(loaded.model, spec.height),
      animator = new Animator(rig);
    const stand = clonePose(animator.update(1, { state: "Idle", speed: 0 }));
    // The two steps: the feet furthest apart one way and then the other,
    // over a couple of seconds of walking.
    let ahead = stand,
      behind = stand,
      most = -Infinity,
      least = Infinity;
    for (let i = 0; i < 150; i++) {
      const pose = animator.update(1 / 60, {
        state: "Walk",
        speed: 1.35,
        manner: usual,
      });
      if (i < 30) continue;
      const at = solve(rig, pose).at,
        stride = at[boneIndex.LeftFoot][2] - at[boneIndex.RightFoot][2];
      if (stride > most) {
        most = stride;
        ahead = clonePose(pose);
      }
      if (stride < least) {
        least = stride;
        behind = clonePose(pose);
      }
    }
    const poses = [stand, ahead, behind].map((pose, i) =>
      bake(scene, loaded, rig, spec.look, pose, "stand-in " + id + " " + i),
    );
    const out: Baked = {
      poses,
      height: spec.height,
      buffers: poses.map((m) => {
        const buffer = new Float32Array(16 * capacity);
        m.thinInstanceSetBuffer("matrix", buffer, 16, false);
        m.thinInstanceCount = 0;
        m.isVisible = false;
        // Stand-ins still throw a shadow within the cascades' reach.
        cast(m);
        return buffer;
      }),
      counts: poses.map(() => 0),
    };
    baked.set(id, out);
    return out;
  }
  // How far each was last seen to have walked, to tell walkers from those
  // standing.
  const walked = new WeakMap<Agent, number>();
  // Baked while the menu is up, not as each first comes in sight.
  function* bakeAll() {
    for (const id of looks.keys()) {
      if (!baked.has(id)) bakeLook(id);
      yield;
    }
  }
  chores.add("stand-ins", bakeAll());
  return {
    clear() {
      for (const b of baked.values())
        for (const m of b?.poses ?? []) {
          m.thinInstanceCount = 0;
          m.isVisible = false;
        }
    },
    draw(agents: Agent[], variants: Map<Agent, Variant>) {
      for (const b of baked.values()) b?.counts.fill(0);
      for (const a of agents) {
        const v = variants.get(a);
        if (!v || !a.target.hp) continue;
        // Only those in view are set out; where they had walked to is kept up
        // so that nobody seems to have just stopped.
        if (!sight.shows(a.pos, 2, figureTiers.girth + 1)) {
          walked.set(a, a.travelled);
          continue;
        }
        const id = standInOf(v),
          b = baked.has(id) ? baked.get(id) : bakeLook(id);
        if (!b) continue;
        const moving = a.travelled !== (walked.get(a) ?? a.travelled);
        walked.set(a, a.travelled);
        const pose = moving ? 1 + (Math.floor(a.travelled / 0.7) % 2) : 0,
          n = b.counts[pose];
        if (n >= capacity) continue;
        b.counts[pose]++;
        // Turned about the vertical as a node's rotation.y turns it, scaled
        // to the agent's height and put where it stands.
        const k = v.height / b.height,
          c = Math.cos(a.yaw) * k,
          s = Math.sin(a.yaw) * k,
          m = b.buffers[pose],
          o = n * 16;
        m[o] = c;
        m[o + 1] = 0;
        m[o + 2] = -s;
        m[o + 3] = 0;
        m[o + 4] = 0;
        m[o + 5] = k;
        m[o + 6] = 0;
        m[o + 7] = 0;
        m[o + 8] = s;
        m[o + 9] = 0;
        m[o + 10] = c;
        m[o + 11] = 0;
        m[o + 12] = a.pos.x;
        m[o + 13] =
          a.pos.y +
          (!a.mount ? 0 : a.mount.cart ? cartShape.bench - 0.47 : seat);
        m[o + 14] = a.pos.z;
        m[o + 15] = 1;
      }
      for (const b of baked.values())
        b?.poses.forEach((m, i) => {
          const n = b.counts[i];
          m.isVisible = n > 0;
          if (!n && !m.thinInstanceCount) return;
          m.thinInstanceCount = n;
          m.thinInstanceBufferUpdated("matrix");
          // Round all the instances, so the shadow pass does not cull them
          // as if they stood at the origin.
          if (n) m.thinInstanceRefreshBoundingInfo(false);
        });
    },
  };
}
const clonePose = (p: Pose): Pose => ({
  ...p,
  q: p.q.map((q) => [...q] as typeof q),
  root: [...p.root] as typeof p.root,
});
// A posed figure with its skin applied once: a plain mesh in that pose.
function bake(
  scene: Scene,
  loaded: LoadedModel,
  rig: Rig,
  look: Look,
  pose: Pose,
  name: string,
) {
  const figure = createModelCharacter(scene, rig, loaded, look);
  figure.apply(pose);
  figure.grip(0.2, 0.2);
  figure.root.computeWorldMatrix(true);
  for (const n of figure.root.getChildTransformNodes(false))
    n.computeWorldMatrix(true);
  const skeleton = figure.mesh.skeleton!;
  skeleton.prepare(true);
  const bones = skeleton.getTransformMatrices(figure.mesh);
  // The model's own arrays, laid end to end as its geometry is
  // (src/characterModel.ts), so the figure's submeshes fit them.
  const position: number[] = [],
    normal: number[] = [],
    uvs: number[] = [],
    joints: number[] = [],
    weights: number[] = [],
    indices: number[] = [];
  for (const p of loaded.model.primitives) {
    const base = position.length / 3;
    position.push(...p.positions);
    normal.push(...p.normals);
    uvs.push(...p.uvs);
    joints.push(...p.joints);
    weights.push(...p.weights);
    for (const i of p.indices) indices.push(i + base);
  }
  const positions = new Float32Array(position.length),
    normals = new Float32Array(normal.length);
  for (let v = 0; v < position.length / 3; v++) {
    const x = position[v * 3],
      y = position[v * 3 + 1],
      z = position[v * 3 + 2],
      nx = normal[v * 3],
      ny = normal[v * 3 + 1],
      nz = normal[v * 3 + 2];
    let px = 0,
      py = 0,
      pz = 0,
      qx = 0,
      qy = 0,
      qz = 0;
    for (let k = 0; k < 4; k++) {
      const w = weights[v * 4 + k];
      if (!w) continue;
      // Row vectors, as Babylon's matrices are laid out.
      const m = joints[v * 4 + k] * 16;
      px +=
        w *
        (x * bones[m] + y * bones[m + 4] + z * bones[m + 8] + bones[m + 12]);
      py +=
        w *
        (x * bones[m + 1] +
          y * bones[m + 5] +
          z * bones[m + 9] +
          bones[m + 13]);
      pz +=
        w *
        (x * bones[m + 2] +
          y * bones[m + 6] +
          z * bones[m + 10] +
          bones[m + 14]);
      qx += w * (nx * bones[m] + ny * bones[m + 4] + nz * bones[m + 8]);
      qy += w * (nx * bones[m + 1] + ny * bones[m + 5] + nz * bones[m + 9]);
      qz += w * (nx * bones[m + 2] + ny * bones[m + 6] + nz * bones[m + 10]);
    }
    const l = Math.hypot(qx, qy, qz) || 1;
    positions[v * 3] = px;
    positions[v * 3 + 1] = py;
    positions[v * 3 + 2] = pz;
    normals[v * 3] = qx / l;
    normals[v * 3 + 1] = qy / l;
    normals[v * 3 + 2] = qz / l;
  }
  // A figure has some thirty thousand triangles, for the face and hands of
  // someone close by. A crowd of them far off is most of what there is to
  // draw, for a few pixels each: a tenth of that looks the same there.
  const subs = figure.mesh.subMeshes,
    plain = simplify(
      {
        positions,
        normals,
        uvs,
        indices,
        parts: subs.map((s) => ({ first: s.indexStart, count: s.indexCount })),
      },
      figureTiers.grain,
    );
  const data = new VertexData();
  data.positions = plain.positions;
  data.normals = plain.normals;
  data.uvs = plain.uvs;
  data.indices = plain.indices;
  const out = new Mesh(name, scene);
  data.applyToMesh(out);
  out.subMeshes = [];
  for (const [i, part] of plain.parts.entries())
    if (part.count)
      new SubMesh(
        subs[i].materialIndex,
        part.start,
        part.corners,
        part.first,
        part.count,
        out,
      );
  out.material = (figure.mesh.material as MultiMaterial).clone(name);
  out.isPickable = false;
  out.alwaysSelectAsActiveMesh = true;
  out.receiveShadows = true;
  figure.dispose();
  return out;
}
