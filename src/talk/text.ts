// Turning written templates into what somebody says. A template is a plain
// sentence with two kinds of hole in it:
//   {slot}      a value looked up by name, which may be a template itself;
//               {slot.part} is a part of it (src/talk/scene.ts)
//   [a|b|c]     one of these, chosen afresh each time; they may nest and
//               any of them may be empty
// What comes out is tidied: spaces, capitals and "a" or "an" are put right,
// so a template never has to know what will be put into it.

// A repeatable stream of numbers from 0 to 1.
export type Rand = () => number;
export function seeded(seed: number): Rand {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// A number from a string, spread evenly (FNV-1a, then mixed).
export function hash(text: string, salt = 0) {
  let h = (0x811c9dc5 ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
export const pick = <T>(list: readonly T[], rand: Rand): T =>
  list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
export function shuffle<T>(list: readonly T[], rand: Rand): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export type Look = (path: string) => string;
// Fills a template in. Holes inside what is looked up are filled as well.
export function fill(template: string, look: Look, rand: Rand, depth = 0) {
  if (depth > 8) throw Error("Template goes round in circles: " + template);
  let out = "",
    i = 0;
  // Reads on to the end, or to a bar or a bracket that closes this choice.
  const read = (stop: boolean): string => {
    let text = "";
    while (i < template.length) {
      const c = template[i];
      if (stop && (c === "|" || c === "]")) return text;
      if (c === "[") {
        i++;
        const ways = [read(true)];
        while (template[i] === "|") {
          i++;
          ways.push(read(true));
        }
        if (template[i] !== "]") throw Error("Unclosed [ in: " + template);
        i++;
        text += pick(ways, rand);
      } else {
        text += c;
        i++;
      }
    }
    return text;
  };
  const chosen = read(false);
  i = 0;
  while (i < chosen.length) {
    const open = chosen.indexOf("{", i);
    if (open < 0) {
      out += chosen.slice(i);
      break;
    }
    const close = chosen.indexOf("}", open);
    if (close < 0) throw Error("Unclosed { in: " + template);
    const value = look(chosen.slice(open + 1, close));
    out +=
      chosen.slice(i, open) +
      (/[{[]/.test(value) ? fill(value, look, rand, depth + 1) : value);
    i = close + 1;
  }
  return out;
}
// Words that begin with a vowel's letter and not its sound, and the reverse.
const consonant = /^(one|once|use|usu|uni|ewe|eu)/i,
  vowel = /^(hour|honest|heir|honou?r)/i;
export function tidy(text: string) {
  return (
    text
      .replace(/\s+/g, " ")
      .replace(/ (?!\.\.\.)([,.;:!?])/g, "$1")
      .replace(/([,;:])\1+/g, "$1")
      .replace(/,([.!?])/g, "$1")
      .replace(/([.!?]),/g, "$1")
      .replace(/([!?])\.(?!\.)/g, "$1")
      .trim()
      .replace(/\b([Aa])n? ("?)([A-Za-z]+)/g, (all, a, quote, word) => {
        // The letter itself, "from A to B", is not the article.
        if (a === "A" && /^(to|and|or)$/.test(word)) return all;
        const an = vowel.test(word)
          ? true
          : /^[aeiou]/i.test(word) && !consonant.test(word);
        return a + (an ? "n " : " ") + quote + word;
      })
      .replace(
        /(^|[.!?]["')]? )(["'(]?)([a-z])/g,
        (_, before, quote, c) => before + quote + c.toUpperCase(),
      )
  );
}
export const say = (template: string, look: Look, rand: Rand) =>
  tidy(fill(template, look, rand));

const units =
    "nought one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
      " ",
    ),
  tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
// A whole number in words, however large.
export function words(n: number): string {
  if (n < 20) return units[n];
  if (n < 100)
    return (
      tens[Math.floor(n / 10) - 2] + (n % 10 ? "-" + units[n % 10] : "")
    );
  if (n < 1000)
    return (
      units[Math.floor(n / 100)] +
      " hundred" +
      (n % 100 ? " and " + words(n % 100) : "")
    );
  const k = Math.floor(n / 1000),
    rest = n % 1000;
  return (
    words(k) +
    " thousand" +
    (rest ? (rest < 100 ? " and " : " ") + words(rest) : "")
  );
}
