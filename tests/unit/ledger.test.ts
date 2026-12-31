import { expect, test } from "vitest";
import { Laps } from "../../src/ledger";

test("laps charge each part of a frame with its own time", () => {
  const laps = new Laps();
  laps.begin(0);
  laps.lap("stream", 2);
  laps.lap("render", 10);
  laps.begin(20);
  laps.lap("stream", 26);
  laps.lap("render", 30);
  expect(laps.report()).toEqual({
    stream: { mean: 4, worst: 6 },
    render: { mean: 6, worst: 8 },
  });
  laps.reset();
  expect(laps.report()).toEqual({});
});
