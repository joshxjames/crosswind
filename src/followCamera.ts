// The touch screen's follow camera. Running with one thumb and turning the
// view with the other is hard on a phone, so while the player moves the
// view swings round behind the way they are going and settles back to a
// comfortable height, as mobile action games do. A drag on the right still
// looks round, and the follow waits a moment after it before taking over
// again. Pure maths, with no scene: src/main.ts feeds it each frame.
//
// Movement is camera relative, so with the stick held to one side the
// character turns away from the view, the view turns after it, and the two
// go round together. That is how the stick steers, but left unchecked it
// would spin on the spot, so the swing has a top rate (a wide, steady
// curve), dies away for a run straight at the camera, and ignores the few
// degrees of wobble in a straight run.

export const followTuning = {
  // Seconds: the time constant of the critically damped swing behind,
  // walking and at a run (and faster).
  walkTime: 0.5,
  runTime: 0.3,
  // Seconds the swing takes to die away once the player stops.
  stopTime: 0.2,
  // Metres a second: below `still` the view stays put; from `run` on the
  // swing is the run's.
  still: 0.6,
  walk: 3,
  run: 6,
  // The fastest swing, in radians a second, walking and running, with the
  // heading a quarter turn off (less nearer): a curve the stick can steer
  // round, not a spin.
  walkRate: 0.8,
  runRate: 1.2,
  // Off the heading by less than this, in radians (4 degrees), the view
  // does not chase it.
  dead: (4 * Math.PI) / 180,
  // Further off than this (100 degrees), as when running back at the
  // camera, the swing fades out, to nothing at a half turn.
  fade: (100 * Math.PI) / 180,
  // The resting pitch, radians down from level (a little above the
  // shoulder, looking slightly down), and its time constant in seconds.
  pitch: 0.3,
  pitchTime: 0.6,
  // Seconds the follow waits after a manual look or the end of an aim.
  pause: 1.5,
};

export type Follow = {
  // Radians a second the view is swinging at, round and up or down.
  yawRate: number;
  pitchRate: number;
  // Seconds since the player last looked or aimed by hand.
  quiet: number;
};
export const follow = (): Follow => ({
  yawRate: 0,
  pitchRate: 0,
  quiet: Infinity,
});

export type FollowInput = {
  yaw: number;
  pitch: number;
  // The way the player is going (radians, as atan2(vx, vz)) and how fast,
  // in metres a second along the ground.
  heading: number;
  speed: number;
  // Aiming a bow or a bomb, dragging the attack stick, or building: the
  // player is pointing the view, and the follow waits until after.
  aiming: boolean;
  // Climbing, hanging or wall running: the move takes the lead, so the
  // view is left alone until it ends.
  held: boolean;
  dt: number;
};

// An angle brought into -pi..pi.
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// The player looked round by hand: the follow lets go and waits.
export function looked(f: Follow) {
  f.quiet = 0;
  f.yawRate = f.pitchRate = 0;
}

// One critically damped step from 0 towards `gap`, its rate `rate`, time
// constant `time`. Returns the move made and the new rate.
function damp(gap: number, rate: number, time: number, dt: number) {
  const w = 1 / time,
    x = w * dt,
    // A close fit to e^-x that stays stable for any step.
    decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x),
    change = -gap,
    temp = (rate + w * change) * dt;
  return {
    move: gap + (change + temp) * decay,
    rate: (rate - w * temp) * decay,
  };
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

// One frame of the follow: the view's new yaw and pitch.
export function followStep(f: Follow, i: FollowInput) {
  const t = followTuning,
    dt = Math.max(0, i.dt);
  if (i.aiming) {
    looked(f);
    return { yaw: i.yaw, pitch: i.pitch };
  }
  f.quiet += dt;
  if (i.held || f.quiet < t.pause || !dt) {
    f.yawRate = f.pitchRate = 0;
    return { yaw: i.yaw, pitch: i.pitch };
  }
  const moving = i.speed >= t.still;
  // 0 at a walk, 1 at a run.
  const pace = clamp((i.speed - t.walk) / (t.run - t.walk), 0, 1);
  // How far the heading is off the view, less the dead zone, faded out
  // towards a half turn. Standing still there is nothing to chase.
  const off = wrap(i.heading - i.yaw),
    size = Math.abs(off),
    fade = clamp((Math.PI - size) / (Math.PI - t.fade), 0, 1),
    gap = moving ? Math.sign(off) * Math.max(0, size - t.dead) * fade : 0;
  const time = moving
      ? t.walkTime + (t.runTime - t.walkTime) * pace
      : t.stopTime,
    // A stick held on the diagonal turns gentler than one held sideways.
    most =
      (t.walkRate + (t.runRate - t.walkRate) * pace) *
      Math.max(0.35, Math.sin(Math.min(size, Math.PI / 2)));
  const turn = damp(gap, f.yawRate, time, dt);
  let move = turn.move;
  f.yawRate = turn.rate;
  if (Math.abs(move) > most * dt) {
    move = Math.sign(move) * most * dt;
    f.yawRate = clamp(f.yawRate, -most, most);
  }
  // A view at rest stays exactly put.
  if (!moving && Math.abs(f.yawRate) < 1e-3) {
    f.yawRate = 0;
    move = 0;
  }
  const tilt = damp(
    moving ? t.pitch - i.pitch : 0,
    f.pitchRate,
    moving ? t.pitchTime : t.stopTime,
    dt,
  );
  f.pitchRate = tilt.rate;
  let lift = tilt.move;
  if (!moving && Math.abs(f.pitchRate) < 1e-3) {
    f.pitchRate = 0;
    lift = 0;
  }
  // The yaw is not wrapped, so the view never jumps a whole turn.
  return { yaw: i.yaw + move, pitch: i.pitch + lift };
}
