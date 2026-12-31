import {
  asks,
  bridges,
  cameOf,
  caught,
  counted,
  countedBye,
  countedReplies,
  findAsks,
  finds,
  guardAsks,
  guardNames,
  heard,
  hearsay,
  leaves,
  lost,
  nameAsks,
  names,
  recalls,
  refused,
  refuses,
  reported,
  reports,
  roadAsks,
  taken,
  takes,
  whereAsks,
  wheres,
} from "./banter";
import type { Book, Memory, Message, Named } from "./book";
import {
  breakOff,
  drifting,
  farewells,
  greetings,
  anyBye,
  guardBye,
  guardGo,
  mustGo,
  quirks,
  roadBye,
  roadGo,
} from "./manner";
import { refOf } from "./people";
import {
  isGuard,
  onRoad,
  type About,
  type Person,
  type Ref,
  type Reply,
  type Scene,
  type Topic,
} from "./scene";
import { hash, pick, seeded, shuffle, tidy, words, type Rand } from "./text";
import { arcs, type Arc, type Chapter } from "./topics/arcs";
import { topics } from "./topics";
import { errands } from "./topics/word";
import { lower, turned, Weave, type Extra, type Mentioned } from "./weave";

// One conversation. It is made up as it goes from who is speaking, where
// they are, what is going on and what has passed between them before; and
// nothing is ever said that is in the book already (src/talk/ledger.ts).
// Before a subject is begun it is made sure that there is something new to
// say about it, and before a reply is offered, that there is a new answer
// to it.

// What the player may say, and what has been got ready to be said back.
type Option = { say: string; act: () => void };
export type Turn = {
  // What the person says, and what the player can say to that. With nothing
  // to say the conversation is over.
  line: string;
  choices: string[];
  over: boolean;
};
type Said = { text: string; seen: Mentioned; key: string };
// The longest thing anybody says in one go.
export const longest = 300;
const abouts = Object.keys(asks) as About[];
const arcOf = new Map(arcs.map((a) => [a.id, a]));
const errandOf = new Map(errands.map((e) => [e.id, e]));
const keys = new Map<string, string>();
export const templateKey = (t: string) => {
  let key = keys.get(t);
  if (!key) keys.set(t, (key = "t " + hash(t).toString(36)));
  return key;
};
const listed = (t: string | readonly string[]) =>
  typeof t === "string" ? [t] : t;
const nameOf = (r: Ref, key: string): Named => ({
  key,
  first: r.first,
  last: r.last,
  female: r.female,
  trade: r.trade,
  home: r.home ?? "the pump",
});
const refBack = (n: Named): Ref => ({ ...n, full: n.first + " " + n.last });

export class Conversation {
  // What is on the screen.
  turn: Turn = { line: "", choices: [], over: false };
  // Everything said, for the tests and the samples.
  readonly script: string[] = [];
  private readonly rand: Rand;
  private readonly memory: Memory;
  private options: Option[] = [];
  private seen: Mentioned = new Set<string>();
  // How much longer they will stand and talk, in subjects.
  private patience: number;
  private readonly had = new Set<string>();
  private asked = new Set<string>();
  private exchanges = 0;
  private useCount = false;
  private readonly before: { times: number; thing?: string; theirs?: boolean };
  private readonly scene: Scene;
  constructor(
    readonly me: Person,
    scene: Scene,
    private readonly book: Book,
  ) {
    this.scene = scene;
    book.n++;
    this.rand = seeded(hash(me.key + ":" + book.n, book.seed));
    this.memory = book.meet(me.key);
    const m = this.memory,
      since = book.known.hours - m.hour;
    this.before = { times: m.times, thing: m.thing, theirs: m.theirs };
    this.patience =
      (isGuard(me.kind) || onRoad(me.kind) ? 3 : 4) +
      (me.temper === "warm" || me.temper === "merry" ? 1 : 0) -
      (me.temper === "blunt" ? 1 : 0) -
      (m.times && since < 1 ? 1 : 0) +
      (m.mood >= 3 ? 1 : 0);
    if (me.known) m.named = true;
    this.begin(since);
    m.times++;
    m.hour = book.known.hours;
    m.at = book.n;
  }

  // ---- Choosing words ----
  private weave(
    seed: number,
    pools?: Topic["with"],
    extra?: Extra,
    scene = this.scene,
  ) {
    return new Weave(seed, this.me, scene, pools, extra);
  }
  private seed() {
    return Math.floor(this.rand() * 0xffffffff);
  }
  // The first of these that comes out as something nobody has ever said,
  // with those whose wording has never been used at all tried before the
  // rest.
  private fresh(
    templates: string | readonly string[],
    w: Weave,
    seen = this.seen,
    unused = false,
    most = longest,
  ): Said | undefined {
    const { book } = this;
    const list = shuffle(listed(templates), this.rand)
      .map((t) => ({ t, used: book.used(templateKey(t)) }))
      // With nothing to fill in it can only ever be said once.
      .filter(({ t, used }) => !used || /[{[]/.test(t));
    for (const used of unused ? [false] : [false, true])
      for (const { t, used: was } of list) {
        if (was !== used) continue;
        const { text, seen: after } = w.line(t, this.rand, seen);
        if (text.length <= most && !book.ledger.has(text))
          return { text, seen: after, key: templateKey(t) };
      }
    return;
  }
  // The same, trying other names and numbers till one comes out new.
  private anyFresh(
    templates: readonly string[],
    extra: Extra = {},
    tries = 12,
  ) {
    for (let i = 0; i < tries; i++) {
      const s = this.fresh(
        templates,
        this.weave(this.seed(), {}, extra),
        this.seen,
        i < 2,
      );
      if (s) return s;
    }
    return;
  }
  private commit(...said: (Said | undefined)[]) {
    for (const s of said) {
      if (!s) continue;
      const { ledger } = this.book;
      for (const mark of [s.text, s.key])
        if (!ledger.has(mark)) ledger.add(mark);
      this.seen = new Set([...this.seen, ...s.seen]);
    }
  }
  // They speak, and wait for one of these; with none, they have done.
  private speak(parts: string[], options: Option[]) {
    let said = parts.filter(Boolean);
    // Straight to it, if there is a good deal to say.
    while (said.length > 1 && said.join(" ").length > longest)
      said = said.slice(1);
    const line = tidy(said.join(" "));
    this.script.push(line);
    this.options = options;
    this.turn = {
      line,
      choices: options.map((o) => o.say),
      over: options.length === 0,
    };
  }

  // ---- Beginning ----
  private begin(since: number) {
    const m = this.memory;
    const g = greetings(this.me, this.scene, {
      times: m.times,
      since,
      mood: m.mood,
      last:
        m.thing && this.rand() < 0.35
          ? m.theirs
            ? m.thing
            : turned(m.thing)
          : undefined,
    });
    const w = this.weave(
      this.seed(),
      {},
      m.thing ? { matter: m.theirs ? m.thing : turned(m.thing) } : {},
    );
    // A greeting is the one thing that may be used twice: there are only so
    // many ways to say hello, and what follows it is always new.
    const hello =
      this.fresh(g, w, this.seen, false, 130) ??
      (() => {
        const t = pick(
            greetings(this.me, this.scene, {
              times: m.times,
              since,
              mood: m.mood,
            }),
            this.rand,
          ),
          l = w.line(t, this.rand, this.seen);
        return { ...l, key: templateKey(t) };
      })();
    const opened =
      this.goOn(hello) ||
      (this.rand() < 0.12 && this.startArc(hello)) ||
      (this.rand() < 0.14 && this.startErrand(hello)) ||
      (this.rand() < 0.12 && this.startHeard(hello)) ||
      this.startTopic([hello]);
    if (!opened) this.nothingNew(hello);
  }
  // Which subjects might come up, the likeliest first.
  private subjects(about?: About[]) {
    const { scene, me, book } = this;
    const out: { t: Topic; w: number }[] = [];
    for (const t of topics) {
      if (this.had.has(t.id) || (about && !about.includes(t.about))) continue;
      const when = t.when ? Number(t.when(scene, me)) : 1;
      if (!when) continue;
      const at = book.seen[t.id];
      const rest = at === undefined ? 1 : Math.min(0.2, (book.n - at) / 1500);
      if (at !== undefined && book.n - at < 8) continue;
      // Drawn in an order that favours the heavier (Efraimidis, Spirakis).
      out.push({ t, w: Math.pow(this.rand(), 1 / (when * rest)) });
    }
    return out.sort((a, b) => b.w - a.w).map((o) => o.t);
  }
  // Gets a subject ready: which goose, how it is brought up, and what can
  // be said to that. Nothing is settled until it is used.
  private ready(about?: About[], most = longest) {
    const list = this.subjects(about);
    const { book } = this,
      unsaid = (t: Topic) =>
        listed(t.open).some((o) => !book.used(templateKey(o)));
    // What has never come up, then a new way into what has, then the rest.
    for (const pass of [0, 1, 2])
      for (const t of pass === 0
        ? list.filter((t) => book.seen[t.id] === undefined)
        : pass === 1
          ? list.filter(unsaid)
          : list) {
        const unused = pass < 2;
        // One there was nothing left to say about is let lie for a while.
        if ((book.spent.get(t.id) ?? 0) > book.n) continue;
        for (let i = 0; i < (unused ? 2 : 6); i++) {
          const w = this.weave(this.seed(), t.with),
            open = this.fresh(t.open, w, this.seen, unused, most);
          if (!open) continue;
          const replies = this.replies(t.replies, w, t, open.seen);
          if (replies.length >= Math.min(2, t.replies.length))
            return { t, w, open, replies };
        }
        if (!unused && most === longest) book.spent.set(t.id, book.n + 300);
      }
    return;
  }
  private startTopic(
    lead: (Said | undefined)[],
    about?: About[],
    most = longest,
  ) {
    const room = lead.reduce((n, s) => n - (s ? s.text.length + 1 : 0), most);
    const got = this.ready(about, Math.max(room, 90));
    if (!got) return false;
    this.take(got, lead);
    return true;
  }
  private take(
    { t, w, open, replies }: NonNullable<ReturnType<Conversation["ready"]>>,
    lead: (Said | undefined)[],
  ) {
    this.had.add(t.id);
    this.book.seen[t.id] = this.book.n;
    this.commit(...lead, open);
    if (t.thing) {
      this.memory.thing = lower(w, t.thing, open.seen);
      if (t.about === "you") this.memory.theirs = true;
      else delete this.memory.theirs;
    }
    // Something to put to whoever it was about.
    const who = t.gist && w.ref("who");
    if (t.gist && who && who.key)
      this.book.hear({
        by: nameOf(refOf(this.me), this.me.key),
        about: who.key,
        text: lower(w, t.gist, open.seen),
        n: this.book.n,
      });
    this.speak(
      [...lead.map((s) => s?.text ?? ""), open.text],
      this.around(replies),
    );
  }
  // What can be said to that, each with its answer ready.
  private replies(
    list: readonly Reply[],
    w: Weave,
    t: Topic,
    seen: Mentioned,
  ): Option[] {
    const out: Option[] = [];
    for (const r of list) {
      const answer = this.fresh(r.answer, w, seen);
      if (!answer) continue;
      const line = w.line(pick(listed(r.say), this.rand), this.rand, seen).text;
      out.push({
        say: line,
        act: () => {
          this.feel(r.mood);
          if (r.tell)
            this.book.known.told[r.tell[0]] = {
              value: r.tell[1],
              to: this.me.key,
            };
          this.commit(answer);
          const next = r.then ? this.replies(r.then, w, t, this.seen) : [];
          this.answered(answer, next);
        },
      });
    }
    return out;
  }
  private feel(by = 0) {
    this.memory.mood = Math.max(-6, Math.min(6, this.memory.mood + by));
  }

  // ---- Going on ----
  // They have answered. With more to say on it, the player is asked for it;
  // otherwise the talk turns to something else, or they have to be going.
  private answered(answer: Said, next: Option[]) {
    const aside = this.aside(answer.text);
    if (next.length) {
      this.speak([answer.text, aside], this.around(next));
      return;
    }
    this.patience--;
    if (this.patience <= 0) {
      const go = this.anyFresh(
        isGuard(this.me.kind)
          ? guardGo
          : onRoad(this.me.kind)
            ? roadGo
            : mustGo,
      );
      if (go && answer.text.length + go.text.length < longest) {
        this.commit(go);
        this.speak([answer.text, go.text], []);
        return;
      }
      this.speak([answer.text], [this.leave()]);
      return;
    }
    // Sometimes they are the one who goes on to the next thing.
    if (!aside && answer.text.length < 130 && this.rand() < 0.3) {
      const bridge = pick(bridges, this.rand),
        got = this.ready(
          undefined,
          longest - answer.text.length - bridge.length - 2,
        );
      if (got) {
        this.take(got, [
          {
            text: answer.text + " " + bridge,
            seen: answer.seen,
            key: answer.key,
          },
        ]);
        return;
      }
    }
    this.speak([answer.text, aside], this.menu(3, true));
  }
  // Something of their own, now and then.
  private aside(after: string) {
    if (after.length > 170 || this.rand() > 0.16) return "";
    const s = this.anyFresh(quirks[this.me.quirk], {}, 3);
    if (!s || s.text.length + after.length > longest) return "";
    this.commit(s);
    return s.text;
  }
  // The replies to what was said, with anything the player has for them, a
  // change of subject once things are going, and the way out.
  private around(replies: Option[]): Option[] {
    this.exchanges++;
    const own = replies.slice(0, 3);
    const more = this.menu(own.length >= 3 ? 1 : 2, this.exchanges > 1, false);
    const all = [...own, ...more].filter(
      (o, i, list) => list.findIndex((q) => q.say === o.say) === i,
    );
    return [...all, this.leave(all)];
  }
  private menu(most: number, turn: boolean, out = true): Option[] {
    const list = [...this.errandsHere(), ...this.about()];
    if (turn) {
      const { me } = this,
        // Things there is something new to hear about before the rest.
        kinds = shuffle(
          abouts.filter((a) => !this.asked.has(a)),
          this.rand,
        )
          .map((a) => ({ a, stale: this.stale(a) }))
          .sort((a, b) => +a.stale - +b.stale)
          .map((k) => k.a);
      for (const a of kinds) {
        if (list.length >= most) break;
        const guard = isGuard(me.kind),
          road = onRoad(me.kind);
        const say =
          a === "law" && guard
            ? guardAsks
            : a === "road" && road
              ? roadAsks
              : a === "place" && road
                ? undefined
                : asks[a];
        if (!say) continue;
        const got = this.ready([
          a,
          ...(a === "news" ? (["deed"] as const) : []),
        ]);
        if (!got) continue;
        list.push({
          say: this.weave(this.seed()).line(
            pick(say, this.rand),
            this.rand,
            this.seen,
          ).text,
          act: () => {
            this.asked.add(a);
            this.take(got, []);
          },
        });
      }
    }
    const some = list.slice(0, most);
    return out ? [...some, this.leave(some)] : some;
  }
  // Whether everything they could say of something has come up before.
  private stale(about: About) {
    const { scene, me, book } = this;
    return !topics.some(
      (t) =>
        t.about === about &&
        book.seen[t.id] === undefined &&
        (!t.when || t.when(scene, me)),
    );
  }
  // Things the player might ask or tell anybody: their name, what they
  // spoke of last time, where somebody is, what is being said of them.
  private about(): Option[] {
    const { book, me, memory, scene } = this,
      out: Option[] = [];
    const add = (
      id: string,
      say: readonly string[],
      answers: readonly string[],
      extra: Extra,
      then?: () => void,
    ) => {
      if (this.asked.has(id)) return;
      const answer = this.anyFresh(answers, extra);
      if (!answer) return;
      out.push({
        say: this.weave(this.seed(), {}, extra).line(
          pick(say, this.rand),
          this.rand,
          new Set(),
        ).text,
        act: () => {
          this.asked.add(id);
          then?.();
          this.commit(answer);
          this.answered(answer, []);
        },
      });
    };
    const rumour = book.known.rumours.find((r) => r.about === me.key);
    if (rumour)
      add(
        "rumour",
        hearsay,
        caught,
        { by: refBack(rumour.by), gist: rumour.text },
        () => {
          const { rumours } = book.known;
          rumours.splice(rumours.indexOf(rumour), 1);
        },
      );
    const sought = book.known.messages.find(
      (m) =>
        !m.told &&
        m.to.key !== me.key &&
        scene.folk.some((p) => p.key === m.to.key),
    );
    if (sought && sought.from.key !== me.key && this.rand() < 0.4) {
      const at = scene.whereabouts?.(sought.to.key),
        x = refBack(sought.to);
      add("where", whereAsks, at ? wheres : lost, { x, ...(at ? { at } : {}) });
    }
    if (!memory.named && this.exchanges > 0 && this.rand() < 0.5)
      add("name", nameAsks, isGuard(me.kind) ? guardNames : names, {}, () => {
        memory.named = true;
      });
    if (this.before.thing && !this.before.theirs && this.rand() < 0.6)
      add("matter", recalls, cameOf, { matter: this.before.thing });
    return out;
  }
  private leave(others: Option[] = []): Option {
    const said = others.map((o) => o.say);
    return {
      say: pick(
        leaves.filter((l) => !said.includes(l)),
        this.rand,
      ),
      act: () => this.close(),
    };
  }
  private close(lead = "") {
    const { me } = this;
    const list = isGuard(me.kind)
      ? guardBye
      : onRoad(me.kind)
        ? [...roadBye, ...farewells[me.temper]]
        : [...farewells[me.temper], ...anyBye];
    const bye = this.anyFresh(list, {}, 24);
    if (bye) {
      this.commit(bye);
      this.speak([lead, bye.text], []);
    } else
      this.speak(
        [lead, pick(countedBye, this.rand).replace("{n}", words(this.book.n))],
        [],
      );
  }
  // Somebody who has heard everything there is to say. How many
  // conversations there have been is always new.
  private nothingNew(hello?: Said) {
    if (this.useCount) return this.close();
    this.useCount = true;
    const w = this.weave(this.seed(), {}, { n: words(this.book.n) }),
      l = w.line(pick(counted, this.rand), this.rand, this.seen);
    this.speak(
      [hello?.text ?? "", l.text],
      shuffle(countedReplies, this.rand)
        .slice(0, 2)
        .map((say) => ({ say, act: () => this.close() })),
    );
  }

  // ---- Stories that go on ----
  private arcScene(): Scene {
    // The same wherever it is told.
    return { ...this.scene, here: "" };
  }
  private chapter(
    arc: Arc,
    seed: number,
    c: Chapter,
    stage: number,
    lead?: Said,
  ) {
    const w = this.weave(seed, arc.with, {}, this.arcScene());
    const open = this.fresh(c.open, w);
    if (!open) return false;
    const { memory, book } = this;
    const options = c.choices.flatMap((choice, i): Option[] => {
      const answer = this.fresh(choice.answer, w, open.seen);
      if (!answer) return [];
      return [
        {
          say: w.line(choice.say, this.rand, open.seen).text,
          act: () => {
            this.feel(choice.mood);
            if (stage < 2)
              memory.arc = {
                id: arc.id,
                seed,
                stage: stage + 1,
                pick: stage === 0 ? i : (memory.arc?.pick ?? 0),
                hour: book.known.hours,
              };
            else delete memory.arc;
            this.commit(answer);
            this.answered(answer, []);
          },
        },
      ];
    });
    if (!options.length) return false;
    this.commit(lead, open);
    memory.thing = lower(w, arc.thing, open.seen);
    delete memory.theirs;
    this.speak([lead?.text ?? "", open.text], this.around(options));
    return true;
  }
  private startArc(lead: Said) {
    const { book, memory, me, scene } = this;
    if (memory.arc || scene.folk.length < 3) return false;
    const going = Object.values(book.known.people).filter((m) => m.arc).length;
    if (going >= 4) return false;
    for (const arc of shuffle(arcs, this.rand)) {
      if (book.ledger.has("arc " + arc.id)) continue;
      if (arc.when ? !arc.when(scene, me) : isGuard(me.kind) || onRoad(me.kind))
        continue;
      if (this.chapter(arc, this.seed(), arc.first, 0, lead)) {
        book.ledger.add("arc " + arc.id);
        return true;
      }
    }
    return false;
  }
  private goOn(lead: Said) {
    const a = this.memory.arc,
      arc = a && arcOf.get(a.id);
    if (!a || !arc) return false;
    // It takes a little while for anything to happen.
    if (this.book.known.hours - a.hour < 4) return false;
    const c = (a.stage === 1 ? arc.after : arc.last)[a.pick];
    return !!c && this.chapter(arc, a.seed, c, a.stage, lead);
  }

  // ---- Carrying word ----
  private startErrand(lead: Said) {
    const { book, me, scene } = this;
    if (me.kind !== "folk" && me.kind !== "keeper") return false;
    if (book.known.messages.length >= 4) return false;
    for (const e of shuffle(errands, this.rand).slice(0, 4)) {
      const seed = this.seed(),
        w = this.weave(seed, e.with, { from: refOf(me) }),
        who = w.ref("who");
      if (!who.key || !scene.whereabouts?.(who.key)) continue;
      if (book.known.messages.some((m) => m.to.key === who.key)) continue;
      const open = this.fresh(e.open, w);
      if (!open) continue;
      const accept = (): Option | undefined => {
        const answer = this.fresh(taken, w, open.seen);
        return (
          answer && {
            say: w.line(pick(takes, this.rand), this.rand, open.seen).text,
            act: () => {
              const m: Message = {
                id: e.id,
                seed,
                from: nameOf(refOf(me), me.key),
                to: nameOf(who, who.key!),
                text: this.message(e.message, w),
                n: book.n,
              };
              book.carry(m);
              this.feel(1);
              this.commit(answer);
              this.answered(answer, []);
            },
          }
        );
      };
      const say = (list: readonly string[]) =>
        w.line(pick(list, this.rand), this.rand, open.seen).text;
      const found = this.fresh(finds, w, open.seen),
        no = this.fresh(refused, w, open.seen),
        yes = accept();
      if (!yes || !no) continue;
      const options: Option[] = [yes];
      if (found)
        options.push({
          say: say(findAsks),
          act: () => {
            this.commit(found);
            const then = accept();
            this.answered(found, then ? [then, refuse] : [refuse]);
          },
        });
      const refuse: Option = {
        say: say(refuses),
        act: () => {
          this.feel(-1);
          this.commit(no);
          this.answered(no, []);
        },
      };
      options.push(refuse);
      this.commit(lead, open);
      this.speak([lead.text, open.text], this.around(options));
      return true;
    }
    return false;
  }
  // As it is put to whoever it is for: they are "you" in it.
  private message(template: string, w: Weave) {
    return w.line(template, seeded(w.seed), new Set(), true).text;
  }
  private errandsHere(): Option[] {
    const { book, me } = this,
      out: Option[] = [];
    for (const m of book.known.messages) {
      const id = "word:" + m.seed;
      if (this.asked.has(id)) continue;
      const e = errandOf.get(m.id),
        done = () =>
          book.known.messages.splice(book.known.messages.indexOf(m), 1);
      if (!e) continue;
      if (!m.told && m.to.key === me.key) {
        const from = refBack(m.from),
          w = this.weave(m.seed, e.with, { from }),
          known = new Set([...this.seen, from.first + " " + from.last]);
        const answer =
          this.fresh(e.react, w, known) ?? this.anyFresh(caught, { by: from });
        if (!answer) continue;
        out.push({
          say: tidy(m.text + "."),
          act: () => {
            this.asked.add(id);
            m.told = true;
            this.feel(1);
            this.commit(answer);
            this.answered(answer, []);
          },
        });
      } else if (m.told && m.from.key === me.key) {
        const x = refBack(m.to),
          answer = this.anyFresh(reported, { x });
        if (!answer) continue;
        out.push({
          say: this.weave(m.seed, {}, { x }).line(
            pick(reports, this.rand),
            this.rand,
            new Set(),
          ).text,
          act: () => {
            this.asked.add(id);
            done();
            this.feel(2);
            this.commit(answer);
            this.answered(answer, []);
          },
        });
      }
    }
    return out;
  }

  // ---- What the player has told somebody else ----
  private startHeard(lead: Said) {
    const { book, me } = this;
    for (const [what, t] of shuffle(
      Object.entries(book.known.told),
      this.rand,
    )) {
      const h = heard[what];
      if (!h || t.to === me.key || this.had.has("heard-" + what)) continue;
      const w = this.weave(this.seed(), {}, { told: t.value }),
        open = this.fresh(h.open, w);
      if (!open) continue;
      const topic: Topic = {
        id: "heard-" + what,
        about: "you",
        open: h.open,
        replies: h.replies.map(([say, answer]) => ({ say, answer })),
      };
      const at = book.seen[topic.id];
      if (at !== undefined && book.n - at < 25) continue;
      const replies = this.replies(topic.replies, w, topic, open.seen);
      if (replies.length < 2) continue;
      this.take({ t: topic, w, open, replies }, [lead]);
      return true;
    }
    return false;
  }

  // ---- The player's part ----
  // Says one of the choices.
  choose(i: number) {
    const o = this.options[i];
    if (!o || this.turn.over) return this.turn;
    this.script.push("> " + o.say);
    o.act();
    return this.turn;
  }
  // The player has walked off without a word, or stood there with nothing
  // to say.
  drift() {
    if (this.turn.over) return this.turn;
    const s = this.anyFresh(drifting);
    if (s) {
      this.commit(s);
      this.speak([s.text], []);
    } else this.close();
    return this.turn;
  }
  // Something has happened, and they break off.
  startle() {
    this.options = [];
    this.turn = { line: pick(breakOff, this.rand), choices: [], over: true };
    return this.turn;
  }
}
