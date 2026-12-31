import type { Combat } from "./combat";
import type { Agent } from "./patrol";
import type { Player } from "./controller";
import type { Mission, Tracker } from "./missions";
import type { Profile } from "./progression";
import { buildings, counters, type Counter as Spot } from "./interiors";
import { buy, offerOf, priceOf, refusal, sell, shop, type Shop } from "./shops";
import { ids, items } from "./inventory";
import { powers } from "./powers";
import { jumpLabel, jumpLabels } from "./bindings";
import {
  brewing,
  draughtId,
  herbs,
  herbsShown,
  lines,
  stage,
  witchMission,
} from "./witch";
import { counterScreen, mistMoment, type Choice } from "./shopScreen";
import { grant, whenGranted } from "./challenges";
import { grimoire } from "./spellShop";

// The game's side of Shop Row (src/interiors.ts): the prompt at a
// counter, the counter screen the interact key opens, buying, the witch's
// errand and the draught that gives the mist. src/main.ts creates one and
// asks it for a prompt each frame and whether a press of the interact key
// was for a counter. The interact key here is the assist key, E: G is the
// challenges' (src/challengeWorld.ts).
type Hooks = {
  profile: () => Profile & { mist?: boolean };
  commit: () => void;
  combat: () => Combat;
  player: () => Player;
  // Stop play for the screen; false if play is not running.
  hold: () => boolean;
  resume: () => void;
  // Take on a mission where the player stands; false if one is running.
  accept: (m: Mission) => boolean;
  tracker: () => Tracker | undefined;
  // What the shops ask against their list prices (src/standing.ts).
  factor?: () => number;
  notify: (text: string) => void;
  announce: (text: string, seconds?: number) => void;
  sound: (name: string) => void;
  relabel?: (text: string) => string;
  // A spell learned from the witch's grimoire (src/spellShop.ts).
  learned?: (name: string) => void;
  // Falls to talking with whoever serves, about nothing in particular
  // (src/parley.ts).
  chat?: (keeper: Agent) => void;
};
const homes = buildings.filter((b) => b.kind === "house").map((b) => b.outside);
// How close to a counter the interact key reaches.
export const counterReach = 1.9;
export function nearCounter(p: { x: number; y: number; z: number }) {
  let best: Spot | undefined,
    bestDistance = counterReach;
  for (const c of counters) {
    const d = Math.hypot(p.x - c.customer.x, p.z - c.customer.z);
    if (d < bestDistance && Math.abs(p.y - c.customer.y) < 0.8) {
      best = c;
      bestDistance = d;
    }
  }
  return best;
}
// The keeper of a counter, if the city's townsfolk include one: down or
// gone from behind the counter, nobody serves.
const serving = (combat: Combat, c: Spot) =>
  combat.patrol?.agents.find(
    (a) =>
      a.points.length === c.keeper.length &&
      a.points.every(
        (q, i) => q.x === c.keeper[i][0] && q.z === c.keeper[i][1],
      ),
  );
function keeper(combat: Combat, c: Spot) {
  const a = serving(combat, c);
  if (!a) return "absent";
  if (!a.target.hp) return "down";
  const [x, z] = c.keeper[0];
  return Math.hypot(a.pos.x - x, a.pos.z - z) < 6 ? "serving" : "away";
}
// Show the mist in the controls list once it is earned.
function revealMist(on: boolean) {
  const before = on ? jumpLabels.locked : jumpLabels.mist;
  const now = jumpLabel(on);
  if (typeof document === "undefined") return;
  for (const dt of document.querySelectorAll("#keys dt"))
    if (dt.textContent === before) dt.textContent = now;
}
export function createTrade(h: Hooks) {
  const relabel = h.relabel ?? ((t: string) => t);
  const factor = () => h.factor?.() ?? 1;
  let open: Spot | undefined,
    message = "";
  const screen = counterScreen(() => {
    open = undefined;
    h.resume();
  });
  const mist = () => !!h.profile().mist;
  // The session starts with the mist only if it was earned.
  powers.mist = mist();
  revealMist(powers.mist);
  const active = () => {
    const t = h.tracker();
    return t?.status === "active" ? t : undefined;
  };
  function wares(s: Shop): Choice[] {
    const c = h.combat(),
      p = h.player();
    return s.wares.map((w) => {
      const why = refusal(w, c.pack, p, factor());
      return {
        label: w.name,
        note:
          (priceOf(w, factor()) ? priceOf(w, factor()) + " silver  /  " : "") +
          (why && why !== "Not enough silver" ? why : w.note),
        disabled: !!why,
        act: () => {
          const r = buy(w, c.pack, p, factor());
          message = r.message;
          h.sound(r.ok ? "collect" : "ui.back");
          if (r.ok) h.notify(r.message);
          show();
        },
      };
    });
  }
  // What the player has that the shop would buy.
  function sales(s: Shop): Choice[] {
    const { pack } = h.combat();
    return (s.buys ?? [])
      .filter((o) => pack.count(o.id))
      .map((o) => ({
        label:
          "Sell " +
          items[o.id].name.toLowerCase() +
          " (" +
          pack.count(o.id) +
          ")",
        note: offerOf(o, factor()) + " silver each  /  " + o.note,
        act: () => {
          const r = sell(o, pack, factor());
          message = r.message;
          h.sound(r.ok ? "collect" : "ui.back");
          if (r.ok) h.notify(r.message);
          show();
        },
      }));
  }
  const purse = () =>
    "Purse: " +
    h.combat().pack.count(ids.silver) +
    " silver" +
    (Math.abs(factor() - 1) > 0.005
      ? "   /   prices " +
        (factor() > 1 ? "raised" : "lowered") +
        " by your name"
      : "");
  // Talk that is not about buying anything.
  function chat(): Choice[] {
    const who = open && serving(h.combat(), open);
    if (!h.chat || !who) return [];
    return [
      {
        label: "Pass the time of day",
        act: () => {
          screen.hide();
          open = undefined;
          h.resume();
          h.chat!(who);
        },
      },
    ];
  }
  function leave(): Choice {
    return {
      label: "Leave",
      act: () => {
        screen.hide();
        open = undefined;
        h.resume();
      },
    };
  }
  function witch(s: Shop) {
    const t = active(),
      now = stage(h.profile(), t?.mission.id);
    if (now === "drunk") return shopView(s, lines.drunk);
    const choices: Choice[] = [];
    let aside = "";
    if (now === "unmet")
      choices.push({
        label: "Agree to gather the herbs",
        note: t ? "Finish " + t.mission.name + " first" : "Side challenge",
        disabled: !!t,
        act: () => {
          if (!h.accept(witchMission)) return;
          screen.hide();
          open = undefined;
          h.resume();
          h.notify("Gather four rooftop herbs for Mother Hesk");
        },
      });
    if (now === "gathering" && t)
      aside = herbs
        .map(
          (herb, i) =>
            (t.done(i + 1) ? "[x] " : "[ ] ") + herb.name + " " + herb.where,
        )
        .join("\n");
    if (now === "brewed")
      choices.push({
        label: "Drink the draught",
        note: "It smokes green",
        act: drink,
      });
    choices.push(
      {
        label: "Browse her shelves",
        act: () => {
          message = "";
          screen.show(shopView(s, s.greeting));
        },
      },
      ...chat(),
      leave(),
    );
    return {
      title: s.name,
      speaker: s.keeper,
      text: lines[now],
      aside,
      message,
      choices,
    };
  }
  function shopView(s: Shop, text = s.greeting) {
    return {
      title: s.name,
      speaker: s.keeper,
      text,
      aside: purse(),
      message,
      choices: [...wares(s), ...sales(s), ...chat(), leave()],
    };
  }
  // Once the mist is hers to give no longer, the witch keeps a book of
  // black magic (src/spellShop.ts) beside her shelves.
  function book(text = "") {
    message = text;
    screen.show(
      grimoire(
        {
          profile: h.profile,
          silver: () => h.combat().pack.count(ids.silver),
          spend: (n) => h.combat().pack.spend(ids.silver, n),
          factor,
          active: () => active()?.mission.id,
          accept(m) {
            if (!h.accept(m)) return false;
            screen.hide();
            open = undefined;
            h.resume();
            h.notify("Fetch soot from two chimney tops for Mother Hesk");
            return true;
          },
          learned(spell) {
            h.commit();
            h.sound("levelup");
            h.learned?.(spell.name);
            book("Learned " + spell.name + ": " + spell.text);
          },
          back: () => {
            message = "";
            show(true);
          },
          leave: () => {
            screen.hide();
            open = undefined;
            h.resume();
          },
        },
        message,
      ),
    );
  }
  function show(shelves = false) {
    if (!open) return;
    const s = shop(open.shop)!;
    if (s.id !== "witch") return screen.show(shopView(s));
    if (!mist()) return screen.show(witch(s));
    if (!shelves && !message) return book();
    const view = shopView(s, lines.drunk);
    view.choices.splice(view.choices.length - 1, 0, {
      label: "Open her grimoire",
      note: "Black magic, for silver",
      act: () => book(),
    });
    screen.show(view);
  }
  // The memorable part: the draught is drunk, and drinking it grants the
  // mist through the challenges' grants, like any other power.
  function drink() {
    screen.hide();
    open = undefined;
    h.resume();
    grant("mist", draughtId);
  }
  whenGranted((name) => {
    if (name === "draught")
      h.notify("Mother Hesk's draught is brewed. Talk to her to drink it");
    if (name !== "mist") return;
    const prof = h.profile();
    prof.mist = true;
    powers.mist = true;
    revealMist(true);
    h.commit();
    const p = h.player();
    brewing.moment = { x: p.x, y: p.y, z: p.z, at: performance.now() };
    h.sound("blink");
    h.sound("levelup");
    const how = relabel("Space again in mid-air");
    mistMoment("The mist is yours", how + " to vanish and reappear ahead");
    h.announce("Mist earned\n" + how + ": blink forward", 7);
    h.notify(
      "Mist: press " +
        how +
        " to vanish in mist and reappear up to five metres ahead. Once a jump, 15 stamina",
    );
  });
  return {
    // The prompt at a counter, if the player is at one. Called each frame,
    // which also keeps the herbs and the mist in step with the save.
    prompt(p: Player) {
      const t = active();
      brewing.herbs = herbsShown(t?.mission.id, (i) => !!t?.done(i));
      powers.mist = mist() || powers.granted;
      // The city's crowd may go home by the town houses' doors.
      const crowd = h.combat().patrol?.crowd;
      if (crowd)
        for (const d of homes)
          if (!crowd.doors.includes(d)) crowd.doors.push(d);
      if (screen.open || !p.grounded) return "";
      const c = nearCounter(p);
      if (!c) return "";
      const s = shop(c.shop)!,
        who = keeper(h.combat(), c);
      if (who === "down" || who === "away") return "Nobody is serving";
      const name = s.keeper.split(" the ")[0];
      const draught =
        c.shop === "witch" && stage(h.profile(), t?.mission.id) === "brewed"
          ? "  /  your draught"
          : "";
      return "E  Talk to " + name + draught;
    },
    // A press of the interact key: true if it opened a counter.
    use(p: Player) {
      if (screen.open || !p.grounded) return false;
      const c = nearCounter(p);
      if (!c) return false;
      const who = keeper(h.combat(), c);
      if (who === "down" || who === "away") return false;
      if (!h.hold()) return false;
      open = c;
      message = "";
      h.sound("ui.open");
      show();
      return true;
    },
    get open() {
      return screen.open;
    },
    // The witch's errand, for the missions board and tests.
    get stage() {
      return stage(h.profile(), active()?.mission.id);
    },
    draughtId,
  };
}
export type Trade = ReturnType<typeof createTrade>;
