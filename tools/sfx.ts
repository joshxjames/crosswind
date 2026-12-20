import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { recipes } from "../src/sound";
import { render, seeded, wav } from "./render";

// Writes recipes to WAV files to listen to, each played three times with
// its per-play variation and a short gap, as repeats would sound in play:
//   node --experimental-transform-types --import
//     ./tools/asset-pipeline/resolve.mjs tools/sfx.ts [prefix...]
// With no prefix: the melee impacts, blocks, parries and swings, and the
// sword and dagger drawn and sheathed. Output goes to tests/scratch/sfx/
// (git-ignored).
const rate = 44100,
  dir = join("tests", "scratch", "sfx"),
  prefixes = process.argv.slice(2);
const melee = (name: string) =>
  name.startsWith("melee.") ||
  name.startsWith("sword.") ||
  name.startsWith("dagger.") ||
  ["clang", "deflect", "block", "whoosh", "swingHeavy"].includes(name);
mkdirSync(dir, { recursive: true });
const rand = seeded(7);
let written = 0;
for (const [name, recipe] of Object.entries(recipes)) {
  if (
    prefixes.length ? !prefixes.some((p) => name.startsWith(p)) : !melee(name)
  )
    continue;
  const plays = [0, 1, 2].map(() =>
      render(recipe, { rate, rand, detune: 0.94 + rand() * 0.12, tail: 0.25 }),
    ),
    out = new Float32Array(plays.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of plays) {
    out.set(p, at);
    at += p.length;
  }
  writeFileSync(join(dir, name + ".wav"), wav(out, rate));
  written++;
}
console.log(written + " sounds written to " + dir);
