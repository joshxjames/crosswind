import { Ledger, parseMarks, type Marks } from "./ledger";

// What is remembered from one conversation to the next. Two parts, kept in
// two places in the save (src/save.ts). The voice is what has ever been
// said, which outlasts a career so that nothing is said again in the next.
// The rest is what people know of the player, which goes when they start
// afresh.

// What one person remembers.
export type Memory = {
  times: number;
  // When they last spoke, in hours of the game's clock and by the count of
  // conversations.
  hour: number;
  at: number;
  mood: number;
  // Whether the player knows their name.
  named?: boolean;
  // What they talked about, and whether it is put as they would say it
  // ("that hood of yours") or as the player would ("your grandfather").
  thing?: string;
  theirs?: boolean;
  // A story of theirs that is still going on.
  arc?: { id: string; seed: number; stage: number; pick: number; hour: number };
};
export type Named = {
  key: string;
  first: string;
  last: string;
  female: boolean;
  trade: string;
  home: string;
};
// Word being carried from one person to another.
export type Message = {
  id: string;
  seed: number;
  from: Named;
  to: Named;
  // As the player would put it.
  text: string;
  // Whether it has been passed on, and only the sender is still to hear.
  told?: boolean;
  n: number;
};
// Something heard about somebody, that could be put to them.
export type Rumour = { by: Named; about: string; text: string; n: number };
export type Known = {
  hours: number;
  people: { [key: string]: Memory };
  messages: Message[];
  rumours: Rumour[];
  // What the player has said about themselves, and who to.
  told: { [what: string]: { value: string; to: string } };
};
export type Voice = {
  // Different for every player, so that no two play through the same talk.
  seed: number;
  // How many conversations there have ever been, and at which of them each
  // subject last came up.
  n: number;
  seen: { [topic: string]: number };
} & Marks;

const limits = { people: 400, messages: 8, rumours: 12 };
export const nobody = (): Known => ({
  hours: 0,
  people: {},
  messages: [],
  rumours: [],
  told: {},
});
export class Book {
  readonly ledger: Ledger;
  readonly known: Known;
  seed: number;
  n: number;
  readonly seen: { [topic: string]: number };
  constructor(voice?: Voice, known: Known = nobody(), seed = freshSeed()) {
    this.ledger = new Ledger(voice);
    this.seed = voice?.seed ?? seed;
    this.n = voice?.n ?? 0;
    this.seen = { ...voice?.seen };
    this.known = structuredClone(known);
  }
  // Subjects with nothing new left in them, and until when they are not
  // worth trying again.
  readonly spent = new Map<string, number>();
  // Whether a way of putting something has ever been used.
  private readonly ways = new Set<string>();
  used(key: string) {
    if (this.ways.has(key)) return true;
    if (!this.ledger.has(key)) return false;
    this.ways.add(key);
    return true;
  }
  memory(key: string): Memory | undefined {
    return this.known.people[key];
  }
  // Somebody's memory of the player, begun if there is none. Those not
  // spoken to for longest are let go when there are too many.
  meet(key: string): Memory {
    const { people } = this.known;
    const had = people[key];
    if (had) return had;
    const keys = Object.keys(people);
    if (keys.length >= limits.people) {
      const oldest = keys.reduce((a, b) =>
        people[b].at < people[a].at ? b : a,
      );
      delete people[oldest];
    }
    return (people[key] = {
      times: 0,
      hour: this.known.hours,
      at: this.n,
      mood: 0,
    });
  }
  carry(m: Message) {
    const { messages } = this.known;
    messages.push(m);
    if (messages.length > limits.messages) messages.shift();
  }
  hear(r: Rumour) {
    const { rumours } = this.known;
    if (rumours.some((o) => o.about === r.about)) return;
    rumours.push(r);
    if (rumours.length > limits.rumours) rumours.shift();
  }
  // The player has started a new career: everybody forgets them, but what
  // has been said stays said.
  forget() {
    Object.assign(this.known, nobody());
  }
  voice(): Voice {
    return {
      seed: this.seed,
      n: this.n,
      seen: { ...this.seen },
      ...this.ledger.save(),
    };
  }
}
export const freshSeed = () => Math.floor(Math.random() * 0xffffffff);

// ---- Reading a save ----
const text = (v: unknown, most = 200): v is string =>
    typeof v === "string" && v.length > 0 && v.length <= most,
  num = (v: unknown): v is number =>
    typeof v === "number" && Number.isFinite(v),
  whole = (v: unknown): v is number => num(v) && Number.isInteger(v) && v >= 0,
  obj = (v: unknown): v is { [k: string]: unknown } =>
    !!v && typeof v === "object" && !Array.isArray(v);
const named = (v: unknown): Named | undefined =>
  obj(v) &&
  text(v.key) &&
  text(v.first) &&
  text(v.last) &&
  text(v.trade) &&
  text(v.home) &&
  typeof v.female === "boolean"
    ? {
        key: v.key,
        first: v.first,
        last: v.last,
        female: v.female,
        trade: v.trade,
        home: v.home,
      }
    : undefined;
// Whatever can be made out is kept; the rest is as if it had not happened.
export function parseKnown(raw: unknown): Known {
  const out = nobody();
  if (!obj(raw)) return out;
  if (num(raw.hours) && raw.hours > 0) out.hours = raw.hours;
  if (obj(raw.people))
    for (const [key, m] of Object.entries(raw.people).slice(0, limits.people)) {
      if (!obj(m) || !whole(m.times) || !num(m.hour) || !whole(m.at)) continue;
      const arc = m.arc;
      out.people[key] = {
        times: m.times,
        hour: m.hour,
        at: m.at,
        mood: num(m.mood) ? Math.max(-6, Math.min(6, m.mood)) : 0,
        ...(m.named === true ? { named: true } : {}),
        ...(text(m.thing) ? { thing: m.thing } : {}),
        ...(m.theirs === true ? { theirs: true } : {}),
        ...(obj(arc) &&
        text(arc.id) &&
        whole(arc.seed) &&
        whole(arc.stage) &&
        whole(arc.pick) &&
        num(arc.hour)
          ? {
              arc: {
                id: arc.id,
                seed: arc.seed,
                stage: arc.stage,
                pick: arc.pick,
                hour: arc.hour,
              },
            }
          : {}),
      };
    }
  if (Array.isArray(raw.messages))
    for (const m of raw.messages.slice(-limits.messages)) {
      if (!obj(m)) continue;
      const from = named(m.from),
        to = named(m.to);
      if (
        from &&
        to &&
        text(m.id) &&
        whole(m.seed) &&
        text(m.text) &&
        whole(m.n)
      )
        out.messages.push({
          id: m.id,
          seed: m.seed,
          from,
          to,
          text: m.text,
          n: m.n,
          ...(m.told === true ? { told: true } : {}),
        });
    }
  if (Array.isArray(raw.rumours))
    for (const m of raw.rumours.slice(-limits.rumours)) {
      if (!obj(m)) continue;
      const by = named(m.by);
      if (by && text(m.about) && text(m.text) && whole(m.n))
        out.rumours.push({ by, about: m.about, text: m.text, n: m.n });
    }
  if (obj(raw.told))
    for (const [what, t] of Object.entries(raw.told))
      if (obj(t) && text(t.value) && text(t.to))
        out.told[what] = { value: t.value, to: t.to };
  return out;
}
export function parseVoice(raw: unknown): Voice | undefined {
  if (!obj(raw) || !whole(raw.seed) || !whole(raw.n)) return;
  const marks = parseMarks(raw);
  if (!marks) return;
  const seen: Voice["seen"] = {};
  if (obj(raw.seen))
    for (const [k, v] of Object.entries(raw.seen)) if (whole(v)) seen[k] = v;
  return { seed: raw.seed, n: raw.n, seen, ...marks };
}
