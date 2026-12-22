import { describe, expect, it } from "vitest";
import type { Style } from "../../src/takedown";
import { measure, pairs, record, type Pair } from "./takedownPair";

// The two figures of a paired takedown touch but do not pass into each
// other: through every takedown as the simulation plays it, the deepest
// skinned vertex of either figure inside the other, for the player's
// figure against each role's (and the procedural figures against each
// other). Hands and forearms holding on may press in a little. A rear
// choke on rigid meshes cannot wrap the throat without the forearm and
// chest pressing in, so the two chokes have their own, looser limits
// that still catch anything getting worse.
const strict = { body: 0.02, grip: 0.03 };
const choke = { body: 0.09, grip: 0.09 };
const limitsFor = (s: Style) =>
  s === "snap" || s === "sleeper" ? choke : strict;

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
                  ` grip ${(r.grip * 100).toFixed(1)} cm at ${r.gripStep.toFixed(2)}`,
              )
              .join("\n"),
        );
        const limits = limitsFor(style);
        for (const r of rows) {
          expect(r.body, style + " " + r.pair + " " + r.where).toBeLessThan(
            limits.body,
          );
          expect(r.grip, style + " " + r.pair).toBeLessThan(limits.grip);
        }
      },
      60_000,
    );
});
