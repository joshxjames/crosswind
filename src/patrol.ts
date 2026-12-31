import type { Combat, Target } from "./combat";
import { blowStrength, noteBlow } from "./ragdoll";
import type { Player, Point } from "./controller";
import { box, type Box } from "./world";
import { eastRoof, Navigation, wildAt, type Node } from "./navigation";
import { crosswind, outOf, play, type Settlement } from "./realm";
import { terrainAt } from "./terrain";
import {
  begin,
  climb,
  Scaling,
  scalingTuning,
  type Climb,
  type Spot,
} from "./scaling";
import { staggerTicks } from "./archery";
import { guardCue, impactCue, playerMaterial } from "./impacts";

import {
  corner,
  passing,
  steerTuning,
  turnTo,
  wrap,
  type Other,
} from "./steering";
import { alarmTuning, barks, cityWatch, watchTuning, yardWatch } from "./watch";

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
const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const facing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
const roles = {
  Civilian: { colour: "#35d6bc", hp: 60, speed: 3.6, range: 0, damage: 0 },
  Guard: { colour: "#ec8c2d", hp: 100, speed: 3.2, range: 1.9, damage: 14 },
  Melee: { colour: "#df495a", hp: 115, speed: 4.4, range: 2, damage: 18 },
  Archer: { colour: "#396ade", hp: 80, speed: 3.1, range: 13, damage: 10 },
  Elite: { colour: "#9357da", hp: 155, speed: 4, range: 2.2, damage: 24 },
  Watchman: { colour: "#b08a5a", hp: 100, speed: 3.4, range: 1.9, damage: 12 },
};
// Leeward's Wardens (src/wardens.ts) are drilled men in good steel: harder
// to put down than any city's watch and quicker on their feet.
const warden = {
  ...roles.Watchman,
  hp: 135,
  speed: 3.9,
  range: 2.1,
  damage: 17,
};
export class Agent {
  state: State = "Idle";
  age = 0;
  // The way it faces, the way it means to face and the turn under way
  // (src/steering.ts): to turn someone, set `heading`. Setting `yaw` puts
  // them facing that way at once.
  private faces = 0;
  heading = 0;
  spin = 0;
  get yaw() {
    return this.faces;
  }
  set yaw(to: number) {
    this.faces = this.heading = to;
    this.spin = 0;
  }
  // A tick of turning towards the heading.
  turn(rate: number) {
    if (this.heading === this.faces) return;
    const t = turnTo(this.faces, this.heading, this.spin, rate);
    this.faces = t.yaw;
    this.spin = t.spin;
  }
  // Its speed over the ground, metres a second, and how far its line is
  // shifted to pass someone, radians.
  going = 0;
  swerve = 0;
  // Which way it faced as it began to search, and how far its head is
  // turned from its body, which its sight follows.
  ahead = 0;
  gaze = 0;
  waypoint = 1;
  pos: Node;
  last: Point;
  alert = 0;
  lost = 0;
  target: Target;
  path: Node[] = [];
  retry = 0;
  // Searches for a way that have failed in a row.
  fails = 0;
  // Ability timers: alarm call, charge and the rest between charges.
  shout = 0;
  burst = 0;
  rest = 0;
  // Running flat out after a player who has got ahead (see chaseTuning).
  sprint = false;
  // Whether it had to sprint for where it is going, for its patience.
  distant = false;
  // The wall it is climbing, the top it has climbed onto (none on the
  // ground) and the one it climbed from, and how many ways up have failed.
  climb?: Climb;
  perch?: Box;
  below?: Box;
  tries = 0;
  falling = 0;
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
  // Whether it fights the player.
  hostile: boolean;
  // Whether it keeps the city's law: at peace until the player commits a
  // crime (see Patrol.crime), and again once it has lost them. The watch,
  // the roof sentries and the city's patrol; not a mission's hostiles.
  lawful: boolean;
  // A watchman's unease at a drawn weapon, 0 to 1, and whether it has
  // shouted a warning (patrol guards bark too).
  wary = 0;
  warned = false;
  // A watchman's victim, the blows still to land on it, and the ticks
  // before it picks on anyone again.
  victim?: Agent;
  blows = 0;
  spite = 0;
  // What a townsperson is backing away from, whether anyone but the watch
  // has hurt it, and anyone's HP when last looked at.
  threat?: Point;
  harmed = false;
  seen = -1;
  // Keeps a shop counter (src/interiors.ts): not shy of customers.
  counter = false;
  // The busy city (src/crowd.ts). Whether it belongs to the city's watch
  // (watchmen and roof sentries, never a mission's hostiles); whether it is
  // simulated by distance (`tier`: 0 full, 1 paths only, 2 coarse); one of
  // the crowd; the roof it keeps; the partner it walks beside; ticks it
  // rests at each stop; its walking pace; what it carries; its looks; and
  // whether it has gone indoors.
  civic: boolean;
  lod = false;
  tier = 0;
  crowd = false;
  roof?: Roof;
  escort?: Agent;
  dwell = 36;
  pace = 1;
  carry = "";
  look = -1;
  inside = false;
  // The horse it rides, and ticks left on the ground after being pulled
  // off it (src/horses.ts).
  mount?: import("./horses").Horse;
  thrown = 0;
  // Somebody on the road between the towns, and how far along it they have
  // come (src/travellers.ts): they walk it rather than the town's grid.
  trek?: import("./travellers").Trek;
  // Whom it has stopped to talk to, or to stand by while its partner does
  // (src/parley.ts); and ticks a guard who has been talked to lets the
  // player be where they should not.
  talking?: { readonly x: number; readonly z: number };
  leave = 0;
  // One of Leeward's Wardens, not Crosswind's watch, and the decisions they
  // have put up with a drawn blade for.
  warden = false;
  patience = 0;
  get profile() {
    return this.warden && this.role === "Watchman" ? warden : roles[this.role];
  }
  // What the player reads them called.
  get title() {
    return this.warden ? "Warden" : this.role;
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
    this.civic = this.lawful = role === "Watchman";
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
    this.gaze = 0;
    this.distant = false;
    if (state === "Search") this.ahead = this.yaw;
    if (state !== "Attack") this.target.windup = 0;
    if (state !== "Retreat" && state !== "Avoid" && state !== "Cower")
      this.threat = undefined;
    this.destination = undefined;
    if (!this.traversing) this.path = [];
  }
}
import { coverStatus } from "./stealth";
import {
  Crowd,
  crowdTuning,
  onRoof,
  rangeOf,
  viewOf,
  type Roof,
} from "./crowd";
import { patrolRoutes } from "./district";
import { keepers, shopFolk } from "./interiors";
import { along, Takedowns } from "./takedown";
import { SightGrid } from "./sightGrid";
import { wardenBarks, wardenTuning } from "./wardens";
import { deckAt } from "./riverside";
// Up on a bridge or out on a hillside is off the height of the streets, but
// still walked to.
const onBridge = (p: Point) =>
  (p.z < -126 && Math.abs((deckAt(p.x, p.z) ?? -9) - p.y) < 0.6) ||
  Math.abs(terrainAt(p.x, p.z) - p.y) < 0.8;
// Stealth training: where the player starts, in the foliage behind the first
// guard, and the ticks the guards hold still when it opens.
export const trainingStart = pt(0, -7.25);
// A search on the spot, in ticks: the head turns to one side and the other,
// then the body turns round and the head does the same behind. A longer
// search goes round again. Radians from the way it first faced (`turn`), and
// the head from the body (`gaze`).
export const searchTicks = 300;
const side = 1.13;
const glances: [number, number][] = [
  [0, 0],
  [30, -side],
  [55, -side],
  [95, side],
  [120, side],
  [140, 0],
  [175, 0],
  [205, -side],
  [225, -side],
  [260, side],
  [280, side],
  [300, 0],
];
export function lookAbout(age: number) {
  const round = Math.floor(age / searchTicks),
    t = age - round * searchTicks;
  const half: [number, number][] = [
    [130, 0],
    [175, Math.PI],
  ];
  return { turn: round * Math.PI + along(half, t), gaze: along(glances, t) };
}
// The city's guards after the player (the yard's patrol and a mission's
// hostiles keep to the pace those were set for, and to the ground): they break into a sprint once this far behind and
// ease off this close, in metres, at a speed just short of the player's run
// (6 m/s). So running keeps the player ahead, but only getting out of sight,
// hiding or climbing loses them. A climb takes longer than a walk to where
// the player was last seen, so they keep at it for `climb` ticks, not `walk`,
// and for `run` ticks when they have far to sprint.
export const chaseTuning = {
  from: 8,
  to: 4,
  speed: 5.6,
  walk: 240,
  run: 600,
  climb: 900,
};
// The cosine of half the angle an agent sees across.
export const sightCone = 0.48;
// Ticks spent making for where the player was last known to be.
const patience = (a: Agent) =>
  a.perch || a.path.at(-1)?.climb
    ? chaseTuning.climb
    : a.distant
      ? chaseTuning.run
      : chaseTuning.walk;
const firstGuardPause = 420,
  openingHold = 600;
export class Patrol {
  // The town it keeps.
  readonly town: Settlement = play.town;
  agents = [
    new Agent("Guard", [pt(0, -9), pt(0, -15), pt(4, -15), pt(4, -9)]),
    new Agent("Civilian", [pt(-4, -13), pt(-9, -13), pt(-9, -18)]),
    new Agent("Melee", [pt(-9, -6), pt(-5, -10), pt(-10, -12)]),
    new Agent("Archer", [pt(14, -8), pt(13, -16), pt(18, -10)]),
    new Agent("Elite", [pt(7, -11), pt(9, 5, 4), pt(10, 9, 4)]),
  ];
  nav: Navigation;
  scaling: Scaling;
  // Lines of sight through the city's solids, filed for speed.
  sight = new SightGrid();
  frame = 0;
  lure = 0;
  // Ticks the guards stay on alert after the last alarm (src/watch.ts).
  alarm = 0;
  raiseAlarm() {
    if (!this.alarm) this.combat.notify("The guards are on alert");
    this.alarm = alarmTuning.ticks;
  }
  // How much further an agent sees and hears than usual.
  keen(a: Agent) {
    return this.alarm && a.role !== "Civilian" ? alarmTuning.sense : 1;
  }
  // Black magic (src/spells.ts): smoke that sight cannot pass, and how far
  // the cloaked player is seen at, as a fraction.
  magic?: { veiled(from: Point, to: Point): boolean; sight(p: Player): number };
  // Paired takedowns under way, and the bodies they leave.
  takedowns = new Takedowns();
  // The city watch, and the ticks before any watchman picks on anyone.
  watchmen: Agent[] = [];
  // The busy city, once populated (src/crowd.ts).
  crowd?: Crowd;
  // Whoever the player is talking to (src/parley.ts).
  partner?: Agent;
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
    // The grid over the town, when it has been laid out already.
    nav = new Navigation(),
  ) {
    this.nav = nav;
    this.scaling = new Scaling(nav);
    // Another town's people are all its crowd's and its Wardens'.
    if (this.town !== crosswind) {
      this.agents = [];
      return;
    }
    if (cityMode)
      this.agents = this.agents.map(
        (a, i) =>
          new Agent(
            a.role,
            patrolRoutes[i].map(([x, z, y]) => pt(x, z, y)),
          ),
      );
    // In the city the patrol answers to its law too, but does not bully.
    if (cityMode)
      for (const a of this.agents)
        if (a.role !== "Civilian") {
          a.lawful = true;
          a.hostile = false;
          a.spite = Infinity;
        }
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
        // Shopkeepers and their customers on Shop Row (src/interiors.ts).
        ...(cityMode ? shopFolk : []).map((r) =>
          Object.assign(new Agent("Civilian", route(r)), {
            counter: keepers.includes(r),
          }),
        ),
      );
    }
    combat.targets.push(...this.agents.map((a) => a.target));
  }
  // Hostiles left standing. The watch is not counted.
  get remaining() {
    return this.agents.filter(
      (a) => a.role !== "Civilian" && !a.civic && a.target.hp > 0,
    ).length;
  }
  // Whether a townsperson has been hurt by anyone but the watch: by the
  // player, a blast or a takedown. A watchman's cuffs do not count.
  get civilianHurt() {
    return this.agents.some((a) => a.harmed);
  }
  // Townsfolk and guards whose HP has dropped since the last tick by
  // something other than the watch (whose blows move `seen` with them): the
  // player's doing, and a crime. The first look takes the HP as it is, so a
  // checkpoint restored with a bruised townsperson does not count as harm.
  private inspect(p: Player) {
    for (const a of this.agents) {
      const hurt = a.seen >= 0 && a.target.hp < a.seen;
      a.seen = a.target.hp;
      if (!hurt) continue;
      if (!a.target.hp) this.takedowns.fell(a);
      if (a.role === "Civilian") {
        a.harmed = true;
        this.crime(a, p);
        // Who sees a guard taken down is for the takedown to judge.
      } else if (a.lawful && !this.takedowns.holds(a)) this.crime(a, p);
    }
  }
  // The player has hurt `victim`. A guard still standing defends itself, and
  // any other who sees the player attack it joins in. For a townsperson,
  // guards near enough to hear come as well.
  private crime(victim: Agent, p: Player) {
    const reach =
      victim.role === "Civilian"
        ? watchTuning.rally * this.combat.conditions.hearing
        : 0;
    this.provoke(
      p,
      this.agents.filter(
        (b) =>
          b.lawful &&
          !b.hostile &&
          b.target.hp > 0 &&
          !b.inside &&
          (b === victim ||
            dist(b.pos, victim.pos) < reach ||
            this.canSee(b, p)),
      ),
    );
    // Guards within earshot who saw nothing come to look.
    for (const b of this.agents)
      if (
        b !== victim &&
        b.lawful &&
        !b.hostile &&
        b.target.hp > 0 &&
        !b.inside &&
        dist(b.pos, victim.pos) <
          watchTuning.rally * this.combat.conditions.hearing
      )
        b.noise = copy(victim.pos);
  }
  // Those who keep the law and would see the player rob `victim`.
  witnesses(victim: Agent, p: Player) {
    return this.agents.filter(
      (b) =>
        b !== victim &&
        b.role !== "Civilian" &&
        b.target.hp > 0 &&
        !b.inside &&
        dist(b.pos, p) < 40 &&
        this.canSee(b, p),
    );
  }
  // A theft that was seen, or that its victim knows who to blame for.
  theft(victim: Agent, p: Player, known: boolean) {
    const near = watchTuning.rally * this.combat.conditions.hearing;
    this.provoke(
      p,
      this.agents.filter(
        (b) =>
          b.lawful &&
          !b.hostile &&
          b.target.hp > 0 &&
          !b.inside &&
          ((b === victim && known) ||
            (known && dist(b.pos, victim.pos) < near) ||
            this.canSee(b, p)),
      ),
    );
    if (victim.role === "Civilian" && known && !victim.mount) {
      victim.threat = copy(p);
      victim.enter("Retreat");
    }
  }
  // Someone calls out, and the player reads it if near enough.
  cry(a: Agent, p: Player, line: string) {
    this.bark(a, p, [line], 0.7);
  }
  // `footfall` is only someone running, which is no business of the law's.
  hear(source: Point, radius: number, footfall = false) {
    const range = radius * this.combat.conditions.hearing;
    for (const a of this.agents)
      if (
        a.target.hp &&
        !a.inside &&
        !(footfall && a.lawful && !a.hostile) &&
        dist(a.pos, source) <= range * this.keen(a)
      )
        a.noise = copy(source);
  }
  canSee(a: Agent, p: Player, cone = true) {
    const distance = dist(a.pos, p);
    if (cone && distance > 1.25 && coverStatus(p) === "Concealed") return false;
    const view =
      viewOf(a) *
      this.combat.conditions.sight *
      this.keen(a) *
      // A hood hides the face from anyone not already after the player.
      (a.group === "Engaged" ? 1 : this.combat.hood.sight) *
      (this.magic?.sight(p) ?? 1);
    if (
      cone &&
      (distance > view * (p.height < 0.8 ? 0.4 : p.height < 1.5 ? 0.62 : 1) ||
        (distance > this.sense(a, p) &&
          Math.cos(facing(a.pos, p) - a.yaw - a.gaze) < sightCone))
    )
      return false;
    const origin = pt(a.pos.x, a.pos.z, a.pos.y + 1.52);
    const aim = pt(p.x, p.z, p.y + p.height * 0.68);
    if (this.magic?.veiled(origin, aim)) return false;
    const length = dist(origin, aim) || 0.001;
    const d = pt(
      (aim.x - origin.x) / length,
      (aim.z - origin.z) / length,
      (aim.y - origin.y) / length,
    );
    return !this.look(origin, d, length, a.target.body).body;
  }
  // Someone right behind it is felt there, but not by people at peace with
  // the player going about their day: a guard one creeping up, or
  // townsfolk one with no weapon out.
  private sense(a: Agent, p: Player) {
    return !a.hostile &&
      a.group === "Routine" &&
      (p.height < 1.5 || (a.role === "Civilian" && !this.combat.armed))
      ? 0
      : 1.4;
  }
  // What a line from an agent's eyes runs into first: the same as
  // Combat.cast, faster.
  look(origin: Point, d: Point, range: number, ignore?: Box) {
    const hit = this.sight.cast(origin, d, range, this.combat.targets, ignore);
    // The developer ray view records sight lines as Combat.cast does.
    const rays = this.combat.rays;
    if (rays && rays.length < 2000)
      rays.push([
        { ...origin },
        {
          x: origin.x + d.x * hit.distance,
          y: origin.y + d.y * hit.distance,
          z: origin.z + d.z * hit.distance,
        },
      ]);
    return hit;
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
    // A sentry keeps to its roof, going as near the goal as the roof lets
    // it; the crowd and the city watch take the long routes, a few a tick.
    if (a.roof) {
      a.destination = copy(goal);
      a.path = [onRoof(a.roof, goal)];
      a.retry = 0;
      return;
    }
    // Up on a bridge is still the ground's to reach (src/riverside.ts).
    if (
      (a.perch || (goal.y >= scalingTuning.low && !onBridge(goal))) &&
      this.clamber(a, goal)
    )
      return;
    // Near by in plain view it walks straight there.
    if (
      a.lod &&
      !a.pos.y &&
      flat(a.pos, goal) < 14 &&
      this.nav.straight(a.pos, goal)
    ) {
      a.destination = copy(goal);
      a.path = [pt(goal.x, goal.z)];
      a.retry = 0;
      return;
    }
    const path = this.way(a, goal);
    if (!path) return;
    a.destination = copy(goal);
    a.path = path;
    // A search that finds nothing looks through the whole city: each time
    // one fails the next waits longer, up to eight seconds.
    a.retry = path.length ? 0 : a.lod ? Math.min(480, 30 << a.fails) : 30;
    a.fails = path.length ? 0 : Math.min(4, a.fails + 1);
  }
  // The way along the ground, or nothing while others are planning theirs.
  private way(a: Agent, goal: Point) {
    if (a.lod && this.crowd) {
      if (this.crowd.budget <= 0) return;
      this.crowd.budget--;
    }
    return a.lod
      ? (this.crowd?.route(a.pos, goal) ?? this.nav.far(a.pos, goal))
      : this.nav.route(a.pos, goal, a.role === "Elite");
  }
  // Plans by way of the walls: after the player onto a building, about on
  // top of it, and down again. False leaves it to the ground routes.
  private clamber(a: Agent, goal: Point) {
    if (!a.lawful) return false;
    // The elite know the stairs to the yard's terrace.
    if (
      a.role === "Elite" &&
      !a.perch &&
      (a.pos.y > 0 || eastRoof(goal.x, goal.z))
    )
      return false;
    const s = this.scaling,
      chasing = a.state === "Pursue" || a.state === "Investigate",
      // Fighting on a top, it keeps to it.
      on = chasing
        ? s.under(goal)
        : a.group === "Engaged"
          ? a.perch
          : undefined;
    if (on === a.perch) {
      if (!on) return false;
      a.destination = copy(goal);
      a.path = s.across(on, a.pos, goal);
      a.retry = a.path.length ? 0 : 30;
      return true;
    }
    // Up onto the player's building, from the ground or from this top;
    // otherwise down, onto a lower top beside this one or to the ground.
    let up = true,
      next = on,
      spots: Spot[] = on ? s.spots(on, a.perch) : [];
    if (!spots.length && a.perch) {
      up = false;
      for (next of [on, undefined, a.below]) {
        spots = s.spots(a.perch, next);
        if (spots.length) break;
      }
    }
    if (!spots.length) return !!a.perch;
    // It keeps to the wall it was making for.
    const heading = a.path.at(-1)?.climb;
    if (heading && heading.up === up && spots.includes(heading.spot)) {
      a.destination = copy(goal);
      return true;
    }
    const start = (q: Spot) => (up ? q.foot : q.land),
      score = (q: Spot) =>
        flat(a.pos, start(q)) +
        0.6 * flat(q.land, goal) +
        (this.agents.some((b) => {
          const w = b !== a && (b.climb ?? b.path.at(-1)?.climb);
          return w && flat(w.spot.foot, q.foot) < scalingTuning.apart;
        })
          ? 8
          : 0);
    const best = spots
      .map((q) => ({ q, d: score(q) }))
      .sort((m, n) => m.d - n.d);
    // The nearest, or another one some way off when that could not be
    // reached.
    const spot = best[(a.tries * 5) % best.length].q,
      at = start(spot);
    const path = a.perch ? s.across(a.perch, a.pos, at) : this.way(a, at);
    if (!path) return true;
    const end = path.at(-1) ?? a.pos;
    a.destination = copy(goal);
    if (flat(end, at) > 1.6) {
      a.path = [];
      a.tries++;
      a.retry = 30;
      return true;
    }
    if (path.length && flat(end, at) < 0.05) path.pop();
    path.push({ ...at, climb: { spot, up, on: next } });
    a.path = path;
    a.retry = 0;
    return true;
  }
  // A tick on the wall, slower than the player climbs.
  private scale(a: Agent) {
    const c = a.climb!,
      at = climb(
        c,
        a.role === "Elite" ? scalingTuning.elite : scalingTuning.slow,
      );
    a.yaw = Math.atan2(c.spot.x, c.spot.z);
    a.pos = at ?? copy(c.up ? c.spot.land : c.spot.foot);
    Object.assign(a.target.body, { x: a.pos.x, y: a.pos.y + 0.91, z: a.pos.z });
    if (at) return;
    a.below = c.up ? a.perch : undefined;
    a.perch = c.on;
    a.climb = undefined;
    a.traversing = "";
    a.path = [];
    a.destination = undefined;
    a.tries = 0;
    a.age = 0;
  }
  // Killed on the wall it drops to the foot of it, clear of the wall.
  private tumble(a: Agent) {
    const { spot: s } = a.climb!;
    a.falling += 22 / 3600;
    a.pos.y = Math.max(s.foot.y, a.pos.y - a.falling);
    const out = { x: s.foot.x - s.x * 0.4, z: s.foot.z - s.z * 0.4 };
    a.pos.x += (out.x - a.pos.x) * 0.08;
    a.pos.z += (out.z - a.pos.z) * 0.08;
    Object.assign(a.target.body, { x: a.pos.x, y: a.pos.y + 0.91, z: a.pos.z });
    if (a.pos.y > s.foot.y) return;
    a.climb = undefined;
    a.traversing = "";
  }
  private decide(a: Agent, p: Player) {
    const was = a.group;
    // Out of the player's way, an agent follows its rounds without looking.
    // Townsfolk of the crowd only mind a player close by or fighting.
    const sight =
        !a.tier &&
        (!a.crowd || this.combat.swing > 0 || flat(a.pos, p) < 8) &&
        this.canSee(a, p),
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
    // One of the law's drawn into a fight by what it saw (a takedown it
    // witnessed) turns on the player.
    if (a.lawful && !a.hostile && a.state === "Pursue") this.provoke(p, [a]);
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
                (this.alarm ? alarmTuning.sure : 1) *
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
      this.townsperson(
        a,
        sight,
        distance,
        // Someone at ease in a talk does not start at every footstep.
        hit || (!!noise && (!a.talking || dist(noise, p) > 1.5)),
        Math.hypot(p.vx, p.vz) > 4.4,
      );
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
        else if (distance <= rangeOf(a) && sight) a.enter("Attack");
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
      this.raiseAlarm();
      this.combat.notify(a.title + " raises the alarm");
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
    // Stood talking, it goes nowhere till that is done.
    if (a.talking && a.group === "Routine") {
      a.path = [];
      a.destination = undefined;
      a.heading = Math.atan2(a.talking.x - a.pos.x, a.talking.z - a.pos.z);
      return;
    }
    switch (a.state) {
      case "Idle":
        if (a.crowd && this.crowd) this.crowd.idle(a);
        else if (a.escort) this.follow(a);
        else if (a.age >= a.dwell) a.enter("Patrol");
        // A sentry at a corner of its roof looks out over the streets,
        // turning slowly from side to side.
        else if (a.roof) {
          const r = a.roof,
            out = facing(pt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2), a.pos);
          a.heading = out + 0.75 * Math.sin(a.age / 55);
        }
        break;
      case "Patrol":
      case "Return": {
        if (a.escort) {
          this.follow(a);
          break;
        }
        const goal = a.points[a.waypoint];
        const near = flat(a.pos, goal);
        // One of the crowd is there once at the end of its way, close to a
        // goal that may not quite be reachable.
        if (
          a.crowd &&
          this.crowd &&
          (near < 0.62 ||
            a.age > 3000 ||
            (near < 2.5 &&
              !a.path.length &&
              !!a.destination &&
              flat(a.destination, goal) < 0.85))
        )
          this.crowd.arrive(a);
        else if (dist(a.pos, goal) < 0.62 || a.age > 1500) {
          a.waypoint = (a.waypoint + 1) % a.points.length;
          a.enter("Idle");
        } else this.plan(a, goal);
        break;
      }
      case "Suspicious":
        a.heading = facing(a.pos, a.last);
        break;
      case "Pursue":
        this.plan(a, a.last);
        break;
      case "Investigate":
        if (dist(a.pos, a.last) < 1.25 || a.age > patience(a)) {
          a.enter("Search");
        } else this.plan(a, a.last);
        break;
      case "Search":
        // Looks about meanwhile (see lookAbout and step).
        if (a.age > searchTicks * (this.alarm ? alarmTuning.search : 1)) {
          a.enter("Return");
          // One of the law's who has lost the player keeps the peace again.
          if (a.lawful) {
            const chased = a.hostile;
            a.hostile = false;
            a.wary = 0;
            a.alert = 0;
            if (
              chased &&
              !this.agents.some((b) => b.lawful && b.hostile && b.target.hp)
            )
              this.combat.notify("You have lost the guards");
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
        a.heading = facing(a.pos, a.last);
        break;
      case "Harass":
        this.harass(a, p);
        break;
      case "Cower":
        if (a.threat) a.heading = facing(a.pos, a.threat);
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
        a.heading = facing(a.pos, p);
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
        a.title + ": " + lines[Math.floor(this.rand() * lines.length)],
      );
  }
  // Townsfolk run from noise, blows and a drawn weapon close by, and step
  // out of a watchman's way. Somebody walking up to them with empty hands
  // they let come: they can be talked to (src/parley.ts). One running at
  // them, or about while the guards are out, is another matter.
  private townsperson(
    a: Agent,
    sight: boolean,
    distance: number,
    startled: boolean,
    running: boolean,
  ) {
    const c = this.combat,
      shy = c.armed
        ? watchTuning.shy
        : a.counter || a.talking
          ? 0
          : this.alarm
            ? 4
            : running
              ? 2
              : 0;
    if (startled || (sight && (distance < shy || c.swing > 0))) {
      a.enter("Retreat");
      a.threat = undefined;
      return;
    }
    if (a.group !== "Routine" || a.state === "Avoid" || a.talking) return;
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
  // A guard at peace with the player: uneasy at a weapon drawn in view,
  // warning, then coming over to stand off while it stays out; settling
  // again once it is put away. Otherwise on its rounds, looking into noises and now and then picking on a townsperson.
  private watch(
    a: Agent,
    p: Player,
    sight: boolean,
    distance: number,
    noise?: Point,
  ) {
    const t = watchTuning,
      c = this.combat,
      // A sentry will not have anyone on the roofs about its own.
      trespass =
        sight &&
        !!a.roof &&
        p.y > 2.2 &&
        distance < t.notice * 2 &&
        !a.talking &&
        !a.leave,
      drawn = (sight && c.armed && distance < t.notice) || trespass;
    if (drawn)
      a.wary = Math.min(
        1,
        a.wary +
          (distance < t.close ? t.near : t.far) *
            (c.swing || c.draw || c.aiming ? t.swing : 1),
      );
    else a.wary = Math.max(0, a.wary - t.calm);
    a.alert = Math.max(a.alert, a.wary);
    if (drawn && a.wary >= t.bark) {
      if (a.victim) this.release(a);
      if (!a.warned) {
        a.warned = true;
        this.bark(
          a,
          p,
          trespass ? barks.roof : a.warden ? wardenBarks.warn : barks.warn,
        );
      }
      // The Wardens do not stand about while it stays out.
      if (a.warden && !trespass && ++a.patience > wardenTuning.patience / 6) {
        a.patience = 0;
        this.seize(p);
        return;
      }
      a.enter(a.wary >= t.approach ? "Confront" : "Suspicious");
      return;
    }
    a.patience = 0;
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
    // Only where the player might see it.
    if (
      a.group === "Routine" &&
      a.state !== "Harass" &&
      !a.warden &&
      !a.spite &&
      !a.talking &&
      !this.lull &&
      !a.roof &&
      !a.tier
    )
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
        v.inside ||
        v.talking ||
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
    a.heading = facing(a.pos, v.pos);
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
    // The shove rocks the body (src/ragdoll.ts).
    noteBlow(v.target, {
      from: { x: a.pos.x, y: a.pos.y + 1.2, z: a.pos.z },
      strength: 0.45,
      source: "melee",
      killed: false,
    });
    v.staggered = Math.max(v.staggered, staggerTicks);
    if (!a.blows && this.rand() < t.knockdown) v.target.stun = t.down;
    v.heading = facing(v.pos, a.pos);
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
  // One of them calls out to the player.
  hail(a: Agent, p: Player, lines: readonly string[]) {
    if (a.group === "Routine") a.enter("Suspicious");
    a.last = copy(p);
    a.wary = Math.max(a.wary, 0.3);
    this.bark(a, p, lines, 0.7);
  }
  // Every guard of the law who can see the player comes for them.
  seize(p: Player) {
    this.provoke(
      p,
      this.agents.filter(
        (b) =>
          b.lawful &&
          !b.hostile &&
          b.target.hp > 0 &&
          !b.inside &&
          dist(b.pos, p) < 40 &&
          this.canSee(b, p),
      ),
    );
  }
  // And lets them be again, those who are not in the thick of it.
  pardon() {
    for (const b of this.agents)
      if (b.lawful && b.group !== "Engaged") {
        b.hostile = false;
        b.wary = b.alert = 0;
        if (b.target.hp && b.group !== "Routine" && !b.climb) b.enter("Return");
      }
  }
  // Guards of the law turn on the player.
  private provoke(p: Player, guards: Agent[]) {
    for (const b of guards) {
      if (b.victim) this.release(b);
      if (b.mount) this.combat.horses?.alight(b);
      b.hostile = true;
      b.wary = b.alert = 1;
      b.last = copy(p);
      b.lost = 0;
      b.enter("Pursue");
    }
    const [first] = guards;
    if (first) {
      this.bark(
        first,
        p,
        first.warden ? wardenBarks.hostile : barks.hostile,
        0.8,
      );
      this.combat.notify(
        first.warden ? "The Wardens turn on you" : "The watch turns on you",
      );
      this.raiseAlarm();
      this.combat.cue("alarm", first.pos, 0.6);
    }
  }
  private strike(a: Agent, p: Player, yaw: number) {
    a.cooldown = a.role === "Archer" ? 96 : 54;
    if (a.role === "Archer" && dist(a.pos, p) <= rangeOf(a) + 0.2) {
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
      dist(a.pos, p) > rangeOf(a) + 0.2 ||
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
    // Active ragdoll: the player's body folds round the blow (src/ragdoll.ts).
    if (!blocked)
      noteBlow(p, {
        from: { x: a.pos.x, y: a.pos.y + 1.3, z: a.pos.z },
        strength: blowStrength(damage, a.role === "Archer" ? "shot" : "melee"),
        source: a.role === "Archer" ? "shot" : "melee",
        killed: false,
      });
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
    c.notify(a.title + "  -" + damage + " HP");
  }
  // `ticks` steps at once, for agents far off that move less often.
  private walk(a: Agent, p: Player, ticks = 1) {
    const n = a.path[0];
    if (!n) return;
    const o = a.pos;
    const behind = flat(o, a.last);
    a.sprint =
      a.hostile &&
      a.lawful &&
      (a.sprint
        ? behind > chaseTuning.to &&
          (a.state === "Pursue" || a.state === "Investigate")
        : behind > chaseTuning.from && a.state === "Pursue");
    if (a.sprint) a.distant = true;
    const step =
      ((a.group === "Routine"
        ? watchTuning.stroll * a.pace
        : Math.max(
            a.profile.speed * (a.burst ? 1.6 : 1),
            a.sprint ? chaseTuning.speed : 0,
          )) /
        60) *
      ticks;
    const length = Math.hypot(n.x - o.x, n.z - o.z);
    // Already there, as at the edge of a roof above the player: it stands,
    // facing them, rather than running on the spot. Off a stair or a vault
    // it still has that to finish, below.
    if (
      length < 0.03 &&
      Math.abs(n.y - o.y) < 0.03 &&
      !n.climb &&
      !n.link &&
      !a.traversing
    ) {
      a.path.shift();
      a.sprint = false;
      if (a.hostile && flat(o, a.last) > 0.1) a.heading = facing(o, a.last);
      return;
    }
    if (
      !a.tier &&
      !n.link &&
      !o.link &&
      !a.traversing &&
      !(n.climb && length < 1)
    ) {
      this.steer(a, p, n, step * 60);
      return;
    }
    a.going = (step * 60) / ticks;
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
    // A sentry's feet stay on its roof.
    if (a.roof) {
      Object.assign(next, onRoof(a.roof, next));
      next.link = undefined;
    } else if (!this.nav.clear(o, next)) {
      a.path = [];
      a.traversing = "";
      a.destination = undefined;
      return;
    }
    // Stop short of the player, but never halfway over a vault or stairs.
    if (!a.traversing && dist(next, p) < 0.78 && dist(next, p) < dist(o, p))
      return;
    // Give way to another agent, but not for ever: after half a second the
    // agent squeezes past, so two cannot block each other for good. In the
    // crowd, near the player, it steps round to its right first, so people
    // coming the other way pass each other.
    const crowd = this.crowd;
    if (crowd && a.tier) {
      // Far off nobody looks closely: they walk through each other.
    } else if (a.blocked < 30 && this.blocking(a, o, next)) {
      if (crowd && a.lod && a.group === "Routine" && !a.traversing) {
        const ahead = facing(o, next);
        for (const turn of [0.8, -0.8, 1.4]) {
          const yaw = ahead + turn,
            side: Node = {
              ...next,
              x: o.x + step * Math.sin(yaw),
              z: o.z + step * Math.cos(yaw),
            };
          if (!this.blocking(a, o, side) && this.nav.clear(o, side)) {
            a.heading = yaw;
            a.pos = side;
            a.travelled += step;
            Object.assign(a.target.body, {
              x: side.x,
              y: side.y + 0.91,
              z: side.z,
            });
            return;
          }
        }
      }
      a.blocked++;
      return;
    }
    a.blocked = 0;
    a.heading = a.state === "Defend" ? facing(a.pos, a.last) : facing(o, n);
    a.pos = next;
    a.travelled += step;
    if (fraction === 1 && n.climb) {
      // At the wall: up it, or over the edge, once nobody else is on it.
      const { foot } = n.climb.spot;
      a.pos = { x: n.x, y: n.y, z: n.z };
      if (
        !this.agents.some(
          (b) =>
            b !== a &&
            b.climb &&
            b.target.hp &&
            flat(b.climb.spot.foot, foot) < scalingTuning.apart,
        )
      ) {
        a.climb = begin(n.climb, a.pos);
        a.traversing = "Climb";
        a.path = [];
      }
    } else if (fraction === 1) {
      a.pos = { ...n, link: n.link === "Vault" ? undefined : n.link };
      a.path.shift();
      a.traversing = "";
    }
    Object.assign(a.target.body, { x: a.pos.x, y: a.pos.y + 0.91, z: a.pos.z });
  }
  // A tick on foot over open ground (src/steering.ts): along the way it
  // faces, turning towards the next point of its path, its line shifted
  // early for anyone it would run into. A fighter running at someone keeps
  // more of its speed through a turn.
  private steer(a: Agent, p: Player, n: Node, most: number): void {
    const T = steerTuning,
      o = a.pos,
      calm = a.group === "Routine",
      length = flat(o, n),
      final = a.path.length === 1;
    // The corners of a route are cut where there is room to.
    if (!final && !n.climb) {
      const then = a.path[1];
      if (
        length < 0.3 ||
        (length < 2.5 &&
          (this.frame + a.path.length) % 6 === 0 &&
          !a.roof &&
          !o.y &&
          !n.y &&
          !then.y &&
          !then.link &&
          this.nav.straight(o, then))
      ) {
        a.path.shift();
        return this.steer(a, p, then, most);
      }
    }
    const aim = length > 0.02 ? facing(o, n) : a.yaw;
    const { shift, room } = passing(
      o,
      calm ? a.yaw : aim,
      Math.max(0.4, a.going),
      this.others(a, p),
    );
    // Close to where it is going it no longer steps out of its line.
    const near = Math.min(1, length / 0.8);
    a.swerve += (shift * near - a.swerve) * T.ease;
    // Stood up against someone for a while it feels its way round them.
    if (a.blocked > 20) a.swerve += (1.1 - a.swerve) * T.ease;
    const heading = aim + a.swerve;
    a.heading = a.state === "Defend" ? facing(o, a.last) : heading;
    const off = calm ? wrap(heading - a.yaw) : 0;
    let speed = most;
    if (calm) {
      speed *= corner(off);
      // Slowing to a stop at the end of its way, not halting mid stride.
      if (final)
        speed = Math.min(speed, 0.25 + Math.sqrt(2 * T.slow * 0.6 * length));
    } else
      speed *= Math.max(0.55, Math.cos(Math.min(1.2, wrap(heading - a.yaw))));
    speed = Math.min(speed, Math.max(room, a.blocked > 45 ? most * 0.4 : 0));
    const quick = calm ? 1 : 5;
    a.going += Math.min(
      (T.gather * quick) / 60,
      Math.max((-T.slow * quick) / 60, speed - a.going),
    );
    const step = Math.min(a.going / 60, length);
    if (step < 0.0008) {
      a.blocked = room < most * 0.2 ? a.blocked + 1 : 0;
      return;
    }
    // On to the point itself over the last of the way.
    const arrive = step >= length - 1e-6 || length < 0.05,
      along = calm && !arrive && length > 0.25 ? a.yaw : heading;
    const to = (yaw: number): Node => {
      const next: Node = arrive
        ? { ...n }
        : {
            x: o.x + step * Math.sin(yaw),
            y: o.y + (n.y - o.y) * Math.min(1, step / length),
            z: o.z + step * Math.cos(yaw),
            link: n.link ?? o.link,
          };
      if (a.roof) {
        Object.assign(next, onRoof(a.roof, next));
        next.link = undefined;
      }
      return next;
    };
    let next = to(along);
    if (!a.roof && !this.nav.clear(o, next)) {
      // Something in the way it faces: straight for the point instead,
      // or, off its line by a corner, along the side of what is there,
      // the way nearest to how it was going.
      a.swerve = 0;
      const ways = [0, 0.6, -0.6, 1.2, -1.2, 1.7, -1.7]
        .map((by) => aim + by)
        .sort(
          (l, r) =>
            Math.abs(wrap(l - aim)) +
            0.4 * Math.abs(wrap(l - a.yaw)) -
            Math.abs(wrap(r - aim)) -
            0.4 * Math.abs(wrap(r - a.yaw)),
        );
      const way = ways.find((yaw) => this.nav.clear(o, (next = to(yaw))));
      if (way === undefined) {
        a.path = [];
        a.destination = undefined;
        return;
      }
      if (a.state !== "Defend") a.heading = way;
    }
    // Stop short of the player.
    if (dist(next, p) < 0.78 && dist(next, p) < dist(o, p)) {
      a.going = 0;
      return;
    }
    // Nobody steps into anybody, but not for ever: after a second and a
    // half it squeezes past, so two cannot hold each other up for good.
    if (a.blocked < 90 && this.blocking(a, o, next, T.room)) {
      a.blocked++;
      a.going *= 0.7;
      return;
    }
    if (a.blocked) a.blocked--;
    a.travelled += flat(o, next);
    a.pos = next;
    if (arrive) {
      a.pos = { ...n };
      a.path.shift();
    }
    Object.assign(a.target.body, { x: a.pos.x, y: a.pos.y + 0.91, z: a.pos.z });
  }
  // Those near enough to be walked round, as they are moving now. The
  // player counts for people going about their business.
  private readonly nearby: Other[] = [];
  private others(a: Agent, p: Player) {
    const out = this.nearby;
    out.length = 0;
    const add = (b: Agent) => {
      if (
        b === a ||
        b === a.escort ||
        b.escort === a ||
        b === a.victim ||
        b.victim === a ||
        !b.target.hp ||
        b.inside ||
        b.climb ||
        Math.abs(b.pos.y - a.pos.y) > 1
      )
        return;
      out.push({
        x: b.pos.x,
        z: b.pos.z,
        vx: b.going * Math.sin(b.yaw),
        vz: b.going * Math.cos(b.yaw),
      });
    };
    if (this.crowd) {
      const c = 2.2;
      for (const list of this.crowd.around(a.pos)) list.forEach(add);
      for (const list of this.crowd.around({
        x: a.pos.x + c * Math.sin(a.yaw),
        z: a.pos.z + c * Math.cos(a.yaw),
      }))
        list.forEach(add);
    } else this.agents.forEach(add);
    if (a.group === "Routine" && Math.abs(p.y - a.pos.y) < 1)
      out.push({ x: p.x, z: p.z, vx: p.vx, vz: p.vz });
    return out;
  }
  // Someone in the way of a step from `o` to `next`: closer to it after.
  private blocking(a: Agent, o: Point, next: Point, room = 0.7) {
    if (this.combat.horses?.blocking(o, next)) return true;
    for (const list of this.crowd ? this.crowd.around(next) : [this.agents])
      for (const b of list)
        if (
          b !== a &&
          b.target.hp &&
          !b.inside &&
          dist(b.pos, next) < room &&
          dist(b.pos, next) < dist(b.pos, o)
        )
          return true;
    return false;
  }
  // Walks beside its partner on the rounds, half a step behind and to its
  // right, and stands with it when it stops.
  private follow(a: Agent) {
    const l = a.escort!;
    if (!l.target.hp || l.inside) {
      a.escort = undefined;
      a.enter("Return");
      return;
    }
    // While its partner deals with something, it holds where it is.
    if (l.group !== "Routine") return;
    const goal = pt(
      l.pos.x + 1.1 * Math.cos(l.yaw) - 0.4 * Math.sin(l.yaw),
      l.pos.z - 1.1 * Math.sin(l.yaw) - 0.4 * Math.cos(l.yaw),
      l.pos.y,
    );
    if (flat(a.pos, goal) > 1.2) {
      if (a.state !== "Patrol") a.enter("Patrol");
      this.plan(a, goal);
    } else {
      if (a.state !== "Idle") a.enter("Idle");
      a.heading = l.yaw;
    }
  }
  // A new agent in the city (src/crowd.ts), simulated by distance.
  recruit(role: Role, points: Point[]) {
    const a = new Agent(role, points);
    a.lod = true;
    if (this.town !== crosswind && role !== "Civilian") {
      a.warden = true;
      a.target.hp = a.profile.hp;
    }
    this.agents.push(a);
    this.combat.targets.push(a.target);
    if (role === "Watchman") this.watchmen.push(a);
    return a;
  }
  // Fills the city: townsfolk on their errands, the watch in pairs and at
  // its posts, and sentries on the roofs. Only the explore city does this
  // (src/main.ts); `counts` thins it out for tests.
  populate(from: Point, counts?: Parameters<Crowd["populate"]>[2]) {
    this.crowd ??= new Crowd(this);
    this.crowd.populate(from, this.combat.conditions.hour, counts);
    return this;
  }
  // Sends one of the crowd in at a door (a shop, src/interiors.ts) for
  // `ticks`, or until `bringOut`. It walks there first, then is out of the
  // world: not drawn, not seen, not hittable. False for anyone else.
  sendInside(a: Agent, door: Point, ticks = 600) {
    return !!this.crowd?.send(a, door, ticks);
  }
  // Brings it back out of the door it went in by at once.
  bringOut(a: Agent) {
    this.crowd?.emerge(a);
  }
  // An agent knocked off balance reels for a while, its attack cut short.
  reel(t: Target, ticks: number) {
    const a = this.agents.find((x) => x.target === t);
    if (a) a.staggered = Math.max(a.staggered, ticks);
  }
  // Out of town the feet follow the lie of the land.
  private settle(a: Agent) {
    if (a.roof || a.perch || a.climb || a.traversing) return;
    if (!this.out.size && outOf(this.town, a.pos.x, a.pos.z) < 0) return;
    if (wildAt(a.pos.x, a.pos.z)) {
      this.out.add(a);
      a.pos.y = terrainAt(a.pos.x, a.pos.z);
    } else if (this.out.delete(a)) a.pos.y = 0;
    else return;
    a.target.body.y = a.pos.y + 0.91;
  }
  private out = new Set<Agent>();
  // Moves someone on the road along it. True when that is all there is to do
  // for them this tick. Set by src/travellers.ts.
  travel?: (a: Agent, p: Player) => boolean;
  // Left behind for the other town: whoever was after the player gives up.
  rest() {
    this.alarm = 0;
    for (const a of this.agents) {
      a.alert = a.wary = 0;
      a.visible = a.warned = false;
      if (a.lawful) a.hostile = false;
      if (a.target.hp && a.group !== "Routine" && !a.climb) a.enter("Return");
    }
  }
  // Set by the developer tools to hold every agent still.
  frozen = false;
  step(p: Player, yaw: number) {
    this.inspect(p);
    this.takedowns.step(this, p);
    if (this.frozen) return;
    this.frame++;
    if (this.lure) this.lure--;
    if (this.alarm) this.alarm--;
    if (this.lull) this.lull--;
    const dirty = this.nav.sync(this.combat.build.revision);
    if (dirty) this.scaling.clear();
    this.sight.sync();
    if (this.frame % 18 === 0 && p.grounded && Math.hypot(p.vx, p.vz) > 3.1)
      this.hear(
        p,
        (p.state === "Sprint" ? 10 : 5) * this.combat.perks.noise,
        true,
      );
    this.crowd?.tick(p, this.combat.conditions.hour);
    for (const [i, a] of this.agents.entries()) {
      if (!a.target.hp && a.climb) this.tumble(a);
      if (!a.target.hp || a.inside || this.takedowns.holds(a)) continue;
      // In the saddle its horse carries it (src/horses.ts).
      if (a.mount) continue;
      // On the road between the towns (src/travellers.ts).
      if (a.trek && this.travel?.(a, p)) continue;
      if (a.thrown) {
        a.thrown--;
        continue;
      }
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
      if (a.leave) a.leave--;
      if (a.climb) {
        this.scale(a);
        continue;
      }
      if (dirty && !a.traversing) {
        a.path = [];
        a.destination = undefined;
      }
      if ((this.frame + i) % crowdTuning.decide[a.tier] === 0)
        this.decide(a, p);
      if (a.state === "Search") {
        const look = lookAbout(a.age);
        a.heading = a.ahead + look.turn;
        a.gaze = look.gaze;
      }
      if (a.target.windup && !--a.target.windup) {
        if (a.state === "Harass") this.shove(a);
        else this.strike(a, p, yaw);
      }
      if (!a.path.length) a.going = 0;
      if (a.tier < 2) this.walk(a, p);
      else if ((this.frame + i) % 3 === 0) this.walk(a, p, 3);
      this.settle(a);
      a.turn(
        a.group === "Engaged"
          ? steerTuning.engaged
          : a.group === "Alert" || a.tier
            ? steerTuning.alert
            : a.going > 0.3
              ? steerTuning.routine
              : steerTuning.still,
      );
    }
  }
}
