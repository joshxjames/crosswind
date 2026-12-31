import { describe, expect, it } from "vitest";
import type { Style } from "../../src/takedown";
import { names } from "../../src/skeleton";
import { measure, pairs, record, type Pair } from "./takedownPair";

// The two figures of a paired takedown touch but do not pass into each
// other: through every takedown as the simulation plays it, the deepest
// skinned vertex of either figure inside the other, for the player's
// figure against each role's (and the procedural figures against each
// other). Hands and forearms holding on may press in a little.
//
// Nor are they pressed together: while the player's hands are on the
// target, the bodies (all but the arms, and the aerial's knee on the
// back) keep a hand's breadth of air between them, so the player reads
// as reaching for the target, not leaning on it.
// The two holds round the head (the snap's hand under the chin, the
// sleeper's forearm across the throat) lean the forearm on the shoulder
// or the jaw a little harder: as deep as 5.4 cm since the hands were
// measured to the knuckles, without their fingertips (bodyVolume.ts).
const strict = { body: 0.02, grip: 0.03 };
const choke = { body: 0.02, grip: 0.055 };
const limitsFor = (s: Style) =>
  s === "snap" || s === "sleeper" ? choke : strict;
const air = 0.06;

describe("paired takedowns keep the two bodies apart", () => {
  const { hostile, civil, all } = pairs();
  const cases: [Style, Pair[]][] = [
    ["dagger", hostile],
    ["sword", hostile],
    ["snap", hostile],
    ["sleeper", civil],
    ["pommel", civil],
    ["aerial", all],
  ];
  for (const [style, list] of cases)
    it(
      style,
      () => {
        const frames = record(style);
        const rows = list.map((q) => ({
          pair: q.name,
          ...measure(style, frames, q.player, q.victim),
        }));
        console.log(
          style +
            "\n" +
            rows
              .map(
                (r) =>
                  `  ${r.pair.padEnd(24)} body ${(r.body * 100).toFixed(1)} cm` +
                  ` at ${r.step.toFixed(2)} ${r.where.padEnd(18)}` +
                  ` grip ${(r.grip * 100).toFixed(1)} cm at ${r.gripStep.toFixed(2)}` +
                  ` air ${(r.air.gap * 100).toFixed(1)} cm at ${r.air.step.toFixed(2)}` +
                  ` ${r.air.where.map((b) => names[b]).join("~")}`,
              )
              .join("\n"),
        );
        const limits = limitsFor(style);
        for (const r of rows) {
          expect(r.body, style + " " + r.pair + " " + r.where).toBeLessThan(
            limits.body,
          );
          expect(r.grip, style + " " + r.pair).toBeLessThan(limits.grip);
          expect(r.air.gap, style + " " + r.pair + " air").toBeGreaterThan(air);
        }
      },
      120_000,
    );
});
