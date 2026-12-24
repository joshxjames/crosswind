// Markers for the city's challenges, drawn over the scene the renderer made:
// a post with a turning lantern-gem for each giver, coloured by the deed's
// kind, a pulsing ring with a column of light at a live objective, a gem
// over an actor the objective is about, flames where a fire is to be put
// out, and a pillar of light at the North Gate once it is open. Purely
// visual: nothing here is solid.
import {
  Color3,
  EngineStore,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  type Scene,
} from "@babylonjs/core";
import type { Point } from "./controller";
import type { Challenge } from "./challenges";
import { moralColour } from "./challengeWorld";

type Mark = { x: number; y: number; z: number; fire: boolean; actor: boolean };
const glow = (scene: Scene, hex: string, alpha = 1) => {
  const m = new StandardMaterial("challenge " + hex + alpha, scene);
  const c = Color3.FromHexString(hex);
  m.emissiveColor = c;
  m.diffuseColor = Color3.Black();
  m.specularColor = Color3.Black();
  m.disableLighting = true;
  m.alpha = alpha;
  if (alpha < 1) m.backFaceCulling = false;
  m.freeze();
  return m;
};
const still = (m: Mesh) => {
  m.isPickable = false;
  m.doNotSyncBoundingInfo = true;
  return m;
};
export function challengeVisuals() {
  let scene: Scene | undefined;
  const givers = new Map<string, { post: Mesh; gem: Mesh; plate: Mesh }>();
  const pool: { ring: Mesh; beam: Mesh; gem: Mesh; flames: Mesh[] }[] = [];
  let pillar: Mesh | undefined;
  const materials = new Map<string, StandardMaterial>();
  const paint = (hex: string, alpha = 1) => {
    const k = hex + alpha;
    if (!materials.has(k)) materials.set(k, glow(scene!, hex, alpha));
    return materials.get(k)!;
  };
  function giver(c: Challenge) {
    let g = givers.get(c.id);
    if (g) return g;
    const s = scene!,
      colour = moralColour[c.moral];
    const post = still(
      MeshBuilder.CreateCylinder(
        "giver post",
        { height: 2.4, diameter: 0.12, tessellation: 6 },
        s,
      ),
    );
    post.material = paint("#5a4029");
    const plate = still(
      MeshBuilder.CreateBox(
        "giver plate",
        { width: 0.62, height: 0.42, depth: 0.05 },
        s,
      ),
    );
    plate.material = paint(colour, 0.9);
    const gem = still(
      MeshBuilder.CreatePolyhedron(
        "giver gem",
        { type: 1, size: c.story ? 0.3 : 0.22 },
        s,
      ),
    );
    gem.material = paint(colour);
    g = { post, gem, plate };
    givers.set(c.id, g);
    return g;
  }
  function spot(i: number) {
    while (pool.length <= i) {
      const s = scene!;
      const ring = still(
        MeshBuilder.CreateTorus(
          "objective ring",
          { diameter: 1.7, thickness: 0.07, tessellation: 28 },
          s,
        ),
      );
      ring.material = paint("#ffcf70", 0.85);
      const beam = still(
        MeshBuilder.CreateCylinder(
          "objective beam",
          { height: 9, diameter: 0.7, tessellation: 12 },
          s,
        ),
      );
      beam.material = paint("#ffcf70", 0.32);
      const gem = still(
        MeshBuilder.CreatePolyhedron(
          "objective gem",
          { type: 1, size: 0.18 },
          s,
        ),
      );
      gem.material = paint("#ffcf70");
      const flames = [0, 1, 2].map((k) => {
        const f = still(
          MeshBuilder.CreateCylinder(
            "fire",
            { height: 1, diameterTop: 0, diameterBottom: 0.7, tessellation: 7 },
            s,
          ),
        );
        f.material = paint(k ? "#ff8a2a" : "#ffd34a", 0.85);
        return f;
      });
      pool.push({ ring, beam, gem, flames });
    }
    return pool[i];
  }
  return (
    show: boolean,
    eye: Point,
    offered: Challenge[],
    marks: Mark[],
    gate: { x: number; z: number } | undefined,
    seconds: number,
  ) => {
    scene ??= EngineStore.LastCreatedScene ?? undefined;
    if (!scene) return;
    const t = performance.now() / 1000;
    const shown = new Set<string>();
    if (show)
      for (const c of offered) {
        const far = Math.hypot(c.giver.x - eye.x, c.giver.z - eye.z);
        if (far > 90) continue;
        const g = giver(c),
          y = c.giver.y ?? 0;
        shown.add(c.id);
        g.post.position.set(c.giver.x, y + 1.2, c.giver.z);
        g.plate.position.set(c.giver.x, y + 1.95, c.giver.z + 0.08);
        g.gem.position.set(
          c.giver.x,
          y + 2.85 + Math.sin(t * 2) * 0.08,
          c.giver.z,
        );
        g.gem.rotation.y = t * 1.3;
      }
    for (const [id, g] of givers) {
      const on = shown.has(id);
      g.post.setEnabled(on);
      g.plate.setEnabled(on);
      g.gem.setEnabled(on);
    }
    const live = show ? marks : [];
    live.forEach((m, i) => {
      const s = spot(i),
        pulse = 1 + Math.sin(t * 4) * 0.08;
      s.ring.setEnabled(!m.actor && !m.fire);
      s.beam.setEnabled(!m.actor && !m.fire);
      s.gem.setEnabled(m.actor);
      s.ring.position.set(m.x, m.y + 0.05, m.z);
      s.ring.scaling.set(pulse, 1, pulse);
      s.beam.position.set(m.x, m.y + 4.5, m.z);
      s.gem.position.set(m.x, m.y + 2.35 + Math.sin(t * 3) * 0.06, m.z);
      s.gem.rotation.y = t * 2;
      s.flames.forEach((f, k) => {
        f.setEnabled(m.fire);
        if (!m.fire) return;
        const h = 0.9 + 0.35 * Math.sin(t * (9 + k * 3) + k) + (k ? 0 : 0.4);
        f.scaling.set(k ? 0.8 : 1, h, k ? 0.8 : 1);
        f.position.set(
          m.x + (k - 1) * 0.35,
          m.y + h / 2,
          m.z + (k === 1 ? 0.25 : -0.1),
        );
      });
    });
    for (let i = live.length; i < pool.length; i++) {
      const s = pool[i];
      s.ring.setEnabled(false);
      s.beam.setEnabled(false);
      s.gem.setEnabled(false);
      for (const f of s.flames) f.setEnabled(false);
    }
    if (show && gate) {
      if (!pillar) {
        pillar = still(
          MeshBuilder.CreateCylinder(
            "gate pillar",
            { height: 30, diameter: 2.4, tessellation: 16 },
            scene,
          ),
        );
        pillar.material = paint("#64ffe1", 0.14);
      }
      pillar.position.set(gate.x, 15, gate.z);
      pillar.rotation.y = seconds;
      pillar.setEnabled(true);
    } else pillar?.setEnabled(false);
  };
}
