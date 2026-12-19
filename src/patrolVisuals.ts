import { type AbstractMesh, type Mesh, type Scene } from "@babylonjs/core";
import type { Agent, Patrol } from "./patrol";
import { box, type Box } from "./world";
import { createCharacter } from "./character";
import { Animator } from "./animator";
import { AgentDriver } from "./characterMotion";
import { makeRig } from "./skeleton";

// Every role shares the player's clips. Only the proportions differ.
const builds = {
  Civilian: { height: 1.68, shoulders: 0.92 },
  Guard: { height: 1.81, shoulders: 1 },
  Melee: { height: 1.86, shoulders: 1.08 },
  Archer: { height: 1.76, shoulders: 0.96 },
  Elite: { height: 1.96, shoulders: 1.16 },
};
// Medieval kit by role: kettle helms and tabards for the watch, a hood for
// the archer, a straw hat for townsfolk, and a crested helm for the elite.
const iron = "#3d3b38",
  ironWorn = "#5a5752",
  tabards: { [role: string]: string } = {
    Guard: "#2c4a73",
    Melee: "#8e2a22",
    Elite: "#b8862b",
  };
// Seconds a defeated figure stays on the ground before it is removed.
const linger = 2.6;
export function patrolVisuals(
  mesh: (b: Box) => Mesh,
  scene: Scene,
  flare: (b: Box) => Mesh,
  cast: (m: AbstractMesh) => void,
) {
  function create(a: Agent) {
    const { height, shoulders } = builds[a.role];
    const rig = makeRig(height, shoulders);
    const colour = a.profile.colour,
      ink = "#1b3445",
      gold = "#ffbc38";
    const figure = createCharacter(scene, rig, {
      body: colour,
      limbs: ink,
      head: ink,
      trim: colour,
    });
    const animator = new Animator(rig),
      driver = new AgentDriver();
    const root = figure.root;
    const extras: Mesh[] = [];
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
    if (a.role === "Archer") {
      // A bow held upright across the forearm: the stave with its curved
      // limbs, and the string a hand's width behind it.
      const bow = "#b9834d";
      part(box(0, 0, 0.06, 0.05, 0.62, 0.06, bow), hand);
      for (const s of [-1, 1])
        part(box(0, s * 0.44, -0.01, 0.045, 0.3, 0.045, bow), hand).rotation.x =
          -s * 0.5;
      part(box(0, 0, -0.1, 0.012, 1.08, 0.012, "#e8e4d8"), hand);
    }
    if (a.role === "Melee") {
      hand.rotation.x = 0.7;
      part(box(0, 0, 0.5, 0.06, 0.07, 0.86, "#c6d9de"), hand);
      part(box(0, 0, 0.05, 0.26, 0.05, 0.05, "#b08d3c"), hand);
      // A round-topped shield on the off arm.
      const arm = figure.socket("LeftLowerArm", -0.08, -0.12, 0);
      part(box(0, 0, 0, 0.04, 0.5, 0.4, tabards.Melee), arm);
      part(box(-0.025, 0, 0, 0.02, 0.1, 0.1, ironWorn), arm);
    }
    const head = figure.socket("Head");
    if (a.role === "Archer")
      part(box(0, 0.15, -0.02, 0.29, 0.27, 0.27, "#3f4f2c"), head);
    else if (a.role === "Civilian") {
      part(box(0, 0.255, 0, 0.42, 0.025, 0.42, "#b99d5c"), head);
      part(box(0, 0.29, 0, 0.24, 0.06, 0.24, "#b99d5c"), head);
    } else {
      // A kettle helm: a brim and a crown, crested for the elite.
      part(box(0, 0.255, 0, 0.37, 0.025, 0.37, iron), head);
      part(box(0, 0.3, 0, 0.27, 0.08, 0.28, ironWorn), head);
      if (a.role === "Elite")
        part(box(0, 0.37, 0, 0.05, 0.07, 0.24, gold), head);
    }
    const tabard = tabards[a.role];
    if (tabard) {
      // Hung in front: the pack is on the back.
      part(
        box(0, -0.02, 0.145, 0.32, 0.56, 0.02, tabard),
        figure.socket("Chest"),
      );
    }
    if (a.role === "Elite")
      part(box(0, 0.2, 0, 0.6, 0.12, 0.34, gold), figure.socket("Chest"));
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
