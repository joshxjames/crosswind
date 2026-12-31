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
import { isChallenge, quarters } from "./challenges";
import {
  allChallenges,
  gate,
  moralColour,
  moralName,
  standingOf,
} from "./challengeWorld";
import { line } from "./standing";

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
// `where` finds objectives that point somewhere other than a waypoint: a
// challenge's spot or the actor it is about (src/challengeWorld.ts).
export function trackerText(
  t: Tracker,
  p: Point,
  yaw: number,
  where?: (t: Tracker, i: number) => { x: number; z: number } | undefined,
) {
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
    const at = !t.live(i) ? undefined : o.on === "reach" ? o : where?.(t, i);
    if (at) {
      const dx = at.x - p.x,
        dz = at.z - p.z;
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
  // The city's challenges quarter by quarter, each under a heading, then
  // training and errands. Hidden challenges show once done.
  const heading = (text: string) => {
    const h = document.createElement("h3");
    h.textContent = text;
    Object.assign(h.style, {
      gridColumn: "1 / -1",
      margin: "10px 0 0",
      font: "600 13px system-ui, sans-serif",
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "#9fb6c4",
    });
    return h;
  };
  const training = missions.filter((m) => !isChallenge(m));
  const groups: { name: string; list: Mission[] }[] = [
    ...quarters.map((q) => ({
      name: q.name,
      list: allChallenges().filter((c) => c.quarter === q.name),
    })),
    {
      name: "Leeward",
      list: allChallenges().filter((c) => c.town === "leeward"),
    },
    {
      name: "Elsewhere",
      list: allChallenges().filter(
        (c) => !c.town && !quarters.some((q) => q.name === c.quarter),
      ),
    },
    { name: "Training and errands", list: training },
  ].filter((g) => g.list.length);
  const titles = groups.map((g) => {
    const h = heading(g.name);
    jobs.append(h);
    const cards = g.list.map((m) => {
      const el = document.createElement("button");
      el.onclick = () => {
        selected = m;
        refresh();
      };
      jobs.append(el);
      return { m, el };
    });
    return { g, h, cards };
  });
  const cards = titles.flatMap((t) => t.cards);
  if (!missions.includes(selected)) selected = missions[0];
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
      free = points(p),
      g = gate(p),
      city = allChallenges().filter((c) => !c.hidden);
    summary.textContent =
      standing(p) +
      "   /   " +
      free +
      " upgrade point" +
      (free === 1 ? "" : "s") +
      "   /   " +
      p.silver +
      " silver\n" +
      line(standingOf(p)) +
      "\nDeeds done " +
      city.filter((c) => completed(p, c.id)).length +
      " of " +
      city.length +
      "   /   " +
      (p.region?.complete
        ? "Region complete: Leeward is open to you"
        : g.open
          ? "Your writ of passage is sealed: show it at Leeward's Toll Gate"
          : "Writ of passage: story " +
            g.story +
            "/" +
            g.stories +
            " and " +
            g.side +
            "/" +
            g.sides +
            " other deeds to open it");
    for (const t of titles) {
      const done = t.g.list.filter((m) => completed(p, m.id)).length;
      t.h.textContent = t.g.name + "   " + done + "/" + t.g.list.length;
    }
    for (const { m, el } of cards) {
      const open = available(p, m),
        record = p.missions[m.id],
        c = isChallenge(m) ? m : undefined;
      el.hidden = !!c?.hidden && !record;
      const pick = c && p.choices[c.id];
      const kind = c
        ? (c.story ? "Story / " : "") + moralName[c.moral] + " / " + m.category
        : m.kind + " / " + m.category;
      const small = Object.assign(document.createElement("small"), {
        textContent: kind,
      });
      if (c) small.style.color = moralColour[c.moral];
      el.replaceChildren(
        small,
        m.name,
        Object.assign(document.createElement("b"), {
          textContent: record
            ? c
              ? "Done" +
                (pick ? "   " + (pick === "good" ? "Honour" : "Profit") : "")
              : "Complete   " + clock(record.best)
            : open
              ? m.xp + " XP" + (c?.silver ? "   " + c.silver + " silver" : "")
              : "Locked",
        }),
      );
      el.className = record ? "done" : open ? "" : "empty";
      // Deeds still to do are edged in their kind's colour.
      el.style.borderLeftColor = c && !record ? moralColour[c.moral] : "";
      el.setAttribute("aria-pressed", String(m === selected));
    }
    const open = available(p, selected),
      c = isChallenge(selected) ? selected : undefined;
    briefing.textContent =
      say(selected.brief) +
      (selected.seconds
        ? "  Time limit " + clock(selected.seconds * 60) + "."
        : "") +
      (c
        ? "\n" +
          moralName[c.moral] +
          ". Taken up from " +
          c.giver.name +
          " in " +
          c.quarter +
          ".  Reward " +
          c.xp +
          " XP" +
          (c.silver ? ", " + c.silver + " silver" : "") +
          (c.renown ? ", renown +" + c.renown : "") +
          (c.infamy ? ", infamy +" + c.infamy : "") +
          "."
        : "") +
      (open
        ? ""
        : "  Locked: complete " +
          missions.find((m) => m.id === selected.requires)!.name +
          " first.");
    go.disabled = !open || (!!c && completed(p, selected.id));
    go.textContent = c
      ? completed(p, selected.id)
        ? "Done"
        : "Show the way"
      : completed(p, selected.id)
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
