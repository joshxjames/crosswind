import {
  Color3,
  Color4,
  MeshBuilder,
  ParticleSystem,
  RawTexture,
  StandardMaterial,
  Texture,
  Vector3,
  type Mesh,
  type Scene,
} from "@babylonjs/core";
import { dot, puff } from "./textures";
import { lightSource } from "./glow";
import { Grimoire, veilRadius, type Fx } from "./spells";
import type { Combat } from "./combat";
import type { Player } from "./controller";

// What black magic looks like (src/spells.ts): the veil's black smoke
// rolling where it stands, purple and green motes off the casting hand,
// Dread's ring of black mist rushing out, wisps trailing the cloaked
// player, motes round a hexed hand and a sour flash where the hex lands,
// and Raven's Eye's marks over the marked, drawn through walls. Everything
// is pooled and made once.
type Point = { x: number; y: number; z: number };
type Spec = {
  capacity: number;
  texture: "soft" | "round";
  add?: boolean;
  size: [number, number];
  life: [number, number];
  power: [number, number];
  gravity: number;
  // Half the width of the box particles start in, and how they spread.
  box: number;
  spread: number;
  lift: number;
  tint: [number, [number, number, number, number]][];
  grow?: [number, number][];
  spin?: number;
  // Brightness over the tint, for glowing motes: over 1 in linear light
  // they bloom (src/glow.ts).
  hdr?: number;
};
const specs = {
  // The veil's cloud: big slow black puffs, a little violet at heart.
  smoke: {
    capacity: 900,
    texture: "soft",
    size: [1.1, 2.1],
    life: [1.6, 2.6],
    power: [0.15, 0.55],
    gravity: 0.08,
    box: 1.6,
    spread: 1,
    lift: 0.3,
    spin: 0.4,
    grow: [
      [0, 0.45],
      [0.3, 1],
      [1, 1.35],
    ],
    tint: [
      [0, [0.07, 0.05, 0.09, 0]],
      [0.07, [0.1, 0.08, 0.12, 0.8]],
      [0.75, [0.08, 0.08, 0.09, 0.62]],
      [1, [0.03, 0.03, 0.04, 0]],
    ],
  },
  // Motes off the hand: purple turning green as they rise and die.
  motes: {
    capacity: 400,
    texture: "round",
    add: true,
    hdr: 1.8,
    size: [0.04, 0.1],
    life: [0.5, 1.1],
    power: [0.4, 1.6],
    gravity: 0.6,
    box: 0.12,
    spread: 1,
    lift: 0.6,
    tint: [
      [0, [0.75, 0.35, 1, 1]],
      [0.5, [0.45, 0.25, 0.85, 0.8]],
      [1, [0.3, 0.95, 0.5, 0]],
    ],
  },
  // Black wisps: Dread's ring, the cloak's trail, Whisper's thread.
  wisps: {
    capacity: 600,
    texture: "soft",
    size: [0.35, 0.8],
    life: [0.6, 1.2],
    power: [0.3, 1.2],
    gravity: 0.3,
    box: 0.25,
    spread: 1,
    lift: 0.2,
    spin: 0.8,
    grow: [
      [0, 0.5],
      [1, 1.4],
    ],
    tint: [
      [0, [0.06, 0.04, 0.08, 0]],
      [0.2, [0.05, 0.03, 0.07, 0.75]],
      [1, [0.02, 0.02, 0.03, 0]],
    ],
  },
} satisfies { [name: string]: Spec };
type Kind = keyof typeof specs;
export function createSpellVisuals(scene: Scene) {
  const texture = (d: ReturnType<typeof dot>) =>
    RawTexture.CreateRGBATexture(
      d.data,
      d.size,
      d.size,
      scene,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
  const textures = { soft: texture(puff(64, 23)), round: texture(dot(32)) };
  const systems = {} as { [K in Kind]: ParticleSystem };
  for (const kind of Object.keys(specs) as Kind[]) {
    const spec: Spec = specs[kind];
    const s = new ParticleSystem("spell " + kind, spec.capacity, scene);
    s.particleTexture = textures[spec.texture];
    s.emitter = Vector3.Zero();
    s.minEmitBox = new Vector3(-spec.box, -spec.box * 0.5, -spec.box);
    s.maxEmitBox = new Vector3(spec.box, spec.box * 0.5, spec.box);
    [s.minSize, s.maxSize] = spec.size;
    [s.minLifeTime, s.maxLifeTime] = spec.life;
    [s.minEmitPower, s.maxEmitPower] = spec.power;
    s.direction1 = new Vector3(-spec.spread, spec.lift * 0.3, -spec.spread);
    s.direction2 = new Vector3(spec.spread, spec.lift + 0.6, spec.spread);
    s.gravity = new Vector3(0, spec.gravity, 0);
    s.blendMode = spec.add
      ? ParticleSystem.BLENDMODE_ADD
      : ParticleSystem.BLENDMODE_STANDARD;
    if (spec.spin) {
      s.minAngularSpeed = -spec.spin;
      s.maxAngularSpeed = spec.spin;
      s.minInitialRotation = 0;
      s.maxInitialRotation = Math.PI * 2;
    }
    for (const [at, k] of spec.grow ?? []) s.addSizeGradient(at, k);
    const hdr = spec.hdr ?? 1;
    for (const [at, c] of spec.tint)
      s.addColorGradient(
        at,
        new Color4(c[0] * hdr, c[1] * hdr, c[2] * hdr, c[3]),
      );
    s.emitRate = 0;
    s.updateSpeed = 1 / 60;
    s.start();
    systems[kind] = s;
  }
  // One emission per system per frame; the rest wait their turn.
  const queue: { kind: Kind; at: Point; count: number }[] = [];
  const emit = (kind: Kind, at: Point, count: number) =>
    queue.push({ kind, at: { ...at }, count });
  function flush() {
    const used = new Set<Kind>();
    for (let i = 0; i < queue.length;) {
      const q = queue[i];
      if (used.has(q.kind)) {
        i++;
        continue;
      }
      used.add(q.kind);
      const s = systems[q.kind];
      (s.emitter as Vector3).set(q.at.x, q.at.y, q.at.z);
      s.manualEmitCount = q.count;
      queue.splice(i, 1);
    }
  }
  // Raven's Eye: a violet eye-diamond over each marked head, drawn after
  // the world so walls do not hide it.
  const markMaterial = new StandardMaterial("ravenMark", scene);
  markMaterial.emissiveColor = new Color3(0.72, 0.42, 1);
  markMaterial.diffuseColor = Color3.Black();
  markMaterial.specularColor = Color3.Black();
  markMaterial.disableLighting = true;
  markMaterial.alpha = 0.85;
  const marks: Mesh[] = [];
  const mark = (i: number) => {
    while (marks.length <= i) {
      const m = MeshBuilder.CreatePolyhedron(
        "ravenMark" + marks.length,
        { type: 1, size: 0.22 },
        scene,
      );
      m.scaling.y = 1.7;
      m.material = markMaterial;
      m.isPickable = false;
      m.renderingGroupId = 1;
      m.applyFog = false;
      // A violet glow round it on Medium (src/glow.ts).
      lightSource(m);
      marks.push(m);
    }
    return marks[i];
  };
  let clock = 0;
  function burst(f: Fx) {
    const at = f.at;
    switch (f.kind) {
      case "veil":
        emit("smoke", at, 120);
        emit("motes", at, 40);
        break;
      case "whisper":
        emit("motes", f.from ?? at, 24);
        emit("motes", at, 60);
        emit("wisps", at, 18);
        break;
      case "dread":
        emit("wisps", at, 160);
        emit("motes", at, 50);
        break;
      case "hexed":
        emit("motes", at, 80);
        emit("wisps", at, 16);
        break;
      case "torn":
        emit("wisps", at, 30);
        break;
      case "fizzle":
        emit("motes", at, 6);
        break;
      default:
        emit("motes", at, 45);
    }
  }
  return {
    update(combat: Combat, p: Player, seconds: number) {
      const g = combat.magic;
      clock += seconds;
      if (g instanceof Grimoire) {
        for (const f of g.fx.splice(0)) burst(f);
        // Each veil keeps rolling over its whole size while it lasts.
        for (const v of g.veils) {
          const r = veilRadius(v);
          const n = Math.round(r * 1.4 * Math.min(1, seconds * 60));
          if (n > 0)
            emit(
              "smoke",
              {
                x: v.x + (Math.random() - 0.5) * r,
                y: v.y - 0.4 + Math.random() * r * 0.5,
                z: v.z + (Math.random() - 0.5) * r,
              },
              n,
            );
        }
        // The cloak trails dark wisps; a hex in hand smoulders.
        if (g.cloak && Math.random() < 0.5)
          emit("wisps", { x: p.x, y: p.y + 0.6 + Math.random(), z: p.z }, 1);
        if (g.hex && Math.random() < 0.6)
          emit("motes", { x: p.x, y: p.y + 1.15, z: p.z }, 1);
        g.marks.forEach((m, i) => {
          const mesh = mark(i),
            a = m.agent.pos;
          mesh.setEnabled(!m.agent.inside);
          mesh.position.set(
            a.x,
            a.y + 2.25 + 0.05 * Math.sin(clock * 3 + i),
            a.z,
          );
          mesh.rotation.y = clock * 1.5;
          mesh.visibility = Math.min(1, m.life / 45);
        });
        for (let i = g.marks.length; i < marks.length; i++)
          marks[i].setEnabled(false);
      } else for (const m of marks) m.setEnabled(false);
      if (queue.length > 120) queue.splice(0, queue.length - 120);
      flush();
    },
  };
}
export type SpellVisuals = ReturnType<typeof createSpellVisuals>;
