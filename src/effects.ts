import {
  Color3,
  Color4,
  Matrix,
  MeshBuilder,
  ParticleSystem,
  PointLight,
  Quaternion,
  RawTexture,
  StandardMaterial,
  Texture,
  Vector3,
  type Mesh,
  type Scene,
} from "@babylonjs/core";
import { blastScorch, dot, puff, scorch, shockRing } from "./textures";
import { glowActive, glowEpoch, glowOnlySource } from "./glow";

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
  | "motes"
  | "core"
  | "fireball"
  | "char"
  | "powder"
  | "groundwave"
  | "grit"
  | "embers";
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
  // Drawn with the soft smoke puff rather than the round dot, turning
  // slowly at up to `spin` radians a second from a random start.
  soft?: boolean;
  spin?: number;
  // Brightness of an added (glowing) burst over its colours: hot things
  // go over 1 in linear light, so they bloom (src/glow.ts).
  hdr?: number;
};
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
  // The blink, where the player reappears (see blinkLook): streaks and
  // wisps of black mist rush in from all round to a point, while a dark core
  // swells there. Plain blending, not additive: black cannot be added.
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
      [0, [0.05, 0.05, 0.06, 0]],
      [0.3, [0.04, 0.04, 0.05, 0.7]],
      [1, [0, 0, 0, 0.9]],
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
      [0, [0.06, 0.06, 0.07, 0]],
      [0.4, [0.04, 0.04, 0.05, 0.6]],
      [1, [0.02, 0.02, 0.02, 0.3]],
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
    box: 0.02,
    grow: [
      [0, 0.05],
      [0.8, 0.55],
      [1, 1.1],
    ],
    tint: [
      [0, [0, 0, 0, 0]],
      [0.7, [0.02, 0.02, 0.03, 0.85]],
      [1, [0, 0, 0, 1]],
    ],
  },
  // Then the core bursts: a dark puff, a ring of black mist rushing out level, wisps flung out that slow and drift up as they
  // fade, and dark flecks scattering.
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
    box: 0.04,
    grow: [
      [0, 0.25],
      [0.15, 1.2],
      [1, 0.5],
    ],
    tint: [
      [0, [0, 0, 0, 0.7]],
      [0.3, [0.03, 0.03, 0.04, 0.4]],
      [1, [0.05, 0.05, 0.06, 0]],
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
      [0, [0.03, 0.03, 0.04, 0.7]],
      [0.5, [0.05, 0.05, 0.06, 0.35]],
      [1, [0.08, 0.08, 0.09, 0]],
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
      [0, [0.05, 0.05, 0.06, 0.6]],
      [0.4, [0.08, 0.08, 0.09, 0.35]],
      [1, [0.12, 0.12, 0.13, 0]],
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
      [0, [0, 0, 0, 1]],
      [0.5, [0.03, 0.03, 0.04, 0.8]],
      [1, [0.02, 0.02, 0.03, 0]],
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
    hdr: 2,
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
    hdr: 2,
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
  // A black powder blast (see blast below). Black powder deflagrates: an
  // orange-white flash of a tenth of a second or so, a fireball that is
  // gone in a third of a second, then a great deal of thick white smoke
  // (over half of what burns comes out as solid salts) that hangs for many
  // seconds. Grit and iron are flung out and a ring of dust races off
  // along the ground.
  core: {
    capacity: 12,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [2.6, 3.4],
    life: [0.1, 0.16],
    power: [0, 0],
    gravity: 0,
    spread: 0,
    lift: 0,
    box: 0.05,
    add: true,
    grow: [
      [0, 0.4],
      [0.2, 1.2],
      [1, 1.5],
    ],
    tint: [
      [0, [1, 0.97, 0.88, 1]],
      [0.4, [1, 0.8, 0.45, 0.8]],
      [1, [1, 0.45, 0.12, 0]],
    ],
    hdr: 1.5,
  },
  fireball: {
    capacity: 240,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [1, 1.8],
    life: [0.22, 0.42],
    power: [2.5, 5.5],
    gravity: 2,
    spread: 0,
    lift: 0,
    add: true,
    soft: true,
    spin: 2,
    shape: "shell",
    radius: [0.05, 0.35],
    tall: 0.75,
    speed: [
      [0, 1.6],
      [0.15, 0.4],
      [1, 0.08],
    ],
    grow: [
      [0, 0.4],
      [0.18, 1.5],
      [1, 2.6],
    ],
    tint: [
      [0, [1, 0.96, 0.82, 1]],
      [0.2, [1, 0.74, 0.34, 1]],
      [0.55, [0.85, 0.33, 0.07, 0.6]],
      [1, [0.25, 0.06, 0.01, 0]],
    ],
    hdr: 1.3,
  },
  // Sooty edges of the fireball, turning into smoke as it cools.
  char: {
    capacity: 120,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.9, 1.6],
    life: [0.6, 1.1],
    power: [3.5, 6],
    gravity: 0.8,
    spread: 0,
    lift: 0,
    soft: true,
    spin: 0.8,
    shape: "shell",
    radius: [0.2, 0.5],
    tall: 0.8,
    speed: [
      [0, 1.4],
      [0.2, 0.3],
      [1, 0.08],
    ],
    grow: [
      [0, 0.5],
      [1, 2.4],
    ],
    tint: [
      [0, [0.2, 0.12, 0.07, 0]],
      [0.12, [0.16, 0.12, 0.09, 0.8]],
      [0.6, [0.34, 0.31, 0.29, 0.55]],
      [1, [0.55, 0.54, 0.52, 0]],
    ],
  },
  // The white-grey powder smoke: big soft puffs that swell, billow up and
  // drift with the breeze, thinning out over six to ten seconds.
  powder: {
    capacity: 320,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [1.4, 2.7],
    life: [7, 11],
    power: [0.6, 2.4],
    gravity: 0.2,
    spread: 1,
    lift: 0.5,
    box: 0.8,
    soft: true,
    spin: 0.2,
    speed: [
      [0, 1],
      [0.06, 0.45],
      [0.3, 0.25],
      [1, 0.18],
    ],
    grow: [
      [0, 0.35],
      [0.05, 1],
      [0.5, 2.3],
      [1, 3.6],
    ],
    tint: [
      [0, [0.46, 0.4, 0.35, 0]],
      [0.02, [0.6, 0.58, 0.55, 0.95]],
      [0.25, [0.8, 0.79, 0.77, 0.82]],
      [0.7, [0.85, 0.85, 0.84, 0.45]],
      [1, [0.87, 0.87, 0.87, 0]],
    ],
  },
  // Dust kicked up and driven out level along the ground.
  groundwave: {
    capacity: 240,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.5, 0.95],
    life: [1.2, 2.2],
    power: [10, 14],
    gravity: 0.3,
    spread: 0,
    lift: 0,
    soft: true,
    spin: 0.6,
    shape: "ring",
    radius: [0.3, 0.6],
    speed: [
      [0, 1.4],
      [0.2, 0.35],
      [1, 0.05],
    ],
    grow: [
      [0, 0.5],
      [1, 3.4],
    ],
    tint: [
      [0, [0.6, 0.54, 0.45, 0.75]],
      [0.4, [0.66, 0.61, 0.54, 0.4]],
      [1, [0.72, 0.68, 0.62, 0]],
    ],
  },
  // Dirt, gravel and shell fragments flung out on arcs.
  grit: {
    capacity: 260,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.03, 0.08],
    life: [0.8, 1.6],
    power: [5, 13],
    gravity: -9.8,
    spread: 1,
    lift: 1.3,
    box: 0.2,
    streak: [2, 4],
    tint: [
      [0, [0.16, 0.13, 0.1, 1]],
      [0.85, [0.2, 0.16, 0.12, 1]],
      [1, [0.2, 0.16, 0.12, 0]],
    ],
  },
  // Burning powder grains: they rise on the heat, then fall and go out.
  embers: {
    capacity: 200,
    colours: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 0],
    ],
    size: [0.02, 0.05],
    life: [1, 2.6],
    power: [2, 7],
    gravity: -2.5,
    spread: 1,
    lift: 1.2,
    box: 0.3,
    add: true,
    speed: [
      [0, 1],
      [0.3, 0.45],
      [1, 0.3],
    ],
    tint: [
      [0, [1, 0.85, 0.45, 1]],
      [0.5, [1, 0.45, 0.1, 0.9]],
      [1, [0.4, 0.05, 0, 0]],
    ],
    hdr: 2,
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
    hdr: 1.6,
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
  const round = sprite(dot(32)),
    soft = sprite(puff(64, 11));
  const systems = {} as { [K in Burst]: ParticleSystem };
  const queue: { kind: Burst; at: Point; count: number; wait: number }[] = [];
  for (const kind of Object.keys(looks) as Burst[]) {
    const look = looks[kind];
    const s = new ParticleSystem(kind, look.capacity, scene);
    s.particleTexture = look.soft ? soft : round;
    if (look.spin) {
      s.minAngularSpeed = -look.spin;
      s.maxAngularSpeed = look.spin;
      s.minInitialRotation = 0;
      s.maxInitialRotation = Math.PI * 2;
    }
    s.emitter = Vector3.Zero();
    const half = look.box ?? 0.12;
    s.minEmitBox = new Vector3(-half, 0, -half);
    s.maxEmitBox = new Vector3(half, half * 0.8, half);
    const hdr = look.add ? (look.hdr ?? 1) : 1;
    const [a, b, dead] = look.colours.map(
      (c) => new Color4(c[0] * hdr, c[1] * hdr, c[2] * hdr, c[3]),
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
      s.addColorGradient(
        at,
        new Color4(c[0] * hdr, c[1] * hdr, c[2] * hdr, c[3]),
      );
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
  // A blast's mark is larger and darker, and lasts longer.
  const charred = sprite(blastScorch(128, 5));
  charred.hasAlpha = true;
  const craters = Array.from({ length: 4 }, (_, i) => {
    const m = MeshBuilder.CreateGround(
      "blastScorch" + i,
      { width: 1, height: 1 },
      scene,
    );
    const material = new StandardMaterial("blastScorch" + i, scene);
    material.diffuseTexture = charred;
    material.useAlphaFromDiffuseTexture = true;
    material.specularColor = Color3.Black();
    material.zOffset = -3;
    m.material = material;
    m.isPickable = false;
    m.setEnabled(false);
    return { m: m as Mesh, age: Infinity };
  });
  const craterFade = 90;
  // The pale front of the blast wave, racing out along the ground.
  const wave = MeshBuilder.CreateGround(
    "blastWave",
    { width: 1, height: 1 },
    scene,
  );
  {
    const ring = sprite(shockRing(64));
    ring.hasAlpha = true;
    const material = new StandardMaterial("blastWave", scene);
    material.diffuseTexture = ring;
    material.opacityTexture = ring;
    material.emissiveColor = new Color3(1, 0.95, 0.85);
    material.disableLighting = true;
    material.zOffset = -4;
    material.backFaceCulling = false;
    wave.material = material;
    wave.isPickable = false;
    wave.setEnabled(false);
  }
  let waveAge = Infinity,
    waveReach = 1;
  // The flash: one point light, outside the torch budget, switched on only
  // for the fifth of a second of a blast. A mesh lights itself with its
  // first few lights (maxSimultaneousLights), so a light left on would take
  // a torch's place everywhere. Switching it on adds a light to each
  // material, so it is lit for the first few frames of play to build those
  // shaders ahead of the first blast.
  const flash = new PointLight("blastFlash", new Vector3(0, -50, 0), scene);
  flash.diffuse = new Color3(1, 0.72, 0.42);
  flash.specular = new Color3(0.5, 0.36, 0.2);
  flash.falloffType = PointLight.FALLOFF_PHYSICAL;
  flash.range = 24;
  flash.intensity = 0;
  let warm = 3;
  // Light thrown on the ground round the blast: a warm additive pool,
  // brighter and quicker than the light itself can be on every surface.
  const glow = MeshBuilder.CreateGround(
    "blastGlow",
    { width: 1, height: 1 },
    scene,
  );
  {
    const pool = sprite(dot(64, 1.4));
    pool.hasAlpha = true;
    const material = new StandardMaterial("blastGlow", scene);
    material.diffuseTexture = pool;
    material.opacityTexture = pool;
    material.emissiveColor = new Color3(1, 0.62, 0.3);
    material.disableLighting = true;
    material.alphaMode = 1; // Additive.
    material.zOffset = -5;
    glow.material = material;
    glow.isPickable = false;
    glow.setEnabled(false);
  }
  // Medium has no HDR bloom: the blast's light goes into its glow layer
  // instead, as a ball drawn into the glow map alone (src/glow.ts) that
  // swells and fades with the fireball. Invisible in the frame itself.
  const flareColour = new Color4(0, 0, 0, 1);
  const flare = MeshBuilder.CreateSphere(
    "blastFlare",
    { diameter: 1, segments: 4 },
    scene,
  );
  {
    const material = new StandardMaterial("blastFlare", scene);
    material.disableLighting = true;
    material.alpha = 0;
    material.alphaMode = 1; // Additive.
    material.disableDepthWrite = true;
    flare.material = material;
    flare.isPickable = false;
    flare.applyFog = false;
    glowOnlySource(flare, flareColour);
    flare.setEnabled(false);
  }
  let flareAge = Infinity,
    flareSize = 1,
    // Frames left of drawing it unseen in front of the eye, so the glow
    // layer builds its shader before the first blast.
    flareWarm = 0,
    flareEpoch = -1;
  // Build the shaders of the meshes that start hidden now, not on the
  // first blast.
  for (const m of [wave, glow, flare, craters[0].m])
    m.material?.forceCompilation(m);
  let flashAge = Infinity,
    flashPeak = 0;
  // Debris that is drawn as solid lumps: one mesh, a thin instance per
  // lump, thrown on arcs and bouncing to rest on the floor of its blast.
  const chunkCount = 48;
  const chunk = MeshBuilder.CreateBox("blastDebris", { size: 1 }, scene);
  {
    const material = new StandardMaterial("blastDebris", scene);
    material.diffuseColor = new Color3(0.13, 0.11, 0.09);
    material.specularColor = new Color3(0.08, 0.08, 0.08);
    chunk.material = material;
    chunk.isPickable = false;
  }
  const chunkMatrices = new Float32Array(chunkCount * 16);
  const chunks = Array.from({ length: chunkCount }, () => ({
    p: new Vector3(0, -10000, 0),
    v: new Vector3(),
    spin: new Vector3(),
    turn: new Quaternion(),
    size: 0,
    floor: 0,
    age: Infinity,
    life: 0,
    rest: false,
  }));
  let nextChunk = 0;
  const hidden = Matrix.Scaling(0, 0, 0);
  for (let i = 0; i < chunkCount; i++)
    hidden.copyToArray(chunkMatrices, i * 16);
  chunk.thinInstanceSetBuffer("matrix", chunkMatrices, 16, false);
  chunk.alwaysSelectAsActiveMesh = true;
  const scratch = new Matrix(),
    scale = new Vector3(),
    delta = new Quaternion();
  // Smoke, dust and grit are unlit sprites: shade them by the daylight.
  const shaded: Burst[] = [
    "powder",
    "char",
    "groundwave",
    "grit",
    "smoke",
    "dust",
  ];
  // Each shaded colour with the colour it was made as, to scale from.
  const lit = shaded.flatMap((kind) => {
    const s = systems[kind];
    return [
      s.color1,
      s.color2,
      s.colorDead,
      ...(s.getColorGradients() ?? []).map((c) => c.color1),
    ].map((to) => ({ to, from: to.clone() }));
  });
  let shade = [1, 1, 1];
  // Fewer particles in each burst on low settings.
  let detail = 1;
  const burst = (kind: Burst, at: Point, count: number, wait = 0) => {
    count = Math.max(1, Math.round(count * detail));
    queue.push({ kind, at: { ...at }, count, wait });
  };
  return {
    burst(kind: Burst, at: Point, count: number) {
      burst(kind, at, count);
    },
    // A black powder bomb or barrel going off at `at`, over a floor at
    // height `floor`. `ground` is false for a burst high in the air: no
    // dust ring or scorch, though the lumps still fall to the floor.
    // `breeze` is the wind on the smoke, metres a second squared.
    blast(
      at: Point,
      radius: number,
      floor: number,
      ground: boolean,
      breeze = { x: 0.12, z: 0.06 },
    ) {
      const k = radius / 4,
        n = (c: number) => Math.round(c * k);
      // Flash and fireball.
      flash.position.set(at.x, at.y + 0.6, at.z);
      flash.setEnabled(true);
      flashAge = 0;
      flashPeak = 260 * k;
      glow.position.set(at.x, floor + 0.04, at.z);
      glow.scaling.set(radius * 3.5, 1, radius * 3.5);
      glow.setEnabled(ground);
      if (glowActive()) {
        flare.position.set(at.x, at.y + 0.5, at.z);
        flareSize = radius;
        flareAge = 0;
        flareWarm = 0;
        flare.setEnabled(true);
      }
      burst("core", at, 3);
      burst("fireball", { ...at, y: at.y + 0.25 }, n(56));
      burst("char", at, n(26), 0.05);
      burst("sparks", at, n(30));
      burst("embers", at, n(40));
      // The smoke: a dense first cloud, then more welling up through it.
      systems.powder.gravity.set(breeze.x, 0.2, breeze.z);
      burst("powder", { ...at, y: at.y + 0.3 }, n(40), 0.04);
      burst("powder", { ...at, y: at.y + 1 }, n(20), 0.3);
      burst("grit", at, n(60));
      // Lumps of shell and earth.
      const lumps = Math.round(16 * k * detail);
      for (let i = 0; i < lumps; i++) {
        const c = chunks[nextChunk++ % chunkCount];
        const a = Math.random() * Math.PI * 2,
          up = 0.25 + Math.random() * 0.9,
          speed = 4 + Math.random() * 9;
        c.p.set(at.x, at.y + 0.1, at.z);
        c.v.set(Math.sin(a) * speed, up * speed, Math.cos(a) * speed);
        c.spin.set(
          (Math.random() - 0.5) * 24,
          (Math.random() - 0.5) * 24,
          (Math.random() - 0.5) * 24,
        );
        Quaternion.FromEulerAnglesToRef(a, a * 1.7, 0, c.turn);
        c.size = 0.03 + Math.random() ** 2 * 0.08;
        c.floor = floor;
        c.age = 0;
        c.life = 7 + Math.random() * 5;
        c.rest = false;
      }
      if (!ground) return;
      // On the ground: the dust ring, the wave and the scorch.
      const base = { x: at.x, y: floor + 0.12, z: at.z };
      burst("groundwave", base, n(60));
      wave.position.set(at.x, floor + 0.05, at.z);
      wave.setEnabled(true);
      waveAge = 0;
      waveReach = radius * 3.2;
      const slot = craters.reduce((a, b) => (b.age > a.age ? b : a));
      slot.age = 0;
      slot.m.position.set(at.x, floor + 0.025, at.z);
      slot.m.scaling.set(radius * 1.25, 1, radius * 1.25);
      slot.m.rotation.y = at.x * 1.7 + at.z;
      slot.m.setEnabled(true);
    },
    // The light falling on unlit smoke and dust, 0 to 1 per channel.
    light(r: number, g: number, b: number) {
      if (
        Math.abs(r - shade[0]) +
          Math.abs(g - shade[1]) +
          Math.abs(b - shade[2]) <
        0.01
      )
        return;
      shade = [r, g, b];
      for (const { from, to } of lit) {
        to.r = from.r * r;
        to.g = from.g * g;
        to.b = from.b * b;
      }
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
      for (const q of queue) q.wait -= seconds;
      for (let i = 0; i < queue.length;) {
        const q = queue[i];
        if (busy.has(q.kind) || q.wait > 0) {
          i++;
          continue;
        }
        busy.add(q.kind);
        const s = systems[q.kind];
        (s.emitter as Vector3).set(q.at.x, q.at.y, q.at.z);
        s.manualEmitCount = q.count;
        queue.splice(i, 1);
      }
      // The flash: up in a few milliseconds, gone in under a fifth of a
      // second.
      if (warm && !--warm && flashAge > 0.25) flash.setEnabled(false);
      if (flashAge < 0.25) {
        flashAge += seconds;
        const k = Math.exp(-flashAge / 0.045);
        flash.intensity = flashAge < 0.25 ? flashPeak * k : 0;
        glow.visibility = Math.min(1, 1.3 * k);
        if (flashAge >= 0.25) {
          flash.setEnabled(false);
          glow.setEnabled(false);
        }
      }
      if (glowActive() && flareEpoch !== glowEpoch()) {
        flareEpoch = glowEpoch();
        flareWarm = 3;
      }
      if (flareAge < 0.6) {
        // Up with the flash, then the fireball's slower glow.
        flareAge += seconds;
        const k =
          0.75 * Math.exp(-flareAge / 0.05) + 0.4 * Math.exp(-flareAge / 0.22);
        const s = flareSize * (0.4 + 0.5 * Math.min(1, flareAge / 0.2));
        flare.scaling.set(s, s, s);
        flareColour.set(Math.min(1, k), Math.min(1, 0.66 * k), 0.34 * k, 1);
        if (flareAge >= 0.6 || !glowActive()) {
          flareAge = Infinity;
          flare.setEnabled(false);
        }
      } else if (flareWarm > 0) {
        const eye = scene.activeCamera;
        flareColour.set(0, 0, 0, 0);
        if (eye && glowActive() && --flareWarm > 0) {
          const ahead = eye.getForwardRay(4).direction;
          flare.position
            .copyFrom(eye.globalPosition)
            .addInPlace(ahead.scale(4));
          flare.scaling.setAll(0.2);
          flare.setEnabled(true);
        } else {
          flareWarm = 0;
          flare.setEnabled(false);
        }
      }
      if (waveAge < 0.32) {
        waveAge += seconds;
        const t = Math.min(1, waveAge / 0.32);
        const r = 0.5 + waveReach * (1 - (1 - t) ** 2);
        wave.scaling.set(r, 1, r);
        wave.visibility = 0.55 * (1 - t);
        if (t >= 1) wave.setEnabled(false);
      }
      const dt = Math.min(seconds, 0.05);
      let moved = false;
      chunks.forEach((c, i) => {
        if (c.age > c.life) return;
        moved = true;
        c.age += seconds;
        if (!c.rest) {
          c.v.y -= 9.81 * dt;
          c.p.addInPlace(c.v.scale(dt));
          Quaternion.FromEulerAnglesToRef(
            c.spin.x * dt,
            c.spin.y * dt,
            c.spin.z * dt,
            delta,
          );
          c.turn.multiplyInPlace(delta);
          if (c.p.y < c.floor + c.size / 2) {
            c.p.y = c.floor + c.size / 2;
            // A bounce, losing most of its speed, until it lies still.
            if (Math.abs(c.v.y) < 1.2) {
              c.rest = true;
              c.v.setAll(0);
            } else {
              c.v.set(c.v.x * 0.45, -c.v.y * 0.3, c.v.z * 0.45);
              c.spin.scaleInPlace(0.5);
            }
          }
        }
        // Sinks into the ground at the end of its time.
        const left = c.life - c.age,
          s = c.size * (left < 1 ? Math.max(0, left) : 1);
        scale.set(s, s * 0.7, s * 1.2);
        Matrix.ComposeToRef(scale, c.turn, c.p, scratch);
        (c.age > c.life ? hidden : scratch).copyToArray(chunkMatrices, i * 16);
      });
      if (moved) chunk.thinInstanceBufferUpdated("matrix");
      for (const slot of craters) {
        if (slot.age > craterFade) continue;
        slot.age += seconds;
        // Darkens as the fireball clears, holds, then fades over its last
        // third.
        slot.m.visibility = Math.min(
          slot.age / 0.35,
          Math.max(0, (craterFade - slot.age) / (craterFade / 3)),
        );
        if (slot.age > craterFade) slot.m.setEnabled(false);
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
    // Hot enough to bloom (src/glow.ts).
    embers.color1 = new Color4(2, 1.44, 0.6, 1);
    embers.color2 = new Color4(2, 0.8, 0.16, 1);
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
