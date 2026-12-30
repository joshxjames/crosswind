import { guardStyle } from "./guardMotions";
import type { Agent, Patrol } from "./patrol";
import type { Player, Point } from "./controller";
import type { Motion } from "./animator";
import { recipes } from "./sound";
import { takedownRecipes } from "./takedownSound";
import { viewOf } from "./crowd";

// Paired takedowns: the player closes on an unaware target from behind (or
// out of cover, or from above), both play matching clips, and the target
// goes down for good and stays lying where it fell. Pure simulation: the
// clips are in src/moves/takedown.ts and the hands are laid on the target
// by src/takedownPose.ts.
//
// Hostiles are killed. Townsfolk are only knocked out, whatever the weapon:
// a sleeper hold bare-handed or with the bow, a pommel to the back of the
// head with a blade in hand. Out cold still counts as harming them.
Object.assign(recipes, takedownRecipes);

export type Kind = "Rear" | "Ambush" | "Aerial" | "Ledge";
export type Style =
  "dagger" | "sword" | "snap" | "sleeper" | "pommel" | "aerial";
export type Spec = {
  // Ticks of the paired clips, from the moment the player has hold.
  ticks: number;
  // Tick of them the target dies or goes out.
  strike: number;
  // Distance between the player's feet and the target's at contact.
  gap: number;
  // How far the player moves back from the contact gap over the clips
  // (negative moves forward): [progress, metres] keys, eased between.
  path: [number, number][];
  player: string;
  victim: string;
  // Metres within which other agents hear it.
  hear: number;
  // Ticks after contact a sound plays, its name and its gain.
  cues: [number, string, number?][];
};
export const specs: { [s in Style]: Spec } = {
  // Hand clamped over the mouth, the blade into the side of the neck, then
  // the body let down onto its face.
  dagger: {
    ticks: 100,
    strike: 34,
    gap: 0.44,
    // A step back as the body goes down, to kneel clear of its legs.
    path: [
      [0.34, 0],
      [0.58, 0.5],
      [0.85, 0.55],
    ],
    player: "tdDagger",
    victim: "tdDaggerVictim",
    hear: 1.8,
    cues: [
      [2, "td.grab", 0.8],
      [8, "td.muffle", 0.9],
      [33, "td.stab"],
      [44, "td.muffle", 0.5],
      [86, "td.body"],
    ],
  },
  // A hand on the shoulder and the sword run through the back, drawn out,
  // and the body falls forward off it.
  sword: {
    ticks: 104,
    strike: 30,
    gap: 0.85,
    path: [
      [0.52, 0],
      [0.72, 0.18],
    ],
    player: "tdSword",
    victim: "tdSwordVictim",
    hear: 2.2,
    cues: [
      [2, "td.grab", 0.7],
      [28, "td.thrust"],
      [58, "td.draw", 0.8],
      [92, "td.body"],
    ],
  },
  // The neck snap: a hand under the chin and one on the back of the head
  // from a long step behind, the struggle, a sharp twist and the limp body
  // let fall.
  snap: {
    ticks: 120,
    strike: 70,
    gap: 0.45,
    // A long step back as the body drops, clear of its folding legs.
    path: [
      [0.6, 0],
      [0.72, 0.42],
    ],
    player: "tdSnap",
    victim: "tdSnapVictim",
    hear: 1.5,
    cues: [
      [2, "td.grab"],
      [10, "td.choke"],
      [40, "td.choke", 0.8],
      [69, "td.snap"],
      [104, "td.body"],
    ],
  },
  // The same hold, held until the townsperson passes out.
  sleeper: {
    ticks: 150,
    strike: 104,
    gap: 0.5,
    path: [
      [0.7, 0],
      [0.84, 0.3],
    ],
    player: "tdSleeper",
    victim: "tdSleeperVictim",
    hear: 1.4,
    cues: [
      [2, "td.grab"],
      [12, "td.choke", 0.8],
      [48, "td.choke", 0.7],
      [84, "td.choke", 0.5],
      [136, "td.body", 0.8],
    ],
  },
  // A hand on the shoulder and the pommel to the back of the head.
  pommel: {
    ticks: 84,
    strike: 30,
    gap: 0.6,
    // A step back as the knees go, clear of the shins folding back.
    path: [
      [0.42, 0],
      [0.64, 0.52],
    ],
    player: "tdPommel",
    victim: "tdPommelVictim",
    hear: 1.6,
    cues: [
      [2, "td.grab", 0.7],
      [29, "td.knock"],
      [70, "td.body", 0.8],
    ],
  },
  // Down from above onto the back: the weight drives the target flat and
  // the blow lands as both hit the ground.
  aerial: {
    ticks: 90,
    strike: 16,
    gap: 0.6,
    // Landed a step behind, forward over its legs onto the back as it goes
    // down, then aside and back past the feet.
    path: [
      [0, 0],
      [0.05, 0],
      [0.22, -0.85],
      [0.55, -0.85],
      [0.88, 0.3],
    ],
    player: "tdAerial",
    victim: "tdAerialVictim",
    hear: 5,
    cues: [
      [0, "td.body", 1.2],
      [15, "td.stab", 0.9],
    ],
  },
};
export function styleFor(weapon: string, civilian: boolean, kind: Kind): Style {
  if (kind === "Aerial") return "aerial";
  const blade = weapon === "Sword" || weapon === "Dagger";
  if (civilian) return blade ? "pommel" : "sleeper";
  return weapon === "Dagger" ? "dagger" : weapon === "Sword" ? "sword" : "snap";
}
// What the prompt offers.
export function label(kind: Kind, civilian: boolean) {
  if (civilian) return kind === "Aerial" ? "Aerial knockout" : "Knock out";
  return kind === "Rear" ? "Assassinate" : kind + " assassination";
}
// The on-screen prompt while a takedown is open: the bound key's name in
// brackets, then what it does, "[J] Assassinate" or "[F] Knock out
// (watched)". Written from the key's label, never relabelled.
export const promptText = (key: string, offer: string) =>
  "[" + key + "] " + offer;
// Ground speed while closing in, and the shortest and longest close.
// Awareness a witness gains each check (every third tick) from seeing a
// takedown, `rate` at their feet and nothing at `reach` of their sight: an
// agent going about its rounds notices only what happens near it, and one
// already alert anything it can see. A takedown watched close by for half
// its length is seen for what it is; at a distance it draws only a look.
export const witnessRate = { rate: 0.16, reach: 0.6 };
export function attention(patrol: Patrol, b: Agent, victim: Agent) {
  if (b === victim || !b.target.hp || !sees(patrol, b, victim.pos, victim))
    return 0;
  const view = viewOf(b) * patrol.combat.conditions.sight * patrol.keen(b),
    reach = b.group === "Routine" ? view * witnessRate.reach : view,
    d = Math.hypot(b.pos.x - victim.pos.x, b.pos.z - victim.pos.z);
  return Math.max(0, witnessRate.rate * (1 - d / reach));
}
export const closing = { speed: 4, least: 6, most: 30, drop: 16 };

const pt = (x: number, y: number, z: number) => ({ x, y, z });
const dist = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const facing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
const ease = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};
// The value of eased [progress, value] keys at `t`.
export function along(keys: [number, number][], t: number) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++)
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1],
        [t1, v1] = keys[i];
      return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0 || 1));
    }
  return keys[keys.length - 1][1];
}
// The farthest behind the target an act takes the player.
export const farthest = (spec: Spec) =>
  Math.max(spec.gap, ...spec.path.map(([, back]) => spec.gap + back));
// How much clear ground there is behind `a` (facing `yaw`), up to `most`:
// the distance to the nearest wall or body, less the player's girth.
function behind(patrol: Patrol, a: Agent, yaw: number, most: number) {
  const girth = 0.35,
    d = pt(-Math.sin(yaw), 0, -Math.cos(yaw));
  let free = most;
  for (const y of [0.3, 1.2]) {
    const hit = patrol.combat.cast(
      pt(a.pos.x, a.pos.y + y, a.pos.z),
      d,
      most + girth,
      a.target.body,
    );
    if (hit.body)
      free = Math.min(
        free,
        Math.hypot(hit.point.x - a.pos.x, hit.point.z - a.pos.z) - girth,
      );
  }
  return free;
}
const turnTo = (from: number, to: number, k: number) =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export type Act = {
  a: Agent;
  kind: Kind;
  style: Style;
  spec: Spec;
  lethal: boolean;
  // Ticks closing in before contact, and ticks since the start.
  close: number;
  tick: number;
  // Where the player started and the target's facing for the clips.
  from: Point & { facing: number };
  yaw: number;
  // How far behind the target the player may go: as far as the act steps
  // back where the ground behind is clear, and never less than where they
  // started, so a player who closed from near by still steps back clear
  // of the falling body, and the step back cannot walk into a wall.
  room: number;
  crouched: boolean;
  witnessed: boolean;
  // Where the player stands now, for laying the target's hands on them.
  at: Point & { facing: number };
  // The player's health as it began: a blow from anyone else breaks it off.
  health: number;
};
export type Body = {
  a: Agent;
  style: Style;
  lethal: boolean;
  // Agents that have come across it, the frame before which nobody else
  // cries out at it, and whether a guard has called it in.
  found: Set<Agent>;
  quiet?: number;
  reported?: boolean;
};
// Presentation state per agent, read by the NPC motion driver.
const paired = new WeakMap<Agent, { clip: string; step: number }>();
export function victimMotion(a: Agent): Motion | undefined {
  const s = paired.get(a);
  return s && { state: s.clip, speed: 0, step: s.step };
}
// Ticks each way of going down takes, other than a takedown's own.
const falls: { [clip: string]: number } = { Defeat: 51, Fallen: 144 };
// Bodies stay on the ground rather than being cleared away.
export const lying = (a: Agent) => paired.get(a)?.step === 1 && !a.target.hp;

export class Takedowns {
  active?: Act;
  bodies: Body[] = [];
  private frame = 0;
  // The player is held by a takedown under way.
  get busy() {
    return !!this.active;
  }
  holds(a: Agent) {
    return this.active?.a === a;
  }
  // The keys the controller sees while a takedown holds the player: only
  // crouch, so a player crouched behind the target stays low.
  filter(keys: Set<string>) {
    return this.active
      ? new Set([...keys].filter((k) => k === "KeyC" || k === "Prone"))
      : keys;
  }
  // Begin a takedown of `a`. The player closes in from where they are.
  start(patrol: Patrol, p: Player, a: Agent, kind: Kind) {
    const c = patrol.combat,
      civilian = a.role === "Civilian";
    const style = styleFor(c.weapon.name, civilian, kind),
      spec = specs[style];
    // From behind the target keeps its facing; out of cover or from above
    // it is turned away from the player as they take hold.
    const yaw = kind === "Rear" ? a.yaw : facing(p, a.pos);
    const r = Math.hypot(a.pos.x - p.x, a.pos.z - p.z);
    const close =
      kind === "Aerial"
        ? closing.drop
        : Math.round(
            Math.min(
              closing.most,
              Math.max(
                closing.least,
                (Math.abs(r - spec.gap) / closing.speed) * 60,
              ),
            ),
          );
    this.active = {
      a,
      kind,
      style,
      spec,
      lethal: !civilian,
      close,
      tick: 0,
      from: { x: p.x, y: p.y, z: p.z, facing: p.facing },
      yaw,
      room: Math.max(
        spec.gap,
        r,
        Math.min(farthest(spec), behind(patrol, a, yaw, farthest(spec))),
      ),
      crouched: p.height < 1.5,
      witnessed: false,
      at: { x: p.x, y: p.y, z: p.z, facing: p.facing },
      health: p.health,
    };
    // Bare hands are wanted: the bow goes over the shoulder.
    if (c.weapon.mode === "arrow") {
      c.sling.reset("bow");
      c.sling.pos = 1;
      c.sling.stowed = true;
    }
    c.pulling = false;
    c.draw = c.queued = 0;
    c.notify(label(kind, civilian));
  }
  // Where the player stands `tick` ticks into the act.
  place(t: Act, tick: number) {
    const { a, spec } = t;
    const k = tick - t.close;
    if (k < 0) {
      // Closing in: a few quick steps, or the drop from above.
      const u = (tick + 1) / t.close,
        s = t.kind === "Aerial" ? u * u : ease(u);
      const to = this.contact(t, 0);
      return {
        x: t.from.x + (to.x - t.from.x) * s,
        y: t.from.y + (to.y - t.from.y) * s,
        z: t.from.z + (to.z - t.from.z) * s,
        facing: turnTo(t.from.facing, t.yaw, ease(u * 1.6)),
      };
    }
    const back = along(spec.path, k / spec.ticks);
    return { ...this.contact(t, back), facing: t.yaw, y: a.pos.y };
  }
  private contact(t: Act, back: number) {
    const gap = Math.min(t.room, t.spec.gap + back);
    return pt(
      t.a.pos.x - Math.sin(t.yaw) * gap,
      t.a.pos.y,
      t.a.pos.z - Math.cos(t.yaw) * gap,
    );
  }
  // How the player's figure moves during the act, for the motion driver.
  playerMotion(): Motion | undefined {
    const t = this.active;
    if (!t) return;
    const k = t.tick - t.close;
    if (k < 0) {
      if (t.kind === "Aerial") return { state: "Fall", speed: 0 };
      const d = Math.hypot(t.from.x - t.a.pos.x, t.from.z - t.a.pos.z);
      return {
        state: t.crouched ? "Sneak" : "Walk",
        speed: Math.max(1, (Math.abs(d - t.spec.gap) / t.close) * 60),
      };
    }
    return {
      state: t.spec.player,
      speed: 0,
      step: Math.min(1, k / t.spec.ticks),
    };
  }
  step(patrol: Patrol, p: Player) {
    this.frame++;
    const t = this.active;
    if (t) this.advance(patrol, p, t);
    // A body pulled off a ledge, or let go early, falls on through its
    // clip.
    for (const b of this.bodies) {
      const s = paired.get(b.a);
      if (!s || s.step >= 1 || this.holds(b.a)) continue;
      const ticks = falls[s.clip] ?? specs[b.style].ticks;
      s.step = Math.min(1, s.step + 1 / ticks);
    }
    if (this.frame % 6 === 0) this.search(patrol, p);
  }
  private advance(patrol: Patrol, p: Player, t: Act) {
    const c = patrol.combat,
      { a, spec } = t;
    if (p.health < t.health) {
      // Struck by someone else: the hold is broken. A target still alive
      // is let go and turns on the player; one already dead falls on.
      this.active = undefined;
      p.state = "Idle";
      if (a.target.hp) {
        paired.delete(a);
        a.alert = 1;
        a.last = pt(p.x, p.y, p.z);
        a.enter("Pursue");
      }
      return;
    }
    const at = this.place(t, t.tick);
    t.at = at;
    Object.assign(p, { x: at.x, z: at.z, facing: at.facing });
    p.y = at.y;
    p.vx = p.vy = p.vz = 0;
    if (t.tick >= t.close) {
      p.grounded = true;
      p.air = 0;
    }
    const k = t.tick - t.close;
    if (k >= 0) {
      if (k === 0) {
        a.yaw = t.yaw;
        a.path = [];
        a.target.windup = 0;
      }
      paired.set(a, { clip: spec.victim, step: Math.min(1, k / spec.ticks) });
      for (const [tick, name, gain] of spec.cues)
        if (tick === k) c.cue(name, a.pos, gain);
      if (k === spec.strike) this.strike(patrol, t);
    }
    // Anyone who can see it happening comes to know.
    if (t.tick % 3 === 0) this.witness(patrol, p, t);
    t.tick++;
    if (k + 1 >= spec.ticks) {
      this.active = undefined;
      paired.set(a, { clip: spec.victim, step: 1 });
      p.state = "Idle";
      if (a.target.hp) {
        // Out of the hold before the end (it cannot be, but in case).
        paired.delete(a);
        return;
      }
      c.cooldown = Math.max(c.cooldown, 12);
    }
  }
  private strike(patrol: Patrol, t: Act) {
    const c = patrol.combat,
      a = t.a;
    if (!a.target.hp) return;
    c.damage({ target: a.target, amount: a.target.hp, quiet: true });
    const civilian = a.role === "Civilian";
    c.notify(
      civilian
        ? "Townsperson knocked out"
        : a.role +
            (t.kind === "Rear"
              ? " assassinated"
              : " " + t.kind.toLowerCase() + " assassination"),
    );
    // Hostiles count as takedowns; a townsperson knocked out does not.
    if (!civilian) c.events.push({ type: "takedown", method: t.kind });
    this.bodies.push({ a, style: t.style, lethal: t.lethal, found: new Set() });
    patrol.hear(a.pos, t.spec.hear);
  }
  // Anyone felled in the open: the body stays where it drops, to be found.
  fell(a: Agent) {
    if (this.holds(a) || this.bodies.some((b) => b.a === a)) return;
    const clip = guardStyle.on ? "Fallen" : "Defeat";
    paired.set(a, { clip, step: 0 });
    this.bodies.push({ a, style: "aerial", lethal: true, found: new Set() });
  }
  // Ledge takedowns stay quick: the target is pulled over and falls.
  instant(patrol: Patrol, a: Agent, kind: Kind) {
    const c = patrol.combat;
    c.damage({ target: a.target, amount: a.target.hp, quiet: true });
    paired.set(a, { clip: "Defeat", step: 0 });
    this.bodies.push({ a, style: "aerial", lethal: true, found: new Set() });
    c.events.push({ type: "takedown", method: kind });
    c.notify(a.role + " " + kind.toLowerCase() + " assassination");
  }
  // Agents who can see the struggle grow aware of it as the enemies grow
  // aware of the player (src/patrol.ts): quickly up close, more slowly
  // further off. Past half aware they turn to look; fully aware, a hostile
  // gives chase and a townsperson flees crying out.
  private witness(patrol: Patrol, p: Player, t: Act) {
    const c = patrol.combat;
    for (const b of patrol.agents) {
      if (b.state === "Retreat") continue;
      const gain = attention(patrol, b, t.a);
      if (!gain) continue;
      b.alert = Math.min(1, b.alert + gain);
      if (b.alert < 0.99) {
        if (b.alert >= 0.45 && b.group === "Routine") {
          b.last = pt(t.a.pos.x, t.a.pos.y, t.a.pos.z);
          b.enter("Suspicious");
        }
        continue;
      }
      t.witnessed = true;
      if (b.role === "Civilian") {
        scream(patrol, b, t.a.pos);
        continue;
      }
      if (b.group === "Engaged") continue;
      b.lost = 0;
      b.last = pt(p.x, p.y, p.z);
      b.enter("Pursue");
      c.notify(b.role + " saw the takedown");
      patrol.raiseAlarm();
    }
  }
  // Bodies are found by whoever sees them, and the alarm spreads.
  private search(patrol: Patrol, p: Player) {
    void p;
    for (const body of this.bodies)
      for (const b of patrol.agents) {
        if (
          !b.target.hp ||
          b === body.a ||
          body.found.has(b) ||
          b.group === "Engaged" ||
          this.holds(b) ||
          this.holds(body.a) ||
          !sees(patrol, b, body.a.pos, body.a, true)
        )
          continue;
        body.found.add(b);
        // In a busy street many come by: until a guard calls it in, one in a
        // while cries out. The rest only react, so the alarm can die down.
        if (b.role === "Civilian") {
          if (!body.reported && this.frame >= (body.quiet ?? 0)) {
            body.quiet = this.frame + 600;
            scream(patrol, b, body.a.pos);
          } else b.enter("Retreat");
          continue;
        }
        b.noise = pt(body.a.pos.x, body.a.pos.y, body.a.pos.z);
        b.alert = Math.max(b.alert, 0.6);
        if (body.reported) continue;
        body.reported = true;
        patrol.combat.notify(b.role + " found a body");
        patrol.raiseAlarm();
        patrol.combat.cue("td.alarm", b.pos, 0.7);
      }
  }
}
// A townsperson who sees it flees and cries out: hostiles near enough to
// hear come to look.
function scream(patrol: Patrol, b: Agent, at: Point) {
  b.enter("Retreat");
  b.last = pt(at.x, at.y, at.z);
  patrol.combat.cue("td.alarm", b.pos);
  patrol.combat.notify("A townsperson cries out");
  const reach = 12 * patrol.combat.conditions.hearing;
  for (const o of patrol.agents)
    if (
      o !== b &&
      o.target.hp &&
      !o.inside &&
      o.role !== "Civilian" &&
      dist(o.pos, b.pos) <= reach
    ) {
      o.noise = pt(at.x, at.y, at.z);
      patrol.raiseAlarm();
    }
}
// Whether agent `b` can see the spot `at` where `victim` stands (or lies):
// the same view cone and range as for the player, and a clear line from
// the eyes. A body on the ground is seen from closer than a standing one.
export function sees(
  patrol: Patrol,
  b: Agent,
  at: Point,
  victim: Agent,
  lyingDown = false,
) {
  // Indoors, nobody sees the street.
  if (b.inside) return false;
  const d = Math.hypot(b.pos.x - at.x, b.pos.z - at.z);
  const view =
    viewOf(b) *
    patrol.combat.conditions.sight *
    patrol.keen(b) *
    (lyingDown ? 0.55 : 1);
  if (d > view) return false;
  if (d > 1.4 && Math.cos(facing(b.pos, at) - b.yaw - b.gaze) < 0.48)
    return false;
  const origin = pt(b.pos.x, b.pos.y + 1.52, b.pos.z);
  const aim = pt(at.x, at.y + (lyingDown ? 0.3 : 1.1), at.z);
  const length = dist(origin, aim) || 0.001;
  const hit = patrol.look(
    origin,
    pt(
      (aim.x - origin.x) / length,
      (aim.y - origin.y) / length,
      (aim.z - origin.z) / length,
    ),
    length,
    b.target.body,
  );
  return !hit.body || hit.body === victim.target.body;
}
