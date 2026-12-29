import type { Player, Point } from "./controller";
import type { Combat } from "./combat";
import { solids, type Box } from "./world";
import { holds, reachUp } from "./holds";

// Line segments for the visual debugging layers, worked out from gameplay
// state without the renderer so they can be unit tested. The renderer
// draws whatever this returns, one colour per layer.
export const layers = [
  "colliders",
  "rays",
  "casts",
  "navigation",
  "ledges",
  "sockets",
  "detection",
  "chunks",
] as const;
export type Layer = (typeof layers)[number];
export const layerNames: Record<Layer, string> = {
  colliders: "Physics colliders",
  rays: "Raycasts",
  casts: "Shape casts",
  navigation: "Navigation",
  ledges: "Ledges and climbable surfaces",
  sockets: "Construction sockets",
  detection: "Enemy detection areas",
  chunks: "World chunk boundaries",
};
export const colours: Record<Layer, string> = {
  colliders: "#5cf27c",
  rays: "#ff5d5d",
  casts: "#57c7ff",
  navigation: "#ffcf70",
  ledges: "#ff8af0",
  sockets: "#ffffff",
  detection: "#ff9a3d",
  chunks: "#b18cff",
};
export type Segment = [Point, Point];
export type Shapes = Partial<Record<Layer, Segment[]>>;

const pt = (x: number, y: number, z: number): Point => ({ x, y, z });
// The eight corners of a box in the world, with the same rotation the
// renderer and the collision code give it: tipped about x by `angle`,
// then turned a quarter about y when `cross` is set.
export function corners(b: Box): Point[] {
  const c = Math.cos(b.angle),
    s = Math.sin(b.angle);
  const out: Point[] = [];
  for (const x of [-b.w / 2, b.w / 2])
    for (const y of [-b.h / 2, b.h / 2])
      for (const z of [-b.d / 2, b.d / 2]) {
        const ty = y * c - z * s,
          tz = y * s + z * c;
        out.push(
          b.cross
            ? pt(b.x + tz, b.y + ty, b.z + x)
            : pt(b.x + x, b.y + ty, b.z + tz),
        );
      }
  return out;
}
// The twelve edges of a box.
export function boxEdges(b: Box): Segment[] {
  const k = corners(b),
    out: Segment[] = [];
  for (let i = 0; i < 8; i++)
    for (const bit of [1, 2, 4]) if (!(i & bit)) out.push([k[i], k[i | bit]]);
  return out;
}
const near = (b: { x: number; z: number }, p: Point, r: number) =>
  Math.abs(b.x - p.x) < r && Math.abs(b.z - p.z) < r;
// Boxes with a hold the hands could reach from where the player stands.
export function climbable(p: Point, radius = 12) {
  return solids.filter(
    (b) =>
      b.w < 100 &&
      b.d < 100 &&
      near(b, p, radius + Math.max(b.w, b.d) / 2) &&
      holds(b).some((h) => h - p.y >= 0.31 && h - p.y <= reachUp),
  );
}
// Every hold on a box, as a ring of four edges at its height.
function ring(b: Box, h: number): Segment[] {
  // Corners of a flat box: 0, 1, 4 and 5 are the four at y = h.
  const k = corners({ ...b, y: h, h: 0 });
  return [
    [k[0], k[1]],
    [k[1], k[5]],
    [k[5], k[4]],
    [k[4], k[0]],
  ];
}
// A flat cross for a point.
const mark = (p: Point, r = 0.25): Segment[] => [
  [pt(p.x - r, p.y, p.z), pt(p.x + r, p.y, p.z)],
  [pt(p.x, p.y, p.z - r), pt(p.x, p.y, p.z + r)],
  [pt(p.x, p.y, p.z), pt(p.x, p.y + r * 2, p.z)],
];
export const sightHalfAngle = Math.acos(0.48);
// The area an agent can see the player in: a fan of rays out to its view
// range, shorter when the player is crouched. Matches Patrol.canSee.
export function cone(
  at: Point,
  yaw: number,
  range: number,
  steps = 8,
): Segment[] {
  const y = at.y + 0.1,
    out: Segment[] = [],
    rim: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = yaw - sightHalfAngle + (2 * sightHalfAngle * i) / steps;
    rim.push(pt(at.x + Math.sin(a) * range, y, at.z + Math.cos(a) * range));
  }
  const centre = pt(at.x, y, at.z);
  out.push([centre, rim[0]], [centre, rim[steps]]);
  for (let i = 0; i < steps; i++) out.push([rim[i], rim[i + 1]]);
  return out;
}
export const chunkSize = 32;
// The chunk grid around the player, out to `reach` chunks each way.
export function chunkLines(p: Point, reach = 2): Segment[] {
  const cx = Math.floor(p.x / chunkSize),
    cz = Math.floor(p.z / chunkSize),
    lo = -reach,
    hi = reach + 1,
    y = 0.06,
    out: Segment[] = [];
  for (let i = lo; i <= hi; i++) {
    const x = (cx + i) * chunkSize,
      z = (cz + i) * chunkSize;
    out.push(
      [pt(x, y, (cz + lo) * chunkSize), pt(x, y, (cz + hi) * chunkSize)],
      [pt((cx + lo) * chunkSize, y, z), pt((cx + hi) * chunkSize, y, z)],
    );
  }
  return out;
}
export type DebugInput = {
  p: Player;
  eye: Point;
  combat: Combat;
  // Rays cast since the last drawing.
  rays: Segment[];
  // Navigation links near the player, from Navigation.around.
  links?: Segment[];
  radius?: number;
};
export function collect(on: ReadonlySet<Layer>, input: DebugInput): Shapes {
  const { p, eye, combat } = input,
    r = input.radius ?? 24,
    out: Shapes = {};
  const agents = combat.patrol?.agents.filter((a) => a.target.hp) ?? [];
  if (on.has("colliders")) {
    const bodies = solids.filter(
      (b) => b.w < 100 && b.d < 100 && near(b, p, r + Math.max(b.w, b.d) / 2),
    );
    for (const t of combat.targets)
      if (t.hp && !bodies.includes(t.body) && near(t.body, p, r))
        bodies.push(t.body);
    out.colliders = bodies.flatMap(boxEdges);
  }
  if (on.has("rays")) out.rays = input.rays.slice(-400);
  if (on.has("casts")) {
    // The camera boom is swept against every box, and the player is a
    // box of radius 0.32 swept by the controller.
    const head = pt(p.x, p.y + p.height * 0.68, p.z);
    out.casts = [
      [head, eye],
      ...boxEdges({
        x: p.x,
        y: p.y + p.height / 2,
        z: p.z,
        w: 0.64,
        h: p.height,
        d: 0.64,
        colour: "",
        angle: 0,
      }),
    ];
  }
  if (on.has("navigation")) {
    const lines: Segment[] = [...(input.links ?? [])];
    for (const a of agents) {
      let from: Point = a.pos;
      for (const n of a.path) {
        const to = pt(n.x, n.y + 0.15, n.z);
        lines.push([pt(from.x, from.y + 0.15, from.z), to]);
        from = n;
      }
    }
    out.navigation = lines;
  }
  // Holds on everything near: the ledges a climber can use.
  if (on.has("ledges"))
    out.ledges = solids
      .filter(
        (b) =>
          b.w < 100 && b.d < 100 && near(b, p, r / 2 + Math.max(b.w, b.d) / 2),
      )
      .flatMap((b) => holds(b).flatMap((h) => ring(b, h)));
  if (on.has("sockets")) {
    const b = combat.build;
    out.sockets = b.pieces
      .filter((s) => near(s, p, r))
      .flatMap((s) => b.sockets(s).flatMap((k) => mark(k)));
    if (b.active && b.draft) out.sockets.push(...mark(b.draft, 0.6));
  }
  if (on.has("detection")) {
    const crouched = p.height < 1.5,
      sight = combat.conditions.sight;
    out.detection = agents
      .filter((a) => a.role !== "Civilian" && near(a.pos, p, r * 2))
      .flatMap((a) =>
        cone(
          a.pos,
          a.yaw + a.gaze,
          (a.role === "Elite" ? 20 : 16) * sight * (crouched ? 0.62 : 1),
        ),
      );
  }
  if (on.has("chunks")) out.chunks = chunkLines(p);
  return out;
}
export const count = (s: Shapes) =>
  Object.values(s).reduce((n, list) => n + (list?.length ?? 0), 0);
