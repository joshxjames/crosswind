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
  | "dust"
  | "smoke"
  | "sparks"
  | "fuse"
  | "splash"
  | "flash"
  | "gather"
  | "gatherMist"
  | "pinch"
  | "flare"
  | "shock"
  | "scatter"
  | "motes";
type Colour = [number, number, number, number];
type Look = {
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
  // Start on a shell (a sphere, taller than wide by `tall`) or an even ring
  // round the emitter, `radius` out, instead of in the box. Particles fly
  // straight out from the centre, or with `inward` straight in, timed to
  // reach it as they die.
  shape?: "shell" | "ring";
  radius?: [number, number];
  tall?: number;
  inward?: boolean;
  // Drawn as streaks along their flight, this many times longer than wide.
  streak?: [number, number];
  // Speed, size and colour over each particle's life, 0 to 1. Colours
  // given here replace `colours`.
  speed?: [number, number][];
  grow?: [number, number][];
  tint?: [number, Colour][];
};
// The blink's mist: cool, pale blue and white.
const ice: Colour = [0.62, 0.8, 1, 0];
const looks: { [K in Burst]: Look } = {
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
  // The blink, where the player reappears (see blinkLook): streaks of light
  // and wisps of mist rush in from all round to a point, while a core of
  // light swells there.
  gather: {
    capacity: 160,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.035, 0.065],
    life: [0.095, 0.12],
    power: [1, 1],
    gravity: 0,
    spread: 0,
    lift: 0,
    add: true,
    shape: "shell",
    radius: [0.9, 1.6],
    tall: 1.3,
    inward: true,
    streak: [5, 9],
    speed: [
      [0, 0.35],
      [1, 1.65],
    ],
    tint: [
      [0, ice],
      [0.3, [0.7, 0.86, 1, 0.75]],
      [1, [1, 1, 1, 1]],
    ],
  },
  gatherMist: {
    capacity: 60,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.55, 0.95],
    life: [0.1, 0.12],
    power: [1, 1],
    gravity: 0,
    spread: 0,
    lift: 0,
    shape: "shell",
    radius: [0.6, 1.1],
    tall: 1.3,
    inward: true,
    speed: [
      [0, 0.5],
      [1, 1.5],
    ],
    grow: [
      [0, 1],
      [1, 0.2],
    ],
    tint: [
      [0, [0.8, 0.88, 1, 0]],
      [0.4, [0.78, 0.86, 0.98, 0.35]],
      [1, [0.92, 0.96, 1, 0.1]],
    ],
  },
  pinch: {
    capacity: 12,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.5, 0.6],
    life: [0.125, 0.135],
    power: [0, 0],
    gravity: 0,
    spread: 0,
    lift: 0,
    add: true,
    box: 0.02,
    grow: [
      [0, 0.05],
      [0.8, 0.55],
      [1, 1.1],
    ],
    tint: [
      [0, [0.6, 0.8, 1, 0]],
      [0.7, [0.85, 0.93, 1, 0.8]],
      [1, [1, 1, 1, 1]],
    ],
  },
  // Then the core bursts: a flash, a ring of light rushing out level, wisps of mist flung out that slow and drift up as they
  // fade, and motes of light scattering.
  flare: {
    capacity: 12,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.8, 1.1],
    life: [0.12, 0.18],
    power: [0, 0],
    gravity: 0,
    spread: 0,
    lift: 0,
    add: true,
    box: 0.04,
    grow: [
      [0, 0.25],
      [0.15, 1.2],
      [1, 0.5],
    ],
    tint: [
      [0, [1, 1, 1, 0.9]],
      [0.3, [0.6, 0.8, 1, 0.4]],
      [1, ice],
    ],
  },
  shock: {
    capacity: 160,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.14, 0.2],
    life: [0.36, 0.44],
    power: [9, 10],
    gravity: 0,
    spread: 0,
    lift: 0,
    add: true,
    shape: "ring",
    radius: [0.2, 0.3],
    speed: [
      [0, 1.4],
      [0.2, 0.5],
      [1, 0.05],
    ],
    grow: [
      [0, 0.7],
      [1, 2.1],
    ],
    tint: [
      [0, [0.55, 0.75, 1, 0.45]],
      [0.5, [0.4, 0.6, 1, 0.2]],
      [1, [0.3, 0.5, 1, 0]],
    ],
  },
  scatter: {
    capacity: 100,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.45, 0.8],
    life: [0.7, 1.1],
    power: [3, 5.5],
    gravity: 0.7,
    spread: 0,
    lift: 0,
    shape: "shell",
    radius: [0.1, 0.35],
    tall: 1.4,
    speed: [
      [0, 1.5],
      [0.25, 0.35],
      [1, 0.08],
    ],
    grow: [
      [0, 0.5],
      [1, 2],
    ],
    tint: [
      [0, [0.8, 0.86, 0.95, 0.32]],
      [0.4, [0.72, 0.8, 0.92, 0.18]],
      [1, [0.68, 0.76, 0.9, 0]],
    ],
  },
  motes: {
    capacity: 100,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.025, 0.045],
    life: [0.35, 0.75],
    power: [4, 8],
    gravity: 1.2,
    spread: 0,
    lift: 0,
    add: true,
    shape: "shell",
    radius: [0.15, 0.3],
    tall: 1.3,
    streak: [3, 5],
    speed: [
      [0, 1.3],
      [0.3, 0.45],
      [1, 0.12],
    ],
    tint: [
      [0, [1, 1, 1, 1]],
      [0.5, [0.75, 0.88, 1, 0.8]],
      [1, ice],
    ],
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
// Particles that start on a shell or ring round the emitter and fly
// straight out from its centre, or straight in to it.
function shaped(s: ParticleSystem, look: Look) {
  const [near, far] = look.radius ?? [0.5, 0.5],
    tall = look.tall ?? 1,
    out = new Vector3();
  let turn = 0;
  s.startPositionFunction = (_matrix, position) => {
    const at = s.emitter as Vector3;
    if (look.shape === "ring") {
      // Evenly round, with a little jitter so the ring is not beaded.
      turn += 2.399963;
      const a = turn + (Math.random() - 0.5) * 0.2;
      out.set(Math.sin(a), (Math.random() - 0.5) * 0.08, Math.cos(a));
    } else {
      // Uniform over the sphere.
      const y = Math.random() * 2 - 1,
        a = Math.random() * Math.PI * 2,
        r = Math.sqrt(1 - y * y);
      out.set(r * Math.sin(a), y, r * Math.cos(a));
    }
    const d = near + Math.random() * (far - near);
    position.set(at.x + out.x * d, at.y + out.y * d * tall, at.z + out.z * d);
  };
  s.startDirectionFunction = (_matrix, direction, particle) => {
    if (look.inward) {
      // Arrive at the centre as the particle dies. The speed curve over
      // life averages one, so the distance comes out right.
      const at = s.emitter as Vector3;
      at.subtractToRef(particle.position, direction);
      direction.scaleInPlace(1 / particle.lifeTime);
    } else direction.copyFrom(out);
  };
}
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
    if (look.shape) shaped(s, look);
    if (look.streak) {
      s.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED;
      [s.minScaleY, s.maxScaleY] = look.streak;
    }
    for (const [at, k] of look.speed ?? []) s.addVelocityGradient(at, k);
    for (const [at, k] of look.grow ?? []) s.addSizeGradient(at, k);
    for (const [at, c] of look.tint ?? [])
      s.addColorGradient(at, new Color4(c[0], c[1], c[2], c[3]));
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
  // Fewer particles in each burst on low settings.
  let detail = 1;
  return {
    burst(kind: Burst, at: Point, count: number) {
      count = Math.max(1, Math.round(count * detail));
      queue.push({ kind, at: { ...at }, count });
    },
    detail(k: number) {
      detail = k;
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
// Standing fires: torches, lanterns and braziers. A few particle systems
// burn continuously and are handed to the fires nearest the camera, so the
// cost stays the same however many fires the town has. Each slot keeps its
// fire while that fire stays among the nearest, so flames do not jump.
type Fire = Point & { size: number };
export function createFires(scene: Scene, slots = 6) {
  const texture = RawTexture.CreateRGBATexture(
    dot(32, 1.3).data,
    32,
    32,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  const make = (name: string, capacity: number) => {
    const s = new ParticleSystem(name, capacity, scene);
    s.particleTexture = texture;
    s.emitter = new Vector3(0, -100, 0);
    s.blendMode = ParticleSystem.BLENDMODE_ADD;
    s.updateSpeed = 1 / 60;
    s.emitRate = 0;
    s.start();
    return s;
  };
  const burning = Array.from({ length: slots }, (_, i) => {
    const flame = make("fire" + i, 60);
    flame.color1 = new Color4(1, 0.78, 0.36, 0.9);
    flame.color2 = new Color4(1, 0.48, 0.12, 0.8);
    flame.colorDead = new Color4(0.5, 0.08, 0, 0);
    flame.minLifeTime = 0.22;
    flame.maxLifeTime = 0.48;
    flame.minEmitPower = 0.2;
    flame.maxEmitPower = 0.55;
    flame.direction1 = new Vector3(-0.15, 1, -0.15);
    flame.direction2 = new Vector3(0.15, 1.6, 0.15);
    flame.gravity = new Vector3(0, 1.4, 0);
    const embers = make("embers" + i, 24);
    embers.color1 = new Color4(1, 0.72, 0.3, 1);
    embers.color2 = new Color4(1, 0.4, 0.08, 1);
    embers.colorDead = new Color4(0.4, 0.05, 0, 0);
    embers.minSize = 0.015;
    embers.maxSize = 0.035;
    embers.minLifeTime = 0.6;
    embers.maxLifeTime = 1.3;
    embers.minEmitPower = 0.3;
    embers.maxEmitPower = 0.9;
    embers.direction1 = new Vector3(-0.4, 1, -0.4);
    embers.direction2 = new Vector3(0.4, 1.8, 0.4);
    embers.gravity = new Vector3(0, 0.6, 0);
    return { flame, embers, fire: undefined as Fire | undefined };
  });
  return {
    // Burn at the given fires, nearest first. Strength 0 puts all out.
    update(fires: Fire[], strength: number, seconds: number) {
      const ratio = scene.getAnimationRatio() || 1;
      const keep = new Set(fires.slice(0, slots));
      for (const slot of burning)
        if (slot.fire && !keep.has(slot.fire)) slot.fire = undefined;
      const taken = new Set(burning.map((s) => s.fire));
      for (const fire of keep) {
        if (taken.has(fire)) continue;
        const slot = burning.find((s) => !s.fire);
        if (!slot) break;
        slot.fire = fire;
        taken.add(fire);
      }
      for (const { flame, embers, fire } of burning) {
        flame.updateSpeed = embers.updateSpeed = Math.min(seconds, 0.1) / ratio;
        const on = fire && strength > 0;
        flame.emitRate = on ? 46 * strength * fire.size : 0;
        embers.emitRate = on ? 5 * strength * fire.size : 0;
        if (!fire) continue;
        const size = fire.size;
        flame.minSize = 0.07 * size;
        flame.maxSize = 0.2 * size;
        const half = 0.04 * size;
        flame.minEmitBox = new Vector3(-half, 0, -half);
        flame.maxEmitBox = new Vector3(half, half, half);
        embers.minEmitBox = flame.minEmitBox;
        embers.maxEmitBox = flame.maxEmitBox;
        (flame.emitter as Vector3).set(fire.x, fire.y, fire.z);
        (embers.emitter as Vector3).set(fire.x, fire.y + 0.05, fire.z);
      }
    },
  };
}
export type Fires = ReturnType<typeof createFires>;
