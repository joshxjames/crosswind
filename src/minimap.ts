import type { Point } from "./controller";
import { solids } from "./world";

// A round map in the corner that turns with the camera: the way you look
// is up. Everything within `reach` metres is drawn.
export const reach = 38;
export type Blip = { x: number; z: number; colour: string; edge?: boolean };
// Where a world point lands on a map of the given pixel size. Points past
// the rim are either dropped or, for waypoints, held on the rim.
export function project(
  p: Point,
  yaw: number,
  at: { x: number; z: number },
  size: number,
  hold = false,
) {
  const dx = at.x - p.x,
    dz = at.z - p.z,
    k = size / 2 / reach;
  let right = dx * Math.cos(yaw) - dz * Math.sin(yaw),
    ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const far = Math.hypot(right, ahead),
    rim = reach * 0.92;
  if (far > rim) {
    if (!hold) return;
    right *= rim / far;
    ahead *= rim / far;
  }
  return { x: size / 2 + right * k, y: size / 2 - ahead * k, far };
}
export function minimap() {
  const canvas = document.querySelector<HTMLCanvasElement>("#minimap")!,
    ctx = canvas.getContext("2d")!,
    size = canvas.width,
    half = size / 2,
    k = half / reach;
  let skip = 0;
  return (
    show: boolean,
    p: Point & { facing: number },
    yaw: number,
    blips: Blip[],
  ) => {
    if (canvas.hidden === show) canvas.hidden = !show;
    // Every third frame is often enough for a map.
    if (!show || skip++ % 3) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(half, half);
    ctx.rotate(-yaw);
    ctx.scale(k, -k);
    ctx.translate(-p.x, -p.z);
    for (const b of solids) {
      // Skip the ground, and anything out of range or far overhead.
      if (
        b.w >= 200 ||
        b.d >= 200 ||
        Math.abs(b.x - p.x) > reach + b.w / 2 ||
        Math.abs(b.z - p.z) > reach + b.d / 2 ||
        b.y - b.h / 2 > p.y + 6
      )
        continue;
      const top = b.y + b.h / 2;
      ctx.fillStyle = b.built
        ? "#cb854d"
        : top > p.y + 2.5
          ? "#6f8798"
          : top > p.y + 0.4
            ? "#4d6677"
            : "#33495a";
      const w = b.cross ? b.d : b.w,
        d = b.cross ? b.w : b.d;
      ctx.fillRect(b.x - w / 2, b.z - d / 2, w, d);
    }
    ctx.restore();
    for (const blip of blips) {
      const at = project(p, yaw, blip, size, blip.edge);
      if (!at) continue;
      ctx.fillStyle = blip.colour;
      ctx.beginPath();
      if (blip.edge) {
        ctx.moveTo(at.x, at.y - 6);
        ctx.lineTo(at.x + 5, at.y);
        ctx.lineTo(at.x, at.y + 6);
        ctx.lineTo(at.x - 5, at.y);
      } else ctx.arc(at.x, at.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // North marker on the rim.
    const north = project(p, yaw, { x: p.x, z: p.z + 1000 }, size, true)!;
    ctx.fillStyle = "#c6d4de";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("N", north.x, north.y);
    // The player, turned to where the body faces.
    ctx.translate(half, half);
    ctx.rotate(p.facing - yaw);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fillStyle = "#64ffe1";
    ctx.strokeStyle = "#102335";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fill();
  };
}
