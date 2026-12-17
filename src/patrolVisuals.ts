import { TransformNode, type Mesh, type Scene } from "@babylonjs/core";
import type { Agent, Patrol } from "./patrol";
import { box, type Box } from "./world";
export function patrolVisuals(mesh: (b: Box) => Mesh, scene: Scene) {
  function create(a: Agent) {
    const root = new TransformNode(a.role, scene);
    root.metadata = { patrol: true };
    const colour = a.profile.colour,
      ink = "#1b3445",
      gold = "#ffbc38";
    function part(b: Box) {
      const m = mesh(b);
      m.parent = root;
      return m;
    }
    const torso = part(box(0, 0.98, 0, 0.6, 0.8, 0.43, colour));
    part(box(0, 1.59, 0, 0.42, 0.43, 0.42, ink));
    part(box(0, 1.6, 0.215, 0.37, 0.12, 0.04, colour));
    const limbs = [-1, 1].map((side) => ({
      side,
      arm: part(box(side * 0.38, 1, 0, 0.16, 0.62, 0.28, ink)),
      leg: part(box(side * 0.16, 0.32, 0, 0.24, 0.64, 0.29, ink)),
    }));
    if (a.role === "Ranged") part(box(0.3, 1.15, 0.46, 0.18, 0.18, 0.92, ink));
    if (a.role === "Elite") part(box(0, 1.25, 0, 0.91, 0.19, 0.48, colour));
    if (a.role === "Melee")
      part(box(0.4, 0.87, 0.43, 0.075, 0.08, 0.9, "#c6d9de"));
    const marker = part(box(0, 2.22, 0, 0.16, 0.16, 0.16, gold));
    const health = part(box(0, 1.98, 0, 0.88, 0.06, 0.05, colour));
    const warning = part(box(0, 1.17, 0.24, 0.58, 0.18, 0.04, gold));
    return () => {
      const t = a.target;
      root.setEnabled(t.hp > 0);
      root.position.set(a.pos.x, a.pos.y, a.pos.z);
      root.rotation.y = a.yaw;
      marker.setEnabled(a.group !== "Routine");
      marker.rotation.z = Math.PI / 4;
      marker.scaling.y = t.windup ? 2.8 : 1;
      health.scaling.x = t.hp / a.profile.hp;
      warning.setEnabled(!!t.windup);
      torso.rotation.x = t.flash ? -0.37 : a.traversing === "Vault" ? 0.6 : 0;
      for (const { arm, leg, side } of limbs) {
        const phase = a.path.length ? Math.sin(a.travelled * 4) * side : 0;
        arm.rotation.x = t.windup ? -1.5 : phase * 0.59;
        leg.rotation.x = -phase * 0.55;
        leg.position.z = phase * 0.12;
      }
    };
  }
  let current: Patrol | undefined,
    updates: ReturnType<typeof create>[] = [];
  return (patrol?: Patrol) => {
    if (patrol !== current) {
      for (const node of scene.transformNodes.slice())
        if (node.metadata?.patrol) node.dispose();
      current = patrol;
      updates = patrol?.agents.map(create) ?? [];
    }
    for (const update of updates) update();
  };
}
