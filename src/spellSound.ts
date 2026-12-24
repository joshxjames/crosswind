import { recipes, type Layer, type Recipe } from "./sound";

// The sounds of black magic (src/spells.ts), procedural like every other
// sound: one per spell as it is cast, and the hexed blow landing, the
// cloak torn and a spell that fizzles. Merged into the recipe table here.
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
export const spellRecipes: { [name: string]: Recipe } = {
  // A voice thrown: three breathy syllables, a murmur under them, heard
  // where it lands.
  "spell.whisper": {
    layers: [0, 0.16, 0.34].flatMap((delay, i) => [
      noise(2600 - i * 200, 1700, 0.13, 0.5, "bandpass", 3, {
        delay,
        attack: 0.03,
        vary: 0.1,
      }),
      tone("triangle", 300 - i * 18, 250, 0.12, 0.08, {
        delay,
        attack: 0.03,
        cut: 900,
        vary: 0.06,
      }),
    ]),
    reach: 30,
  },
  // Black smoke billowing out: a low rush and a soft thump.
  "spell.veil": {
    layers: [
      noise(500, 160, 0.9, 1, "lowpass", 1, { attack: 0.12 }),
      noise(1300, 380, 1.1, 0.45, "bandpass", 1.2, { attack: 0.2 }),
      tone("sine", 72, 38, 0.6, 0.45),
    ],
    reach: 26,
  },
  // Two harsh caws and a flurry of wings.
  "spell.raven": {
    layers: [
      tone("sawtooth", 920, 680, 0.13, 0.16, { cut: 1900, vary: 0.05 }),
      tone("sawtooth", 880, 640, 0.15, 0.14, { cut: 1900, delay: 0.22 }),
      ...[0.4, 0.47, 0.54, 0.61].map((delay) =>
        noise(900, 500, 0.06, 0.35, "bandpass", 2, { delay }),
      ),
    ],
    reach: 30,
  },
  // Shadow settling: a falling shimmer under a hush.
  "spell.cloak": {
    layers: [
      noise(5200, 2400, 0.7, 0.22, "highpass", 0.8, { attack: 0.2 }),
      tone("sine", 1250, 560, 0.6, 0.07),
      tone("sine", 1880, 840, 0.5, 0.04, { delay: 0.05 }),
    ],
    reach: 14,
  },
  // A sour chord curdling in the hand.
  "spell.hex": {
    layers: [
      tone("square", 220, 196, 0.55, 0.08, { cut: 900 }),
      tone("square", 233, 207, 0.55, 0.08, { cut: 900 }),
      noise(700, 300, 0.4, 0.4, "bandpass", 2, { attack: 0.08 }),
    ],
    reach: 18,
  },
  // A deep groaning drone that rolls out over everyone near.
  "spell.dread": {
    layers: [
      tone("sawtooth", 58, 41, 1.3, 0.45, { cut: 320, attack: 0.08 }),
      tone("sine", 116, 82, 1.1, 0.3, { attack: 0.05 }),
      noise(260, 90, 1.2, 0.8, "lowpass", 1, { attack: 0.1 }),
      tone("triangle", 466, 311, 0.9, 0.05, { delay: 0.15 }),
    ],
    reach: 40,
  },
  // Not enough essence, or not now: a dry hiss.
  "spell.fizzle": {
    layers: [noise(3200, 1500, 0.15, 0.25, "highpass", 1)],
    gap: 0.25,
    reach: 10,
  },
  // A hexed blow landing: a crack and a sour thud.
  "spell.hexed": {
    layers: [
      noise(1000, 200, 0.26, 0.8, "bandpass", 1.4),
      tone("square", 110, 58, 0.32, 0.14, { cut: 500 }),
    ],
    reach: 30,
  },
  // The cloak torn by a blow: cloth ripping.
  "spell.torn": {
    layers: [noise(2200, 800, 0.2, 0.4, "bandpass", 1.5, { attack: 0.02 })],
    reach: 14,
  },
};
Object.assign(recipes, spellRecipes);
