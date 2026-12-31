// The city's challenges in play: givers about the streets who offer them,
// the actors each needs put into the patrol when it is taken up, the
// interact key at their spots, the rewards and standing when one is settled,
// the standing's effect on the watch and the townsfolk, the purse kept
// between sessions, and the writ of passage they earn. The challenges
// themselves are in src/challenges.ts and the rules in src/missions.ts.
// Nothing here draws: src/challengeVisuals.ts and the maps do.
import type { Combat } from "./combat";
import type { Player, Point } from "./controller";
import { ids, spoils } from "./inventory";
import {
  missions,
  type ActorFact,
  type Facts,
  type Objective,
  type Tracker,
} from "./missions";
import { Agent, type Patrol } from "./patrol";
import { crosswind, outOf } from "./realm";
import { counter } from "./wardens";
import { available, completed, type Profile } from "./progression";
import {
  adjust,
  payout,
  recognition,
  title,
  wariness,
  warned,
  type Standing,
} from "./standing";
import { watchTuning } from "./watch";
import {
  exit,
  gateProgress,
  grant,
  isChallenge,
  quarters,
  type ActorSpec,
  type Challenge,
  type Moral,
} from "./challenges";

export const moralColour: { [m in Moral]: string } = {
  good: "#ffcf70",
  bad: "#ff5f6d",
  choice: "#c79bff",
  neutral: "#8fd3ff",
};
export const moralName: { [m in Moral]: string } = {
  good: "Honourable",
  bad: "Dishonourable",
  choice: "Your choice",
  neutral: "Daring",
};
// Everything in the missions list that is a challenge, including any other
// modules have added.
export const allChallenges = () => missions.filter(isChallenge);
export const gate = (p: Profile) =>
  gateProgress((id) => completed(p, id), allChallenges());
// Challenges whose givers are out in the city: open, not yet done, and not
// hidden until found.
export const offered = (p: Profile) =>
  allChallenges().filter(
    (c) => !c.hidden && !completed(p, c.id) && available(p, c),
  );
export const standingOf = (p: Profile): Standing => ({
  renown: p.renown,
  infamy: p.infamy,
});
// What a shop charges after the player's standing (src/standing.ts).
export { price, priceFactor } from "./standing";

const pt = (s: { x: number; z: number; y?: number }) => ({
  x: s.x,
  y: s.y ?? 0,
  z: s.z,
});
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const compass = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
];
const bearing = (from: Point, to: { x: number; z: number }) =>
  compass[
    ((Math.round(Math.atan2(to.x - from.x, to.z - from.z) / (Math.PI / 4)) %
      8) +
      8) %
      8
  ];
// Into the patrol: through its own recruit when it has one.
function enlist(patrol: Patrol, spec: ActorSpec) {
  const route = spec.route.map(pt);
  const own = (
    patrol as unknown as {
      recruit?: (role: ActorSpec["role"], route: Point[]) => Agent;
    }
  ).recruit;
  if (own) return own.call(patrol, spec.role, route);
  const a = new Agent(spec.role, route);
  patrol.agents.push(a);
  patrol.combat.targets.push(a.target);
  if (spec.role === "Watchman") patrol.watchmen.push(a);
  return a;
}
// The interact reach for a giver.
const talk = 2.6;
const base = {
  near: watchTuning.near,
  far: watchTuning.far,
  calm: watchTuning.calm,
};
export type Hooks = {
  profile(): Profile;
  commit(): void;
  // Toast a line on the HUD.
  notify(text: string): void;
};
export class ChallengeWorld {
  private patrol?: Patrol;
  private cast = new Map<string, Agent>();
  // The cast of each town's patrol, kept while the other is in play
  // (src/place.ts).
  private casts = new WeakMap<Patrol, Map<string, Agent>>();
  private combat?: Combat;
  private pressed = false;
  private seen = false;
  private crouched = false;
  private armed = false;
  private actors: { [tag: string]: ActorFact } = {};
  private ticks = 0;
  private whisper = 0;
  private recognised = new WeakSet<Agent>();
  private greeted?: string;
  private purse?: object;
  // The challenge the missions board asked to be shown the way to.
  tracked?: string;
  constructor(private hooks: Hooks) {}
  get profile() {
    return this.hooks.profile();
  }
  // ---- The purse ----
  // Silver is a carried item (ids.silver) so the shops can count and spend
  // it, but the profile keeps it between sessions: a fresh pack is filled
  // from the profile, and the profile follows the pack after that.
  // Bombs bought at the shops are kept the same way. Bombs lent for
  // practice (Inventory.lend) are not the player's: while any are in the
  // pack the bombs are left alone, and the player's own are put back once
  // the practice ones are gone.
  sync(c: Combat) {
    const p = this.profile,
      pack = c.pack;
    if (this.purse !== pack) {
      this.purse = pack;
      this.stocked = this.laden = false;
      pack.give(ids.silver, p.silver - pack.count(ids.silver));
    }
    let changed = false;
    const now = pack.count(ids.silver);
    if (now !== p.silver) {
      p.silver = now;
      changed = true;
    }
    if (!pack.lent[ids.bomb]) {
      const owned = pack.count(ids.bomb);
      if (!this.stocked) {
        this.stocked = true;
        const due = (p.bombs ?? 0) - owned;
        if (due > 0) pack.give(ids.bomb, due);
      } else if (owned !== (p.bombs ?? 0)) {
        p.bombs = owned;
        changed = true;
      }
    }
    // And so is what hunting has brought in (src/hunt.ts).
    const have = spoils.map((id) => pack.count(id)),
      kept = p.spoils ?? [];
    if (!this.laden) {
      this.laden = true;
      spoils.forEach((id, i) => pack.give(id, (kept[i] ?? 0) - have[i]));
    } else if (have.some((n, i) => n !== (kept[i] ?? 0))) {
      p.spoils = have;
      changed = true;
    }
    if (changed) this.hooks.commit();
  }
  private stocked = false;
  private laden = false;
  // ---- Each tick in the city ----
  // Before combat steps: whether the interact key, pressed this tick, is
  // for a challenge. If it is, the caller keeps it from combat.
  claim(p: Player, t: Tracker | undefined, tapped: boolean) {
    this.pressed = tapped && !!this.target(p, t);
    return this.pressed;
  }
  // What the interact key would do here, if anything.
  private target(p: Player, t: Tracker | undefined) {
    const live = this.liveUse(p, t);
    if (live) return { kind: "use" as const, o: live };
    const g = this.giverNear(p, t);
    if (g) return { kind: "giver" as const, c: g };
    return undefined;
  }
  private liveUse(p: Player, t: Tracker | undefined) {
    if (!t || !isChallenge(t.mission)) return undefined;
    return t.mission.objectives.find((o, i) => {
      if (o.on !== "use" || !t.live(i)) return false;
      const who = o.actor ? this.actors[o.actor] : undefined;
      if (o.actor && (!who || who.down)) return false;
      const at = who ?? pt(o);
      return flat(at, p) <= (o.radius ?? 2) && Math.abs(at.y - p.y) < 1.6;
    }) as Extract<Objective, { on: "use" }> | undefined;
  }
  private giverNear(p: Player, t: Tracker | undefined) {
    return offered(this.profile).find(
      (c) =>
        c.id !== t?.mission.id &&
        flat(c.giver, p) < talk &&
        Math.abs((c.giver.y ?? 0) - p.y) < 1.6,
    );
  }
  // After combat steps. Returns a challenge the player took up.
  step(p: Player, c: Combat, t: Tracker | undefined) {
    this.ticks++;
    this.combat = c;
    const patrol = c.patrol;
    if (patrol !== this.patrol) {
      this.patrol = patrol;
      this.cast = (patrol && this.casts.get(patrol)) ?? new Map();
      if (patrol) this.casts.set(patrol, this.cast);
    }
    const job =
      t && t.status === "active" && isChallenge(t.mission)
        ? t.mission
        : undefined;
    // Only among the people of its own town.
    if (job && patrol && patrol.town.id === (job.town ?? "crosswind"))
      this.muster(job, t!, patrol);
    this.actors = {};
    for (const [tag, a] of this.cast)
      this.actors[tag] = {
        x: a.pos.x,
        y: a.pos.y,
        z: a.pos.z,
        down: a.target.hp <= 0,
      };
    if (job) this.lead(job, t!, p);
    const agents = patrol?.agents ?? [];
    this.crouched = p.height < 1.5;
    this.armed = c.armed;
    this.seen = agents.some(
      (a) =>
        a.target.hp > 0 &&
        a.role !== "Civilian" &&
        a.visible &&
        flat(a.pos, p) < 24,
    );
    this.temper(p, agents);
    this.greet(p, t);
    let result: { start?: Challenge } = {};
    if (this.pressed) {
      const aim = this.target(p, t);
      if (aim?.kind === "giver") {
        result = { start: aim.c };
        this.tracked = undefined;
      }
    }
    return result;
  }
  facts(): Partial<Facts> {
    return {
      pressed: this.pressed,
      crouched: this.crouched,
      seen: this.seen,
      armed: this.armed,
      actors: this.actors,
      held: (id) => this.combat?.pack.count(id) ?? 0,
    };
  }
  // Put the challenge's actors into the patrol, once each, leaving out any
  // whose part is already played (downed, or no live objective needs them).
  private muster(job: Challenge, t: Tracker, patrol: Patrol) {
    for (const spec of job.actors ?? []) {
      const have = this.cast.get(spec.tag);
      if (have && (have.target.hp > 0 || !this.needed(job, t, spec.tag)))
        continue;
      if (!this.needed(job, t, spec.tag)) continue;
      this.cast.set(spec.tag, enlist(patrol, spec));
    }
  }
  private needed(job: Challenge, t: Tracker, tag: string) {
    if (job.keep?.includes(tag)) return true;
    return job.objectives.some(
      (o, i) =>
        !t.done(i) &&
        !t.settled(i) &&
        ((o.on === "use" && o.actor === tag) ||
          (o.on === "escort" && o.actor === tag) ||
          (o.on === "down" && o.actors.includes(tag))),
    );
  }
  // An escorted actor follows the player while they stay close.
  private lead(job: Challenge, t: Tracker, p: Player) {
    if (this.ticks % 20) return;
    job.objectives.forEach((o, i) => {
      if (o.on !== "escort" || !t.live(i)) return;
      const a = this.cast.get(o.actor);
      if (!a || a.target.hp <= 0) return;
      const d = flat(a.pos, p);
      if (d > 14 || d < 1.8 || Math.abs(a.pos.y - p.y) > 2) return;
      const k = 1.4 / d,
        goal = {
          x: p.x + (a.pos.x - p.x) * k,
          y: 0,
          z: p.z + (a.pos.z - p.z) * k,
        };
      a.points.splice(0, a.points.length, goal, { ...goal, x: goal.x + 0.3 });
      a.waypoint = 0;
      if (a.state === "Idle" || a.state === "Patrol" || a.state === "Return")
        a.enter("Patrol");
    });
  }
  // ---- Standing at work ----
  private temper(p: Player, agents: Agent[]) {
    const s = standingOf(this.profile);
    if (this.ticks % 60 === 1) {
      // The infamous unsettle the watch sooner and it calms more slowly.
      const w = wariness(s);
      watchTuning.near = base.near * w;
      watchTuning.far = base.far * w;
      watchTuning.calm = base.calm / w;
    }
    const knows = recognition(s);
    if (knows)
      for (const a of agents) {
        if (
          a.role !== "Watchman" ||
          a.hostile ||
          a.target.hp <= 0 ||
          !a.visible ||
          flat(a.pos, p) > 12
        )
          continue;
        a.wary = Math.min(1, a.wary + knows);
        if (a.wary > 0.3 && !this.recognised.has(a)) {
          this.recognised.add(a);
          this.hooks.notify("A watchman recognises your face");
        }
      }
    // The renowned hear from the townsfolk where the guards are.
    if (!warned(s) || this.ticks < this.whisper || this.ticks % 30) return;
    const guard = agents.find(
      (a) =>
        a.hostile &&
        a.target.hp > 0 &&
        a.group !== "Engaged" &&
        flat(a.pos, p) < 18 &&
        !a.visible,
    );
    const friend = agents.find(
      (a) => a.role === "Civilian" && a.target.hp > 0 && flat(a.pos, p) < 9,
    );
    if (!guard || !friend) return;
    this.whisper = this.ticks + 60 * 14;
    this.hooks.notify(
      "A townsperson whispers: " +
        guard.role.toLowerCase() +
        " to the " +
        bearing(p, guard.pos) +
        ", " +
        Math.round(flat(guard.pos, p)) +
        " m",
    );
  }
  // A giver's line, once, on walking up to them.
  private greet(p: Player, t: Tracker | undefined) {
    const g = this.giverNear(p, t);
    if (!g) {
      if (this.greeted && this.ticks % 30 === 0) this.greeted = undefined;
      return;
    }
    if (this.greeted === g.id) return;
    this.greeted = g.id;
    this.hooks.notify(g.giver.name + ': "' + g.giver.line + '"');
  }
  // Something asked for and handed over leaves the pack.
  handOver(o: Objective) {
    if (o.on === "use" && o.brings)
      this.combat?.pack.spend(o.brings.id, o.brings.qty);
  }
  // ---- Settling a challenge ----
  // Rewards and standing for a finished challenge, as lines for the
  // banner; or what to do after a failed one.
  settle(t: Tracker) {
    const c = t.mission;
    if (!isChallenge(c)) return "";
    if (t.status !== "complete")
      return (
        "Challenge failed: " +
        t.reason +
        ".\nFind " +
        c.giver.name +
        " to try again."
      );
    const p = this.profile,
      s = standingOf(p),
      pick = t.choice;
    const silver = payout(s, c.silver + (pick?.silver ?? 0)),
      renown = (c.renown ?? 0) + (pick?.renown ?? 0),
      infamy = (c.infamy ?? 0) + (pick?.infamy ?? 0);
    const before = gate(p).open;
    adjust(s, renown, infamy);
    p.renown = s.renown;
    p.infamy = s.infamy;
    if (pick?.branch) p.choices[c.id] = pick.branch;
    if (silver && this.combat) {
      this.combat.pack.give(ids.silver, silver);
      p.silver = this.combat.pack.count(ids.silver);
    } else p.silver += silver;
    if (c.grant) grant(c.grant, c.id);
    this.hooks.commit();
    const parts = [
      silver ? "+" + silver + " silver" : "",
      renown ? "Renown +" + renown : "",
      infamy ? "Infamy +" + infamy : "",
    ].filter(Boolean);
    return (
      (parts.length ? "\n" + parts.join("   ") : "") +
      (!before && gate(p).open
        ? "\nYour writ of passage is sealed. Show it at Leeward's Toll Gate."
        : "")
    );
  }
  // ---- Guidance ----
  // Where an objective points, for the tracker's range and bearing.
  where = (t: Tracker, i: number) => {
    const o = t.mission.objectives[i];
    if (o.on === "escort") return { x: o.x, z: o.z };
    if (o.on === "use") {
      const who = o.actor ? this.actors[o.actor] : undefined;
      return who && !who.down ? who : { x: o.x, z: o.z };
    }
    if (o.on === "down") {
      const who = o.actors.map((a) => this.actors[a]).find((a) => a && !a.down);
      return who;
    }
    return undefined;
  };
  // What the interact key does here, for the prompt line.
  prompt(p: Player, t: Tracker | undefined) {
    const aim = this.target(p, t);
    if (!aim) return "";
    if (aim.kind === "use") {
      const o = aim.o,
        need = [
          o.crouch && !this.crouched ? "crouch" : "",
          o.unseen && this.seen ? "you are watched" : "",
          o.armed && !this.armed ? "draw a weapon" : "",
          o.brings && (this.combat?.pack.count(o.brings.id) ?? 0) < o.brings.qty
            ? "you have not got it"
            : "",
        ].filter(Boolean);
      return (
        "G  " + o.verb + (need.length ? "   (" + need.join(", ") + ")" : "")
      );
    }
    const c = aim.c;
    return (
      "G  Take up: " +
      c.name +
      "   /   " +
      moralName[c.moral] +
      (t && t.status === "active" ? "   (drops " + t.mission.name + ")" : "")
    );
  }
  // Where a sealed writ still to be shown is taken: out by the North Gate,
  // and once on the road, to the counter at Leeward's.
  writAt(p?: Point) {
    const mine = this.profile;
    if (!gate(mine).open || mine.leave === "writ") return;
    return p && outOf(crosswind, p.x, p.z) < 0 ? exit() : counter;
  }
  // Minimap blips: givers near by, the live objective and the gate.
  blips(p: Player, t: Tracker | undefined) {
    const out: { x: number; z: number; colour: string; edge?: boolean }[] = [];
    for (const c of offered(this.profile))
      if (flat(c.giver, p) < 60)
        out.push({ x: c.giver.x, z: c.giver.z, colour: moralColour[c.moral] });
    if (t && isChallenge(t.mission) && t.status === "active") {
      const i = t.mission.objectives.findIndex(
        (o, i) => t.live(i) && !o.side && this.where(t, i),
      );
      const w = i >= 0 ? this.where(t, i) : undefined;
      if (w) out.push({ x: w.x, z: w.z, colour: "#ffcf70", edge: true });
    } else if (this.tracked) {
      const c = offered(this.profile).find((c) => c.id === this.tracked);
      if (c)
        out.push({
          x: c.giver.x,
          z: c.giver.z,
          colour: moralColour[c.moral],
          edge: true,
        });
    }
    const e = this.writAt(p);
    if (e) out.push({ x: e.x, z: e.z, colour: "#64ffe1", edge: true });
    return out;
  }
  // The live objectives' spots and actors, for the markers in the world.
  marks(t: Tracker | undefined) {
    const out: {
      x: number;
      y: number;
      z: number;
      fire: boolean;
      actor: boolean;
    }[] = [];
    if (!t || !isChallenge(t.mission) || t.status !== "active") return out;
    t.mission.objectives.forEach((o, i) => {
      if (!t.live(i)) return;
      if (o.on === "use") {
        const who = o.actor ? this.actors[o.actor] : undefined;
        if (o.actor && (!who || who.down)) return;
        const at = who ?? pt(o);
        out.push({ ...at, fire: o.verb === "Douse the fire", actor: !!who });
      } else if (o.on === "escort")
        out.push({ ...pt(o), fire: false, actor: false });
      else if (o.on === "down")
        for (const tag of o.actors) {
          const who = this.actors[tag];
          if (who && !who.down) out.push({ ...who, fire: false, actor: true });
        }
      else if (o.on === "reach")
        out.push({ ...pt(o), fire: false, actor: false });
    });
    return out;
  }
  // ---- The city map ----
  mapLine() {
    const p = this.profile,
      g = gate(p),
      all = allChallenges().filter((c) => !c.hidden);
    return (
      "Deeds " +
      all.filter((c) => completed(p, c.id)).length +
      "/" +
      all.length +
      "   /   " +
      (g.open
        ? "Writ sealed"
        : "Writ: story " +
          g.story +
          "/" +
          g.stories +
          ", deeds " +
          g.side +
          "/" +
          g.sides)
    );
  }
  drawMap(
    ctx: CanvasRenderingContext2D,
    at: (x: number, z: number) => [number, number],
  ) {
    const p = this.profile;
    for (const c of allChallenges()) {
      if (c.hidden) continue;
      const [x, y] = at(c.giver.x, c.giver.z),
        done = completed(p, c.id),
        open = available(p, c);
      if (!open && !done) continue;
      ctx.fillStyle = done ? "#58dfca88" : moralColour[c.moral];
      ctx.beginPath();
      const r = done ? 4 : c.story ? 9 : 7;
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.fill();
      if (!done && (c.story || c.id === this.tracked)) {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    const e = exit(),
      [gx, gy] = at(e.x, e.z),
      g = gate(p);
    ctx.strokeStyle = g.open ? "#64ffe1" : "#ff9186";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(gx, gy, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffcf70";
    ctx.fillText("◆ Honourable", 20, 56);
    ctx.fillStyle = "#ff5f6d";
    ctx.fillText("◆ Dishonourable", 20, 76);
    ctx.fillStyle = "#c79bff";
    ctx.fillText("◆ Choice", 20, 96);
    ctx.fillStyle = "#8fd3ff";
    ctx.fillText("◆ Daring", 20, 116);
    ctx.fillStyle = g.open ? "#64ffe1" : "#ff9186";
    ctx.fillText(
      g.open
        ? "○ Writ sealed: show it at Leeward"
        : "○ Writ of passage: story " +
            g.story +
            "/" +
            g.stories +
            ", deeds " +
            g.side +
            "/" +
            g.sides,
      20,
      136,
    );
  }
  // ---- Leaving the region ----
  summary() {
    const p = this.profile,
      all = allChallenges().filter((c) => !c.hidden),
      done = all.filter((c) => completed(p, c.id));
    const count = (m: Moral) => done.filter((c) => c.moral === m).length;
    const good =
      count("good") +
      Object.values(p.choices).filter((v) => v === "good").length;
    const bad =
      count("bad") + Object.values(p.choices).filter((v) => v === "bad").length;
    return {
      title: title(standingOf(p)),
      standing: "Renown " + p.renown + "   Infamy " + p.infamy,
      deeds: done.length + " of " + all.length + " deeds",
      honour: good + " honourable, " + bad + " dishonourable",
      quarters: quarters
        .map((q) => {
          const here = all.filter((c) => c.quarter === q.name);
          return (
            q.name +
            " " +
            here.filter((c) => completed(p, c.id)).length +
            "/" +
            here.length
          );
        })
        .join("  ·  "),
      silver: p.silver,
      found: p.found.length,
    };
  }
  // Mark the region done: the writ has been shown at Leeward's gate.
  leave() {
    const p = this.profile;
    p.region = { complete: true, at: Date.now() };
    this.hooks.commit();
    return this.summary();
  }
}
