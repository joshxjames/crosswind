import type { Layer, Recipe } from "../src/sound";

// Renders a sound recipe to samples without Web Audio, following what
// voice() in src/audio.ts builds: each layer a looped noise through a
// biquad filter, or a plain wave, with an exponential pitch or filter
// slide, a linear attack from silence and an exponential fade to 0.0001.
// Close enough to judge level, length and spectrum in tests, and to write
// WAV files a person can listen to.

type Rand = () => number;
// A small seeded generator, so renders repeat exactly.
export function seeded(seed = 22222): Rand {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// One RBJ biquad, its coefficients recomputed as the frequency slides. As in
// Web Audio, the Q of a low or high pass is a resonance in decibels.
function biquad(type: NonNullable<Layer["filter"]>, q: number, rate: number) {
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  return (x: number, hz: number) => {
    const f = Math.min(hz, rate * 0.49),
      w = (2 * Math.PI * f) / rate,
      cos = Math.cos(w),
      sin = Math.sin(w),
      alpha =
        type === "bandpass"
          ? sin / (2 * Math.max(q, 1e-4))
          : sin / (2 * 10 ** (q / 20));
    let b0: number, b1: number, b2: number;
    if (type === "lowpass") {
      b1 = 1 - cos;
      b0 = b2 = b1 / 2;
    } else if (type === "highpass") {
      b1 = -(1 + cos);
      b0 = b2 = (1 + cos) / 2;
    } else {
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
    }
    const a0 = 1 + alpha,
      a1 = -2 * cos,
      a2 = 1 - alpha;
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}
const waves: { [w: string]: (phase: number) => number } = {
  sine: (t) => Math.sin(2 * Math.PI * t),
  triangle: (t) => 1 - 4 * Math.abs(t - Math.floor(t + 0.5)),
  square: (t) => (t - Math.floor(t) < 0.5 ? 1 : -1),
  sawtooth: (t) => 2 * (t - Math.floor(t + 0.5)),
};

// The layers of `recipe` mixed, `level` and `detune` as voice() takes them.
// Layers with `vary` move by a random amount from `rand`, as they do live.
export function render(
  recipe: Recipe,
  {
    rate = 44100,
    level = 1,
    detune = 1,
    rand = seeded(),
    tail = 0.05,
  }: {
    rate?: number;
    level?: number;
    detune?: number;
    rand?: Rand;
    tail?: number;
  } = {},
) {
  const end = Math.max(
    ...recipe.layers.map((l) => (l.delay ?? 0) + (l.attack ?? 0.004) + l.decay),
  );
  const out = new Float32Array(Math.ceil((end + tail) * rate));
  for (const l of recipe.layers) {
    const t0 = l.delay ?? 0,
      attack = l.attack ?? 0.004,
      t1 = t0 + attack + l.decay,
      shift = detune * (l.vary ? 1 + (rand() * 2 - 1) * l.vary : 1),
      from = l.from * shift,
      to = (l.to ?? l.from) * shift,
      peak = l.gain * level;
    const filter =
      l.wave === "noise"
        ? biquad(l.filter ?? "bandpass", l.q ?? 1, rate)
        : l.cut
          ? biquad("lowpass", 1, rate)
          : undefined;
    let phase = 0;
    for (let i = Math.floor(t0 * rate); i < out.length; i++) {
      const t = i / rate;
      if (t > t1 + 0.02) break;
      const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))),
        hz = from * (to / from) ** u;
      const gain =
        t < t0 + attack
          ? 0.0001 + (peak - 0.0001) * ((t - t0) / attack)
          : t < t1
            ? peak * (0.0001 / peak) ** ((t - t0 - attack) / l.decay)
            : 0.0001;
      let v: number;
      if (l.wave === "noise") v = filter!(rand() * 2 - 1, hz);
      else {
        phase += hz / rate;
        v = waves[l.wave](phase);
        if (filter) v = filter(v, l.cut!);
      }
      out[i] += v * gain;
    }
  }
  return out;
}

// Peak, root mean square, and the share of the energy in the last fifth.
export function measure(data: Float32Array) {
  let peak = 0,
    sum = 0,
    late = 0;
  const from = Math.floor(data.length * 0.8);
  data.forEach((v, i) => {
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
    if (i >= from) late += v * v;
  });
  return {
    peak,
    rms: Math.sqrt(sum / (data.length || 1)),
    late: late / (sum || 1),
  };
}
// Where the sound's energy sits, in hertz: the root mean square frequency,
// from the energy of the slope against that of the signal. A rough
// brightness.
export function brightness(data: Float32Array, rate = 44100) {
  let slope = 0,
    sum = 0;
  for (let i = 1; i < data.length; i++) {
    slope += (data[i] - data[i - 1]) ** 2;
    sum += data[i] ** 2;
  }
  return (rate / (2 * Math.PI)) * Math.sqrt(slope / (sum || 1));
}
// How long until the sound stays below `floor` of its peak, in seconds.
export function ring(data: Float32Array, rate = 44100, floor = 0.05) {
  const { peak } = measure(data);
  for (let i = data.length - 1; i >= 0; i--)
    if (Math.abs(data[i]) > peak * floor) return i / rate;
  return 0;
}

// 16-bit mono PCM WAV bytes.
export function wav(data: Float32Array, rate = 44100) {
  const bytes = new Uint8Array(44 + data.length * 2),
    v = new DataView(bytes.buffer);
  const text = (at: number, s: string) =>
    [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + data.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, data.length * 2, true);
  data.forEach((s, i) =>
    v.setInt16(
      44 + i * 2,
      Math.round(Math.max(-1, Math.min(1, s)) * 32767),
      true,
    ),
  );
  return bytes;
}
