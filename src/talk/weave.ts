import { hash, say, seeded, tidy, words, type Rand } from "./text";
import { pools, wayside } from "./pools";
import {
  other,
  partOf,
  places,
  townName,
  type Person,
  type Pool,
  type Ref,
  type Scene,
} from "./scene";
import { surnameOf, kinOf, stranger, refOf } from "./people";
import { everyTrade } from "./trades";

// Filling in what is said. Everything put into one subject is settled by a
// single number, so that whoever is speaking keeps their story straight from
// one answer to the next, and from one day to the next: the same number
// always gives the same goose.

// Which of a list a slot gets, the second and third unlike the first.
function choose<T>(
  list: readonly T[],
  seed: number,
  slot: string,
  nth: number,
): T {
  const first = hash(slot, seed) % list.length;
  if (nth === 1 || list.length === 1) return list[first];
  const step = 1 + (hash(slot, seed + 1) % (list.length - 1));
  // Two steps on from the first might be back at it.
  let at = (first + step * (nth - 1)) % list.length;
  if (at === first) at = (at + 1) % list.length;
  return list[at];
}
const you = {
  who: "you",
  "who.first": "you",
  "who.he": "you",
  "who.him": "you",
  "who.his": "your",
};
export type Extra = { [slot: string]: string | Ref };
export type Mentioned = ReadonlySet<string>;
const called = (r: Ref) => r.first + " " + r.last;
export class Weave {
  private readonly people = new Map<string, Ref>();
  constructor(
    readonly seed: number,
    readonly me: Person,
    readonly scene: Scene,
    readonly pools: { [slot: string]: Pool } = {},
    readonly extra: Extra = {},
  ) {}
  // One of the town's own people, never the speaker, their kin or somebody
  // already in it. Each is given a number and the lowest is taken, so that
  // others coming and going seldom changes who it is.
  ref(name: string): Ref {
    const given = this.extra[name];
    if (given && typeof given !== "string") return given;
    let ref = this.people.get(name);
    if (ref) return ref;
    if (name === "kin") ref = kinOf(this.me, this.scene.folk);
    else {
      const not = new Set([this.me.key, this.scene.speaker.with?.key]);
      for (const e of Object.values(this.extra))
        if (typeof e !== "string") not.add(e.key);
      not.add(this.ref("kin").key);
      if (name !== "who") not.add(this.ref("who").key);
      if (name === "who3") not.add(this.ref("who2").key);
      let best: Person | undefined,
        low = Infinity;
      for (const p of this.scene.folk) {
        if (not.has(p.key)) continue;
        const h = hash(p.key, this.seed + name.length * 7919);
        if (h < low) [best, low] = [p, h];
      }
      const h = hash(name, this.seed);
      ref = best ? refOf(best) : stranger(h, everyTrade[h % 40].n);
    }
    this.people.set(name, ref);
    return ref;
  }
  // Somebody as they are spoken of: by their whole name the first time and
  // by the first of it after that.
  private person(
    ref: Ref,
    part: string | undefined,
    seen: Set<string>,
  ): string {
    const f = ref.female;
    switch (part) {
      case undefined:
      case "": {
        const known = seen.has(called(ref));
        seen.add(called(ref));
        if (known) return ref.first;
        return ref.full;
      }
      case "first":
        seen.add(called(ref));
        return ref.first;
      case "last":
        return ref.last;
      case "trade":
        return ref.trade;
      case "home":
        return ref.home ?? "the pump";
      case "rel":
        return ref.rel ?? "cousin";
      case "he":
        return f ? "she" : "he";
      case "He":
        return f ? "She" : "He";
      case "him":
        return f ? "her" : "him";
      case "his":
        return f ? "her" : "his";
      case "His":
        return f ? "Her" : "His";
      case "himself":
        return f ? "herself" : "himself";
    }
    throw Error("Nobody has a " + part);
  }
  look(path: string, seen: Set<string>): string {
    const [name, part] = path.split("."),
      { me, scene, seed } = this,
      given = this.extra[name];
    if (typeof given === "string") return given;
    if (given || /^(who|kin)[23]?$/.test(name))
      return this.person(this.ref(name), part, seen);
    const nth = Number(/\d$/.exec(name)?.[0] ?? 1),
      base = name.replace(/\d$/, "");
    const from = (list: Pool) => {
      const entry = choose(list, seed, base, nth);
      return typeof entry === "string" ? entry : entry[Number(part ?? 0)];
    };
    const own = this.pools[name] ?? this.pools[base];
    if (own) return from(own);
    switch (base) {
      case "trade": {
        const t = me.trade;
        switch (part) {
          case "n":
            return t.n;
          case "ware":
            return choose(t.wares, seed, "ware", nth);
          case "tool":
            return choose(t.tools, seed, "tool", nth);
          case "doing":
            return choose(t.doing, seed, "doing", nth);
          case "bane":
            return choose(t.bane, seed, "bane", nth);
          case "secret":
            return choose(t.secret, seed, "secret", nth);
          case "buyers":
            return t.buyers;
        }
        break;
      }
      case "town":
        return townName(scene.town);
      case "othertown":
        return townName(other(scene.town));
      case "to":
        return townName(scene.speaker.bound ?? other(me.town));
      case "here":
        return scene.here;
      case "place": {
        const away = places[scene.town].filter(
          (p) => p !== scene.here && p !== this.extra.at,
        );
        return choose(away, seed, "place", nth);
      }
      case "part": {
        const p = partOf(scene.hour);
        return p === "dawn"
          ? "morning"
          : p === "noon"
            ? "day"
            : p === "night"
              ? "evening"
              : p;
      }
      case "home":
        return me.home;
      case "first":
        return me.first;
      case "last":
      case "surnamed":
        return me.last;
      case "surname":
        return surnameOf(hash("surname", seed));
      case "coat":
        return scene.speaker.coat || "bay";
      case "carry":
        return scene.speaker.carry || "sack";
      case "whohome":
        return this.ref("who").home ?? "the pump";
      case "wayside":
        return from(wayside);
      default:
        if (pools[base]) return from(pools[base]);
    }
    throw Error("Nothing to put in for {" + path + "}");
  }
  // One template filled in, given who has been named so far; and who has
  // been by the end of it.
  // Spoken to {who}, they are "you" in it.
  line(template: string, rand: Rand, mentioned: Mentioned, to = false): Line {
    const seen = new Set(mentioned);
    const look = (p: string) =>
      to && p in you ? you[p as keyof typeof you] : this.look(p, seen);
    return { text: say(template, look, rand), seen };
  }
}
export type Line = { text: string; seen: Mentioned };
// Part of a sentence, which should not be given a capital.
export const lower = (w: Weave, template: string, mentioned: Mentioned) => {
  const text = w.line("x " + template, seeded(w.seed), mentioned).text;
  return text.slice(2);
};
// Put the other way about: what is "your hood" to one is "my hood" to the
// other.
export const turned = (text: string) =>
  text
    .replace(/\byou were\b/g, "I was")
    .replace(/\byou're\b/g, "I'm")
    .replace(/\byou've\b/g, "I've")
    .replace(/\byou'd\b/g, "I'd")
    .replace(/\byou'll\b/g, "I'll")
    .replace(/\byou (being|jingling)\b/g, "me $1")
    .replace(/\b(asked|told) me\b/g, "$1 you")
    .replace(/\byours\b/g, "mine")
    .replace(/\byour\b/g, "my")
    .replace(/\byou\b/g, (all, at: number, s: string) =>
      /(asked|told) $/.test(s.slice(0, at)) ? all : "I",
    );
export { tidy, words };
