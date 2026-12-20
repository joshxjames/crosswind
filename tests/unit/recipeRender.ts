import type { Layer, Recipe } from "../../src/sound";
import { length } from "../../src/sound";

// A plain offline render of a sound recipe, following voice() in audio.ts:
// each layer fades in linearly over its attack and out exponentially over
// its decay, its pitch (or noise filter) slides exponentially from `from`
// to `to`, noise passes a biquad filter and a wave with `cut` a low-pass.
// Close enough to Web Audio to judge level, length and spectrum in tests,
// without an audio device.
export function render(
  recipe: Recipe,
  rate = 44100,
  level = 1,
  detune = 1,
  seed = 22222,
) {
  const seconds = length(recipe) + 0.05,
    out = new Float32Array(Math.ceil(seconds * rate));
  let s = seed >>> 0;
  const random = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
  for (const l of recipe.layers) layer(l, out, rate, level, detune, random);
  return out;
}

function layer(
  l: Layer,
  out: Float32Array,
  rate: number,
  level: number,
  detune: number,
  random: () => number,
) {
  const t0 = l.delay ?? 0,
    attack = l.attack ?? 0.004,
    t1 = t0 + attack + l.decay,
    from = l.from * detune,
    to = (l.to ?? l.from) * detune,
    peak = l.gain * level;
  const filter = new Biquad(
    l.wave === "noise" ? (l.filter ?? "bandpass") : "lowpass",
    l.wave === "noise" ? (l.q ?? 1) : 0.7,
  );
  let phase = 0;
  for (let i = Math.floor(t0 * rate); i < out.length; i++) {
    const t = i / rate;
    if (t > t1) break;
    const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))),
      hz = from * (to / from) ** k;
    const env =
      t < t0 + attack
        ? 0.0001 + ((peak - 0.0001) * (t - t0)) / attack
        : peak * (0.0001 / peak) ** ((t - t0 - attack) / l.decay);
    let x: number;
    if (l.wave === "noise") {
      if (i % 16 === 0) filter.tune(hz, rate);
      x = filter.run(random());
    } else {
      phase = (phase + hz / rate) % 1;
      x =
        l.wave === "sine"
          ? Math.sin(2 * Math.PI * phase)
          : l.wave === "triangle"
            ? 1 - 4 * Math.abs(phase - 0.5)
            : l.wave === "square"
              ? phase < 0.5
                ? 1
                : -1
              : 2 * phase - 1;
      if (l.cut) {
        if (i % 16 === 0 || i === Math.floor(t0 * rate))
          filter.tune(l.cut, rate);
        x = filter.run(x);
      }
    }
    out[i] += x * env;
  }
}

// RBJ cookbook biquad.
class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  constructor(
    readonly type: "lowpass" | "bandpass" | "highpass",
    readonly q: number,
  ) {}
  tune(hz: number, rate: number) {
    const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate,
      alpha = Math.sin(w) / (2 * Math.max(0.05, this.q)),
      c = Math.cos(w),
      a0 = 1 + alpha;
    let b0: number, b1: number, b2: number;
    if (this.type === "lowpass") {
      b0 = b2 = (1 - c) / 2;
      b1 = 1 - c;
    } else if (this.type === "highpass") {
      b0 = b2 = (1 + c) / 2;
      b1 = -(1 + c);
    } else {
      // Constant 0 dB peak gain, as Web Audio's band-pass.
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
    }
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = (-2 * c) / a0;
    this.a2 = (1 - alpha) / a0;
  }
  run(x: number) {
    const y =
      this.b0 * x +
      this.b1 * this.x1 +
      this.b2 * this.x2 -
      this.a1 * this.y1 -
      this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

export const peak = (a: Float32Array) =>
  a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
export const rms = (a: Float32Array, from = 0, to = a.length) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += a[i] * a[i];
  return Math.sqrt(sum / Math.max(1, to - from));
};
// 16-bit mono PCM WAV.
export function wav(samples: Float32Array, rate = 44100) {
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, s: string) =>
    [...s].forEach((ch, i) => data.setUint8(at + i, ch.charCodeAt(0)));
  text(0, "RIFF");
  data.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  text(36, "data");
  data.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) =>
    data.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true),
  );
  return new Uint8Array(data.buffer);
}
