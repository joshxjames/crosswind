import type { Player } from "./controller";
import type { Patrol, Agent } from "./patrol";
import { box, decor, solids } from "./world";
import { attention, label, specs, styleFor, type Kind } from "./takedown";

// Shrubs to hide in: about the yard, the patrol's streets, and in quiet
// corners all over the city, so there is one to run for in any chase.
export const cover = [
  [0, -7.25],
  [-3, -18],
  [12, -12],
  [5, 1],
  [61, 11],
  [67, 22],
  [61, 31],
  [72, 38],
  [-67, 60],
  [-61, 69],
  [-114, -110],
  [66, -118],
  [-118, -16],
  [28, 118],
  [-24, -104],
  [90, -52],
  [118, 84],
  [2, 62],
  [26, -70],
  [-30, 118],
  [-112, 96],
  [118, -2],
  [-112, 40],
  [76, 110],
  [-104, -62],
  [-70, -94],
  [-28, -58],
  [-32, 32],
];
export function plantCover() {
  for (const [x, z] of cover) {
    decor.push(box(x, 0.05, z, 3, 0.1, 2.4, "#4f5a3a"));
    for (let i = 0; i < 9; i++) {
      const h = 0.72 + (i % 3) * 0.17;
      for (const sign of [-1, 1])
        decor.push(
          box(
            x - 1.36 + i * 0.34,
            h / 2,
            z + sign * (0.86 + 0.16 * Math.sin(i)),
            0.32,
            h,
            0.45,
            i % 2 ? "#388968" : "#54a677",
          ),
        );
    }
  }
}
export function coverStatus(p: Player) {
  if (
    !p.grounded ||
    Math.abs(p.y) > 0.15 ||
    !cover.some(([x, z]) => Math.abs(x - p.x) < 1.5 && Math.abs(z - p.z) < 1.2)
  )
    return "";
  return p.height < 1.5 ? "Concealed" : "C to hide";
}
function method(p: Player, a: Agent, yaw: number, reach = 0): Kind | undefined {
  const dx = a.pos.x - p.x,
    dz = a.pos.z - p.z,
    r = Math.hypot(dx, dz),
    rise = p.y - a.pos.y;
  if (
    !a.target.hp ||
    a.inside ||
    a.group === "Engaged" ||
    a.alert >= 0.8 ||
    a.traversing ||
    a.injured ||
    a.target.flash ||
    r > 2.15 + reach
  )
    return;
  const g = p.tr.grip;
  if (g) {
    if (
      g.kind === "wall" &&
      p.state === "LedgeHang" &&
      solids.includes(g.b) &&
      Math.abs(g.b.y + g.b.h / 2 - a.pos.y) < 0.12 &&
      Math.abs(rise + 1.58) < 0.15 &&
      dx * g.x + dz * g.z > 0.35 &&
      Math.abs(dx * g.z - dz * g.x) < 0.95
    )
      return "Ledge";
    return;
  }
  if (!p.grounded) {
    if (p.vy < 0 && rise >= 1.35 && rise <= 3.8 && r < 1.35) return "Aerial";
    return;
  }
  // A sprint or a slide is too fast and too loud to take hold.
  if (
    r < 0.15 ||
    p.state === "Sprint" ||
    p.state === "Slide" ||
    Math.abs(rise) > 0.55 ||
    dx * Math.sin(yaw) + dz * Math.cos(yaw) < 0.5 * r
  )
    return;
  if (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw) > 0.55 * r) return "Rear";
  if (coverStatus(p) === "Concealed" && r < 1.6 && !a.visible && a.alert < 0.4)
    return "Ambush";
}
export function opportunity(patrol: Patrol, p: Player, yaw: number) {
  const c = patrol.combat;
  if (
    c.build.active ||
    c.cooldown ||
    c.reload ||
    c.guard ||
    c.swing ||
    patrol.takedowns.busy ||
    p.tr.action ||
    p.tr.dive ||
    !p.health
  )
    return;
  for (const a of patrol.agents) {
    const kind = method(p, a, yaw, c.perks.reach);
    if (!kind) continue;
    // Townsfolk are not pulled off ledges.
    if (kind === "Ledge" && a.role === "Civilian") continue;
    // Nor is anyone taken down out of the saddle.
    if (a.mount || a.thrown) continue;
    const from = {
      x: p.x,
      z: p.z,
      y: p.y + (kind === "Ledge" ? 1.76 : p.height * 0.6),
    };
    const x = a.pos.x - p.x,
      z = a.pos.z - p.z,
      y = a.pos.y + 1 - from.y;
    const length = Math.hypot(x, y, z);
    if (
      c.cast(
        from,
        { x: x / length, y: y / length, z: z / length },
        length,
        a.target.body,
      ).body
    )
      continue;
    // Room behind the target for the player to take hold from.
    if (kind === "Rear" || kind === "Ambush") {
      const away =
          kind === "Rear"
            ? { x: -Math.sin(a.yaw), z: -Math.cos(a.yaw) }
            : { x: -x / Math.hypot(x, z), z: -z / Math.hypot(x, z) },
        gap = specs[styleFor(c.weapon.name, a.role === "Civilian", kind)].gap;
      if (
        c.cast(
          { x: a.pos.x, y: a.pos.y + 1, z: a.pos.z },
          { x: away.x, y: 0, z: away.z },
          gap + 0.25,
          a.target.body,
        ).body
      )
        continue;
    }
    // Someone else who would see it is named in the prompt.
    const watched = patrol.agents.some((b) => attention(patrol, b, a) > 0);
    return {
      kind,
      a,
      watched,
      label: label(kind, a.role === "Civilian") + (watched ? " (watched)" : ""),
    };
  }
}
export function takedown(patrol: Patrol, p: Player, yaw: number) {
  if (patrol.takedowns.busy) return;
  const hit = opportunity(patrol, p, yaw),
    c = patrol.combat;
  if (!hit) {
    c.notify("No stealth opening");
    return;
  }
  // From a ledge the target is pulled over at once; otherwise the player
  // closes in and the paired takedown plays out (src/takedown.ts).
  if (hit.kind === "Ledge") {
    patrol.takedowns.instant(patrol, hit.a, hit.kind);
    c.cooldown = 32;
    c.swing = 12;
    c.finisher = 30;
    c.cue("takedown", p);
    patrol.hear(hit.a.pos, 2.5);
    return;
  }
  patrol.takedowns.start(patrol, p, hit.a, hit.kind);
}
export function distract(patrol: Patrol, p: Player, yaw: number) {
  const c = patrol.combat;
  if (patrol.lure) {
    c.notify("Distraction recharging");
    return;
  }
  const from = { x: p.x, y: p.y + p.height * 0.75, z: p.z };
  const slope = from.y - p.y;
  const hit = c.cast(
    from,
    {
      x: (Math.sin(yaw) * 10) / Math.hypot(10, slope),
      z: (Math.cos(yaw) * 10) / Math.hypot(10, slope),
      y: -slope / Math.hypot(10, slope),
    },
    Math.hypot(10, slope),
  );
  c.traces.push({ from, to: hit.point, life: 14 });
  patrol.hear(hit.point, 11);
  patrol.lure = 180;
  c.notify("Distraction sent");
  c.cue("whistle", p);
  c.events.push({ type: "distract" });
}
