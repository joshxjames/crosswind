import { expect, it } from "vitest";
import { index, solve, type Vec } from "../../src/skeleton";
import { bodies, clearance, probe } from "./bodyVolume";
import { aimedPose, bowPoints } from "./bowGeometry";

// The archer's form against the figures' own meshes: through every phase
// of the bow's moves and from aiming steeply up to steeply down, no arm
// goes into the body, the arrow stays clear of it, and the string hand is
// on the nock while there is an arrow on the string.

const pitches = [-0.5, -0.12, 0.3, 0.7, 1.15];
// Clips and phases, with how far the string is drawn (none: off it).
const phases: [string, number, number][] = [
  ["aim", 0, 0],
  ...[0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1].map(
    (t) => ["bowDraw", t, t] as [string, number, number],
  ),
  ["bowHold", 0, 1],
  ["bowHold", 0.5, 1],
  ...[0, 0.25, 0.5, 0.75].map(
    (t) => ["bowTremble", t, 1] as [string, number, number],
  ),
  ...["bowRelease", "bowQuickShot", "bowRunShot", "bowAirShot", "bowNock"]
    .flatMap((clip) =>
      [0, 0.05, 0.15, 0.3, 0.6, 0.75, 0.9].map((t) => [clip, t]),
    )
    .map(([clip, t]) => [clip, t, -1] as [string, number, number]),
];
// How deep, in metres, a part may go: the top of the arm presses into the
// side of the chest as skinned meshes do when an arm comes forward (arms
// straight out and 20 degrees in already go 4.4 cm into the peasant);
// the string hand rests against the jaw.
const allowed = (part: string) =>
  part === "arrow"
    ? 0.01
    : part.endsWith("Head")
      ? 0.04
      : part.startsWith("upperArm")
        ? 0.05
        : 0.03;
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

for (const body of bodies()) {
  it(`keeps ${body.name}'s arms and arrow out of the body through the draw`, () => {
    const pr = probe(body);
    const faults: string[] = [];
    for (const [clip, phase, pull] of phases)
      for (const pitch of pitches) {
        const pose = aimedPose(body.rig, clip, phase, pitch, pull);
        const where = `${clip}@${phase} pitch ${pitch}`;
        for (const [part, depth] of Object.entries(
          clearance(pr, pose, pitch, pull),
        ))
          if (depth > allowed(part))
            faults.push(`${where}: ${part} ${(depth * 100).toFixed(1)} cm`);
        if (pull < 0) continue;
        // The string fingers on the nock, the arrow between the hands.
        const { nock, fingers, grip } = bowPoints(body.rig, pose, pitch, pull);
        const gap = Math.hypot(...sub(nock, fingers));
        if (gap > 0.005)
          faults.push(`${where}: string hand ${(gap * 100).toFixed(1)} cm off`);
        if (pull < 1) continue;
        // Full draw: the bow arm out towards the mark, the drawing elbow
        // behind the nock and up level with the arrow.
        const s = solve(body.rig, pose);
        const aim: Vec = [0, -Math.sin(pitch), Math.cos(pitch)],
          up: Vec = [0, Math.cos(pitch), Math.sin(pitch)];
        const arm = sub(grip, s.at[index.RightUpperArm]);
        const off =
          (Math.acos(dot(arm, aim) / Math.hypot(...arm)) * 180) / Math.PI;
        if (off > 30)
          faults.push(`${where}: bow arm ${off.toFixed(0)} deg off`);
        const elbow = sub(s.at[index.LeftLowerArm], nock);
        if (-dot(elbow, aim) < 0.12)
          faults.push(`${where}: drawing elbow not behind the nock`);
        if (dot(elbow, up) < -0.1)
          faults.push(`${where}: drawing elbow dropped below the arrow`);
      }
    expect(faults).toEqual([]);
  }, 30000);
}
it("draws each figure as far as its arms reach, the nock to the jaw", () => {
  for (const body of bodies()) {
    const pose = aimedPose(body.rig, "bowHold", 0, 0, 1);
    const { nock, grip } = bowPoints(body.rig, pose, 0, 1);
    const s = solve(body.rig, pose);
    const draw = grip[2] - nock[2];
    // Within the arrow, and further than the string at rest.
    expect(draw, body.name).toBeGreaterThan(0.4);
    expect(draw, body.name).toBeLessThanOrEqual(0.7);
    // The nock comes back under the chin, not past the head.
    const head = s.at[index.Head];
    expect(Math.hypot(...sub(nock, head)), body.name).toBeLessThan(0.2);
    expect(nock[2], body.name).toBeGreaterThan(head[2]);
  }
});
