import { Animator, type Motion } from "../../src/animator";
import { BowForm, bowLine, stringFingers } from "../../src/bowForm";
import { solve, type Pose, type Rig, type Vec } from "../../src/skeleton";

// Test helpers without file access, shared with the pose viewer: the pose
// the game gives a bow clip and where the bow and arrow sit on it.

// The figure's pose with an upper-body clip held at a phase, aimed at a
// pitch, standing still: the animator and then the archer's form, as the
// renderer runs them, once the fades have settled. A `pull` below zero
// means no arrow on the string.
export function aimedPose(
  rig: Rig,
  upper: string,
  scrub: number,
  pitch = 0,
  pull = -1,
) {
  const a = new Animator(rig),
    form = new BowForm();
  const m: Motion = { state: "Idle", speed: 0, upper, scrub, pitch };
  const string = { arrow: pull >= 0, pull: Math.max(0, pull) };
  let pose: Pose = a.pose;
  for (let i = 0; i < 40; i++) {
    pose = a.update(1 / 60, m);
    form.apply(rig, pose, 1 / 60, upper, pitch, string);
  }
  return pose;
}
const along = (a: Vec, b: Vec, t: number): Vec => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
// The nocked arrow, the string fingers and the grip for a pose.
export function bowPoints(rig: Rig, pose: Pose, pitch: number, pull: number) {
  const s = solve(rig, pose);
  const { grip, nock } = bowLine(rig, s, pitch, pull);
  const d = Math.hypot(grip[0] - nock[0], grip[1] - nock[1], grip[2] - nock[2]);
  // The shaft from the nock, 0.745 m long, sampled every 5 cm.
  const tip = along(nock, grip, 0.745 / d);
  return {
    grip,
    nock,
    fingers: stringFingers(rig, s),
    shaft: Array.from({ length: 16 }, (_, i) => along(nock, tip, i / 15)),
  };
}
