import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { parseModel } from "../../src/characterRig";

// Every imported figure has the whole of both arms: an outfit is made to
// be worn over a body, and one whose sleeves stop short showed nothing
// below them until the bare skin was laid in (tools/asset-pipeline/skin.ts).
const folder = resolve(__dirname, "../../assets/models/characters");
const people = ["ranger", "rangerf", "peasant", "peasantf"];
const has = (name: string, bone: string) => {
  const model = parseModel(
      new Uint8Array(readFileSync(resolve(folder, name + ".glb"))),
    ),
    b = model.names.indexOf(bone);
  expect(b, `${name} ${bone}`).toBeGreaterThanOrEqual(0);
  let n = 0;
  for (const p of model.primitives)
    if (p.group === "body")
      p.joints.forEach((j, i) => (n += j === b && p.weights[i] > 0.5 ? 1 : 0));
  return n;
};
it("looks at every person the game loads", () => {
  const files = readdirSync(folder).filter((f) => f.endsWith(".glb"));
  for (const name of people) expect(files).toContain(name + ".glb");
});
for (const name of people)
  it(`gives the ${name} forearms, hands and fingertips on both sides`, () => {
    for (const side of ["Left", "Right"]) {
      expect(has(name, side + "LowerArm"), side + " forearm").toBeGreaterThan(
        30,
      );
      expect(has(name, side + "Hand"), side + " hand").toBeGreaterThan(10);
      for (const finger of ["Thumb", "Index", "Middle", "Ring", "Pinky"])
        for (const joint of [2, 3])
          expect(
            has(name, side + finger + joint),
            `${side} ${finger} ${joint}`,
          ).toBeGreaterThan(2);
    }
  });
