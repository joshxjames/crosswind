// The active ragdoll (src/ragdoll.ts) on the figures that are drawn: the
// player and the guards and townsfolk near enough to be posed. Called after
// the animation and its fitting, just before the pose goes on the mesh, and
// undone (`restoreBody`) once it has, since the animator blends on from the
// pose it gave out. State is kept per person, not per pooled figure, so a
// body handed to another figure keeps lying as it fell. Only someone struck
// lately costs anything: the rest is one WeakMap lookup a frame.
import {
  HitReaction,
  Ragdoll,
  RagdollPool,
  dirToLocal,
  lastBlow,
  toLocal,
  toWorld,
  type Stance,
  type World,
} from "./ragdoll";
import {
  copyPose,
  index,
  restPose,
  solve,
  type Pose,
  type Rig,
  type Vec,
} from "./skeleton";
import { solids, type Box } from "./world";

// No more than six bodies fall at once; past that the oldest comes to rest.
const pool = new RagdollPool(6);
type State = {
  rig: Rig;
  reaction: HitReaction;
  ragdoll?: Ragdoll;
  // The last blow taken in, and the pose as it was before this frame's.
  seen: number;
  saved: Pose;
  changed: boolean;
};
const states = new WeakMap<object, State>();
function stateOf(key: object, rig: Rig) {
  let s = states.get(key);
  if (!s || s.rig !== rig) {
    // A blow struck before the figure was drawn is not played late.
    s = {
      rig,
      reaction: new HitReaction(rig),
      ragdoll: s?.rig === rig ? s.ragdoll : undefined,
      seen: lastBlow(key)?.seq ?? 0,
      saved: restPose(),
      changed: false,
    };
    states.set(key, s);
  }
  return s;
}
export type BodyOptions = {
  alive: boolean;
  // In a takedown, on a wall or otherwise posed by hand: no reaction.
  held: boolean;
  // A killing blow may throw the body down limp.
  fall: boolean;
};
// Bend `pose` (character space of `stance`) around the latest blow on `key`,
// or lay it as its body has fallen. True when the pose was changed.
export function bodyReaction(
  key: object,
  rig: Rig,
  dt: number,
  stance: Stance,
  pose: Pose,
  o: BodyOptions,
) {
  const s = stateOf(key, rig);
  s.changed = false;
  if (o.alive && s.ragdoll) s.ragdoll = undefined; // back on its feet (a checkpoint)
  const blow = lastBlow(key);
  if (blow && blow.seq > s.seen) {
    s.seen = blow.seq;
    if (!o.held && (o.alive || blow.killed)) {
      const solved = solve(rig, pose);
      // Struck at the chest unless the point struck is on the body.
      const chest = solved.at[index.Chest];
      let at: Vec = [chest[0], chest[1] + 0.05 * rig.scale, chest[2]];
      if (blow.at) {
        const local = toLocal(stance, blow.at.x, blow.at.y, blow.at.z);
        const near = Math.min(
          ...solved.at.map((v) =>
            Math.hypot(v[0] - local[0], v[1] - local[1], v[2] - local[2]),
          ),
        );
        if (near < 0.6) at = local;
      }
      const atWorld = toWorld(stance, at);
      const from = blow.from ?? { x: stance.x, y: atWorld[1], z: stance.z - 1 };
      let d: Vec = [
        atWorld[0] - from.x,
        atWorld[1] - from.y,
        atWorld[2] - from.z,
      ];
      // A blow drives mostly across; a blast lifts a little as well.
      d = [
        d[0],
        blow.source === "blast" ? Math.max(0.25, d[1] * 0.3) : d[1] * 0.3,
        d[2],
      ];
      const l = Math.hypot(...d) || 1;
      const dir = dirToLocal(stance, [d[0] / l, d[1] / l, d[2] / l]);
      if (!o.alive && o.fall) {
        // Limp from the pose as it is, folding the way the blow drove it.
        s.reaction.apply(pose, solved);
        s.ragdoll = new Ragdoll(rig, { ...stance }, pose, {
          at,
          dir,
          strength: blow.strength,
          // A blast throws the whole body, a blow mostly the part struck.
          throw: blow.source === "blast" ? 3.5 : 1,
        });
        s.reaction.clear();
        pool.admit(s.ragdoll);
      } else if (o.alive) s.reaction.strike(solved, at, dir, blow.strength);
    }
  }
  if (o.held && o.alive) {
    s.reaction.clear();
    return false;
  }
  if (s.ragdoll) {
    copyPose(pose, s.saved);
    s.ragdoll.update(dt, nearby(s.ragdoll));
    s.ragdoll.pose(pose);
    s.changed = true;
    return true;
  }
  if (!o.alive || !s.reaction.active) return false;
  copyPose(pose, s.saved);
  s.reaction.update(dt);
  s.reaction.apply(pose);
  s.changed = true;
  return true;
}
// Put back the pose as the animation and its fitting left it.
export function restoreBody(key: object, pose: Pose) {
  const s = states.get(key);
  if (!s?.changed) return;
  copyPose(s.saved, pose);
  s.changed = false;
}
// Still falling (or still to be posed once more): keep posing the figure.
export function bodyFalling(key: object) {
  const r = states.get(key)?.ragdoll;
  return !!r && !r.settled;
}
export function hasBody(key: object) {
  return !!states.get(key)?.ragdoll;
}

// What a body falls on: the solids about where it stood, taken once, and
// the ground under it where there are none.
const worlds = new WeakMap<Ragdoll, World>();
function nearby(r: Ragdoll): World {
  let w = worlds.get(r);
  if (w) return w;
  const s = r.stance,
    reach = 3;
  const boxes = solids.filter((b) => {
    const half = Math.max(b.w, b.d) / 2 + reach;
    return (
      Math.abs(b.x - s.x) < half &&
      Math.abs(b.z - s.z) < half &&
      b.y - b.h / 2 < s.y + 2.5 &&
      b.y + b.h / 2 > s.y - 4
    );
  });
  w = {
    floor: (x, z, y) => {
      const f = floorOf(boxes, x, z, y);
      return f > -Infinity ? f : s.y;
    },
    push: (p, radius, prev) => pushOut(boxes, p, radius, prev),
  };
  worlds.set(r, w);
  return w;
}
// As floorAt (src/characterMotion.ts), over the boxes given.
function floorOf(boxes: Box[], x: number, z: number, y: number) {
  let best = -Infinity;
  for (const b of boxes) {
    const side = b.cross ? z - b.z : x - b.x,
      run = b.cross ? x - b.x : z - b.z;
    if (
      Math.abs(side) > b.w / 2 ||
      Math.abs(run) > (b.d * Math.cos(b.angle)) / 2
    )
      continue;
    const top = b.y - Math.tan(b.angle) * run + b.h / (2 * Math.cos(b.angle));
    if (top <= y && top > best) best = top;
  }
  return best;
}
// Out of a level box back the way it came in: through the face it was
// outside of a step before (the nearest of those), or the nearest face when
// it was already inside. Up onto the top is one of the faces.
function pushOut(boxes: Box[], p: Vec, r: number, prev: Vec) {
  for (const b of boxes) {
    if (b.angle) continue;
    const top = b.y + b.h / 2;
    if (p[1] - r >= top || p[1] + r <= b.y - b.h / 2) continue;
    const across = (v: Vec) => (b.cross ? v[2] - b.z : v[0] - b.x),
      along = (v: Vec) => (b.cross ? v[0] - b.x : v[2] - b.z);
    const side = across(p),
      run = along(p);
    const outSide = b.w / 2 + r - Math.abs(side),
      outRun = b.d / 2 + r - Math.abs(run),
      up = top + r - p[1];
    if (outSide <= 0 || outRun <= 0) continue;
    const eps = 1e-3;
    const was = {
      side: Math.abs(across(prev)) >= b.w / 2 + r - eps,
      run: Math.abs(along(prev)) >= b.d / 2 + r - eps,
      up: prev[1] - r >= top - eps,
    };
    const any = was.side || was.run || was.up;
    const cost = (ok: boolean, d: number) => (!any || ok ? d : Infinity);
    const s = cost(was.side, outSide),
      u = cost(was.up, up),
      n = cost(was.run, outRun);
    if (u <= s && u <= n) p[1] = top + r;
    else if (s <= n) {
      const k = Math.sign(side || 1) * outSide;
      if (b.cross) p[2] += k;
      else p[0] += k;
    } else {
      const k = Math.sign(run || 1) * outRun;
      if (b.cross) p[0] += k;
      else p[2] += k;
    }
  }
}
