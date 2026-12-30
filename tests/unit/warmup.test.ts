import { describe, it, expect } from "vitest";
import {
  paced,
  paceLimit,
  settledFrames,
  views,
  warmLimit,
  Warmup,
  type Warmth,
} from "../../src/warmup";

const ready = (done: number): Warmth => ({ ready: true, done, total: done });
const linking = (done: number, total: number): Warmth => ({
  ready: false,
  done,
  total,
});

it("goes straight on, with no screen, when all is ready on entering", () => {
  const w = new Warmup();
  w.begin(0);
  let t = 0,
    frames = 0;
  while (!w.step((t += 16), ready(40))) frames++;
  expect(w.shown).toBe(false);
  expect(w.active).toBe(false);
  expect(frames).toBe(settledFrames - 1);
  // Never turned the view while the player could see it.
  expect(w.turn).toBe(0);
});

it("links with the screen up, then draws each way, then waits for pace", () => {
  const w = new Warmup();
  w.begin(0);
  let t = 0;
  // Ten programs to link: the screen goes up at once.
  expect(w.step((t += 16), linking(40, 50))).toBe(false);
  expect(w.shown).toBe(true);
  expect(w.linking).toBe(true);
  expect(w.progress(linking(40, 50))).toEqual({
    ready: 0,
    made: 10,
    fraction: 0,
  });
  expect(w.step((t += 16), linking(45, 52))).toBe(false);
  expect(w.progress(linking(45, 52)).ready).toBe(5);
  // All linked: still linking until settled, nothing turned yet.
  for (let i = 0; i < settledFrames - 1; i++)
    expect(w.step((t += 16), ready(52))).toBe(false);
  expect(w.turn).toBe(0);
  // Then one frame each way, the first draws slow on the GPU.
  const turns: number[] = [];
  for (let i = 0; i < views; i++) {
    expect(w.step((t += i ? 3000 : 16), ready(52))).toBe(false);
    expect(w.linking).toBe(false);
    turns.push(w.turn);
  }
  expect(turns).toEqual([0, 1, 2, 3]);
  // A slow frame still: not yet.
  expect(w.step((t += 2000), ready(52))).toBe(false);
  expect(w.turn).toBe(0);
  let more = 0;
  while (!w.step((t += paced / 2), ready(52))) more++;
  expect(more).toBe(settledFrames - 1);
  expect(w.active).toBe(false);
});

it("goes back to linking when a draw finds a new program", () => {
  const w = new Warmup();
  w.begin(0);
  let t = 0;
  w.step((t += 16), linking(0, 3));
  for (let i = 0; i < settledFrames; i++) w.step((t += 16), ready(3));
  w.step((t += 16), ready(3));
  expect(w.linking).toBe(false);
  expect(w.turn).toBe(1);
  w.step((t += 16), linking(3, 4));
  expect(w.linking).toBe(true);
  expect(w.turn).toBe(0);
  expect(w.progress(linking(3, 4))).toEqual({
    ready: 3,
    made: 4,
    fraction: 0.75,
  });
});

it("gives up waiting after the limit", () => {
  const w = new Warmup();
  w.begin(1000);
  expect(w.step(1016, linking(0, 5))).toBe(false);
  expect(w.step(1000 + warmLimit + 1, linking(1, 5))).toBe(true);
  expect(w.active).toBe(false);
  // Inactive: play goes on.
  expect(w.step(1000 + warmLimit + 20, linking(1, 5))).toBe(true);
});

describe("the wait for frames to come at pace", () => {
  it("gives up a few seconds after every way is drawn", () => {
    const w = new Warmup();
    w.begin(0);
    let t = 0;
    // Not ready at first, so the screen goes up.
    w.step((t += 16), { ready: false, done: 0, total: 1 });
    const ready = { ready: true, done: 1, total: 1 };
    let goes = false;
    // Every frame slow from then on.
    for (let i = 0; i < 100 && !goes; i++) goes = w.step((t += 250), ready);
    expect(goes).toBe(true);
    expect(t).toBeLessThan(paceLimit + 16 + 250 * (views + 4));
  });
});

describe("a quiet warm-up, for a refit in play", () => {
  it("never turns the view and goes on once the programs are built", () => {
    const w = new Warmup();
    w.begin(0, true);
    let t = 0;
    w.step((t += 16), { ready: false, done: 0, total: 2 });
    const ready = { ready: true, done: 2, total: 2 };
    let goes = false,
      turned = false;
    for (let i = 0; i < 20 && !goes; i++) {
      goes = w.step((t += 16), ready);
      turned ||= w.turn !== 0;
    }
    expect(goes).toBe(true);
    expect(turned).toBe(false);
  });
});
