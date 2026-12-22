import type { Combat, Target } from "./combat";
import type { Player, Point } from "./controller";
import { box } from "./world";
import { Navigation, type Node } from "./navigation";
import { staggerTicks } from "./archery";
import { guardCue, impactCue, playerMaterial } from "./impacts";

import { barks, cityWatch, watchTuning, yardWatch } from "./watch";

type Role = "Civilian" | "Guard" | "Melee" | "Archer" | "Elite" | "Watchman";
type State =
  | "Idle"
  | "Patrol"
  | "Suspicious"
  | "Investigate"
  | "Pursue"
  | "Attack"
  | "Defend"
  | "Search"
  | "Retreat"
  | "Return"
  // The city watch (src/watch.ts): a watchman picking on a townsperson, or
  // facing down a player with a weapon drawn; a townsperson stepping out of
  // a watchman's way, or cowering from one.
  | "Harass"
  | "Confront"
  | "Avoid"
  | "Cower";
const pt = (x: number, z: number, y = 0) => ({ x, y, z });
const dist = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const copy = (p: Point) => pt(p.x, p.z, p.y);
const facing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
const roles = {
  Civilian: { colour: "#35d6bc", hp: 60, speed: 3.6, range: 0, damage: 0 },
  Guard: { colour: "#ec8c2d", hp: 100, speed: 3.2, range: 1.9, damage: 14 },
  Melee: { colour: "#df495a", hp: 115, speed: 4.4, range: 2, damage: 18 },
  Archer: { colour: "#396ade", hp: 80, speed: 3.1, range: 13, damage: 10 },
  Elite: { colour: "#9357da", hp: 155, speed: 4, range: 2.2, damage: 24 },
  Watchman: { colour: "#b08a5a", hp: 100, speed: 3.4, range: 1.9, damage: 12 },
};
export class Agent {
  state: State = "Idle";
  age = 0;
  yaw = 0;
  waypoint = 1;
  pos: Node;
  last: Point;
  alert = 0;
  lost = 0;
  target: Target;
  path: Node[] = [];
  retry = 0;
  // Ability timers: alarm call, charge and the rest between charges.
  shout = 0;
  burst = 0;
  rest = 0;
  destination?: Point;
  cooldown = 0;
  noise?: Point;
  injured = false;
  travelled = 0;
  traversing = "";
  visible = false;
  // Ticks left reeling from a parry or a bash, for the stagger animation.
  staggered = 0;
  // Ticks spent waiting for another agent to move out of the way.
  blocked = 0;
  // Whether it fights the player. The watch keeps the peace until provoked.
  hostile: boolean;
  // A watchman's unease at a drawn weapon, 0 to 1, and whether it has
  // shouted a warning (patrol guards bark too).
  wary = 0;
  warned = false;
  // A watchman's victim, the blows still to land on it, and the ticks
  // before it picks on anyone again.
  victim?: Agent;
  blows = 0;
  spite = 0;
  // A townsperson: what it is backing away from, whether anyone but the
  // watch has hurt it, and its HP when last looked at.
  threat?: Point;
  harmed = false;
  seen = -1;
  get profile() {
    return roles[this.role];
  }
  get group() {
    if (
      this.state === "Idle" ||
      this.state === "Patrol" ||
      this.state === "Return" ||
      this.state === "Harass" ||
      this.state === "Avoid"
    )
      return "Routine";
    if (
      ["Suspicious", "Investigate", "Search", "Confront", "Cower"].includes(
        this.state,
      )
    )
      return "Alert";
    return "Engaged";
  }
  constructor(
    readonly role: Role,
    readonly points: Point[],
  ) {
    this.hostile = role !== "Civilian" && role !== "Watchman";
    this.pos = copy(points[0]);
    this.last = copy(this.pos);
    this.yaw = facing(this.pos, points[1]);
    const { x, y, z } = this.pos;
    this.target = {
      body: box(x, y + 0.91, z, 0.78, 1.82, 0.68, this.profile.colour),
      kind: "npc",
      role,
      hp: this.profile.hp,
      flash: 0,
      windup: 0,
      stun: 0,
    };
  }
  enter(state: State) {
    if (state === this.state) return;
    this.age = 0;
    this.state = state;
    if (state !== "Attack") this.target.windup = 0;
    if (state !== "Retreat" && state !== "Avoid" && state !== "Cower")
      this.threat = undefined;
    this.destination = undefined;
    if (!this.traversing) this.path = [];
  }
}
import { coverStatus } from "./stealth";
import { patrolRoutes } from "./district";
import { Takedowns } from "./takedown";
// Stealth training: where the player starts, in the foliage behind the first
// guard, and the ticks the guards hold still when it opens.
export const trainingStart = pt(0, -7.25);
// The cosine of half the angle an agent sees across.
export const sightCone = 0.48;
const firstGuardPause = 420,
  openingHold = 600;
export class Patrol {
  agents = [
    new Agent("Guard", [pt(0, -9), pt(0, -15), pt(4, -15), pt(4, -9)]),
    new Agent("Civilian", [pt(-4, -13), pt(-9, -13), pt(-9, -18)]),
    new Agent("Melee", [pt(-9, -6), pt(-5, -10), pt(-10, -12)]),
    new Agent("Archer", [pt(14, -8), pt(13, -16), pt(18, -10)]),
    new Agent("Elite", [pt(7, -11), pt(9, 5, 4), pt(10, 9, 4)]),
  ];
  nav = new Navigation();
  frame = 0;
  lure = 0;
  // Paired takedowns under way, and the bodies they leave.
  takedowns = new Takedowns();
  // The city watch, and the ticks before any watchman picks on anyone.
  watchmen: Agent[] = [];
  lull = 0;
  // A fixed sequence, so a run of the simulation repeats.
  private seed = 0x2f6e2b1;
  private rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  private between([lo, hi]: readonly [number, number]) {
    return lo + Math.floor(this.rand() * (hi - lo + 1));
  }
  // `watch` adds the city watch and the townsfolk they bully: in the city by
  // default, and in the patrol district when the game asks (src/main.ts).
  constructor(
    readonly combat: Combat,
    cityMode = false,
    training = false,
    watch = cityMode,
  ) {
    if (cityMode)
      this.agents = this.agents.map(
        (a, i) =>
          new Agent(
            a.role,
            patrolRoutes[i].map(([x, z, y]) => pt(x, z, y)),
          ),
      );
    if (training) {
      this.agents[4] = new Agent("Elite", [pt(11, 6, 4), pt(11, 9, 4)]);
      // The exercise opens quietly. The first guard pauses with its back to
      // the starting foliage for about seven seconds, a window to take it
      // down; everyone else holds their post for ten, and one who would face
      // the foliage there looks away from it instead, so the player has time
      // to read the prompt and crouch before anyone could look its way. They
      // see in front of them all the while.
      for (const [i, a] of this.agents.entries()) {
        a.age = i ? -openingHold : -firstGuardPause;
        if (Math.cos(facing(a.pos, trainingStart) - a.yaw) >= sightCone)
          a.yaw = facing(trainingStart, a.pos);
      }
    }
    if (watch) {
      const { watchmen, townsfolk } = cityMode ? cityWatch : yardWatch;
      const route = (r: (typeof watchmen)[number]) =>
        r.map(([x, z]) => pt(x, z));
      this.watchmen = watchmen.map((r, i) => {
        const a = new Agent("Watchman", route(r));
        // The first harassment comes a little while in, one watchman at a time.
        a.spite = this.between(watchTuning.first) + i * 240;
        return a;
      });
      this.agents.push(
        ...this.watchmen,
        ...townsfolk.map((r) => new Agent("Civilian", route(r))),
      );
    }
    combat.targets.push(...this.agents.map((a) => a.target));
  }
  // Hostiles left standing. The watch is not counted.
  get remaining() {
    return this.agents.filter(
      (a) => a.role !== "Civilian" && a.role !== "Watchman" && a.target.hp > 0,
    ).length;
  }
  // Whether a townsperson has been hurt by anyone but the watch: by the
  // player, a blast or a takedown. A watchman's cuffs do not count.
  get civilianHurt() {
    return this.agents.some((a) => a.harmed);
  }
  // Townsfolk whose HP has dropped since the last tick by something other
  // than the watch (whose blows move `seen` with them). The first look takes
  // the HP as it is, so a checkpoint restored with a bruised townsperson
  // does not count as harm.
  private inspect() {
    for (const a of this.agents) {
      if (a.role !== "Civilian") continue;
      if (a.seen >= 0 && a.target.hp < a.seen) a.harmed = true;
      a.seen = a.target.hp;
    }
  }
  hear(source: Point, radius: number) {
    const range = radius * this.combat.conditions.hearing;
    for (const a of this.agents)
      if (a.target.hp && dist(a.pos, source) <= range) a.noise = copy(source);
  }
  canSee(a: Agent, p: Player, cone = true) {
    const distance = dist(a.pos, p);
    if (cone && distance > 1.25 && coverStatus(p) === "Concealed") return false;
    const view = (a.role === "Elite" ? 20 : 16) * this.combat.conditions.sight;
    if (
      cone &&
      (distance > view * (p.height < 0.8 ? 0.4 : p.height < 1.5 ? 0.62 : 1) ||
        (distance > 1.4 && Math.cos(facing(a.pos, p) - a.yaw) < sightCone))
    )
      return false;
    const origin = pt(a.pos.x, a.pos.z, a.pos.y + 1.52);
    const aim = pt(p.x, p.z, p.y + p.height * 0.68);
    const length = dist(origin, aim) || 0.001;
    const d = pt(
      (aim.x - origin.x) / length,
      (aim.z - origin.z) / length,
      (aim.y - origin.y) / length,
    );
    return !this.combat.cast(origin, d, length, a.target.body).body;
  }
  private plan(a: Agent, goal: Point, force = false) {
    if (a.traversing) return;
    if (
      !force &&
      a.destination &&
      dist(a.destination, goal) < 0.85 &&
      (a.path.length || a.retry > 0)
    )
      return;
    a.destination = copy(goal);
    a.path = this.nav.route(a.pos, goal, a.role === "Elite");
    a.retry = a.path.length ? 0 : 30;
  }
  private decide(a: Agent, p: Player) {
    const was = a.group;
    const sight = this.canSee(a, p),
      noise = a.noise,
      hit = a.injured;
    a.noise = undefined;
    a.injured = false;
    a.visible = sight;
    const distance = dist(a.pos, p),
      ranged = a.role === "Archer",
      c = this.combat,
      // A weapon drawn in view within reach of notice.
      drawn = sight && c.armed && distance < watchTuning.notice;
    // A watchman struck, or one drawn into a fight by what it saw (a
    // takedown it witnessed), turns on the player with the watch near it.
    if (
      a.role === "Watchman" &&
      !a.hostile &&
      (hit || a.state === "Pursue" || a.state === "Attack")
    )
      this.provoke(a, p, watchTuning.rally);
    if (sight || hit) {
      a.last = copy(p);
      a.lost = 0;
      if (a.hostile)
        a.alert = Math.min(
          1,
          a.alert +
            (hit || distance < 3
              ? 1
              : (p.height < 1.5 ? 0.075 : 0.15) *
                (Math.hypot(p.vx, p.vz) > 3.1 ? 1.35 : 1) *
                // A drawn weapon is noticed sooner than a sheathed one.
                (drawn ? watchTuning.drawn : 1)),
        );
    } else {
      a.lost += 6;
      if (noise) {
        a.last = noise;
        a.alert = Math.max(0.45, a.alert);
      } else a.alert = Math.max(0, a.alert - 0.035);
    }
    if (a.group === "Routine" && a.state !== "Harass") a.warned = false;
    if (a.role === "Civilian")
      this.townsperson(a, sight, distance, !!noise || hit);
    else if (!a.hostile) this.watch(a, p, sight, distance, noise);
    else if (a.state !== "Retreat") {
      if (
        a.target.hp < a.profile.hp * 0.28 &&
        a.group === "Engaged" &&
        a.age > 12 &&
        !a.target.windup
      )
        a.enter("Retreat");
      else if (
        (sight && a.alert >= 0.99) ||
        hit ||
        (sight && a.group === "Engaged")
      ) {
        if (ranged && distance < 4 && !a.target.windup) a.enter("Defend");
        else if (distance <= a.profile.range && sight) a.enter("Attack");
        else a.enter("Pursue");
      } else if (a.group === "Engaged") {
        if (a.lost > 42) a.enter("Investigate");
        else a.enter("Pursue");
      } else if (sight) a.enter("Suspicious");
      else if (noise || (a.state === "Suspicious" && a.age > 36))
        a.enter("Investigate");
      // A guard who has spotted a drawn weapon shouts at it.
      if (
        a.role === "Guard" &&
        drawn &&
        a.state === "Suspicious" &&
        !a.warned
      ) {
        a.warned = true;
        this.bark(a, p, barks.guard);
      }
    }
    // Guards and elites call nearby allies to the player's position when
    // they first engage.
    if (
      was !== "Engaged" &&
      a.group === "Engaged" &&
      (a.role === "Guard" || a.role === "Elite") &&
      !a.shout
    ) {
      a.shout = 600;
      for (const b of this.agents)
        if (
          b !== a &&
          b.target.hp &&
          b.role !== "Civilian" &&
          dist(a.pos, b.pos) <= 14 * this.combat.conditions.hearing
        )
          b.noise = copy(a.last);
      this.combat.notify(a.role + " raises the alarm");
      this.combat.cue("alarm", a.pos);
    }
    // Melee fighters cover the last stretch in a burst of speed.
    if (
      a.role === "Melee" &&
      a.state === "Pursue" &&
      sight &&
      distance > 4 &&
      distance < 9 &&
      !a.rest
    ) {
      a.burst = 45;
      a.rest = 240;
    }
    switch (a.state) {
      case "Idle":
        if (a.age >= 36) a.enter("Patrol");
        break;
      case "Patrol":
      case "Return": {
        const goal = a.points[a.waypoint];
        if (dist(a.pos, goal) < 0.62 || a.age > 1200) {
          a.waypoint = (a.waypoint + 1) % a.points.length;
          a.enter("Idle");
        } else this.plan(a, goal);
        break;
      }
      case "Suspicious":
        a.yaw = facing(a.pos, a.last);
        break;
      case "Pursue":
        this.plan(a, a.last);
        break;
      case "Investigate":
        if (dist(a.pos, a.last) < 1.25 || a.age > 240) a.enter("Search");
        else this.plan(a, a.last);
        break;
      case "Search":
        a.yaw += 0.21;
        if (a.age > 180) {
          a.enter("Return");
          // A watchman who has lost the player goes back to keeping the peace.
          if (a.role === "Watchman") {
            a.hostile = false;
            a.wary = 0;
            a.alert = 0;
          }
        }
        break;
      case "Confront":
        // Close enough to have words, facing the drawn weapon.
        if (dist(a.pos, a.last) > watchTuning.standoff) this.plan(a, a.last);
        else {
          a.path = [];
          a.destination = undefined;
        }
        a.yaw = facing(a.pos, a.last);
        break;
      case "Harass":
        this.harass(a, p);
        break;
      case "Cower":
        if (a.threat) a.yaw = facing(a.pos, a.threat);
        if (
          a.age > watchTuning.give ||
          !this.watchmen.some((b) => b.victim === a)
        )
          a.enter("Retreat");
        break;
      case "Avoid":
        if (a.age > 240 || (a.age > 30 && !a.path.length)) {
          a.enter("Return");
          break;
        }
        if (!a.path.length && a.threat) {
          const away = facing(a.threat, a.pos);
          this.plan(
            a,
            pt(
              a.pos.x + 3.5 * Math.sin(away),
              a.pos.z + 3.5 * Math.cos(away),
              a.pos.y,
            ),
          );
        }
        break;
      case "Defend":
      case "Retreat": {
        if (a.age > 180 && a.state === "Retreat") {
          a.enter("Return");
          break;
        }
        const away = facing(a.threat ?? a.last, a.pos);
        if (!a.path.length)
          this.plan(
            a,
            pt(
              a.pos.x + 6 * Math.sin(away),
              a.pos.z + 6 * Math.cos(away),
              a.pos.y,
            ),
          );
        break;
      }
      case "Attack":
        a.yaw = facing(a.pos, p);
        if (!a.cooldown && !a.target.windup && !a.traversing)
          // An archer draws the bow for longer than a blow winds up.
          a.target.windup = ranged ? 48 : 30;
        break;
    }
  }
  // A shout: heard as a sound, and read as a notice by a player near enough.
  private bark(a: Agent, p: Player, lines: readonly string[], gain = 0.5) {
    this.combat.cue("td.alarm", a.pos, gain);
    if (dist(a.pos, p) <= watchTuning.earshot)
      this.combat.notify(
        a.role + ": " + lines[Math.floor(this.rand() * lines.length)],
      );
  }
  // Townsfolk run from noise, blows and the player close by (further when a
  // weapon is drawn), and step out of a watchman's way.
  private townsperson(
    a: Agent,
    sight: boolean,
    distance: number,
    startled: boolean,
  ) {
    const c = this.combat,
      shy = c.armed ? watchTuning.shy : 4;
    if (startled || (sight && (distance < shy || c.swing > 0))) {
      a.enter("Retreat");
      a.threat = undefined;
      return;
    }
    if (a.group !== "Routine" || a.state === "Avoid") return;
    for (const w of this.watchmen)
      if (
        w.target.hp &&
        w.victim !== a &&
        Math.abs(w.pos.y - a.pos.y) < 0.5 &&
        dist(w.pos, a.pos) < watchTuning.avoid
      ) {
        a.enter("Avoid");
        a.threat = copy(w.pos);
        return;
      }
  }
  // A watchman at peace with the player: uneasy at a weapon drawn in view,
  // warning, then coming over, and turning on the player if it stays out
  // (or is used); settling again once it is put away. Otherwise on its
  // rounds, looking into noises and now and then picking on a townsperson.
  private watch(
    a: Agent,
    p: Player,
    sight: boolean,
    distance: number,
    noise?: Point,
  ) {
    const t = watchTuning,
      c = this.combat,
      drawn = sight && c.armed && distance < t.notice;
    if (drawn)
      a.wary = Math.min(
        1,
        a.wary +
          (distance < t.close ? t.near : t.far) *
            (c.swing || c.draw || c.aiming ? t.swing : 1),
      );
    else a.wary = Math.max(0, a.wary - t.calm);
    a.alert = Math.max(a.alert, a.wary);
    if (a.wary >= 1) {
      this.provoke(a, p, t.join);
      this.bark(a, p, barks.hostile, 0.8);
      return;
    }
    if (drawn && a.wary >= t.bark) {
      if (a.victim) this.release(a);
      if (!a.warned) {
        a.warned = true;
        this.bark(a, p, barks.warn);
      }
      a.enter(a.wary >= t.approach ? "Confront" : "Suspicious");
      return;
    }
    if (drawn && a.group === "Routine" && a.state !== "Harass") {
      // Turns to watch the weapon before it says anything.
      a.enter("Suspicious");
      return;
    }
    if (a.state === "Suspicious" || a.state === "Confront") {
      if (!drawn && a.wary < t.settle) a.enter("Return");
      return;
    }
    if (noise && a.group === "Routine") {
      if (a.victim) this.release(a);
      a.enter("Investigate");
      return;
    }
    if (a.group === "Routine" && a.state !== "Harass" && !a.spite && !this.lull)
      this.pick(a);
  }
  // Picks the nearest townsperson about its business on its level.
  private pick(a: Agent) {
    let best: Agent | undefined,
      score = watchTuning.reach;
    for (const v of this.agents) {
      if (
        v.role !== "Civilian" ||
        !v.target.hp ||
        v.group !== "Routine" ||
        // One already knocked about to the floor is left alone.
        v.target.hp <= watchTuning.floor ||
        this.takedowns.holds(v) ||
        Math.abs(v.pos.y - a.pos.y) > 0.5 ||
        this.watchmen.some((w) => w.victim === v)
      )
        continue;
      const d = dist(a.pos, v.pos);
      if (d < score) {
        best = v;
        score = d;
      }
    }
    if (!best) {
      // Nobody about: look again in a couple of seconds.
      a.spite = 120;
      return;
    }
    a.victim = best;
    a.warned = false;
    a.blows = this.between(watchTuning.blows);
    a.enter("Harass");
    this.lull = watchTuning.lull + watchTuning.chase;
  }
  // Walks up to the victim, cornering it, and lands its blows.
  private harass(a: Agent, p: Player) {
    const t = watchTuning,
      v = a.victim;
    if (
      !v ||
      !v.target.hp ||
      this.takedowns.holds(v) ||
      v.state === "Retreat" ||
      a.age > t.chase
    ) {
      this.release(a);
      return;
    }
    const d = dist(a.pos, v.pos);
    if (d < t.cower) {
      if (v.state !== "Cower") {
        v.enter("Cower");
        v.path = [];
      }
      v.threat = copy(a.pos);
    }
    if (d > t.arm) {
      this.plan(a, v.pos);
      return;
    }
    a.path = [];
    a.destination = undefined;
    a.yaw = facing(a.pos, v.pos);
    if (a.target.windup || a.cooldown) return;
    if (a.blows <= 0) {
      this.release(a);
      return;
    }
    // The first blow comes with words.
    if (!a.warned) {
      a.warned = true;
      this.bark(a, p, barks.harass, 0.4);
    }
    a.target.windup = t.windup;
  }
  // A shove or a cuff landing on the victim: it reels back, a little hurt,
  // and the last may put it on the ground. It is never beaten to death.
  private shove(a: Agent) {
    const t = watchTuning,
      v = a.victim;
    a.cooldown = t.gap;
    a.blows--;
    if (!v || !v.target.hp || dist(a.pos, v.pos) > t.arm + 0.6) return;
    const amount = Math.min(t.damage, Math.max(0, v.target.hp - t.floor));
    v.target.hp -= amount;
    v.seen = v.target.hp;
    v.staggered = Math.max(v.staggered, staggerTicks);
    if (!a.blows && this.rand() < t.knockdown) v.target.stun = t.down;
    v.yaw = facing(v.pos, a.pos);
    // Pushed back a step, unless something is in the way.
    const away = facing(a.pos, v.pos),
      next: Node = {
        ...v.pos,
        x: v.pos.x + 0.35 * Math.sin(away),
        z: v.pos.z + 0.35 * Math.cos(away),
      };
    if (!v.traversing && this.nav.clear(v.pos, next)) {
      v.pos = next;
      Object.assign(v.target.body, { x: next.x, z: next.z });
    }
    const c = this.combat,
      blow = impactCue("fist", "cloth", !a.blows);
    c.cue(blow.name, v.pos, blow.gain);
    c.cue("td.muffle", v.pos, 0.7);
  }
  // The watchman leaves its victim be, which runs off.
  private release(a: Agent) {
    const v = a.victim;
    a.victim = undefined;
    a.blows = 0;
    a.target.windup = 0;
    a.spite = this.between(watchTuning.rest);
    this.lull = Math.min(this.lull, watchTuning.lull);
    if (v?.target.hp && v.state === "Cower") {
      v.enter("Retreat");
      v.threat = copy(a.pos);
    }
    if (a.state === "Harass") a.enter("Return");
  }
  // A watchman turns on the player, and the watch within `radius` with it.
  provoke(a: Agent, p: Player, radius: number) {
    const reach = radius * this.combat.conditions.hearing;
    let turned = false;
    for (const b of this.watchmen) {
      if (!b.target.hp || b.hostile || (b !== a && dist(a.pos, b.pos) > reach))
        continue;
      if (b.victim) this.release(b);
      b.hostile = true;
      b.wary = b.alert = 1;
      b.last = copy(p);
      b.lost = 0;
      b.enter("Pursue");
      turned = true;
    }
    if (turned) {
      this.combat.notify("The watch turns on you");
      this.combat.cue("alarm", a.pos, 0.6);
    }
  }
  private strike(a: Agent, p: Player, yaw: number) {
    a.cooldown = a.role === "Archer" ? 96 : 54;
    if (a.role === "Archer" && dist(a.pos, p) <= a.profile.range + 0.2) {
      // An arrow at a player behind built cover hits the cover instead.
      const c = this.combat,
        from = pt(a.pos.x, a.pos.z, a.pos.y + 1.52),
        aim = pt(p.x, p.z, p.y + p.height * 0.68),
        length = dist(from, aim) || 0.001;
      const hit = c.cast(
        from,
        pt(
          (aim.x - from.x) / length,
          (aim.z - from.z) / length,
          (aim.y - from.y) / length,
        ),
        length,
        a.target.body,
      );
      if (hit.target?.kind === "structure") {
        c.traces.push({
          from: pt(from.x, from.z, from.y - 0.12),
          to: hit.point,
          life: 10,
          arrow: true,
        });
        c.cue("bow", a.pos);
        // The arrow sounds by the cover it strikes.
        c.arrowStrike(
          hit.point,
          pt(
            (aim.x - from.x) / length,
            (aim.z - from.z) / length,
            (aim.y - from.y) / length,
          ),
          40,
          hit.body,
          hit.target,
        );
        c.damage({
          target: hit.target,
          // A war arrow, a little lighter than the player's.
          amount: 35,
          source: "shot",
          at: hit.point,
          quiet: true,
        });
        return;
      }
    }
    if (
      !this.canSee(a, p, false) ||
      dist(a.pos, p) > a.profile.range + 0.2 ||
      ["Roll", "DiveRoll", "LandRoll"].includes(p.state)
    )
      return;
    const c = this.combat;
    if (a.role === "Archer")
      c.traces.push({
        from: pt(a.pos.x, a.pos.z, a.pos.y + 1.4),
        to: pt(p.x, p.z, p.y + 1.1),
        life: 10,
        arrow: true,
      });
    c.cue(a.role === "Archer" ? "bow" : "whoosh", a.pos);
    // A raised guard facing the attacker blocks. Its opening ticks parry a
    // blow, which staggers the attacker; an arrow can only be blocked.
    const blocked = c.guard && Math.cos(facing(p, a.pos) - yaw) > 0.15;
    if (blocked && c.parrying && a.role !== "Archer") {
      c.stagger(a.target, staggerTicks);
      c.deflect(p, a.pos, a.role);
      return;
    }
    if (blocked) {
      p.stamina = Math.max(0, p.stamina - 12);
      p.recovery = 1;
    }
    const damage = blocked ? 3 : a.profile.damage;
    p.health = Math.max(0, p.health - damage);
    // A sword met by the guard rings by what met it; one that gets through
    // cuts the jerkin as well as hurting.
    const sword = a.role !== "Archer";
    if (sword && blocked) c.cue(guardCue(c.weapon.name, false), p);
    else {
      if (sword) {
        const cut = impactCue("blade", playerMaterial);
        c.cue(cut.name, p, cut.gain);
      } else {
        // An arrow whizzes in and thunks home, or is turned by the guard.
        c.arrowAtPlayer(pt(a.pos.x, a.pos.z, a.pos.y + 1.4), p, !!blocked);
      }
      c.cue(blocked ? "block" : "hurt", p);
    }
    c.notify(a.role + "  -" + damage + " HP");
  }
  private walk(a: Agent, p: Player) {
    const n = a.path[0];
    if (!n) return;
    const o = a.pos;
    const step =
      (a.group === "Routine" ? 1.65 : a.profile.speed * (a.burst ? 1.6 : 1)) /
      60;
    const length = Math.hypot(n.x - o.x, n.z - o.z);
    const fraction = Math.min(1, step / Math.max(0.0001, length));
    const next: Node = {
      x: o.x + (n.x - o.x) * fraction,
      z: o.z + (n.z - o.z) * fraction,
      y: o.y + (n.y - o.y) * fraction,
      link: n.link ?? o.link,
    };
    if (n.link === "Vault") {
      a.traversing = "Vault";
      next.y =
        1.48 *
        Math.sin(Math.PI * Math.min(1, Math.max(0, 1 - (length - step) / 2)));
    } else if (n.link === "Stairs" || o.link === "Stairs")
      a.traversing = "Stairs";
    if (next.link === "Stairs")
      next.y = Math.min(4, Math.max(0, ((next.z + 3.5 + 0.22) * 2) / 3));
    if (!this.nav.clear(o, next)) {
      a.path = [];
      a.traversing = "";
      a.destination = undefined;
      return;
    }
    // Stop short of the player, but never halfway over a vault or stairs.
    if (!a.traversing && dist(next, p) < 0.78 && dist(next, p) < dist(o, p))
      return;
    // Give way to another agent, but not for ever: after half a second the
    // agent squeezes past, so two cannot block each other for good.
    if (
      a.blocked < 30 &&
      this.agents.some(
        (b) =>
          b !== a &&
          b.target.hp &&
          dist(b.pos, next) < 0.7 &&
          dist(b.pos, next) < dist(b.pos, o),
      )
    ) {
      a.blocked++;
      return;
    }
    a.blocked = 0;
    a.yaw = a.state === "Defend" ? facing(a.pos, a.last) : facing(o, n);
    a.pos = next;
    a.travelled += step;
    if (fraction === 1) {
      a.pos = { ...n, link: n.link === "Vault" ? undefined : n.link };
      a.path.shift();
      a.traversing = "";
    }
    Object.assign(a.target.body, { x: a.pos.x, y: a.pos.y + 0.91, z: a.pos.z });
  }
  // An agent knocked off balance reels for a while, its attack cut short.
  reel(t: Target, ticks: number) {
    const a = this.agents.find((x) => x.target === t);
    if (a) a.staggered = Math.max(a.staggered, ticks);
  }
  // Set by the developer tools to hold every agent still.
  frozen = false;
  step(p: Player, yaw: number) {
    this.inspect();
    this.takedowns.step(this, p);
    if (this.frozen) return;
    this.frame++;
    if (this.lure) this.lure--;
    if (this.lull) this.lull--;
    const dirty = this.nav.sync(this.combat.build.revision);
    if (this.frame % 18 === 0 && p.grounded && Math.hypot(p.vx, p.vz) > 3.1)
      this.hear(p, (p.state === "Sprint" ? 10 : 5) * this.combat.perks.noise);
    for (const [i, a] of this.agents.entries()) {
      if (!a.target.hp || this.takedowns.holds(a)) continue;
      if (a.target.flash === 7) a.injured = true;
      if (a.staggered) a.staggered--;
      if (a.target.stun) {
        a.target.stun--;
        continue;
      }
      a.age++;
      if (a.cooldown) a.cooldown--;
      if (a.retry) a.retry--;
      if (a.shout) a.shout--;
      if (a.burst) a.burst--;
      if (a.rest) a.rest--;
      if (a.spite) a.spite--;
      if (dirty && !a.traversing) {
        a.path = [];
        a.destination = undefined;
      }
      if ((this.frame + i) % 6 === 0) this.decide(a, p);
      if (a.target.windup && !--a.target.windup) {
        if (a.state === "Harass") this.shove(a);
        else this.strike(a, p, yaw);
      }
      this.walk(a, p);
    }
  }
}
