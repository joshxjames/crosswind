import type { Combat } from "./combat";
import type { Player } from "./controller";
import { ids } from "./inventory";
import { leeward, leewardMark } from "./leewardMarks";
import type { Agent, Patrol } from "./patrol";
import { outOf } from "./realm";
import type { Profile } from "./progression";

// Leeward's Wardens and the leave they ask of whoever comes in. Crosswind's
// watch are bullies and slow to rouse; the Wardens are neither. They leave
// their townsfolk alone, they are better armed and armoured
// (src/patrol.ts), two of them ride the bounds of the town
// (src/horses.ts), a weapon kept out in front of them brings them on rather
// than a stand-off, and nobody walks their streets without leave.
//
// Leave is had at the Toll Gate three ways: with the writ sealed in
// Crosswind, for silver at the counter, or by stamping the register behind
// the guardroom while no Warden is looking. It is kept from then on.

export type Leave = "writ" | "toll" | "stamp";
export const wardenTuning = {
  // Silver at the counter.
  toll: 20,
  // A Warden stops someone without leave within this range, in view.
  stop: 15,
  // Ticks a stranger has to go back out or get leave, once told, and ticks
  // they stay out of sight for it to be forgotten.
  grace: 60 * 14,
  forget: 60 * 10,
  // Ticks a blade may be kept out in front of one before they come on.
  patience: 60 * 4,
};
export const wardenBarks = {
  halt: [
    "Halt! Nobody walks Leeward without leave. The counter's by the gate.",
    "You there! Pay the toll or turn round.",
    "Where's your leave? Back to the Toll Gate with you.",
  ],
  last: ["I'll not say it twice. Out, or pay!", "Last chance. The Toll Gate!"],
  warn: [
    "Steel away. Now.",
    "Blades stay sheathed in Leeward.",
    "Put it up or you'll lose it.",
  ],
  hostile: ["Wardens! Take them!", "Shut the gate on this one!", "To arms!"],
} as const;

const gate = leewardMark("Toll Gate");
// The customer's side of the counter, and the desk with the register, in
// the lee of the guardroom.
export const counter = { x: gate.x + 12, z: gate.z + 6 };
export const register = { x: gate.x - 18.5, z: gate.z + 11.2 };
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

export type EntryResult = { writ?: boolean; leave?: Leave };
export class Entry {
  // Ticks left to the stranger, once stopped, and since last seen.
  grace = 0;
  private unseen = 0;
  private told = 0;
  private pressed = false;
  private inside = false;
  constructor(
    private hooks: {
      profile(): Profile;
      // Whether the writ of passage is sealed (src/challengeWorld.ts).
      sealed(): boolean;
      commit(): void;
      notify(text: string): void;
    },
  ) {}
  private at(p: Player) {
    if (this.hooks.profile().leave || p.y > 1.6) return;
    if (flat(p, counter) < 2.4) return "counter";
    if (flat(p, register) < 2) return "register";
    return;
  }
  // Whether the interact key is for the gate, as ChallengeWorld.claim.
  claim(p: Player, tapped: boolean) {
    return (this.pressed = tapped && !!this.at(p));
  }
  prompt(p: Player, seen = this.seen) {
    const at = this.at(p);
    if (!at) return "";
    if (at === "counter")
      return this.hooks.sealed()
        ? "G  Show your writ of passage"
        : "G  Pay the toll   /   " + wardenTuning.toll + " silver";
    const need = [
      p.height < 1.5 ? "" : "crouch",
      seen ? "you are watched" : "",
    ].filter(Boolean);
    return (
      "G  Stamp the register" +
      (need.length ? "   (" + need.join(", ") + ")" : "")
    );
  }
  private seen = false;
  private grant(leave: Leave, text: string, c: Combat): EntryResult {
    this.hooks.profile().leave = leave;
    this.hooks.commit();
    this.hooks.notify(text);
    this.grace = 0;
    c.patrol?.pardon();
    c.cue("objective", undefined);
    return { leave, writ: leave === "writ" };
  }
  step(p: Player, c: Combat): EntryResult {
    const patrol = c.patrol;
    const pressed = this.pressed;
    this.pressed = false;
    const inside = outOf(leeward, p.x, p.z) < 0;
    if (inside !== this.inside) {
      this.inside = inside;
      if (inside)
        this.hooks.notify(
          this.hooks.profile().leave
            ? "Leeward"
            : "Leeward: the Wardens let nobody in without leave",
        );
    }
    if (patrol?.town !== leeward) {
      this.grace = this.unseen = 0;
      return {};
    }
    const watching = patrol.agents.filter(
      (a) => a.warden && a.target.hp > 0 && a.visible,
    );
    this.seen = watching.some((a) => flat(a.pos, p) < 24);
    if (this.hooks.profile().leave) return {};
    if (pressed) {
      const at = this.at(p);
      if (at === "counter") {
        if (this.hooks.sealed())
          return this.grant("writ", "The toll keeper bows you through", c);
        if (!c.pack.spend(ids.silver, wardenTuning.toll)) {
          this.hooks.notify(
            "The toll is " +
              wardenTuning.toll +
              " silver. Or bring a sealed writ, or find the register",
          );
          return {};
        }
        return this.grant("toll", "Toll paid. The city is open to you", c);
      }
      if (at === "register") {
        if (p.height >= 1.5 || this.seen) {
          this.hooks.notify(
            this.seen ? "Not while a Warden is looking" : "Crouch to reach it",
          );
          return {};
        }
        return this.grant("stamp", "Stamped. As far as they know, you paid", c);
      }
    }
    this.stop(p, patrol, watching, inside);
    return {};
  }
  // Someone without leave in the streets: told once, told again, then taken.
  // At the counter itself, or on the way to it from the gate, they are left
  // to pay.
  private stop(p: Player, patrol: Patrol, watching: Agent[], inside: boolean) {
    const T = wardenTuning,
      near = watching.find((a) => flat(a.pos, p) < T.stop && !a.hostile),
      paying = flat(p, counter) < 7 || (inside && p.z < gate.z + 1);
    if (!inside || paying) {
      if (this.grace && ++this.unseen > T.forget / 4) this.grace = 0;
      return;
    }
    if (!near) {
      if (++this.unseen > T.forget) this.grace = 0;
      else if (this.grace > 1) this.grace--;
      return;
    }
    this.unseen = 0;
    // Nobody is marched off in the middle of a talk (src/parley.ts).
    if (patrol.partner) return;
    if (!this.grace) {
      this.grace = T.grace;
      this.told = 0;
      patrol.hail(near, p, wardenBarks.halt);
      return;
    }
    if (this.grace > 1) this.grace--;
    if (this.grace < T.grace / 2 && !this.told) {
      this.told = 1;
      patrol.hail(near, p, wardenBarks.last);
    }
    if (this.grace === 1) {
      this.grace = 0;
      patrol.seize(p);
    }
  }
}
