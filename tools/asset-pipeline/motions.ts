import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  conjugate,
  fromAxes,
  identity,
  multiply,
  names,
  nlerp,
  parents,
  restPose,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "../../src/skeleton";
import { sample } from "../../src/animator";
import { clips } from "../../src/clips";
import { accessor, type SourceGltf } from "./gltf";

// Bakes the guards' running and fighting (src/guardMotions.json) from
// Quaternius's Universal Animation Library 1 and 2, Standard editions, CC0
// 1.0 Universal (https://quaternius.com/packs/universalanimationlibrary.html
// and .../universalanimationlibrary2.html). Reads the raw downloads under
// vendor/ (not in the repository). Run `npm run assets:motions`.
//
// The library shares its 65-bone skeleton with the character models, so each
// game bone takes the turn of the source bone it was made from in
// characters.ts, carried from the T-pose to the game's rest pose, and X
// mirrored into game space.
const root = resolve(import.meta.dirname, "../.."),
  vendor = resolve(root, "vendor/quaternius");
const library = (n: 1 | 2) =>
  readGlb(
    `${vendor}/ual${n}/files/Universal Animation Library${n === 2 ? " 2" : ""}[Standard]/Unreal-Godot/UAL${n}_Standard.glb`,
  );

type Animation = {
  name: string;
  channels: { sampler: number; target: { node: number; path: string } }[];
  samplers: { input: number; output: number }[];
};
type Frame = Map<string, { q: Quat; at: Vec }>;
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec) => Math.hypot(...a);
const unit = (a: Vec): Vec => {
  const l = len(a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function readGlb(path: string) {
  const file = readFileSync(path),
    length = file.readUInt32LE(12);
  const g = {
    json: JSON.parse(file.subarray(20, 20 + length).toString("utf8")),
    bin: file.subarray(28 + length),
    path,
  } as SourceGltf;
  const { nodes } = g.json,
    animations = (g.json as unknown as { animations: Animation[] }).animations;
  const parent: (number | undefined)[] = [];
  nodes.forEach((n, i) => n.children?.forEach((c) => (parent[c] = i)));
  // Every channel of an animation as times and values, read once.
  const read = new Map<string, ReturnType<typeof channels>>();
  function channels(name: string) {
    const a = animations.find((x) => x.name === name);
    if (!a) throw Error("No animation " + name);
    return a.channels.map((c) => {
      const s = a.samplers[c.sampler],
        times = accessor(g, s.input),
        flat = accessor(g, s.output),
        width = flat.length / times.length;
      return {
        ...c.target,
        times,
        values: times.map((_, i) => flat.slice(i * width, (i + 1) * width)),
      };
    });
  }
  const of = (name: string) => {
    const had = read.get(name) ?? channels(name);
    read.set(name, had);
    return had;
  };
  return {
    seconds: (name: string) =>
      Math.max(...of(name).map((c) => c.times[c.times.length - 1])),
    // Every bone's turn and place in the file's space at `time`.
    at(name: string, time: number): Frame {
      const local = nodes.map((n) => ({
        at: (n.translation ?? [0, 0, 0]) as Vec,
        q: (n.rotation ?? [0, 0, 0, 1]) as Quat,
      }));
      for (const c of of(name)) {
        let i = 0;
        while (i < c.times.length - 1 && c.times[i + 1] <= time) i++;
        const n = Math.min(i + 1, c.times.length - 1),
          k =
            n > i
              ? Math.max(0, (time - c.times[i]) / (c.times[n] - c.times[i]))
              : 0;
        const a = c.values[i],
          b = c.values[n];
        const sign =
          c.path === "rotation" && a.reduce((s, v, j) => s + v * b[j], 0) < 0
            ? -1
            : 1;
        const v = a.map((x, j) => x + (b[j] * sign - x) * k);
        if (c.path === "translation") local[c.node].at = v as Vec;
        if (c.path === "rotation") {
          const l = Math.hypot(...v);
          local[c.node].q = v.map((x) => x / l) as Quat;
        }
      }
      const world: { at: Vec; q: Quat }[] = [];
      const place = (i: number): { at: Vec; q: Quat } => {
        if (world[i]) return world[i];
        const p = parent[i];
        if (p === undefined) return (world[i] = local[i]);
        const up = place(p),
          moved = rotate(up.q, local[i].at);
        return (world[i] = {
          q: multiply(up.q, local[i].q),
          at: [up.at[0] + moved[0], up.at[1] + moved[1], up.at[2] + moved[2]],
        });
      };
      return new Map(nodes.map((n, i) => [n.name ?? "", place(i)]));
    },
  };
}
type Library = ReturnType<typeof readGlb>;

// The source bone behind each game bone, as in characters.ts.
const limb: { [name: string]: string } = {
  UpperArm: "upperarm",
  LowerArm: "lowerarm",
  Hand: "hand",
  UpperLeg: "thigh",
  LowerLeg: "calf",
  Foot: "foot",
};
const trunk: { [name: string]: string } = {
  Hips: "pelvis",
  Spine: "spine_01",
  Chest: "spine_03",
  Neck: "neck_01",
  Head: "Head",
};
const source = names.map((name) => {
  const side = name.startsWith("Left") ? "l" : "r";
  return trunk[name] ?? limb[name.replace(/^(Left|Right)/, "")] + "_" + side;
});
const axes = (a: Vec, b: Vec): Quat => {
  const x = unit(a),
    along = dot(b, x),
    y = unit([b[0] - x[0] * along, b[1] - x[1] * along, b[2] - x[2] * along]);
  return fromAxes(x, y, cross(x, y));
};
const swing = (from: Vec, to: Vec): Quat => {
  const a = unit(from),
    b = unit(to),
    c = cross(a, b),
    w = 1 + dot(a, b),
    l = Math.hypot(...c, w);
  return [c[0] / l, c[1] / l, c[2] / l, w / l];
};
// The turn of each game bone from the T-pose to the game's rest pose.
function restTurns(bind: Frame): Quat[] {
  const at = (n: string) => bind.get(n)!.at,
    down: Vec = [0, -1, 0];
  return names.map((name, i) => {
    const s = "_" + source[i].slice(-1);
    const end = (
      {
        UpperArm: "lowerarm",
        LowerArm: "hand",
        Hand: "middle_01",
        UpperLeg: "calf",
        LowerLeg: "foot",
      } as { [n: string]: string }
    )[name.replace(/^(Left|Right)/, "")];
    if (!end) return identity();
    const line = sub(at(end + s), at(source[i]));
    if (name.includes("Leg")) return swing(line, down);
    const across = sub(at("index_01" + s), at("pinky_01" + s));
    return multiply(axes(down, [0, 0, 1]), conjugate(axes(line, across)));
  });
}
const mirror = (q: Quat): Quat => [q[0], -q[1], -q[2], q[3]];
const bound = library(1),
  bind = bound.at("A_TPose", 0),
  rest = restTurns(bind);
// The library's figure as a game rig, for placing feet.
const straight = /LowerArm|Hand|LowerLeg|Foot/;
const rig: Rig = {
  height: 1.81,
  scale: 1,
  offsets: names.map((name, i) => {
    const at = bind.get(source[i])!.at;
    if (parents[i] < 0) return [0, at[1], 0];
    const d = sub(at, bind.get(source[parents[i]])!.at);
    return straight.test(name) ? [0, -len(d), 0] : [-d[0], d[1], d[2]];
  }),
};
function pose(l: Library, name: string, time: number): Pose {
  const f = l.at(name, time);
  const world = names.map((_, i) =>
    mirror(
      multiply(
        multiply(f.get(source[i])!.q, conjugate(bind.get(source[i])!.q)),
        conjugate(rest[i]),
      ),
    ),
  );
  const hips = sub(f.get("pelvis")!.at, bind.get("pelvis")!.at);
  return {
    q: world.map((q, i) =>
      parents[i] < 0 ? q : multiply(conjugate(world[parents[i]]), q),
    ),
    root: [-hips[0], hips[1], hips[2]],
  };
}
type Baked = {
  name: string;
  seconds: number;
  loop: boolean;
  pace: number;
  poses: Pose[];
};
const frames = (seconds: number) => Math.max(2, Math.round(seconds * 30));
const one = bound,
  two = library(2);
// The poses of a walking or running cycle, its left foot touching down a
// quarter of the way round, as the game's own gaits do.
function cycle(from: string): Pose[] {
  const T = one.seconds(from),
    n = frames(T);
  let touch = 0,
    before = Infinity;
  for (let i = 0; i <= 200; i++) {
    const t = ((i % 100) / 100) * T,
      y = one.at(from, t).get("ball_l")!.at[1];
    if (before > 0.05 && y <= 0.05 && i > 0) {
      touch = t;
      break;
    }
    before = y;
  }
  return Array.from({ length: n }, (_, i) =>
    pose(one, from, ((i / n - 0.25 + touch / T + 1) % 1) * T),
  );
}
// The game's own gait, whose feet are placed for the ground speed, carrying
// the library's trunk, head and arms: at a guard's pace the library's own
// legs float between steps.
function carried(
  name: string,
  gait: string,
  upper: Pose[],
  share = 0.7,
): Baked {
  const g = clips[gait],
    n = upper.length;
  return {
    name,
    seconds: g.seconds,
    loop: true,
    pace: g.pace,
    poses: upper.map((p, i) => {
      const own = sample(g, i / n, rig, restPose());
      names.forEach((bone, j) => {
        if (!/Hips|Leg|Foot/.test(bone))
          own.q[j] = nlerp(own.q[j], p.q[j], share);
      });
      return own;
    }),
  };
}
const loop = (name: string, l: Library, from: string): Baked => {
  const T = l.seconds(from),
    n = Math.round(T * 10);
  return {
    name,
    seconds: T,
    loop: true,
    pace: 0,
    poses: Array.from({ length: n }, (_, i) => pose(l, from, (i / n) * T)),
  };
};
// Clips played once, one after the other.
const once = (
  name: string,
  parts: [Library, string][],
  fps = 30,
  until = Infinity,
): Baked & { contact: number } => {
  const lengths = parts.map(([l, from]) => l.seconds(from)),
    T = Math.min(
      until,
      lengths.reduce((a, b) => a + b, 0),
    ),
    n = Math.round(T * fps);
  const at = (t: number): Pose => {
    let i = 0;
    while (i < parts.length - 1 && t > lengths[i]) t -= lengths[i++];
    return pose(parts[i][0], parts[i][1], Math.min(t, lengths[i]));
  };
  const poses = Array.from({ length: n + 1 }, (_, i) => at((i / n) * T));
  // The blow lands as the sword hand moves fastest.
  const hands = poses.map((p) => solve(rig, p).at[names.indexOf("RightHand")]);
  let contact = 1;
  for (let i = 1; i <= n; i++)
    if (
      len(sub(hands[i], hands[i - 1])) >
      len(sub(hands[contact], hands[contact - 1]))
    )
      contact = i;
  return {
    name,
    seconds: T,
    loop: false,
    pace: 0,
    poses,
    contact: contact / n,
  };
};
const baked: (Baked & { contact?: number })[] = [
  carried("guardWalk", "walk", cycle("Walk_Loop")),
  carried("guardRun", "jog", cycle("Jog_Fwd_Loop")),
  carried("guardSprint", "run", cycle("Sprint_Loop")),
  loop("guardStance", one, "Sword_Idle"),
  once("guardSlash", [[one, "Sword_Attack"]], 30, 1.3),
  once("guardCut", [
    [two, "Sword_Regular_A"],
    [two, "Sword_Regular_A_Rec"],
  ]),
  once("guardHit", [[one, "Hit_Chest"]]),
  once("guardDeath", [[one, "Death01"]], 15),
];
const round = (x: number, k: number) => Math.round(x * k) + 0;
const out = Object.fromEntries(
  baked.map(({ name, seconds, loop, pace, poses, contact }) => [
    name,
    {
      seconds: round(seconds, 1000) / 1000,
      loop,
      pace: round(pace, 100) / 100,
      ...(contact && /Slash|Cut/.test(name)
        ? { contact: round(contact, 1000) / 1000 }
        : {}),
      // Per frame: the root in millimetres, then each bone's turn as four
      // whole numbers out of 9999.
      frames: poses.map((p) => [
        ...p.root.map((v) => round(v, 1000)),
        ...p.q.flatMap((q) => q.map((v) => round(v, 9999))),
      ]),
    },
  ]),
);
writeFileSync(root + "/src/guardMotions.json", JSON.stringify(out) + "\n");
for (const b of baked)
  console.log(
    b.name,
    b.seconds.toFixed(2) + " s",
    b.poses.length + " frames",
    b.pace ? b.pace.toFixed(2) + " m/s" : "",
    b.contact ? "contact " + b.contact.toFixed(2) : "",
  );
