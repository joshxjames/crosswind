import { expect, test } from "vitest";
import { Chores } from "../../src/chores";

test("chores are done in order, a little at a time", () => {
  let now = 0;
  const did: string[] = [],
    chores = new Chores(() => now);
  chores.add(
    "streets",
    (function* () {
      for (let i = 0; i < 3; i++) {
        did.push("street " + i);
        now += 4;
        yield;
      }
    })(),
  );
  chores.add("map", () => did.push("map"));
  // Stops at the first step past its time.
  expect(chores.step(5)).toBe(false);
  expect(did).toEqual(["street 0", "street 1"]);
  // At least a step however little time there is.
  expect(chores.step(0)).toBe(false);
  expect(did).toEqual(["street 0", "street 1", "street 2"]);
  expect(chores.left).toEqual(["streets", "map"]);
  chores.finish();
  expect(did.at(-1)).toBe("map");
  expect(chores.step(0)).toBe(true);
});
