import { hash } from "./text";

// Every line anybody has said to the player, so that none is said again. It
// goes in the save and outlasts a new career (src/save.ts), so it has to
// stay small however long somebody plays: it is a Bloom filter that grows, a
// bit over ten bits to a line. Asked about a line it has been given, it
// always knows it. Asked about one it has not, it is wrong about one time in
// a hundred, and then a perfectly good line is passed over for another: the
// only mistake it can make is on the safe side.

const first = 1 << 15,
  probes = 7,
  // Lines a layer takes before the next, twice the size, is begun: as many
  // as set about half its bits.
  room = (bits: number) => Math.floor((bits * Math.LN2) / probes);
type Layer = { bits: Uint8Array; count: number; text?: string };
export type Marks = { marks: string[]; counts: number[] };
const sizeOf = (layer: number) => first << layer;
// How many layers a save may hold: over twenty million lines.
const most = 13;

function encode(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 4096)
    s += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(s);
}
function decode(text: string, length: number) {
  const s = atob(text);
  if (s.length !== length) throw Error("Bad ledger");
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) out[i] = s.charCodeAt(i);
  return out;
}
// Lines that differ only in capitals or stops are the same line.
export const plain = (line: string) =>
  line
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export class Ledger {
  private layers: Layer[] = [];
  constructor(saved?: Marks) {
    saved?.marks.forEach((text, i) => {
      this.layers.push({
        bits: decode(text, sizeOf(i) / 8),
        count: saved.counts[i],
        text,
      });
    });
  }
  // How many lines it holds.
  get size() {
    return this.layers.reduce((n, l) => n + l.count, 0);
  }
  private at(key: string): [number, number] {
    return [hash(key, 1), hash(key, 2) | 1];
  }
  has(line: string) {
    const [a, b] = this.at(plain(line));
    return this.layers.some((l) => {
      const m = l.bits.length * 8 - 1;
      for (let i = 0; i < probes; i++) {
        const k = (a + Math.imul(i, b)) & m;
        if (!(l.bits[k >> 3] & (1 << (k & 7)))) return false;
      }
      return true;
    });
  }
  add(line: string) {
    let l = this.layers[this.layers.length - 1];
    if (!l || l.count >= room(l.bits.length * 8)) {
      if (this.layers.length < most) {
        l = { bits: new Uint8Array(sizeOf(this.layers.length) / 8), count: 0 };
        this.layers.push(l);
      }
    }
    const [a, b] = this.at(plain(line)),
      m = l.bits.length * 8 - 1;
    for (let i = 0; i < probes; i++) {
      const k = (a + Math.imul(i, b)) & m;
      l.bits[k >> 3] |= 1 << (k & 7);
    }
    l.count++;
    l.text = undefined;
  }
  save(): Marks {
    return {
      marks: this.layers.map((l) => (l.text ??= encode(l.bits))),
      counts: this.layers.map((l) => l.count),
    };
  }
}
// What a save holds of one, if it is whole.
export function parseMarks(raw: unknown): Marks | undefined {
  const r = raw as Partial<Marks> | undefined;
  if (!r || !Array.isArray(r.marks) || !Array.isArray(r.counts)) return;
  if (r.marks.length !== r.counts.length || r.marks.length > most) return;
  if (!r.marks.every((t) => typeof t === "string")) return;
  if (!r.counts.every((n) => Number.isInteger(n) && n >= 0)) return;
  try {
    // Only one that can be read back is taken.
    new Ledger(r as Marks);
  } catch {
    return;
  }
  return { marks: [...r.marks], counts: [...r.counts] };
}
