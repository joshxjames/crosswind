import { city, landmarks, route, type Survey } from "./district";
import type { Point } from "./controller";
import { ids, sites } from "./inventory";
import { counters } from "./interiors";
import { shop } from "./shops";
// The counters of the shops that sell bombs, marked on the map since the
// shops are the only place to get them.
export const bombShops = counters.filter((c) =>
  shop(c.shop)?.wares.some((w) => w.item === ids.bomb),
);
// `say` rewrites key names for the player's own bindings.
export function cityMap(say = (text: string) => text) {
  const panel = document.querySelector<HTMLElement>("#survey")!;
  const canvas = document.querySelector<HTMLCanvasElement>("#atlas")!;
  const ctx = canvas.getContext("2d")!;
  const base = document.createElement("canvas");
  base.width = base.height = 768;
  const ink = base.getContext("2d")!;
  ink.translate(384, 384);
  ink.scale(3, -3);
  ink.fillStyle = "#102335";
  ink.fillRect(-128, -128, 256, 256);
  ink.fillStyle = "#213a4d";
  for (let i = -96; i <= 96; i += 32) {
    ink.fillRect(i - 3, -128, 6, 256);
    ink.fillRect(-128, i - 3, 256, 6);
  }
  ink.fillStyle = "#496171";
  for (const c of city.values())
    for (const b of c.solid)
      ink.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
  ink.fillStyle = "#90caff";
  for (const s of sites) ink.fillRect(s.x - 1, s.z - 1, 2, 2);
  ink.fillStyle = "#ffac37";
  for (const c of bombShops) {
    ink.beginPath();
    ink.arc(c.customer.x, c.customer.z, 1.6, 0, Math.PI * 2);
    ink.fill();
  }
  return (
    p: Point,
    yaw: number,
    s: Survey,
    show: boolean,
    expanded: boolean,
    // The city's challenges: a line for the panel and marks on the map
    // (src/challengeWorld.ts).
    deeds?: {
      mapLine(): string;
      drawMap(
        ctx: CanvasRenderingContext2D,
        at: (x: number, z: number) => [number, number],
      ): void;
    },
  ) => {
    panel.hidden = !show;
    canvas.hidden = !show || !expanded;
    if (!show) return;
    const next = route.find((l) => !s.visited.has(l.name));
    panel.textContent =
      say(
        next
          ? "M  MAP   /   " +
              s.visited.size +
              "/3   " +
              next.name +
              "  " +
              Math.round(Math.hypot(next.x - p.x, next.z - p.z)) +
              " m" +
              (next.height ? "   ·   West stairs ↑" : "")
          : "M  MAP   /   3/3   Survey complete   +30 timber",
      ) + (deeds ? "\n" + deeds.mapLine() : "");
    if (!expanded) return;
    ctx.drawImage(base, 0, 0);
    ctx.font = "bold 17px sans-serif";
    for (const l of landmarks) {
      const x = 384 + l.x * 3,
        y = 384 - l.z * 3;
      ctx.fillStyle = s.visited.has(l.name)
        ? "#62f5cd"
        : l.kind === "guard"
          ? "#ff9186"
          : l.kind === "route"
            ? "#ffd371"
            : "#fff";
      ctx.fillRect(x - 5, y - 5, 10, 10);
      ctx.textAlign = l.x >= 0 ? "right" : "left";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#102335";
      const tx = x + (l.x >= 0 ? -11 : 11);
      ctx.strokeText(l.name, tx, y + 6);
      ctx.fillText(l.name, tx, y + 6);
    }
    deeds?.drawMap(ctx, (x, z) => [384 + x * 3, 384 - z * 3]);
    ctx.textAlign = "left";
    ctx.fillStyle = "#90caff";
    ctx.fillText("N ↑     BLUE   Supplies", 20, 32);
    ctx.save();
    ctx.translate(384 + p.x * 3, 384 - p.z * 3);
    ctx.rotate(yaw);
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(10, 10);
    ctx.lineTo(0, 5);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = "#64ffe1";
    ctx.fill();
    ctx.restore();
  };
}
