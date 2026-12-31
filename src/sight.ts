import { Frustum, Matrix, Plane, Vector3, type Camera } from "@babylonjs/core";

// What the camera can see this frame, for anything that costs work to keep
// up: people and horses are posed, and those far off set out, only where they
// or their shadows can show. The world about the player stands ready whichever
// way they look (src/babylon.ts `stream`); this decides only what is kept
// moving there, and it is asked with the frame's own camera, so whatever a
// quick turn brings into view is posed in that same frame.
export class Sight {
  private planes = Array.from({ length: 6 }, () => new Plane(0, 0, 0, 0));
  private through = new Matrix();
  // The way the light falls, and how far a metre's height throws a shadow
  // sideways. No shadows, no reach.
  private light = new Vector3(0, -1, 0);
  private shaded = false;
  private known = false;
  // Everything counts as seen: while shaders build behind the loading screen,
  // so that whatever a turn of the head brings into view has its own ready.
  all = false;
  update(camera: Camera, light?: Vector3) {
    camera
      .getViewMatrix(true)
      .multiplyToRef(camera.getProjectionMatrix(true), this.through);
    Frustum.GetPlanesToRef(this.through, this.planes);
    this.shaded = !!light;
    if (light) this.light.copyFrom(light).normalize();
    this.known = true;
  }
  // Whether a ball at a point can be seen, or the shadow it throws on ground
  // up to `drop` metres below it. Before the first frame everything can.
  sees(x: number, y: number, z: number, r: number, drop = 0) {
    if (!this.known || this.all) return true;
    const run =
        this.shaded && drop
          ? Math.min(30, (drop + r) / Math.max(0.05, -this.light.y))
          : 0,
      ex = x + this.light.x * run,
      ey = y + this.light.y * run,
      ez = z + this.light.z * run;
    for (const p of this.planes) {
      const { normal: n, d } = p;
      if (
        n.x * x + n.y * y + n.z * z + d < -r &&
        n.x * ex + n.y * ey + n.z * ez + d < -r
      )
        return false;
    }
    return true;
  }
  // The same for someone or something standing at a point, up to `height` tall:
  // itself, its shadow on the street or roof below, or its image in water,
  // which lies as far under the surface as it stands over it.
  shows(at: { x: number; y: number; z: number }, height: number, r: number) {
    const mid = at.y + height / 2;
    return (
      this.sees(
        at.x,
        mid,
        at.z,
        r,
        height / 2 + Math.max(0, Math.min(12, at.y)),
      ) || this.sees(at.x, mid - height - 5, at.z, r + 3)
    );
  }
}
// The one the game's drawing shares.
export const sight = new Sight();
