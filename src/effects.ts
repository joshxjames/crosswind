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
import { dot, scorch } from "./textures";

// Short-lived particle bursts and ground decals. Each kind of burst has one
// pooled particle system. Bursts queue so that several in one frame each get
// their own position.
type Point = { x: number; y: number; z: number };
export type Burst =
  "dust" | "smoke" | "sparks" | "fuse" | "splash" | "flash" | "mist";
const looks: {
  [K in Burst]: {
    capacity: number;
    colours: [number[], number[], number[]];
    size: [number, number];
    life: [number, number];
    power: [number, number];
    gravity: number;
    spread: number;
    lift: number;
    add?: boolean;
    // Half the width of the box particles start in. 0.12 m if not given.
    box?: number;
  };
} = {
  dust: {
    capacity: 120,
    colours: [
      [0.72, 0.66, 0.56, 0.5],
      [0.6, 0.56, 0.5, 0.35],
      [0.6, 0.56, 0.5, 0],
    ],
    size: [0.14, 0.42],
    life: [0.35, 0.8],
    power: [0.4, 1.4],
    gravity: 0.6,
    spread: 1,
    lift: 0.5,
  },
  // The blink: a pale, quick puff where the player vanishes and reappears.
  mist: {
    capacity: 160,
    colours: [
      [0.82, 0.9, 0.98, 0.5],
      [0.7, 0.8, 0.92, 0.3],
      [0.7, 0.8, 0.92, 0],
    ],
    size: [0.5, 1.4],
    life: [0.4, 0.9],
    power: [0.4, 1.6],
    gravity: 0.3,
    spread: 1,
    lift: 0.8,
  },
  smoke: {
    capacity: 160,
    colours: [
      [0.24, 0.23, 0.22, 0.7],
      [0.42, 0.41, 0.4, 0.5],
      [0.5, 0.5, 0.5, 0],
    ],
    size: [0.7, 1.9],
    life: [0.9, 2],
    power: [0.5, 2.2],
    gravity: 1.4,
    spread: 1,
    lift: 1.2,
  },
  sparks: {
    capacity: 120,
    colours: [
      [1, 0.9, 0.5, 1],
      [1, 0.6, 0.2, 1],
      [0.6, 0.1, 0, 0],
    ],
    size: [0.03, 0.08],
    life: [0.12, 0.32],
    power: [3, 8],
    gravity: -9,
    spread: 1,
    lift: 0.6,
    add: true,
  },
  // The lit fuse of a bomb: a few tiny, short-lived sparks.
  fuse: {
    capacity: 80,
    colours: [
      [1, 0.95, 0.6, 1],
      [1, 0.55, 0.15, 1],
      [0.5, 0.1, 0, 0],
    ],
    size: [0.04, 0.09],
    life: [0.1, 0.25],
    power: [0.6, 1.8],
    gravity: -6,
    spread: 0.8,
    lift: 0.8,
    add: true,
    box: 0.02,
  },
  splash: {
    capacity: 160,
    colours: [
      [0.85, 0.95, 1, 0.9],
      [0.6, 0.82, 0.92, 0.7],
      [0.6, 0.82, 0.92, 0],
    ],
    size: [0.06, 0.2],
    life: [0.35, 0.75],
    power: [1.5, 4.5],
    gravity: -9.8,
    spread: 0.6,
    lift: 2.2,
  },
  flash: {
    capacity: 60,
    colours: [
      [1, 0.85, 0.5, 1],
      [1, 0.45, 0.1, 0.9],
      [0.3, 0.05, 0, 0],
    ],
    size: [0.9, 2.6],
    life: [0.12, 0.3],
    power: [1, 5],
    gravity: 0,
    spread: 1,
    lift: 0.4,
    add: true,
  },
};
export function createEffects(scene: Scene) {
  const sprite = (data: ReturnType<typeof dot>) =>
    RawTexture.CreateRGBATexture(
      data.data,
      data.size,
      data.size,
      scene,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
  const round = sprite(dot(32));
  const systems = {} as { [K in Burst]: ParticleSystem };
  const queue: { kind: Burst; at: Point; count: number }[] = [];
  for (const kind of Object.keys(looks) as Burst[]) {
    const look = looks[kind];
    const s = new ParticleSystem(kind, look.capacity, scene);
    s.particleTexture = round;
    s.emitter = Vector3.Zero();
    const half = look.box ?? 0.12;
    s.minEmitBox = new Vector3(-half, 0, -half);
    s.maxEmitBox = new Vector3(half, half * 0.8, half);
    const [a, b, dead] = look.colours.map(
      (c) => new Color4(c[0], c[1], c[2], c[3]),
    );
    s.color1 = a;
    s.color2 = b;
    s.colorDead = dead;
    [s.minSize, s.maxSize] = look.size;
    [s.minLifeTime, s.maxLifeTime] = look.life;
    [s.minEmitPower, s.maxEmitPower] = look.power;
    s.direction1 = new Vector3(-look.spread, look.lift * 0.4, -look.spread);
    s.direction2 = new Vector3(look.spread, look.lift + 1, look.spread);
    s.gravity = new Vector3(0, look.gravity, 0);
    s.blendMode = look.add
      ? ParticleSystem.BLENDMODE_ADD
      : ParticleSystem.BLENDMODE_STANDARD;
    s.emitRate = 0;
    s.updateSpeed = 1 / 60;
    s.start();
    systems[kind] = s;
  }
  // Scorch marks: a small pool of flat quads that fade and are reused.
  const mark = sprite(scorch(64, 3));
  mark.hasAlpha = true;
  const marks = Array.from({ length: 10 }, (_, i) => {
    const m = MeshBuilder.CreateGround(
      "scorch" + i,
      { width: 1, height: 1 },
      scene,
    );
    const material = new StandardMaterial("scorch" + i, scene);
    material.diffuseTexture = mark;
    material.useAlphaFromDiffuseTexture = true;
    material.specularColor = Color3.Black();
    material.zOffset = -2;
    m.material = material;
    m.isPickable = false;
    m.setEnabled(false);
    return { m: m as Mesh, age: Infinity };
  });
  const fade = 40;
  return {
    burst(kind: Burst, at: Point, count: number) {
      queue.push({ kind, at: { ...at }, count });
    },
    // Leave a mark on the ground. The caller supplies the ground height.
    scorch(at: Point, radius: number) {
      const slot = marks.reduce((a, b) => (b.age > a.age ? b : a));
      slot.age = 0;
      slot.m.position.set(at.x, at.y + 0.02, at.z);
      slot.m.scaling.set(radius * 1.7, 1, radius * 1.7);
      slot.m.rotation.y = at.x * 1.7 + at.z;
      slot.m.setEnabled(true);
    },
    update(seconds: number) {
      // The game draws with scene.render from its own frame loop, so the
      // engine never measures the frame and Babylon's animation ratio sits
      // at its floor (one millisecond a frame). Step the particles by the
      // frame's real time instead, or they live and drift sixteen times too
      // long and a pool fills up and stops emitting.
      const ratio = scene.getAnimationRatio() || 1;
      for (const s of Object.values(systems))
        s.updateSpeed = Math.min(seconds, 0.1) / ratio;
      // One burst per system per frame, so each keeps its own position.
      const busy = new Set<Burst>();
      for (let i = 0; i < queue.length;) {
        const q = queue[i];
        if (busy.has(q.kind)) {
          i++;
          continue;
        }
        busy.add(q.kind);
        const s = systems[q.kind];
        (s.emitter as Vector3).set(q.at.x, q.at.y, q.at.z);
        s.manualEmitCount = q.count;
        queue.splice(i, 1);
      }
      for (const slot of marks) {
        if (slot.age > fade) continue;
        slot.age += seconds;
        slot.m.visibility = Math.max(0, 1 - slot.age / fade);
        if (slot.age > fade) slot.m.setEnabled(false);
      }
    },
    get pending() {
      return queue.length;
    },
  };
}
export type Effects = ReturnType<typeof createEffects>;
