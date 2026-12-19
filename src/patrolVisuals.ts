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
import { makeRig } from "./skeleton";
import type { Library } from "./assets";

// Every role shares the player's clips. Only the proportions differ.
const builds = {
  Civilian: { height: 1.68, shoulders: 0.92 },
  Guard: { height: 1.81, shoulders: 1 },
  Melee: { height: 1.86, shoulders: 1.08 },
  Archer: { height: 1.76, shoulders: 0.96 },
  Elite: { height: 1.96, shoulders: 1.16 },
};
// Clothing and armour by role come from the figure (src/figure.ts). Only
// the weapons and the shield are separate parts: the pipeline's models,
// the hero's own arms scaled to each role's hand.
// Seconds a defeated figure stays on the ground before it is removed.
const linger = 2.6;
export function patrolVisuals(
  mesh: (b: Box) => Mesh,
  scene: Scene,
  flare: (b: Box) => Mesh,
  cast: (m: AbstractMesh) => void,
  library: Library,
) {
  function create(a: Agent, n: number) {
    const { height, shoulders } = builds[a.role];
    const rig = makeRig(height, shoulders);
    const colour = a.profile.colour,
      gold = "#ffbc38";
    const figure = createCharacter(
      scene,
      rig,
      a.role === "Civilian"
        ? // The first townsperson wears the straw hat.
          townsfolk[(n + townsfolk.length - 1) % townsfolk.length]
        : outfits[a.role],
    );
    const animator = new Animator(rig),
      driver = new AgentDriver();
    const root = figure.root;
    const extras: (Mesh | TransformNode)[] = [];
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
    const blade = { Guard: 0.78, Melee: 0.81, Elite: 0.86 } as const;
    if (a.role === "Guard" || a.role === "Melee" || a.role === "Elite") {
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
        root.setEnabled(alive || fallen < linger);
        root.position.set(a.pos.x, a.pos.y, a.pos.z);
        root.rotation.y = a.yaw;
        figure.apply(animator.update(seconds, driver.motion(seconds, a)));
        marker.setEnabled(alive && a.group !== "Routine");
        marker.rotation.z = Math.PI / 4;
        marker.scaling.y = t.windup ? 2.8 : 1;
        health.setEnabled(alive);
        health.scaling.x = t.hp / a.profile.hp;
        warning.setEnabled(alive && !!t.windup);
      },
      dispose() {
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
