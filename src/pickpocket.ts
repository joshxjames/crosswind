import type { Combat } from "./combat";
import type { Player } from "./controller";
import type { Agent, Patrol } from "./patrol";
import { ids } from "./inventory";
import { lifting, pocketTicks } from "./moves/pickpocket";

// Picking pockets: from behind or beside someone who has not noticed, a
// slow hand in their purse. Crouched it is never felt. Upright they feel for
// the purse a moment later, and whoever keeps the law and sees the hand go
// in turns on the thief.
export const pocketTuning = {
  ticks: pocketTicks,
  // How close it starts, and how far the mark may walk on before it fails.
  reach: 1.45,
  lose: 2.1,
  // Ticks before a mark robbed by someone standing up misses the purse, and
  // how near the thief must still be to be known for it.
  felt: 110,
  known: 14,
  // Infamy for being caught at it.
  infamy: 2,
};
// How far to the front a mark sees a hand coming: the cosine of the angle
// from the way they face.
const front = 0.42;
type Job = { a: Agent; tick: number };
export class Pockets {
  job?: Job;
  private robbed = new WeakSet<Agent>();
  private missing: { a: Agent; left: number }[] = [];
  private seed = 0x3c1d5;
  private rand(lo: number, hi: number) {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return lo + Math.floor((this.seed / 4294967296) * (hi - lo + 1));
  }
  private unaware(a: Agent, p: Player, reach: number) {
    const dx = a.pos.x - p.x,
      dz = a.pos.z - p.z,
      d = Math.hypot(dx, dz);
    return (
      a.target.hp > 0 &&
      !a.inside &&
      !a.hostile &&
      !a.mount &&
      !a.thrown &&
      !a.climb &&
      a.group === "Routine" &&
      a.alert < 0.5 &&
      d > 0.1 &&
      d < reach &&
      Math.abs(a.pos.y - p.y) < 0.5 &&
      -(dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) < front * d
    );
  }
  // Whose purse is within reach, and whether anyone would see it go.
  opening(patrol: Patrol, p: Player, yaw: number) {
    if (
      this.job ||
      !p.health ||
      !p.grounded ||
      p.tr.action ||
      p.tr.grip ||
      p.tr.ride ||
      p.tr.carry ||
      p.tr.swim ||
      patrol.takedowns.busy ||
      patrol.combat.build.active ||
      Math.hypot(p.vx, p.vz) > 3.4
    )
      return;
    let best: Agent | undefined,
      near = Infinity;
    for (const a of patrol.agents) {
      if (this.robbed.has(a) || !this.unaware(a, p, pocketTuning.reach))
        continue;
      const dx = a.pos.x - p.x,
        dz = a.pos.z - p.z,
        d = Math.hypot(dx, dz);
      if (dx * Math.sin(yaw) + dz * Math.cos(yaw) < 0.4 * d || d >= near)
        continue;
      near = d;
      best = a;
    }
    if (!best) return;
    const watched = patrol.witnesses(best, p).length > 0;
    return {
      a: best,
      watched,
      prompt: "G  Pick pocket" + (watched ? " (watched)" : ""),
    };
  }
  start(patrol: Patrol, p: Player, yaw: number) {
    const o = this.opening(patrol, p, yaw);
    if (!o) return false;
    this.job = { a: o.a, tick: 0 };
    return true;
  }
  // Each tick; `able` while nothing else has the hands.
  step(c: Combat, p: Player, able: boolean) {
    const patrol = c.patrol!,
      t = pocketTuning;
    this.missing = this.missing.filter((m) => {
      if (--m.left > 0) return m.a.target.hp > 0;
      if (m.a.target.hp && !m.a.inside && !m.a.hostile) {
        const seen =
          Math.hypot(m.a.pos.x - p.x, m.a.pos.z - p.z) < t.known &&
          patrol.canSee(m.a, p, false);
        patrol.cry(m.a, p, "My purse! Thief!");
        if (seen) this.caught(c, m.a, p, true);
      }
      return false;
    });
    const j = this.job;
    if (!j) return;
    if (!able) {
      this.job = undefined;
      return;
    }
    j.tick++;
    if (j.tick <= lifting) {
      if (!this.unaware(j.a, p, t.lose)) {
        this.job = undefined;
        c.notify("The mark slipped away");
        return;
      }
      // Turned to the mark all the while.
      const turn = Math.atan2(j.a.pos.x - p.x, j.a.pos.z - p.z) - p.facing;
      p.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.2;
    }
    if (j.tick === lifting) this.lift(c, j.a, p);
    if (j.tick >= t.ticks) this.job = undefined;
  }
  private lift(c: Combat, a: Agent, p: Player) {
    this.robbed.add(a);
    const guard = a.role !== "Civilian",
      silver = guard ? this.rand(8, 18) : this.rand(4, 14),
      extra = this.rand(1, 100);
    c.pack.give(ids.silver, silver);
    let said = "+" + silver + " Silver";
    if (guard && extra <= 35) {
      const n = this.rand(2, 4);
      if (c.pack.give(ids.arrows, n)) said += ", +" + n + " Arrows";
    } else if (!guard && extra <= 15 && c.pack.give(ids.bandage, 1))
      said += ", +1 Bandage";
    c.notify(said);
    c.cue("collect", p, 0.5);
    if (c.patrol!.witnesses(a, p).length) this.caught(c, a, p, false);
    else if (p.height >= 1.5) this.missing.push({ a, left: pocketTuning.felt });
  }
  private caught(c: Combat, a: Agent, p: Player, known: boolean) {
    c.patrol!.theft(a, p, known);
    c.infamy += pocketTuning.infamy;
  }
  // Movement keys while the hand is in the purse: a walk, no more.
  hold(keys: Set<string>) {
    return this.job
      ? new Set([...keys].filter((k) => walking.includes(k)))
      : keys;
  }
}
const walking = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyX", "KeyC"];
