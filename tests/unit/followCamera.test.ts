import { it, expect } from "vitest";
import {
  follow,
  followStep,
  followTuning,
  looked,
  wrap,
  type Follow,
  type FollowInput,
} from "../../src/followCamera";

const T = followTuning,
  dt = 1 / 60;
// Run the follow for some seconds with the heading and speed held, and
// return the view it ends on.
function run(
  f: Follow,
  over: Partial<FollowInput> & { seconds: number },
): { yaw: number; pitch: number } {
  let yaw = over.yaw ?? 0,
    pitch = over.pitch ?? T.pitch;
  for (let i = 0; i < over.seconds / dt; i++)
    ({ yaw, pitch } = followStep(f, {
      heading: 0,
      speed: 6,
      aiming: false,
      held: false,
      dt,
      ...over,
      yaw,
      pitch,
    }));
  return { yaw, pitch };
}

it("swings behind a run, without overshooting", () => {
  const f = follow();
  let yaw = 0,
    most = 0;
  for (let i = 0; i < 240; i++) {
    yaw = followStep(f, {
      yaw,
      pitch: T.pitch,
      heading: 1,
      speed: 6,
      aiming: false,
      held: false,
      dt,
    }).yaw;
    most = Math.max(most, yaw);
  }
  // Within the dead zone of the heading, never past it.
  expect(Math.abs(1 - yaw)).toBeLessThanOrEqual(T.dead + 0.01);
  expect(most).toBeLessThanOrEqual(1);
});
it("eases in smoothly from rest, faster at a run than a walk", () => {
  const first = followStep(follow(), {
    yaw: 0,
    pitch: T.pitch,
    heading: 1,
    speed: 6,
    aiming: false,
    held: false,
    dt,
  }).yaw;
  // The first frame barely moves: no snap.
  expect(first).toBeGreaterThan(0);
  expect(first).toBeLessThan(0.01);
  const walking = run(follow(), { heading: 1, speed: 3, seconds: 0.5 }).yaw,
    running = run(follow(), { heading: 1, speed: 6, seconds: 0.5 }).yaw;
  expect(running).toBeGreaterThan(walking);
});
it("takes the short way round across a half turn", () => {
  // Facing just under +pi, heading just over -pi: a small turn up, not
  // nearly a whole one down.
  const { yaw } = run(follow(), {
    yaw: 3,
    heading: -3,
    seconds: 3,
  });
  expect(yaw).toBeGreaterThan(3);
  expect(Math.abs(wrap(yaw - -3))).toBeLessThanOrEqual(T.dead + 0.01);
  // And from far round the other side of the circle.
  const far = run(follow(), {
    yaw: -3 + 4 * Math.PI,
    heading: 3,
    seconds: 3,
  });
  expect(far.yaw).toBeLessThan(-3 + 4 * Math.PI);
  expect(Math.abs(wrap(far.yaw - 3))).toBeLessThanOrEqual(T.dead + 0.01);
});
it("stays put while standing still", () => {
  const f = follow();
  expect(
    run(f, { yaw: 0.4, pitch: 0.7, heading: 2, speed: 0, seconds: 2 }),
  ).toEqual({ yaw: 0.4, pitch: 0.7 });
});
it("comes to rest smoothly when the player stops", () => {
  const f = follow();
  const moving = run(f, { heading: 1.5, seconds: 0.4 }).yaw;
  expect(f.yawRate).toBeGreaterThan(0);
  const after = run(f, { yaw: moving, heading: 1.5, speed: 0, seconds: 1 });
  // It coasts on a little, then stops.
  expect(after.yaw).toBeGreaterThan(moving);
  expect(after.yaw - moving).toBeLessThan(0.3);
  const settled = run(f, { ...after, heading: 1.5, speed: 0, seconds: 1 });
  expect(settled.yaw).toBe(after.yaw);
});
it("ignores the wobble of a straight run", () => {
  const { yaw } = run(follow(), { heading: T.dead * 0.8, seconds: 2 });
  expect(yaw).toBe(0);
});
it("waits after a manual look, then takes over again", () => {
  const f = follow();
  looked(f);
  const waiting = run(f, { heading: 1, seconds: T.pause - 0.1 });
  expect(waiting.yaw).toBe(0);
  const after = run(f, { ...waiting, heading: 1, seconds: 2 });
  expect(after.yaw).toBeGreaterThan(0.8);
});
it("does not follow while aiming, and waits after the aim", () => {
  const f = follow();
  const aiming = run(f, { heading: 1, aiming: true, seconds: 2 });
  expect(aiming.yaw).toBe(0);
  const soon = run(f, { heading: 1, seconds: T.pause - 0.1 });
  expect(soon.yaw).toBe(0);
  expect(run(f, { heading: 1, seconds: 2 }).yaw).toBeGreaterThan(0.8);
});
it("leaves a climb or a wall run alone, and follows straight after", () => {
  const f = follow();
  expect(run(f, { heading: 1, held: true, seconds: 2 }).yaw).toBe(0);
  expect(run(f, { heading: 1, seconds: 0.5 }).yaw).toBeGreaterThan(0);
});
it("brings the pitch back to its rest while moving", () => {
  const f = follow();
  const { pitch } = run(f, { pitch: -0.4, heading: 0, seconds: 6 });
  expect(pitch).toBeCloseTo(T.pitch, 2);
});
it("does not swing round for a run straight at the camera", () => {
  const { yaw } = run(follow(), { heading: Math.PI, seconds: 3 });
  expect(yaw).toBe(0);
});
// The loop the stick makes: movement is camera relative, so the character
// heads off at the stick's angle from the view, and the view follows.
function steer(stick: number, seconds: number) {
  const f = follow();
  let yaw = 0,
    pitch = T.pitch,
    facing = 0;
  for (let i = 0; i < seconds / dt; i++) {
    // The character turns towards the stick at about 8 radians a second.
    const want = yaw + stick,
      turn = wrap(want - facing);
    facing += Math.sign(turn) * Math.min(Math.abs(turn), 8 * dt);
    ({ yaw, pitch } = followStep(f, {
      yaw,
      pitch,
      heading: facing,
      speed: 6,
      aiming: false,
      held: false,
      dt,
    }));
  }
  return yaw;
}
it("holds a straight run straight", () => {
  expect(steer(0, 10)).toBe(0);
});
it("turns a held sideways stick into a steady curve, not a spin", () => {
  const seconds = 10,
    yaw = steer(Math.PI / 2, seconds);
  // Round the curve, but no faster than the top rate.
  expect(yaw).toBeGreaterThan(1);
  expect(yaw / seconds).toBeLessThanOrEqual(T.runRate + 1e-6);
});
