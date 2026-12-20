import type { Combat, Target } from "./combat";
import type { Player, Point } from "./controller";
import { box } from "./world";
import { Navigation, type Node } from "./navigation";
import { staggerTicks } from "./archery";
import { guardCue, impactCue, playerMaterial } from "./impacts";

type Role = "Civilian" | "Guard" | "Melee" | "Archer" | "Elite";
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
  | "Return";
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
  get profile() {
    return roles[this.role];
  }
  get group() {
    if (
      this.state === "Idle" ||
      this.state === "Patrol" ||
      this.state === "Return"
    )
      return "Routine";
    if (["Suspicious", "Investigate", "Search"].includes(this.state))
      return "Alert";
    return "Engaged";
  }
  constructor(
    readonly role: Role,
    readonly points: Point[],
  ) {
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
  constructor(
    readonly combat: Combat,
    cityMode = false,
    training = false,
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
    combat.targets.push(...this.agents.map((a) => a.target));
  }
  get remaining() {
    return this.agents.filter((a) => a.role !== "Civilian" && a.target.hp > 0)
      .length;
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
      ranged = a.role === "Archer";
    if (sight || hit) {
      a.last = copy(p);
      a.lost = 0;
      a.alert = Math.min(
        1,
        a.alert +
          (hit || distance < 3
            ? 1
            : (p.height < 1.5 ? 0.075 : 0.15) *
              (Math.hypot(p.vx, p.vz) > 3.1 ? 1.35 : 1)),
      );
    } else {
      a.lost += 6;
      if (noise) {
        a.last = noise;
        a.alert = Math.max(0.45, a.alert);
      } else a.alert = Math.max(0, a.alert - 0.035);
    }
    if (a.role === "Civilian") {
      if (noise || hit || (sight && (distance < 4 || this.combat.swing > 0)))
        a.enter("Retreat");
    } else if (a.state !== "Retreat") {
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
        if (a.age > 180) a.enter("Return");
        break;
      case "Defend":
      case "Retreat": {
        if (a.age > 180 && a.state === "Retreat") {
          a.enter("Return");
          break;
        }
        const away = facing(a.last, a.pos);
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
    this.takedowns.step(this, p);
    if (this.frozen) return;
    this.frame++;
    if (this.lure) this.lure--;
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
      if (dirty && !a.traversing) {
        a.path = [];
        a.destination = undefined;
      }
      if ((this.frame + i) % 6 === 0) this.decide(a, p);
      if (a.target.windup && !--a.target.windup) this.strike(a, p, yaw);
      this.walk(a, p);
    }
  }
}
