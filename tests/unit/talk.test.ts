import { expect, it, vi } from "vitest";
import * as banter from "../../src/talk/banter";
import { Book, parseKnown, parseVoice } from "../../src/talk/book";
import { Conversation, longest, templateKey } from "../../src/talk/engine";
import { Ledger, parseMarks } from "../../src/talk/ledger";
import * as manner from "../../src/talk/manner";
import { person, refOf, namePools } from "../../src/talk/people";
import {
  places,
  spoken,
  type Kind,
  type Person,
  type Reply,
  type Scene,
} from "../../src/talk/scene";
import { hash, pick, seeded, tidy, words } from "../../src/talk/text";
import { arcs } from "../../src/talk/topics/arcs";
import { topics } from "../../src/talk/topics";
import { errands } from "../../src/talk/topics/word";
import { everyTrade } from "../../src/talk/trades";
import { turned, Weave, type Extra } from "../../src/talk/weave";
import { landmarks } from "../../src/district";
import { leewardLandmarks } from "../../src/leewardMarks";
import { blank, memoryStore, parse, Vault } from "../../src/save";
import { everybody, moment } from "./talkers";

vi.setConfig({ testTimeout: 180_000 });
const { folk, all } = everybody();
// One player's talk, all of it: `n` conversations with whoever comes along,
// answered at random, their save written and read back every so often and
// their career begun again now and then.
function talkative(seed: number, n: number) {
  const rand = seeded(seed),
    lines = new Map<string, number>(),
    scripts = new Set<string>();
  let book = new Book(undefined, undefined, seed),
    longer = 0,
    last = 0;
  const regulars = Array.from({ length: 12 }, () => pick(all, rand));
  for (let i = 0; i < n; i++) {
    const me = rand() < 0.35 ? pick(regulars, rand) : pick(all, rand);
    book.known.hours += rand() * 6;
    const talk = new Conversation(me, moment(me, folk[me.town], rand), book);
    let turns = 0;
    while (!talk.turn.over && turns++ < 60) {
      const { choices } = talk.turn;
      expect(choices.length).toBeGreaterThan(0);
      expect(choices.length).toBeLessThan(7);
      expect(new Set(choices).size, choices.join(" | ")).toBe(choices.length);
      if (rand() < 0.03) talk.drift();
      else
        talk.choose(
          Math.floor(rand() * (choices.length - (rand() < 0.85 ? 1 : 0))),
        );
    }
    expect(turns).toBeLessThan(60);
    const said = talk.script.filter((l) => !l.startsWith(">"));
    for (const l of said) {
      const key = l.toLowerCase();
      lines.set(key, (lines.get(key) ?? 0) + 1);
      if (l.length > longest) longer++;
    }
    const whole = talk.script.join("\n");
    expect(scripts.has(whole)).toBe(false);
    scripts.add(whole);
    last += said.length;
    if (i % 97 === 0) {
      // Saved, closed, and opened again another day.
      const { voice, talk: known } = JSON.parse(
        JSON.stringify({ voice: book.voice(), talk: book.known }),
      );
      book = new Book(parseVoice(voice), parseKnown(known));
    }
    if (i % 701 === 700) book.forget();
  }
  return { lines, said: last, longer, book };
}

it("never says the same thing twice to one player, whatever they do", () => {
  for (const [seed, n] of [
    [1, 5000],
    [2, 2500],
    [3, 2500],
  ]) {
    const { lines, said, longer } = talkative(seed, n);
    const twice = [...lines].filter(([, times]) => times > 1);
    expect(twice.map(([l]) => l)).toEqual([]);
    expect(lines.size).toBe(said);
    expect(longer).toBe(0);
  }
});
it("says different things to different players", () => {
  const a = talkative(11, 300).lines,
    b = talkative(12, 300).lines;
  const both = [...a.keys()].filter((l) => b.has(l));
  // A short answer to the same question may well be the same.
  expect(both.length / a.size).toBeLessThan(0.2);
});
it("takes a hundred conversations before it has to put things the same way again", () => {
  const rand = seeded(5),
    book = new Book(undefined, undefined, 5),
    seen = new Set<string>();
  let used = 0,
    fresh = 0;
  const { ledger } = book,
    add = ledger.add.bind(ledger);
  ledger.add = (l) => {
    if (l.startsWith("t ")) seen.add(l);
    else fresh++;
    add(l);
  };
  for (let i = 0; i < 100; i++) {
    const me = pick(all, rand);
    const talk = new Conversation(me, moment(me, folk[me.town], rand), book);
    while (!talk.turn.over)
      talk.choose(Math.floor(rand() * talk.turn.choices.length));
  }
  used = fresh - seen.size;
  expect(used / fresh).toBeLessThan(0.2);
});

// ---- Every line there is, put with all sorts of people ----
const clean = (text: string, from: string) => {
  const where = from + "\n" + text;
  expect(text, where).not.toMatch(/[{}[\]|]|undefined|NaN|\s\s/);
  expect(text, where).not.toMatch(/ [,.;:!?](?!\.\.)|,,|[!?]\.(?!\.)/);
  expect(text, where).not.toMatch(/(^|[^.])\.\.([^.]|$)/);
  expect(text, where).not.toMatch(/\b(the the|a a|an an|a the|a my|the my)\b/i);
  expect(text, where).not.toMatch(/\b[Aa] [aeio][a-z]+(?<!\b[Aa] on[ce]\w*)\b/);
  expect(text[0], where).toMatch(/[A-Z'".0-9]/);
  expect(text, where).toMatch(/[.!?]['"]?$/);
  // Quotation marks that are opened are closed.
  const open = (text.match(/(^|[\s(])'(?=\S)/g) ?? []).length,
    shut = (text.match(/\S'(?=$|[\s.,!?;:)])/g) ?? []).length;
  if (open) expect(shut, where).toBeGreaterThanOrEqual(open);
};
const flat = (list: readonly Reply[]): { say: string[]; answer: string[] }[] =>
  list.flatMap((q) => [
    { say: [q.say].flat(), answer: [q.answer].flat() },
    ...flat(q.then ?? []),
  ]);
function tryOut(
  template: string,
  who: Person[],
  extra: (w: Scene, me: Person) => Extra = () => ({}),
  own = {},
  times = 14,
) {
  const rand = seeded(hash(template));
  for (let i = 0; i < times; i++) {
    const me = pick(who, rand),
      scene = moment(me, folk[me.town], rand),
      w = new Weave(hash(template, i), me, scene, own, extra(scene, me));
    clean(w.line(template, rand, new Set()).text, template);
  }
}
it("puts every subject into proper sentences", () => {
  const ids = new Set<string>();
  for (const t of topics) {
    expect(ids.has(t.id), t.id).toBe(false);
    ids.add(t.id);
    const rand = seeded(hash(t.id)),
      // Whoever could speak of it, somebody of each trade among them.
      who = [
        ...all,
        ...everyTrade.map((trade) => ({ ...folk.crosswind[0], trade })),
      ].filter(
        (me) =>
          !t.when ||
          Array.from({ length: 30 }, () =>
            t.when!(moment(me, folk[me.town], rand), me),
          ).some(Boolean),
      );
    expect(who.length, t.id + " can come up").toBeGreaterThan(0);
    for (const o of [t.open].flat()) tryOut(o, who, undefined, t.with);
    expect(t.replies.length, t.id).toBeGreaterThan(1);
    for (const { say, answer } of flat(t.replies)) {
      for (const s of say) tryOut(s, who, undefined, t.with, 4);
      for (const a of answer) tryOut(a, who, undefined, t.with);
    }
  }
  expect(topics.length).toBeGreaterThan(200);
});
it("puts everything else that is said into proper sentences", () => {
  const some = all[3],
    named = refOf(folk.crosswind[7]),
    extra = (): Extra => ({
      x: named,
      by: named,
      from: named,
      at: "the Spice Market",
      told: "the hills",
      matter: "my grandfather",
      gist: "you lost your goose",
      n: words(1234),
    });
  const lists: Record<string, unknown> = {
    ...banter,
    ...manner,
    asks: Object.values(banter.asks),
  };
  const strings = (v: unknown): string[] =>
    typeof v === "string"
      ? [v]
      : v && typeof v === "object"
        ? Object.values(v).flatMap(strings)
        : [];
  for (const [name, list] of Object.entries(lists))
    if (name !== "looks" && typeof list !== "function")
      for (const s of strings(list)) tryOut(s, all, extra, {}, 8);
  for (const times of [0, 3])
    for (const mood of [-3, 0, 4])
      for (const since of [1, 10, 80])
        for (const g of manner.greetings(some, moment(some, [], seeded(1)), {
          times,
          since,
          mood,
          last: "my grandfather",
        }))
          tryOut(g, all, extra, {}, 3);
  for (const e of errands) {
    for (const s of [...e.open, ...e.react, e.message + "."])
      tryOut(s, folk.crosswind, extra, e.with);
  }
  for (const a of arcs)
    for (const c of [a.first, ...a.after, ...a.last]) {
      expect(c.choices.length).toBeGreaterThan(1);
      for (const s of [
        ...c.open,
        ...c.choices.flatMap((q) => [q.say, ...q.answer]),
      ])
        tryOut(s, all, extra, a.with);
      expect(a.after.length).toBe(a.first.choices.length);
      expect(a.last.length).toBe(a.first.choices.length);
    }
});
it("has a great deal to say, none of it written down twice", () => {
  const seen = new Map<string, string>();
  let n = 0;
  for (const t of topics)
    for (const s of [
      ...[t.open].flat(),
      ...flat(t.replies).flatMap((q) => q.answer),
    ]) {
      const had = seen.get(s);
      // The deeds share their answers.
      if (had && !(had.startsWith("d-") && t.id.startsWith("d-")))
        throw Error(had + " and " + t.id + " both have: " + s);
      seen.set(s, t.id);
      n++;
    }
  expect(seen.size).toBeGreaterThan(1900);
  expect(new Set([...seen.keys()].map(templateKey)).size).toBe(seen.size);
  expect(n).toBeGreaterThan(seen.size - 1);
});

// ---- The people ----
it("knows everybody by name, the same each time, and no two the same", () => {
  for (const town of ["crosswind", "leeward"] as const) {
    const people = Array.from({ length: 400 }, (_, index) =>
      person({
        town,
        group: "town",
        index,
        kind: "folk",
        female: index % 5 === 1,
      }),
    );
    const names = people.map((p) => p.first + " " + p.last);
    expect(new Set(names).size).toBe(names.length);
    expect(people[12]).toEqual(
      person({ town, group: "town", index: 12, kind: "folk", female: false }),
    );
  }
  for (const list of Object.values(namePools))
    expect(new Set(list).size).toBe(list.length);
  const kinds: Kind[] = [
    "watch",
    "guard",
    "sentry",
    "warden",
    "lookout",
    "rider",
    "carter",
  ];
  for (const kind of kinds)
    expect(
      person({ town: "leeward", group: "town", index: 3, kind, female: false })
        .trade.n,
    ).toBeTruthy();
  expect(new Set(everyTrade.map((t) => t.tale.thing)).size).toBe(
    everyTrade.length,
  );
});
it("speaks of places the way the map has them", () => {
  const names = {
    crosswind: landmarks.map((l) => spoken(l.name)),
    leeward: leewardLandmarks.map((l) => spoken(l.name)),
  };
  for (const town of ["crosswind", "leeward"] as const)
    for (const p of places[town]) expect(names[town]).toContain(p);
});
it("remembers whom the player has met and what was said", () => {
  const book = new Book(undefined, undefined, 7),
    rand = seeded(7),
    me = folk.crosswind[4];
  const talk = () => {
    const t = new Conversation(me, moment(me, folk.crosswind, rand), book);
    while (!t.turn.over) t.choose(0);
    return t;
  };
  talk();
  const m = book.memory(me.key)!;
  expect(m.times).toBe(1);
  expect(m.thing).toBeTruthy();
  book.known.hours += 5;
  talk();
  expect(book.memory(me.key)!.times).toBe(2);
  book.forget();
  expect(book.memory(me.key)).toBeUndefined();
  // But what has been said stays said.
  expect(book.ledger.size).toBeGreaterThan(5);
  expect(book.n).toBe(2);
});
it("carries word from one person to another and back", () => {
  let carried = 0;
  for (let seed = 1; seed < 400 && carried < 3; seed++) {
    const book = new Book(undefined, undefined, seed),
      rand = seeded(seed),
      from = folk.crosswind[seed % 60];
    const scene = moment(from, folk.crosswind, rand);
    scene.whereabouts = () => "Bell Court";
    const t = new Conversation(from, scene, book),
      yes = t.turn.choices.findIndex((c) =>
        banter.takes.some((k) =>
          k.startsWith("Leave it") ? c === k : c.startsWith(k.slice(0, 9)),
        ),
      );
    if (yes < 0) continue;
    t.choose(yes);
    const [m] = book.known.messages;
    if (!m) continue;
    const to = folk.crosswind.find((p) => p.key === m.to.key)!;
    const there = moment(to, folk.crosswind, rand),
      u = new Conversation(to, there, book),
      tell = u.turn.choices.indexOf(tidy(m.text + "."));
    expect(tell, u.turn.choices.join(" | ")).toBeGreaterThanOrEqual(0);
    u.choose(tell);
    expect(book.known.messages[0]?.told).toBe(true);
    const back = new Conversation(from, scene, book),
      done = back.turn.choices.findIndex((c) => c.includes(m.to.first));
    expect(done).toBeGreaterThanOrEqual(0);
    back.choose(done);
    expect(book.known.messages.length).toBe(0);
    carried++;
  }
  expect(carried).toBe(3);
});

// ---- Words and marks ----
it("puts words right", () => {
  expect(tidy("a  eel , a hour and an one .")).toBe(
    "An eel, an hour and a one.",
  );
  expect(tidy("oh. ...yes")).toBe("Oh. ...Yes");
  expect(words(0)).toBe("nought");
  expect(words(1021)).toBe("one thousand and twenty-one");
  expect(words(100000)).toBe("one hundred thousand");
  expect(turned("that hood of yours")).toBe("that hood of mine");
  expect(turned("what you'd say when you got there")).toBe(
    "what I'd say when I got there",
  );
});
it("forgets nothing it has been told, and takes a damaged ledger for none", () => {
  const l = new Ledger();
  for (let i = 0; i < 20000; i++) l.add("line " + i);
  const back = new Ledger(parseMarks(JSON.parse(JSON.stringify(l.save()))));
  let wrong = 0;
  for (let i = 0; i < 20000; i++) {
    expect(back.has("Line " + i + ".")).toBe(true);
    if (back.has("other " + i)) wrong++;
  }
  expect(wrong / 20000).toBeLessThan(0.05);
  expect(parseMarks({ marks: ["%%"], counts: [1] })).toBeUndefined();
  expect(parseMarks({ marks: "x" })).toBeUndefined();
});
it("keeps in the save, which older saves are read without", async () => {
  const old = JSON.parse(JSON.stringify(blank()));
  expect(parse(old).save).toBeDefined();
  expect(parse(old).save!.voice).toBeUndefined();
  // Talked, saved, and read back.
  const store = memoryStore(),
    vault = await Vault.open(store),
    book = new Book(undefined, undefined, 3),
    me = folk.leeward[2];
  new Conversation(me, moment(me, folk.leeward, seeded(3)), book).choose(0);
  vault.save.voice = book.voice();
  vault.save.talk = book.known;
  await vault.commit();
  const again = await Vault.open(store);
  expect(again.status).toBe("ready");
  const next = new Book(again.save.voice, again.save.talk);
  expect(next.n).toBe(1);
  expect(next.memory(me.key)?.times).toBe(1);
  expect(next.ledger.size).toBe(book.ledger.size);
  // A new career is met by strangers with something new to say.
  await again.erase();
  expect(again.save.talk).toBeUndefined();
  expect(again.save.voice?.n).toBe(1);
  // Nonsense costs only itself.
  const bad = {
    ...JSON.parse(JSON.stringify(blank())),
    voice: 4,
    talk: { people: [1], messages: 7, told: { a: 2 } },
  };
  const read = parse(bad).save!;
  expect(read.voice).toBeUndefined();
  expect(read.talk).toEqual({
    hours: 0,
    people: {},
    messages: [],
    rumours: [],
    told: {},
  });
});
