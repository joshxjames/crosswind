import { describe, expect, it } from "vitest";
import { paceTokens, stickKeys, stickTuning } from "../../src/touchStick";
import { gait, stepGait } from "../../src/gait";

describe("touch movement stick", () => {
  it("does nothing inside the dead zone", () => {
    expect(stickKeys(0, 0)).toEqual({ keys: [], pace: "still" });
    expect(stickKeys(0.1, -0.1).keys).toEqual([]);
  });
  it("presses one key straight ahead and two on a diagonal", () => {
    expect(stickKeys(0, -0.5).keys).toEqual(["KeyW"]);
    expect(stickKeys(0, 0.5).keys).toEqual(["KeyS"]);
    expect(stickKeys(-0.5, 0).keys).toEqual(["KeyA"]);
    expect(stickKeys(0.5, 0).keys).toEqual(["KeyD"]);
    expect(stickKeys(0.4, -0.4).keys).toEqual(["KeyW", "KeyD"]);
    expect(stickKeys(-0.4, 0.4).keys).toEqual(["KeyS", "KeyA"]);
    // Nearly ahead is ahead.
    expect(stickKeys(0.12, -0.6).keys).toEqual(["KeyW"]);
  });
  it("walks, runs and sprints by how far it is pushed", () => {
    const T = stickTuning;
    expect(stickKeys(0, -(T.dead + 0.05)).pace).toBe("walk");
    expect(stickKeys(0, -(T.run + 0.02)).pace).toBe("run");
    expect(stickKeys(0, -0.99).pace).toBe("sprint");
    // Past the rim counts as the rim.
    expect(stickKeys(0, -3).pace).toBe("sprint");
  });
  it("adds the tokens the gait would for that pace", () => {
    expect(paceTokens("walk")).toEqual([]);
    expect(paceTokens("run")).toEqual(["Run"]);
    expect(paceTokens("sprint")).toEqual(["Run", "ShiftLeft"]);
    // Gameplay sees a run or sprint just as from the sprint key.
    const g = gait();
    const out = stepGait(g, new Set(["KeyW"]));
    for (const t of paceTokens("sprint")) out.add(t);
    expect(out.has("Run") && out.has("ShiftLeft")).toBe(true);
  });
});
