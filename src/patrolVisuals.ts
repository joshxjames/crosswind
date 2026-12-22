import {
  type AbstractMesh,
  type Mesh,
  type Scene,
  type TransformNode,
} from "@babylonjs/core";
import type { Agent, Patrol } from "./patrol";
import { box, type Box } from "./world";
import { createCharacter } from "./character";
import { outfits, townsfolk } from "./figure";
import { Animator } from "./animator";
import { AgentDriver } from "./characterMotion";
import { makeRig, type BoneName } from "./skeleton";
import type { Library } from "./assets";
import {
  createModelCharacter,
  type LoadedModel,
  type Look,
} from "./characterModel";
import { modelRig } from "./characterRig";
import { dyes } from "./clothTint";
import { wearHelm, type Helm } from "./armour";
import { lying } from "./takedown";
import { rigs, victimHands } from "./takedownPose";
import { figureJoints } from "./figureJoints";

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
// a murrey tabard, the city's livery, so they read apart from the patrol.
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
// Seconds a defeated figure stays on the ground before it is removed.
const linger = 2.6;
export function patrolVisuals(
  mesh: (b: Box) => Mesh,
  scene: Scene,
  flare: (b: Box) => Mesh,
  cast: (m: AbstractMesh) => void,
  library: Library,
  models: FigureModels = {},
) {
  function figureFor(a: Agent, n: number) {
    const { height, shoulders } = builds[a.role];
    const d =
      a.role === "Civilian"
        ? townsfolkDress[n % townsfolkDress.length]
        : dress[a.role];
    const model = models[d.model];
    if (model) {
      const rig = modelRig(model.model, height);
      const figure = createModelCharacter(scene, rig, model, d.look);
      const helm = d.helm
        ? wearHelm(
            scene,
            d.helm,
            figure.socket("Head"),
            rig.height / model.model.height,
          )
        : undefined;
      return { rig, figure, helm };
    }
    const rig = makeRig(height, shoulders);
    const figure = createCharacter(
      scene,
      rig,
      a.role === "Civilian"
        ? // The first townsperson wears the straw hat.
          townsfolk[(n + townsfolk.length - 1) % townsfolk.length]
        : a.role === "Watchman"
          ? watchOutfit
          : outfits[a.role],
    );
    return { rig, figure, helm: undefined };
  }
  function create(a: Agent, n: number) {
    const { height } = builds[a.role];
    const { rig, figure, helm } = figureFor(a, n);
    rigs.set(a, rig);
    const colour = a.profile.colour,
      gold = "#ffbc38";
    const animator = new Animator(rig),
      driver = new AgentDriver();
    const root = figure.root;
    // For arrows that strike the body to stay in it.
    const joints = { root, socket: (b: BoneName) => figure.socket(b) };
    figureJoints.set(a, joints);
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
    // A yew longbow held upright across the forearm, its string behind.
    if (a.role === "Archer") gear("weapon.bow", hand, 0.85, 0.06);
    // The watch carry arming swords; the melee fighter a round shield too.
    const blade = {
      Guard: 0.78,
      Melee: 0.81,
      Elite: 0.86,
      Watchman: 0.78,
    } as const;
    if (
      a.role === "Guard" ||
      a.role === "Melee" ||
      a.role === "Elite" ||
      a.role === "Watchman"
    ) {
      hand.rotation.x = 0.7;
      gear("weapon.sword", hand, blade[a.role]);
    }
    if (a.role === "Melee")
      gear("prop.shield", figure.socket("LeftLowerArm", -0.08, -0.12, 0), 1);
    const top = height + 0.18;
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
    let fallen = 0;
    return {
      update(seconds: number) {
        const t = a.target,
          alive = t.hp > 0;
        fallen = alive ? 0 : fallen + seconds;
        // A takedown leaves its body lying where it fell.
        root.setEnabled(alive || fallen < linger || lying(a));
        root.position.set(a.pos.x, a.pos.y, a.pos.z);
        root.rotation.y = a.yaw;
        const pose = animator.update(seconds, driver.motion(seconds, a));
        // Held in a takedown, the hands go to the player's arm.
        victimHands(rig, pose, a, current);
        figure.apply(pose);
        // Weapon hands close round their grips; the others hang loose.
        if ("grip" in figure) figure.grip(0.2, a.role === "Civilian" ? 0.2 : 1);
        marker.setEnabled(alive && a.group !== "Routine");
        marker.rotation.z = Math.PI / 4;
        marker.scaling.y = t.windup ? 2.8 : 1;
        health.setEnabled(alive);
        health.scaling.x = t.hp / a.profile.hp;
        warning.setEnabled(alive && !!t.windup);
      },
      dispose() {
        if (figureJoints.get(a) === joints) figureJoints.delete(a);
        for (const m of extras) m.dispose();
        figure.dispose();
      },
    };
  }
  let current: Patrol | undefined,
    figures: ReturnType<typeof create>[] = [];
  return (patrol: Patrol | undefined, seconds: number) => {
    if (patrol !== current) {
      for (const f of figures) f.dispose();
      current = patrol;
      figures = patrol?.agents.map(create) ?? [];
    }
    for (const f of figures) f.update(seconds);
  };
}
