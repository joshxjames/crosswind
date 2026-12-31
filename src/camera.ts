import { solids } from "./world";
import type { Player, Point } from "./controller";
import { roomAt } from "./interiors";
import { terrainAt } from "./terrain";

// How far the view can pitch, in radians (positive looks down): nearly
// straight up and well down. The body follows the pitch only within
// `bodyPitch`, so the archer does not fold backwards to look at the sky.
export const lookPitch = { up: -1.3, down: 1.15 };
// Past this the camera stops swinging lower and only tilts its view up,
// so the player stays in the bottom of the frame against the sky.
export const boomPitch = -0.3;
export const bodyPitch = { up: -0.6, down: 1.15 };
// Looking up swings the camera low behind the player. Roofs and other
// solids already stop the boom; the open ground (y = 0) has no box, so the
// camera never sinks below this height and slides in along the boom instead.
export const cameraFloor = 0.3;
// The longest boom inside a building (src/interiors.ts).
export const indoorDistance = 3;

// Intersect the entire boom with padded boxes in each obstacle's local frame.
export function camera(
  p: Player,
  yaw: number,
  pitch: number,
  distance = 6,
  shoulder = 0,
  lag: Point = { x: 0, y: 0, z: 0 },
) {
  const start = { x: p.x, y: p.y + p.height * 0.68, z: p.z };
  pitch = Math.max(boomPitch, pitch);
  const dx =
    lag.x -
    distance * Math.sin(yaw) * Math.cos(pitch) +
    shoulder * Math.cos(yaw);
  const dy = lag.y + distance * Math.sin(pitch);
  const dz =
    lag.z -
    distance * Math.cos(yaw) * Math.cos(pitch) -
    shoulder * Math.sin(yaw);
  let reach = 1;
  for (const b of solids) {
    const c = Math.cos(b.angle),
      s = Math.sin(b.angle);
    const y = start.y - b.y,
      z = b.cross ? start.x - b.x : start.z - b.z,
      run = b.cross ? dx : dz;
    let near = 0,
      far = reach;
    for (const [origin, dir, size] of [
      [b.cross ? start.z - b.z : start.x - b.x, b.cross ? dz : dx, b.w],
      [y * c + z * s, dy * c + run * s, b.h],
      [z * c - y * s, run * c - dy * s, b.d],
    ]) {
      const half = size / 2 + 0.19;
      if (Math.abs(dir) < 1e-7) {
        if (Math.abs(origin) > half) {
          far = -1;
          break;
        }
        continue;
      }
      const a = (-half - origin) / dir,
        bound = (half - origin) / dir;
      near = Math.max(near, Math.min(a, bound));
      far = Math.min(far, Math.max(a, bound));
    }
    if (near <= far) reach = near;
  }
  if (
    dy < 0 &&
    start.y > cameraFloor &&
    start.y + dy * reach < cameraFloor &&
    terrainAt(start.x, start.z) === -Infinity
  )
    reach = Math.max(0.05, (start.y - cameraFloor) / -dy);
  // Out in the country the hills and the river bed stop it the same way:
  // the boom comes in until its end clears the ground.
  const clear = (k: number) =>
    start.y + dy * k >=
    terrainAt(start.x + dx * k, start.z + dz * k) + cameraFloor;
  if (!clear(reach) && clear(0)) {
    let lo = 0,
      hi = reach;
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2;
      if (clear(mid)) lo = mid;
      else hi = mid;
    }
    reach = Math.max(0.05, lo);
  }
  return {
    x: start.x + dx * reach,
    y: start.y + dy * reach,
    z: start.z + dz * reach,
  };
}
// Mouse movement for looking without pointer lock. Browsers report
// movementX/Y for a free pointer too, but some embedded views leave them at
// zero, so fall back to the change in position since the last event.
export function mouseDelta(
  e: {
    movementX?: number;
    movementY?: number;
    clientX: number;
    clientY: number;
  },
  last: { x: number; y: number },
) {
  const dx = e.movementX || 0,
    dy = e.movementY || 0;
  if (dx || dy) return { dx, dy };
  return { dx: e.clientX - last.x, dy: e.clientY - last.y };
}
// A free cursor halts at the window edge and stops reporting movement.
// While it rests within margin pixels of the edge it last moved towards,
// the camera keeps turning that way. Returns -1, 0 or 1.
export function edgePush(at: number, size: number, push: number, margin = 4) {
  if (!(size > 0) || at < 0) return 0;
  if (push < 0 && at <= margin) return -1;
  if (push > 0 && at >= size - 1 - margin) return 1;
  return 0;
}
// The direction through a point on screen. nx and ny run from -1 at the
// left and bottom to 1 at the right and top; fov is the vertical field of
// view in degrees. Returns the yaw and pitch of that ray, matching the
// camera's convention (pitch positive looks down).
export function through(
  nx: number,
  ny: number,
  yaw: number,
  pitch: number,
  fov: number,
  aspect: number,
) {
  const k = Math.tan((fov * Math.PI) / 360),
    a = nx * k * aspect,
    b = ny * k;
  const c = Math.cos(pitch),
    s = Math.sin(pitch);
  const x1 = a,
    y1 = b * c - s,
    z1 = b * s + c;
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const wx = x1 * cy + z1 * sy,
    wz = -x1 * sy + z1 * cy;
  return {
    yaw: Math.atan2(wx, wz),
    pitch: -Math.atan2(y1, Math.hypot(wx, wz)),
  };
}
export function edgeTurn(x: number, width: number, band = 0.1) {
  const margin = width * band;
  if (!(margin > 0) || x < 0 || x > width) return 0;
  if (x < margin) return -(1 - x / margin);
  if (x > width - margin) return 1 - (width - x) / margin;
  return 0;
}
export class Rig {
  distance = 5;
  shoulder = 1;
  zoom = 5;
  offset = 0.45;
  restingOffset = 0.45;
  field = 65;
  // Closer in and further over the shoulder, while the player talks to
  // somebody (src/parley.ts), so that both can be seen.
  talking = false;
  // How far into the saddle the player is: the view rises and draws back.
  riding = 0;
  lag = { x: 0, y: 0, z: 0 };
  // Camera shake from blasts: a sharp kick that dies away. `jolt` is the
  // turn it adds to the view this frame, in radians.
  jolt = { yaw: 0, pitch: 0 };
  // A steady tremble held while it is set, as when drowning
  // (src/airVeil.ts), under any blast's kick.
  strain = 0;
  private tremor = 0;
  private clock = 0;
  private kicks: { in: number; k: number }[] = [];
  // Shake by `k`, 0 to 1, after `delay` seconds (the blast wave's travel).
  kick(k: number, delay = 0) {
    if (k > 0.005) this.kicks.push({ in: delay, k });
  }
  private quake(seconds: number) {
    this.clock += seconds;
    this.kicks = this.kicks.filter((q) => {
      q.in -= seconds;
      if (q.in > 0) return true;
      this.tremor = Math.min(1.2, Math.max(this.tremor, q.k) + q.k * 0.3);
      return false;
    });
    this.tremor *= Math.exp(-4.2 * seconds);
    if (this.tremor < 0.002) this.tremor = 0;
    const a = Math.max(this.tremor, this.strain),
      t = this.clock;
    this.jolt.pitch =
      a * 0.045 * (Math.sin(t * 53) + 0.5 * Math.sin(t * 97 + 0.7));
    this.jolt.yaw =
      a * 0.03 * (Math.sin(t * 61 + 1.3) + 0.4 * Math.sin(t * 89));
    return a * 0.07 * Math.sin(t * 71 + 2.1);
  }
  follow(
    p: Player,
    yaw: number,
    pitch: number,
    aim: boolean,
    fov: number,
    seconds: number,
  ) {
    const blend = 1 - Math.exp(-12 * seconds);
    // Indoors the boom pulls in, so the walls and the ceiling, which stop
    // it anyway, do not leave it pressed against the back of the head.
    const room = roomAt(p),
      reach = room ? Math.min(this.distance, indoorDistance) : this.distance;
    this.riding += (+(p.tr.action === "Ride") - this.riding) * blend * 0.3;
    const galloping = p.state === "Ride" && Math.hypot(p.vx, p.vz) > 10 ? 1 : 0;
    this.zoom +=
      ((aim
        ? 2.45
        : this.talking && this.riding < 0.5
          ? Math.min(3.1, reach)
          : reach +
            (p.state === "Sprint" && !room ? 0.65 : 0) +
            (room ? 0 : this.riding * 1.5 + galloping * 0.6)) -
        this.zoom) *
      blend;
    this.offset +=
      (this.shoulder * (aim ? 0.75 : this.talking ? 0.85 : this.restingOffset) -
        this.offset) *
      blend *
      (this.talking ? 0.4 : 1);
    this.field +=
      (fov +
        (aim
          ? -18
          : this.talking
            ? -7
            : p.state === "Sprint"
              ? 6
              : galloping * 9) -
        this.field) *
      blend;
    this.lag.x += (-p.vx * 0.04 - this.lag.x) * blend;
    this.lag.z += (-p.vz * 0.04 - this.lag.z) * blend;
    this.lag.y +=
      (Math.max(-0.35, Math.min(0.35, -p.vy * 0.04)) - this.lag.y) * blend;
    const bob = this.quake(seconds),
      eye = camera(p, yaw, pitch, this.zoom, this.offset, {
        ...this.lag,
        y: this.lag.y + this.riding * 0.75,
      });
    eye.y += bob;
    return eye;
  }
}
