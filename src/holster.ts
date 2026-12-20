import {
  conjugate,
  euler,
  fromAxes,
  handShape,
  index,
  multiply,
  nlerp,
  reach,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Solved,
  type Vec,
} from "./skeleton";
import { sheathTuning, type Carried } from "./sling";
import {
  across,
  cast,
  follow,
  kept,
  lift,
  of,
  pinned,
  figureSurface,
  type Pinned,
  type Spot,
  type Surface,
} from "./surface";
import { figureGeometry, outfits } from "./figure";

// The sword's scabbard and the dagger's sheath, and the hand that puts each
// blade away and draws it again. Pure: the renderer places the meshes and
// the blade from what this works out, and the tests check it.
//
// A blade model has its grip at the origin and its point along +Z; the
// sheaths are made the same way, so a blade sits home when its frame is the
// sheath's. A sheath's own X is across the blade, its Y out from the body
// it lies on.
export type Blade = Exclude<Carried, "bow">;
// Blades sit angled in the fist: the blade's turn is the hand's times this.
export const fist = euler(38);
// The grip in the hand's frame, from the hand joint.
export const palmGrip: Vec = [0, -0.07, 0.02];
// The sheaths, for the 1.81 m reference figure: `length` from the mouth,
// `guard` where the blade's frame starts along its own +Z (the grip, where
// the hand holds it, is that far out of the mouth), `width` and `thick`
// across it, `hilt` how far the hilt reaches back from the grip and `grip`
// how far out round it.
export const sheaths = {
  sword: {
    length: 1.1,
    guard: 0.085,
    width: 0.064,
    thick: 0.03,
    hilt: 0.24,
    grip: 0.022,
  },
  dagger: {
    length: 0.42,
    guard: 0.06,
    width: 0.042,
    thick: 0.028,
    hilt: 0.15,
    // The rondel discs.
    grip: 0.036,
  },
};
// Where the sheaths are worn, fitted to each figure's own surface (src/
// surface.ts) standing at rest:
//  - The sword lies flat on the back on its baldric, its hilt up behind the
//    right shoulder and the scabbard running down across the back to the
//    left of the waist, `lean` degrees off upright. Across the back both arms
//    and legs swing clear of it, it reads from behind, and the draw goes up
//    over the shoulder. It is fitted as a straight edge laid on the back down
//    the line from `mouth` (in the reference figure's metres, across from the
//    spine and down from the neck): as near the clothing as it can lie
//    along the length it touches, `bed` off it for the strap under it.
//  - The dagger hangs on the right hip from a short strap on the belt, just
//    forward of the side seam, its point down and `tilt` degrees back, laid
//    flat on the hip and thigh the same way.
export const wearing = {
  sword: {
    lean: 30,
    mouth: [0.12, -0.09] as const,
    bed: 0.007,
    behind: 0.1,
    seat: 0.03,
    span: 0.34,
    leans: [27, 30, 33],
    across: [0.08, 0.12, 0.16],
    drop: [-0.06, -0.09, -0.12],
  },
  dagger: {
    tilt: 12,
    mouth: [0.03, 0] as const,
    bed: 0.004,
    flush: 0.12,
    thigh: 0.03,
  },
};
// A sheath fitted to a figure: three points the body carries, on its axis
// at the mouth (`a`) and further down it (`b`), and out from `a` along its
// Y (`c`). `band` is how far down from the mouth the baldric holds it.
export type Fit = { a: Pinned; b: Pinned; c: Pinned; band: number };
export type Fits = { [blade in Blade]: Fit } & {
  // How far out from its bones the arm reaches, sleeves, bracers and
  // gloves and all: for the upper arm, the forearm and the hand, at four
  // places down each.
  arms: number[][];
};
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec) => times(a, 1 / (Math.hypot(...a) || 1));
const trunk = [index.Hips, index.Spine, index.Chest, index.Neck];
// The straight edge `a + b u` (u along the line, v out from the body)
// that clears every sample by its `clear` and lies nearest the samples
// that count, measured square to it: the worst of those nearest, less the
// clearance.
function edge(samples: { u: number; v: number; clear: number; on: boolean }[]) {
  let best = { a: 0, b: 0, gap: Infinity };
  const on = samples.filter((p) => p.on);
  for (let b = -0.6; b <= 0.6; b += 0.003) {
    let a = -Infinity;
    for (const p of samples) a = Math.max(a, p.v + p.clear - b * p.u);
    let gap = 0;
    for (const p of on) {
      const v = a + b * p.u;
      let near = Infinity;
      for (const q of samples)
        if (Math.abs(q.u - p.u) < 0.12)
          near = Math.min(near, Math.hypot(q.u - p.u, q.v - v) - p.clear);
      gap = Math.max(gap, near);
    }
    if (gap < best.gap) best = { a, b, gap };
  }
  return best;
}
// The sheaths fitted to a figure's surface.
export function fitSheaths(
  s: Surface,
  rig: Rig,
): Fits & { plane: Plane; gap: number; chosen: number[] } {
  const k = rig.scale,
    neck = s.restAt[index.Neck],
    hips = s.restAt[index.Hips];
  // The sword: a line down the back, sampled from behind, tried at a few
  // leans and places for the one that lies flattest on this figure.
  const w = wearing.sword,
    sw = sheaths.sword;
  const back = kept(
    s,
    of(s, [
      ...trunk,
      index.LeftUpperArm,
      index.RightUpperArm,
      index.LeftUpperLeg,
      index.RightUpperLeg,
    ]),
  );
  const out: Vec = [0, 0, -1];
  const tryLine = (leanDeg: number, mx: number, my: number) => {
    const lean = (leanDeg * Math.PI) / 180;
    const down: Vec = [-Math.sin(lean), -Math.cos(lean), 0];
    const top: Vec = [mx * k, neck[1] + my * k, 0];
    const list = across(s, back, top, cross(down, out), 0.002);
    const along: { u: number; v: number; clear: number; on: boolean }[] = [],
      spots: Spot[] = [];
    for (let u = 0; u <= sw.guard + sw.length; u += 0.015) {
      const p = add(top, times(down, u));
      const hit = cast(s, [p[0], p[1], -1], [0, 0, 1], list);
      if (!hit) continue;
      const body = trunk.includes(hit.spot.joints[0]);
      // The back counts where it faces back; legs and flanks are only
      // cleared, the legs by enough for them to swing.
      along.push({
        u,
        v: -hit.spot.rest[2],
        clear: sw.thick / 2 + w.bed + (body ? 0 : w.seat),
        on: (body || w.seat < 0.02) && hit.normal[2] < -0.5,
      });
      spots.push(hit.spot);
    }
    const first = along.findIndex((p) => p.on),
      last = along.reduce((m, p, i) => (p.on ? i : m), -1);
    // The point stays behind the hips, hanging down the back of the left
    // hip rather than coming round the side.
    const fit = edge([
      ...along,
      {
        u: sw.guard + sw.length,
        v: w.behind * k - hips[2],
        clear: 0,
        on: false,
      },
    ]);
    // Long enough across the back to read as lying on it.
    const span = first < 0 ? 0 : along[last].u - along[first].u;
    return {
      ...fit,
      lean: leanDeg,
      mx,
      my,
      span,
      // And across to the left of the waist, for the baldric to go round
      // the left hip.
      score:
        fit.gap +
        Math.max(0, w.span * k - span) +
        (top[0] -
          ((top[1] - hips[1] - 0.1 * k) / Math.cos(lean)) * Math.sin(lean) >
        -0.1 * k
          ? 1
          : 0),
      down,
      top,
      along,
      spots,
      first,
      last,
    };
  };
  let line = tryLine(w.lean, w.mouth[0], w.mouth[1]);
  for (const lean of w.leans)
    for (const mx of w.across)
      for (const my of w.drop) {
        const next = tryLine(lean, mx, my);
        if (next.first >= 0 && next.score < line.score - 0.002) line = next;
      }
  const { down, top, along, spots, first, last } = line;
  const axis = (u: number) =>
    add(add(top, times(down, u)), times(out, line.a + line.b * u));
  const z = unit(add(down, times(out, line.b))),
    y = unit(sub(out, times(z, dot(out, z))));
  const pin = (i: number, at: Vec) =>
    pinned(s, lift(s, spots[i], sub(at, spots[i].rest)));
  const a = axis(0),
    b = axis(along[last].u);
  const sword: Fit = {
    a: pin(first, a),
    b: pin(last, b),
    c: pin(first, add(a, times(y, 0.1))),
    // The baldric goes round the body where the scabbard leaves the back.
    band: along[last].u / dot(down, z),
  };
  // The dagger: a line down the right hip, sampled from the side.
  const d = wearing.dagger,
    dk = sheaths.dagger;
  const tilt = (d.tilt * Math.PI) / 180;
  const fall: Vec = [0, -Math.cos(tilt), -Math.sin(tilt)],
    side: Vec = [1, 0, 0];
  const mouth: Vec = [0, hips[1] + d.mouth[0] * k, hips[2] + d.mouth[1] * k];
  const hip = kept(s, of(s, [index.Hips, index.Spine, index.RightUpperLeg]));
  const lateral: typeof along = [];
  for (let u = -dk.guard; u <= dk.length; u += 0.01) {
    const p = add(mouth, times(fall, u));
    const hit = cast(s, [1, p[1], p[2]], [-1, 0, 0], hip);
    if (!hit) continue;
    // Below the hip it hangs off the thigh, which swings under it.
    const thigh = hit.spot.joints[0] === index.RightUpperLeg && u > d.flush;
    lateral.push({
      u,
      v: hit.spot.rest[0],
      clear: dk.thick / 2 + d.bed + (thigh ? d.thigh : 0),
      on: u >= 0 && u <= d.flush,
    });
  }
  const lay = edge(lateral);
  const dz = unit(add(fall, times(side, lay.b))),
    dy = unit(sub(side, times(dz, dot(side, dz))));
  const da = add(mouth, times(side, lay.a));
  const rigid = (at: Vec): Pinned => ({
    joints: [index.Hips],
    weights: [1],
    locals: [sub(at, hips)],
  });
  const dagger: Fit = {
    a: rigid(da),
    b: rigid(add(da, times(dz, 0.3 * k))),
    c: rigid(add(da, times(dy, 0.1))),
    band: 0,
  };
  return {
    sword,
    dagger,
    arms: armReach(s, rig),
    gap: line.gap,
    chosen: [line.lean, line.mx, line.my, line.span],
    // The plane the baldric goes round the body in: through the scabbard's
    // axis, square to its width.
    plane: { at: a, normal: cross(y, z), along: z, out: y },
  };
}
export type Plane = { at: Vec; normal: Vec; along: Vec; out: Vec };
// How far out from its bones each part of the arms reaches at rest, the
// furthest but a few vertices, along the bars `armBars` makes of them.
function armReach(s: Surface, rig: Rig) {
  const at = s.restAt;
  const parts = [-1, 1].map((side) => {
    const [u, l, h] =
      side < 0
        ? [index.LeftUpperArm, index.LeftLowerArm, index.LeftHand]
        : [index.RightUpperArm, index.RightLowerArm, index.RightHand];
    const tips = add(at[h], times(handShape(rig, side).knuckle, 1.9));
    return [
      { bone: u, a: add(at[u], times(sub(at[l], at[u]), 0.4)), b: at[l] },
      { bone: l, a: at[l], b: at[h] },
      { bone: h, a: at[h], b: tips },
    ];
  });
  return [0, 1, 2].map((part) => {
    const far: number[][] = [[], [], [], []];
    for (const side of parts) {
      const { bone, a, b } = side[part];
      s.bone.forEach((j, v) => {
        if (j !== bone) return;
        const p: Vec = [s.rest[v * 3], s.rest[v * 3 + 1], s.rest[v * 3 + 2]];
        // The top of the upper arm is the shoulder's.
        if (part === 0 && dot(sub(p, a), sub(b, a)) < 0) return;
        const k = nearT(p, a, b);
        far[Math.min(3, Math.floor(k * 4))].push(
          Math.hypot(...sub(p, add(a, times(sub(b, a), k)))),
        );
      });
    }
    return far.map((bin) => {
      bin.sort((x, y) => x - y);
      return bin[Math.floor(bin.length * 0.98)] ?? 0.05;
    });
  });
}
// Figures with no surface of their own to fit to wear the sheaths as the
// generated figure of their height does.
const generated = new WeakMap<Rig, Fits>();
export function defaultFits(rig: Rig) {
  let f = generated.get(rig);
  if (!f) {
    f = fitSheaths(figureSurface(rig, figureGeometry(rig, outfits.hero)), rig);
    generated.set(rig, f);
  }
  return f;
}
// The sheath's frame in character space for a figure posed as `solved`:
// where the blade's grip sits when it is home, and its turn.
export function seat(
  rig: Rig,
  solved: Solved,
  blade: Blade,
  fits: Fits = defaultFits(rig),
) {
  const f = fits[blade];
  const a = follow(f.a, solved),
    z = unit(sub(follow(f.b, solved), a)),
    c = sub(follow(f.c, solved), a),
    y = unit(sub(c, times(z, dot(c, z)))),
    turn = fromAxes(cross(y, z), y, z);
  return { at: sub(a, times(z, sheaths[blade].guard)), turn };
}
type Place = { at: Vec; turn: Quat };
const smooth = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};
const along = (m: Place, d: number): Place => {
  const off = rotate(m.turn, [0, 0, d]);
  return {
    at: [m.at[0] + off[0], m.at[1] + off[1], m.at[2] + off[2]],
    turn: m.turn,
  };
};
// The blade's place for a sheathing at `pos`: in the hand, carried to the
// mouth of the sheath with the point turned into it (an arm's pull out
// along the sheath), slid home along it, and left there.
export function bladePlacement(
  blade: Blade,
  pos: number,
  hand: Place,
  home: Place,
): Place {
  const t = sheathTuning;
  if (pos <= 0) return hand;
  if (pos >= t.seated) return home;
  const out = along(home, -t.pull[blade]);
  if (pos >= t.mouth)
    return along(
      home,
      -t.pull[blade] * (1 - smooth((pos - t.mouth) / (t.seated - t.mouth))),
    );
  const k = smooth(pos / t.mouth);
  return {
    at: hand.at.map((v, i) => v + (out.at[i] - v) * k) as Vec,
    turn: nlerp(hand.turn, out.turn, k),
  };
}
// How much the hand holds the hilt through a sheathing at `pos`: all the
// way to the seat, letting go after.
export function holding(pos: number) {
  const t = sheathTuning;
  if (pos <= 0) return 0;
  return 1 - smooth((pos - t.seated) / (t.release - t.seated));
}
// The blade held in the right hand of a figure posed as `solved`.
export function inHand(solved: Solved): Place {
  const turn = solved.turn[index.RightHand],
    at = solved.at[index.RightHand],
    grip = rotate(turn, palmGrip);
  return {
    at: [at[0] + grip[0], at[1] + grip[1], at[2] + grip[2]],
    turn: multiply(turn, fist),
  };
}
// The sheathed blade as segments to keep the arms off, each with how near
// an arm's bones may come: the hilt standing out of the mouth, and the
// sheath down from it.
export function sheathBars(home: Place, blade: Blade) {
  const k = sheaths[blade];
  const p = (d: number) => along(home, d).at;
  return [
    { a: p(-k.hilt), b: p(k.guard), radius: k.grip },
    { a: p(k.guard), b: p(k.guard + k.length), radius: k.width / 2 },
  ];
}
// How far along segment ab (0 to 1) its nearest point to p is.
function nearT(p: Vec, a: Vec, b: Vec) {
  const ab = sub(b, a);
  return Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
}
// An arm's reach at `t` along one of its bars.
const reachAt = (r: number[], t: number) => {
  const x = Math.max(0, Math.min(r.length - 1, t * r.length - 0.5)),
    i = Math.min(r.length - 2, Math.floor(x));
  return r[i] + (r[i + 1] - r[i]) * (x - i);
};
// The arm's bones as segments, from part way down the upper arm (nearer
// the shoulder it is the shoulder's, and swinging the arm cannot move it)
// to the finger tips.
function armBars(rig: Rig, s: Solved, side: number) {
  const [u, l, h] =
    side < 0
      ? [index.LeftUpperArm, index.LeftLowerArm, index.LeftHand]
      : [index.RightUpperArm, index.RightLowerArm, index.RightHand];
  const tips = add(
    s.at[h],
    rotate(s.turn[h], times(handShape(rig, side).knuckle, 1.9)),
  );
  return [
    [add(s.at[u], times(sub(s.at[l], s.at[u]), 0.4)), s.at[l]],
    [s.at[l], s.at[h]],
    [s.at[h], tips],
  ] as [Vec, Vec][];
}
// Keep the arms off a worn sheath: where an arm swinging past comes nearer
// than the bar and the arm's own reach (`arms`, from fitSheaths) allow, the
// upper arm swings out from it about the shoulder, by `weight` of what it
// needs, swinging out at most `wide` degrees and bending at most `bend`.
const wide = 18,
  bend = 24;
export function clearArms(
  rig: Rig,
  pose: Pose,
  bars: { a: Vec; b: Vec; radius: number }[],
  arms: number[][],
  weight = 1,
) {
  if (weight <= 0) return;
  for (const side of [-1, 1]) {
    const upper = side < 0 ? index.LeftUpperArm : index.RightUpperArm,
      lower = upper + 1;
    // Where the arm comes nearest, by how much too near, and which way out.
    const worst = (s: Solved) => {
      let w = { need: 0, at: s.at[upper], away: [0, 0, 0] as Vec, part: 0 };
      armBars(rig, s, side).forEach(([a, b], part) => {
        for (const bar of bars)
          for (let i = 0; i <= 8; i++) {
            const q = add(bar.a, times(sub(bar.b, bar.a), i / 8)),
              k = nearT(q, a, b),
              p = add(a, times(sub(b, a), k)),
              need =
                bar.radius +
                reachAt(arms[part], k) +
                0.006 -
                Math.hypot(...sub(p, q));
            if (need > w.need) w = { need, at: p, away: unit(sub(p, q)), part };
          }
      });
      return w;
    };
    // First the arm swings a little wide, no further than `wide`; then,
    // where the forearm still meets it, the elbow bends a little more, to
    // `bend`, carrying the hand over it.
    let left = (wide * Math.PI) / 180;
    for (let pass = 0; pass < 3 && left > 1e-4; pass++) {
      const s = solve(rig, pose),
        w = worst(s),
        lever = sub(w.at, s.at[upper]),
        r = Math.hypot(...lever),
        axis = unit(cross(lever, w.away));
      if (w.need <= 1e-4 || r < 0.05 || Math.hypot(...axis) < 0.5) break;
      const angle = Math.min(left, (w.need / r) * weight),
        h = Math.sin(angle / 2);
      left -= angle;
      const turn: Quat = [
        axis[0] * h,
        axis[1] * h,
        axis[2] * h,
        Math.cos(angle / 2),
      ];
      pose.q[upper] = multiply(
        conjugate(s.turn[index.Chest]),
        multiply(turn, s.turn[upper]),
      );
    }
    let flex = bend;
    for (let pass = 0; pass < 3 && flex > 1e-3; pass++) {
      const s = solve(rig, pose),
        w = worst(s);
      if (w.need <= 1e-4 || w.part === 0) break;
      // The forearm bends about the elbow's own X, negative to bend it.
      const hinge = rotate(s.turn[lower], [1, 0, 0]),
        moves = dot(cross(hinge, sub(w.at, s.at[lower])), w.away);
      if (moves > -0.02) break;
      const angle = Math.min(
        flex,
        ((w.need / -moves) * weight * 180) / Math.PI,
      );
      flex -= angle;
      pose.q[lower] = multiply(pose.q[lower], euler(-angle));
    }
  }
}
// Put the hand on the blade for a sheathing at `pos`, in place on `pose`:
// the right hand on the hilt wherever the blade is, its palm turned to it.
// With the blade home and let go, the arms swing clear of it. Says where
// the blade and the sheath are, in character space.
export function sheathHands(
  rig: Rig,
  pose: Pose,
  blade: Blade,
  pos: number,
  fits?: Fits,
) {
  const before = solve(rig, pose),
    home = seat(rig, before, blade, fits);
  const at = bladePlacement(blade, pos, inHand(before), home);
  const w = holding(pos);
  if (w > 0 && pos > 0) {
    const hand = multiply(at.turn, conjugate(fist)),
      grip = rotate(hand, palmGrip);
    const target: Vec = [
      at.at[0] - grip[0],
      at.at[1] - grip[1],
      at.at[2] - grip[2],
    ];
    // Up over the shoulder for the sword the elbow goes up and out; down
    // to the hip for the dagger it goes out and back.
    const pole: Vec = blade === "sword" ? [0.7, 0.5, 0.3] : [0.8, 0, -0.6];
    reach(rig, pose, index.RightHand, target, pole, w);
    const s = solve(rig, pose),
      local = multiply(conjugate(s.turn[index.RightLowerArm]), hand);
    pose.q[index.RightHand] = nlerp(pose.q[index.RightHand], local, w);
  }
  if (pos > 0 && w < 1)
    clearArms(
      rig,
      pose,
      sheathBars(home, blade),
      (fits ?? defaultFits(rig)).arms,
      1 - w,
    );
  return { blade: at, sheath: home };
}
