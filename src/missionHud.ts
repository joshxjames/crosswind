import { missions, type Mission, type Tracker } from "./missions";
import {
  abilities,
  available,
  buy,
  completed,
  level,
  maxLevel,
  maxRank,
  need,
  points,
  upgrades,
  type Profile,
} from "./progression";
import type { Point } from "./controller";

export const clock = (ticks: number) => {
  const s = Math.max(0, Math.ceil(ticks / 60));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
export function standing(p: Profile) {
  const n = level(p.xp);
  return (
    "LV " +
    n +
    "   " +
    (n < maxLevel ? p.xp + " / " + need(n + 1) + " XP" : p.xp + " XP   MAX")
  );
}
const arrows = "↑↗→↘↓↙←↖";
// Objective list for the in-game HUD. Live waypoints show range and bearing.
export function trackerText(t: Tracker, p: Point, yaw: number) {
  const m = t.mission,
    left = t.remaining;
  const lines = [
    m.name.toUpperCase() +
      (t.status === "complete"
        ? "   COMPLETE"
        : t.status === "failed"
          ? "   FAILED"
          : left === undefined
            ? ""
            : "   " + clock(left * 60)),
  ];
  m.objectives.forEach((o, i) => {
    const count = o.count ?? 1;
    let line =
      (t.done(i) ? "✓ " : t.live(i) ? (o.side ? "+ " : "▸ ") : "· ") +
      o.text +
      (count > 1 ? "  " + t.progress[i] + "/" + count : "") +
      (o.side ? "  (side)" : "");
    if (o.on === "reach" && t.live(i)) {
      const dx = o.x - p.x,
        dz = o.z - p.z;
      const turn = Math.atan2(dx, dz) - yaw;
      line +=
        "  " +
        Math.round(Math.hypot(dx, dz)) +
        " m " +
        arrows[((Math.round(turn / (Math.PI / 4)) % 8) + 8) % 8];
    }
    lines.push(line);
  });
  return lines.join("\n");
}
// Career screen: mission board, abilities and upgrade shop.
export function board(
  profile: () => Profile,
  begin: (m: Mission) => void,
  changed: () => void,
  erase: () => void,
  // Rewrites key names in briefings for the player's own bindings.
  say = (text: string) => text,
) {
  const root = document.querySelector<HTMLElement>("#board")!;
  const jobs = root.querySelector<HTMLElement>("#jobs")!;
  const shop = root.querySelector<HTMLElement>("#shop")!;
  const summary = root.querySelector<HTMLElement>("#standing")!;
  const briefing = root.querySelector<HTMLElement>("#briefing")!;
  const skills = root.querySelector<HTMLElement>("#skills")!;
  const go = root.querySelector<HTMLButtonElement>("#begin")!;
  const wipe = root.querySelector<HTMLButtonElement>("#erase")!;
  let selected = missions[0],
    armed = false;
  const cards = missions.map((m) => {
    const el = document.createElement("button");
    el.onclick = () => {
      selected = m;
      refresh();
    };
    jobs.append(el);
    return el;
  });
  const ranks = upgrades.map((u) => {
    const el = document.createElement("button");
    el.onclick = () => {
      if (buy(profile(), u.id)) changed();
      refresh();
    };
    shop.append(el);
    return el;
  });
  function refresh() {
    const p = profile(),
      free = points(p);
    summary.textContent =
      standing(p) +
      "   /   " +
      free +
      " upgrade point" +
      (free === 1 ? "" : "s") +
      "   /   " +
      missions.filter((m) => completed(p, m.id)).length +
      " of " +
      missions.length +
      " missions";
    cards.forEach((el, i) => {
      const m = missions[i],
        open = available(p, m),
        record = p.missions[m.id];
      el.replaceChildren(
        Object.assign(document.createElement("small"), {
          textContent: m.kind + " / " + m.category,
        }),
        m.name,
        Object.assign(document.createElement("b"), {
          textContent: record
            ? "Complete   " + clock(record.best)
            : open
              ? m.xp + " XP"
              : "Locked",
        }),
      );
      el.className = record ? "done" : open ? "" : "empty";
      el.setAttribute("aria-pressed", String(m === selected));
    });
    const open = available(p, selected);
    briefing.textContent =
      say(selected.brief) +
      (selected.seconds
        ? "  Time limit " + clock(selected.seconds * 60) + "."
        : "") +
      (open
        ? ""
        : "  Locked: complete " +
          missions.find((m) => m.id === selected.requires)!.name +
          " first.");
    go.disabled = !open;
    go.textContent = completed(p, selected.id)
      ? "Replay mission"
      : "Start mission";
    const n = level(p.xp);
    skills.textContent = abilities
      .map(
        (a) =>
          (n >= a.level ? "✓ " : "LV " + a.level + "  ") +
          a.name +
          " - " +
          a.text,
      )
      .join("\n");
    ranks.forEach((el, i) => {
      const u = upgrades[i],
        rank = u.rank(p);
      el.replaceChildren(
        Object.assign(document.createElement("small"), {
          textContent: u.group + " / " + u.text,
        }),
        u.name,
        Object.assign(document.createElement("b"), {
          textContent: "Rank " + rank + " / " + maxRank,
        }),
      );
      el.disabled = free < 1 || rank >= maxRank;
    });
    wipe.textContent = armed ? "Confirm erase" : "Erase progress";
  }
  go.onclick = () => {
    root.hidden = true;
    begin(selected);
  };
  wipe.onclick = () => {
    if (armed) erase();
    armed = !armed;
    refresh();
  };
  return {
    root,
    open(focus?: Mission) {
      if (focus) selected = focus;
      armed = false;
      root.hidden = false;
      refresh();
    },
  };
}
