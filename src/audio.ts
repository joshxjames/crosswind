import type { Point } from "./controller";
import {
  audible,
  barSeconds,
  length,
  phrase,
  pitch,
  recipes,
  Voices,
  type Cue,
  type Recipe,
} from "./sound";
import { tank } from "./pool";
import { travelDelay } from "./blast";

import type { Volumes } from "./save";
export type Scene = {
  eye: Point;
  yaw: number;
  pitch: number;
  // The world goes quiet behind menus. Music carries on.
  active: boolean;
  outdoors: boolean;
  rain: number;
  night: number;
  underwater: boolean;
  // 0 when calm, 1 when enemies are engaged.
  tension: number;
};

// Two seconds of white noise, shared by every noise layer.
function whiteNoise(ctx: BaseAudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
    data = buffer.getChannelData(0);
  let seed = 22222;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed / 2147483648 - 1;
  }
  return buffer;
}
// Build one sound from its recipe. Works on a live or an offline context.
export function voice(
  ctx: BaseAudioContext,
  hiss: AudioBuffer,
  recipe: Recipe,
  out: AudioNode,
  at = ctx.currentTime,
  level = 1,
  detune = 1,
) {
  let last: AudioScheduledSourceNode | undefined,
    end = 0;
  for (const l of recipe.layers) {
    const t0 = at + (l.delay ?? 0),
      attack = l.attack ?? 0.004,
      t1 = t0 + attack + l.decay,
      shift = detune * (l.vary ? 1 + (Math.random() * 2 - 1) * l.vary : 1),
      from = l.from * shift,
      to = (l.to ?? l.from) * shift;
    const fade = ctx.createGain();
    fade.gain.setValueAtTime(0.0001, t0);
    fade.gain.linearRampToValueAtTime(l.gain * level, t0 + attack);
    fade.gain.exponentialRampToValueAtTime(0.0001, t1);
    fade.connect(out);
    let source: AudioScheduledSourceNode;
    if (l.wave === "noise") {
      const n = ctx.createBufferSource();
      n.buffer = hiss;
      n.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = l.filter ?? "bandpass";
      filter.Q.value = l.q ?? 1;
      filter.frequency.setValueAtTime(from, t0);
      filter.frequency.exponentialRampToValueAtTime(to, t1);
      n.connect(filter).connect(fade);
      n.start(t0, Math.random() * 1.5);
      source = n;
    } else {
      const o = ctx.createOscillator();
      o.type = l.wave;
      o.frequency.setValueAtTime(from, t0);
      o.frequency.exponentialRampToValueAtTime(to, t1);
      if (l.cut) {
        const filter = ctx.createBiquadFilter();
        filter.frequency.value = l.cut;
        o.connect(filter).connect(fade);
      } else o.connect(fade);
      o.start(t0);
      source = o;
    }
    source.stop(t1 + 0.02);
    if (t1 > end) {
      end = t1;
      last = source;
    }
  }
  return last;
}

export function createAudio(initial: Volumes) {
  let ctx: AudioContext | undefined,
    volumes = { ...initial },
    hiss: AudioBuffer;
  const voices = new Voices();
  let ear: Point = { x: 0, y: 0, z: 0 };
  let master: GainNode,
    music: GainNode,
    environment: GainNode,
    effects: GainNode,
    world: GainNode,
    air: GainNode,
    muffle: BiquadFilterNode,
    muffleAir: BiquadFilterNode,
    deaf: BiquadFilterNode,
    wind: GainNode,
    rain: GainNode,
    insects: GainNode,
    water: GainNode,
    drone: GainNode,
    echo: DelayNode,
    bar = 0,
    nextBar = 0;
  const loop = (filter: BiquadFilterType, hz: number, q: number) => {
    const n = ctx!.createBufferSource(),
      f = ctx!.createBiquadFilter(),
      g = ctx!.createGain();
    n.buffer = hiss;
    n.loop = true;
    f.type = filter;
    f.frequency.value = hz;
    f.Q.value = q;
    g.gain.value = 0;
    n.connect(f).connect(g);
    n.start(0, Math.random());
    return g;
  };
  // A slow wobble on a gain, so that a loop never sounds static.
  const sway = (target: AudioParam, hz: number, depth: number) => {
    const o = ctx!.createOscillator(),
      g = ctx!.createGain();
    o.frequency.value = hz;
    g.gain.value = depth;
    o.connect(g).connect(target);
    o.start();
  };
  function build() {
    const c = ctx!;
    hiss = whiteNoise(c);
    master = c.createGain();
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 8;
    master.connect(limiter).connect(c.destination);
    music = c.createGain();
    environment = c.createGain();
    effects = c.createGain();
    for (const bus of [music, environment, effects]) bus.connect(master);
    // Sounds in the world pass a filter that closes under water, and a
    // gain that closes behind menus. Interface sounds skip both.
    muffle = c.createBiquadFilter();
    muffleAir = c.createBiquadFilter();
    muffle.frequency.value = muffleAir.frequency.value = 20000;
    world = c.createGain();
    air = c.createGain();
    world.gain.value = air.gain.value = 0;
    // Ears stunned by a blast close by: the world dulls, then clears.
    deaf = c.createBiquadFilter();
    deaf.frequency.value = 20000;
    world.connect(muffle).connect(deaf).connect(effects);
    air.connect(muffleAir).connect(environment);
    wind = loop("lowpass", 420, 0.4);
    sway(wind.gain, 0.07, 0.035);
    wind.connect(air);
    rain = loop("highpass", 1700, 0.5);
    rain.connect(air);
    // Lapping water, heard from the tank.
    water = loop("bandpass", 620, 0.6);
    sway(water.gain, 0.31, 0.05);
    const place = c.createPanner();
    place.panningModel = "equalpower";
    place.refDistance = 5;
    place.maxDistance = 60;
    place.rolloffFactor = 1.6;
    place.positionX.value = tank.x;
    place.positionY.value = tank.surface;
    place.positionZ.value = -tank.z;
    water.gain.value = 0.2;
    water.connect(place).connect(air);
    // Night insects: a high tone switched on and off many times a second.
    const chirp = c.createOscillator(),
      gate = c.createGain(),
      pulse = c.createOscillator();
    chirp.frequency.value = 4150;
    pulse.type = "square";
    pulse.frequency.value = 27;
    gate.gain.value = 0.5;
    insects = c.createGain();
    insects.gain.value = 0;
    const depth = c.createGain();
    depth.gain.value = 0.5;
    pulse.connect(depth).connect(gate.gain);
    chirp.connect(gate).connect(insects).connect(air);
    chirp.start();
    pulse.start();
    // Music: pads and plucks through a soft echo, and a low drone that
    // rises when enemies are engaged.
    echo = c.createDelay(1);
    echo.delayTime.value = 0.38;
    const feedback = c.createGain();
    feedback.gain.value = 0.35;
    echo.connect(feedback).connect(echo);
    echo.connect(music);
    const low = c.createOscillator(),
      dark = c.createBiquadFilter();
    low.type = "sawtooth";
    low.frequency.value = 55;
    dark.frequency.value = 180;
    drone = c.createGain();
    drone.gain.value = 0;
    const throb = c.createGain();
    throb.gain.value = 0.7;
    sway(throb.gain, 2, 0.3);
    low.connect(dark).connect(throb).connect(drone).connect(music);
    low.start();
    apply();
  }
  function apply() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(volumes.master, t, 0.03);
    music.gain.setTargetAtTime(volumes.music * 0.5, t, 0.03);
    environment.gain.setTargetAtTime(volumes.environment, t, 0.03);
    effects.gain.setTargetAtTime(volumes.effects, t, 0.03);
  }
  function compose() {
    const c = ctx!;
    if (nextBar < c.currentTime) nextBar = c.currentTime + 0.1;
    while (nextBar < c.currentTime + 1) {
      const { chord, notes } = phrase(bar++),
        t = nextBar;
      for (const midi of chord)
        for (const cents of [-6, 6]) {
          const o = c.createOscillator(),
            f = c.createBiquadFilter(),
            g = c.createGain();
          o.type = "triangle";
          o.frequency.value = pitch(midi);
          o.detune.value = cents;
          f.frequency.value = 900;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.035, t + 2.5);
          g.gain.setValueAtTime(0.035, t + barSeconds - 1);
          g.gain.linearRampToValueAtTime(0.0001, t + barSeconds + 2);
          o.connect(f).connect(g).connect(music);
          o.start(t);
          o.stop(t + barSeconds + 2.1);
        }
      for (const n of notes) {
        const o = c.createOscillator(),
          g = c.createGain(),
          at = t + n.at;
        o.frequency.value = pitch(n.midi);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(0.09, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
        o.connect(g);
        g.connect(music);
        g.connect(echo);
        o.start(at);
        o.stop(at + 1);
      }
      nextBar += barSeconds;
    }
  }
  // A blast within `near` metres: the world drops to a dull thud for a
  // moment and a thin high tone rings on as the hearing comes back.
  function ring(from: Point, near: number, t: number) {
    const c = ctx!,
      d = Math.hypot(from.x - ear.x, from.y - ear.y, from.z - ear.z),
      k = Math.max(0, 1 - d / near);
    if (!k) return;
    const f = deaf.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(f.value, t);
    f.exponentialRampToValueAtTime(20000 - 19400 * k, t + 0.03);
    f.setTargetAtTime(20000, t + 0.4, 0.9 + 0.8 * k);
    const o = c.createOscillator(),
      g = c.createGain();
    o.frequency.value = 3900 + Math.random() * 400;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.03 * k, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5 + 2 * k);
    o.connect(g).connect(effects);
    o.start(t);
    o.stop(t + 3.6);
  }
  const smooth = (p: AudioParam, value: number, seconds = 0.4) =>
    p.setTargetAtTime(value, ctx!.currentTime, seconds);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void ctx?.suspend();
    else void ctx?.resume();
  });
  return {
    // Browsers only allow sound after a click or a key press.
    start() {
      if (ctx) {
        if (ctx.state === "suspended" && !document.hidden) void ctx.resume();
        return;
      }
      const Context = window.AudioContext;
      if (!Context) return;
      try {
        ctx = new Context();
        build();
      } catch {
        ctx = undefined;
      }
    },
    set(next: Volumes) {
      volumes = { ...next };
      apply();
    },
    play(cue: Cue) {
      const recipe = recipes[cue.name];
      if (!ctx || ctx.state !== "running" || !recipe) return;
      if (cue.at && !audible(cue.at, ear, recipe.reach)) return;
      if (!voices.admit(cue.name, ctx.currentTime, length(recipe), recipe.gap))
        return;
      // Loud sounds far off arrive late, at the speed of sound.
      const at =
        ctx.currentTime +
        (recipe.travel && cue.at ? travelDelay(cue.at, ear) : 0);
      if (recipe.deafen && cue.at) ring(cue.at, recipe.deafen, at);
      let out: AudioNode = effects,
        panner: PannerNode | undefined;
      if (cue.at) {
        panner = ctx.createPanner();
        panner.panningModel = "equalpower";
        panner.refDistance = 4;
        panner.rolloffFactor = 1.2;
        panner.maxDistance = recipe.reach ?? 45;
        panner.positionX.value = cue.at.x;
        panner.positionY.value = cue.at.y;
        panner.positionZ.value = -cue.at.z;
        panner.connect(world);
        out = panner;
      }
      const last = voice(
        ctx,
        hiss,
        recipe,
        out,
        at,
        cue.gain ?? 1,
        // Footsteps and impacts vary a little so repeats do not drone. A
        // cue that sets its own pitch (a bow creaking up with the draw)
        // wavers less, so the rise still reads.
        cue.pitch !== undefined
          ? cue.pitch * (0.98 + Math.random() * 0.04)
          : cue.at
            ? 0.94 + Math.random() * 0.12
            : 1,
      );
      if (last && panner) last.onended = () => panner.disconnect();
    },
    update(s: Scene) {
      if (!ctx || ctx.state !== "running") return;
      ear = s.eye;
      // Web Audio looks down negative z. The game looks down positive z.
      const l = ctx.listener,
        fx = Math.sin(s.yaw) * Math.cos(s.pitch),
        fy = -Math.sin(s.pitch),
        fz = -Math.cos(s.yaw) * Math.cos(s.pitch);
      if (l.positionX) {
        const t = ctx.currentTime;
        l.positionX.setTargetAtTime(s.eye.x, t, 0.02);
        l.positionY.setTargetAtTime(s.eye.y, t, 0.02);
        l.positionZ.setTargetAtTime(-s.eye.z, t, 0.02);
        l.forwardX.setTargetAtTime(fx, t, 0.02);
        l.forwardY.setTargetAtTime(fy, t, 0.02);
        l.forwardZ.setTargetAtTime(fz, t, 0.02);
      } else {
        l.setPosition(s.eye.x, s.eye.y, -s.eye.z);
        l.setOrientation(fx, fy, fz, 0, 1, 0);
      }
      smooth(world.gain, s.active ? 1 : 0, 0.08);
      smooth(air.gain, s.active ? 1 : 0, 0.15);
      const cut = s.underwater ? 520 : 20000;
      smooth(muffle.frequency, cut, 0.1);
      smooth(muffleAir.frequency, cut, 0.1);
      smooth(wind.gain, 0.07 + (s.outdoors ? 0.05 : 0) + 0.05 * s.rain);
      smooth(rain.gain, 0.3 * s.rain);
      smooth(insects.gain, 0.012 * s.night * (1 - s.rain));
      smooth(drone.gain, 0.16 * s.tension, 1.5);
      compose();
    },
    get status() {
      return (
        (ctx ? ctx.state : "waiting") +
        "   /   " +
        voices.played +
        " played   /   " +
        voices.active +
        " voices"
      );
    },
  };
}
