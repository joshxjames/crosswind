import type { Angles, Key } from "../clips";

// A key mirrored left to right. A copy of clips.ts's mirror with no runtime
// import from clips.ts, which imports these files and is not ready yet when
// they run.
const pairs = [
  ["armL", "armR"],
  ["foreL", "foreR"],
  ["handL", "handR"],
  ["legL", "legR"],
  ["shinL", "shinR"],
  ["footL", "footR"],
] as const;
const flip = (a: Angles): Angles => [a[0], -(a[1] ?? 0), -(a[2] ?? 0)];
export function mirror(k: Key): Key {
  const out: Key = { t: k.t };
  if (k.root) out.root = [-k.root[0], k.root[1], k.root[2]];
  for (const [j, a] of Object.entries(k))
    if (j !== "t" && j !== "root" && a)
      (out as Record<string, unknown>)[j] = flip(a as Angles);
  for (const [l, r] of pairs) {
    const a = k[l],
      b = k[r];
    delete out[l];
    delete out[r];
    if (b) out[l] = flip(b);
    if (a) out[r] = flip(a);
  }
  return out;
}
