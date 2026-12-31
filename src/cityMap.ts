import { city, landmarks, route, type Survey } from "./district";
import type { Point } from "./controller";
import { ids, sites } from "./inventory";
import { counters } from "./interiors";
import { shop } from "./shops";
import { inChannel, onLand, quarter } from "./riverside";
import { leewardCity } from "./leeward";
import { leewardLandmarks } from "./leewardMarks";
import { edge, leeward, outOf, road, roadX, settlements } from "./realm";
import { stations } from "./travellers";
import { chores } from "./chores";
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
  // Four sheets, each drawn once, when it is first looked at or while the menu
  // is up (src/chores.ts), and each with its own scale: the town, out of its South Gate the
  // riverside quarter (src/riverside.ts), the next city (src/leeward.ts), and
  // for whoever is out in the open the whole country with the road across it.
  const frames = [
    { x: 0, z: 0, k: 3 },
    {
      x: (quarter.x0 + quarter.x1) / 2,
      z: (quarter.top + quarter.south) / 2 + 8,
      k: 768 / (quarter.x1 - quarter.x0 + 24),
    },
    { x: leeward.x, z: leeward.z, k: 768 / (leeward.half * 2 + 16) },
    {
      x: (edge.x0 + edge.x1) / 2,
      z: (edge.z0 + edge.z1) / 2,
      k: 768 / (edge.z1 - edge.z0),
    },
  ];
  type Sheet = {
    base: HTMLCanvasElement;
    at: (x: number, z: number) => [number, number];
  };
  const made: Sheet[] = [];
  const sheetOf = (sheet: number) => (made[sheet] ??= draw(sheet));
  for (const i of frames.keys()) chores.add("map", () => sheetOf(i));
  function draw(sheet: number): Sheet {
    const f = frames[sheet],
      base = document.createElement("canvas");
    base.width = base.height = 768;
    const ink = base.getContext("2d")!;
    ink.translate(384 - f.x * f.k, 384 + f.z * f.k);
    ink.scale(f.k, -f.k);
    ink.fillStyle = "#0b1a28";
    ink.fillRect(f.x - 900, f.z - 900, 1800, 1800);
    if (sheet === 3) {
      ink.fillStyle = "#14303a";
      ink.fillRect(
        edge.x0,
        edge.z0,
        edge.x1 - edge.x0,
        edge.z1 - edge.z0,
      );
    }
    ink.strokeStyle = "#8a7650";
    ink.lineWidth = sheet === 3 ? 7 : 6;
    ink.beginPath();
    for (let z = road.from; z <= road.to; z += 8) ink.lineTo(roadX(z), z);
    ink.stroke();
    ink.fillStyle = "#102335";
    ink.fillRect(
      leeward.x - leeward.half,
      leeward.z - leeward.half,
      leeward.half * 2,
      leeward.half * 2,
    );
    ink.fillRect(-128, -128, 256, 256);
    ink.fillRect(
      quarter.x0,
      quarter.south,
      quarter.x1 - quarter.x0,
      quarter.top - quarter.south,
    );
    ink.fillStyle = "#213a4d";
    for (let i = -96; i <= 96; i += 32) {
      ink.fillRect(i - 3, -128, 6, 256);
      ink.fillRect(-128, i - 3, 256, 6);
    }
    // The river between the quays.
    ink.fillStyle = "#1d4f6e";
    for (let x = quarter.x0; x < quarter.x1; x += 1)
      for (let z = quarter.south; z < quarter.top; z += 1)
        if (inChannel(x + 0.5, z + 0.5)) ink.fillRect(x, z, 1.05, 1.05);
    ink.fillStyle = "#496171";
    for (const c of [...city.values(), ...leewardCity.values()])
      for (const b of c.solid)
        if (b.y + b.h / 2 > 0.05)
          ink.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    ink.fillStyle = "#90caff";
    for (const s of sites) ink.fillRect(s.x - 1, s.z - 1, 2, 2);
    // Horses and carts to be had (src/travellers.ts).
    ink.fillStyle = "#d9a066";
    for (const s of stations) {
      const r = Math.max(4, 6 / f.k);
      ink.fillRect(s.x - r, s.z - r / 2, r * 2, r);
      ink.fillRect(s.x - r / 2, s.z - r, r, r * 2);
    }
    ink.fillStyle = "#ffac37";
    for (const c of bombShops) {
      ink.beginPath();
      ink.arc(c.customer.x, c.customer.z, 1.6, 0, Math.PI * 2);
      ink.fill();
    }
    return {
      base,
      at: (x: number, z: number): [number, number] => [
        384 + (x - f.x) * f.k,
        384 - (z - f.z) * f.k,
      ],
    };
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
    const country =
        onLand(p.x, p.z) || settlements.some((t) => outOf(t, p.x, p.z) < 24)
          ? undefined
          : 3,
      { base, at } =
        sheetOf(country ?? (p.z > 440 ? 2 : p.z < quarter.top ? 1 : 0));
    ctx.drawImage(base, 0, 0);
    ctx.font = "bold 17px sans-serif";
    if (country) {
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      for (const t of settlements) {
        const [x, y] = at(t.x, t.z);
        ctx.fillText(t.name, x, y + 6);
      }
    }
    for (const l of country ? [] : p.z > 440 ? leewardLandmarks : landmarks) {
      const [x, y] = at(l.x, l.z),
        east = l.x >= (p.z > 440 ? leeward.x : 0);
      ctx.fillStyle = s.visited.has(l.name)
        ? "#62f5cd"
        : l.kind === "guard"
          ? "#ff9186"
          : l.kind === "route"
            ? "#ffd371"
            : "#fff";
      ctx.fillRect(x - 5, y - 5, 10, 10);
      ctx.textAlign = east ? "right" : "left";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#102335";
      const tx = x + (east ? -11 : 11);
      ctx.strokeText(l.name, tx, y + 6);
      ctx.fillText(l.name, tx, y + 6);
    }
    deeds?.drawMap(ctx, at);
    ctx.textAlign = "left";
    ctx.fillStyle = "#90caff";
    ctx.fillText("N ↑     BLUE   Supplies     ✚   Horses and carts", 20, 32);
    ctx.save();
    ctx.translate(...at(p.x, p.z));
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
