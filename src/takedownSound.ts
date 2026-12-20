import type { Layer, Recipe } from "./sound";

// The sounds of a takedown, kept low and close: cloth seized, a struggle
// smothered under a hand or an arm, the blow, and the body let down. Each
// carries only a short way (`reach`), so it is heard from beside it.
const noise = (
  from: number,
  to: number,
  decay: number,
  gain: number,
  filter: Layer["filter"] = "bandpass",
  q = 1,
  more: Partial<Layer> = {},
): Layer => ({ wave: "noise", from, to, decay, gain, filter, q, ...more });
const tone = (
  wave: Layer["wave"],
  from: number,
  to: number,
  decay: number,
  gain: number,
  more: Partial<Layer> = {},
): Layer => ({ wave, from, to, decay, gain, ...more });
// A muffled voice: a low hum pulsing under the hand, three short breaths.
const smother = (gain: number, base: number) =>
  [0, 0.16, 0.34].flatMap((delay, i) => [
    tone("triangle", base + i * 12, base - 20 + i * 6, 0.14, gain * 0.5, {
      delay,
      attack: 0.03,
      cut: 420,
      vary: 0.08,
    }),
    noise(380, 260, 0.12, gain * 0.35, "lowpass", 1, {
      delay: delay + 0.02,
      attack: 0.02,
      vary: 0.1,
    }),
  ]);
export const takedownRecipes: { [name: string]: Recipe } = {
  // Hands closing on cloth and leather.
  "td.grab": {
    layers: [
      noise(1800, 900, 0.12, 0.45, "bandpass", 1.4, {
        attack: 0.01,
        vary: 0.1,
      }),
      noise(600, 300, 0.1, 0.4, "lowpass", 1, { delay: 0.04 }),
    ],
    reach: 14,
  },
  // A cry stifled by a hand over the mouth.
  "td.muffle": { layers: smother(0.6, 190), reach: 12 },
  // Choking against an arm: strangled breaths and a heel scuffing.
  "td.choke": {
    layers: [
      ...smother(0.5, 150),
      noise(900, 500, 0.18, 0.3, "bandpass", 2, { delay: 0.45, vary: 0.15 }),
    ],
    reach: 12,
  },
  // The blade going in: a short, dull punch.
  "td.stab": {
    layers: [
      noise(900, 240, 0.09, 0.7, "lowpass", 1, { attack: 0.005, vary: 0.08 }),
      tone("sine", 140, 70, 0.12, 0.45),
    ],
    reach: 16,
  },
  // A sword run through: the hiss along the blade and the blow behind it.
  "td.thrust": {
    layers: [
      noise(2600, 1400, 0.14, 0.35, "bandpass", 3, { vary: 0.06 }),
      noise(800, 220, 0.12, 0.7, "lowpass", 1, { delay: 0.05 }),
      tone("sine", 120, 60, 0.16, 0.45, { delay: 0.05 }),
    ],
    reach: 18,
  },
  // Steel drawn back out of the body.
  "td.draw": {
    layers: [noise(2200, 3400, 0.22, 0.25, "bandpass", 4, { attack: 0.04 })],
    reach: 14,
  },
  // The twist ends the struggle: a dull knock, not a crack.
  "td.snap": {
    layers: [
      noise(1200, 600, 0.05, 0.5, "bandpass", 2),
      tone("sine", 210, 120, 0.07, 0.35),
    ],
    reach: 12,
  },
  // A pommel to the back of the head.
  "td.knock": {
    layers: [
      tone("triangle", 260, 140, 0.08, 0.55),
      noise(700, 300, 0.08, 0.5, "lowpass", 1),
    ],
    reach: 16,
  },
  // A body let down onto the ground: knees, then the rest of it.
  "td.body": {
    layers: [
      noise(420, 160, 0.14, 0.6, "lowpass", 1, { vary: 0.1 }),
      tone("sine", 95, 55, 0.18, 0.5),
      noise(360, 140, 0.2, 0.7, "lowpass", 1, { delay: 0.22, vary: 0.1 }),
      tone("sine", 80, 45, 0.22, 0.5, { delay: 0.22 }),
    ],
    reach: 20,
  },
  // Someone has seen it: a shout.
  "td.alarm": {
    layers: [
      tone("sawtooth", 420, 520, 0.32, 0.18, { attack: 0.04, cut: 1600 }),
      tone("sawtooth", 520, 380, 0.3, 0.16, { delay: 0.3, cut: 1600 }),
    ],
    reach: 45,
  },
};
