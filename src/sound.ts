import type { Player, Point } from "./controller";
import { waters, type Box } from "./world";
import { materials } from "./catalog";
import { lawns } from "./district";

// What should be heard, decided without touching the audio device. The
// engine in audio.ts turns these names into sound.
export type Cue = { name: string; at?: Point; gain?: number };

export const surfaces = [
  "concrete",
  "metal",
  "wood",
  "grass",
  "soft",
  "water",
] as const;
export type Surface = (typeof surfaces)[number];
const metal = ["#ff672d", "#497c93"],
  soft = "#38bba7";
// The material underfoot, from the box stood on and the place.
export function surfaceUnder(p: Point, b?: Box): Surface {
  if (
    waters.some(
      (w) =>
        p.y < w.surface - 0.05 &&
        Math.abs(p.x - w.x) < w.w / 2 &&
        Math.abs(p.z - w.z) < w.d / 2,
    )
  )
    return "water";
  if (b?.feature === "soft" || b?.colour === soft) return "soft";
  if (b?.built) {
    const i = materials.findIndex((m) => m.colour === b.colour);
    return i === 2 ? "metal" : i === 1 ? "concrete" : "wood";
  }
  if (b && metal.includes(b.colour)) return "metal";
  if (
    (!b || b.w >= 200) &&
    Math.abs(p.y) < 0.1 &&
    lawns.some((l) => Math.hypot(p.x - l.x, p.z - l.z) < l.r)
  )
    return "grass";
  return "concrete";
}

type Walker = { pos: Point; quiet?: boolean };
const stride: { [state: string]: number } = { Sprint: 1.3, Sneak: 0.65 },
  loud: { [state: string]: number } = { Sprint: 1, Sneak: 0.3, Walk: 0.45 };
// Watches the player and the patrol from tick to tick and reports the
// moments that make a sound. It reads gameplay and never changes it.
export class Cues {
  private last?: ReturnType<Cues["snap"]>;
  private walked = 0;
  private climbed = 0;
  private others = new Map<Walker, { at: Point; walked: number }>();
  private snap(p: Player) {
    const t = p.tr;
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      vy: p.vy,
      grounded: p.grounded,
      state: p.state,
      grip: !!t.grip,
      ride: t.ride?.kind ?? "",
      action: t.action,
      roll: t.roll > 0,
      dive: t.dive,
      warps: t.warps,
      swim: t.swim,
      respawns: p.respawns,
    };
  }
  watch(p: Player, ground: Surface, walkers: Walker[] = []): Cue[] {
    const out: Cue[] = [],
      was = this.last,
      now = (this.last = this.snap(p)),
      at = { x: p.x, y: p.y, z: p.z };
    this.patrol(walkers, out);
    if (!was) return out;
    const flat = Math.hypot(now.x - was.x, now.z - was.z),
      moved = Math.hypot(flat, now.y - was.y);
    // A respawn or a checkpoint moves the player without a sound.
    if (was.respawns !== now.respawns || moved > 3) {
      this.walked = this.climbed = 0;
      return out;
    }
    const hanging = now.grip || !!now.ride;
    if (now.swim) {
      this.walked += moved;
      if (this.walked >= 1.2) {
        this.walked = 0;
        out.push({ name: "stroke", at });
      }
    } else if (
      now.grounded &&
      !hanging &&
      !now.action &&
      // Standing on a moving platform is not walking.
      !["Idle", "Crouch"].includes(now.state)
    ) {
      this.walked += flat;
      const length = stride[now.state] ?? 0.9;
      if (this.walked >= length) {
        this.walked = 0;
        out.push({
          name: "step." + ground,
          at,
          gain: loud[now.state] ?? 0.6,
        });
      }
    }
    if (now.grip || now.ride === "ladder") {
      this.climbed += moved;
      if (this.climbed >= 0.55) {
        this.climbed = 0;
        out.push({ name: "climb", at });
      }
    }
    if (now.grip && !was.grip) out.push({ name: "grab", at });
    if (now.ride && !was.ride)
      out.push({
        name:
          now.ride === "zip"
            ? "zip"
            : now.ride === "grapple"
              ? "grapple"
              : "grab",
        at,
      });
    if (was.grounded && !now.grounded && now.vy > 2 && !hanging)
      out.push({ name: "jump", at });
    if (!was.grounded && now.grounded && !was.swim && !now.swim) {
      // The controller decides what counts as a hard landing.
      if (now.action === "HardLand") out.push({ name: "landHard", at });
      else if (was.vy < -2)
        out.push({ name: "land", at, gain: Math.min(1, -was.vy / 9) });
      this.walked = 0;
    }
    if (
      now.action &&
      now.action !== was.action &&
      /Vault|Mantle|StepOver|Climb/.test(now.action)
    )
      out.push({ name: "mantle", at });
    if (
      (now.roll && !was.roll) ||
      (now.state !== was.state &&
        (now.state === "Roll" || now.state === "LandRoll")) ||
      // A dive roll scuffs when it meets the ground.
      (now.action === "DiveRoll" && now.grounded && !was.grounded)
    )
      out.push({ name: "roll", at });
    if (now.action === "DiveRoll" && was.action !== "DiveRoll")
      out.push({ name: "whoosh", at });
    if (now.state === "Flip" && was.state !== "Flip")
      out.push({ name: "flip", at });
    if (now.state === "Slide" && was.state !== "Slide")
      out.push({ name: "slide", at });
    if (now.dive && !was.dive) out.push({ name: "whoosh", at });
    // Diving prone: a thud as the body meets the ground, then a scuff of
    // cloth for each stretch crawled.
    if (now.action === "ProneLand" && was.action !== "ProneLand")
      out.push({ name: "thud", at });
    if (now.state === "ProneCrawl" && now.grounded) {
      this.walked += flat;
      if (this.walked >= 0.45) {
        this.walked = 0;
        out.push({ name: "scuff", at });
      }
    }
    if (now.warps !== was.warps) out.push({ name: "blink", at });
    if (now.swim && !was.swim) out.push({ name: "splash", at });
    return out;
  }
  // Enemy and civilian footsteps, one for each stride walked.
  private patrol(walkers: Walker[], out: Cue[]) {
    for (const w of walkers) {
      const seen = this.others.get(w);
      if (!seen) {
        this.others.set(w, { at: { ...w.pos }, walked: 0 });
        continue;
      }
      const d = Math.hypot(w.pos.x - seen.at.x, w.pos.z - seen.at.z);
      seen.at = { ...w.pos };
      if (w.quiet || d > 3) continue;
      seen.walked += d;
      if (seen.walked < 0.95) continue;
      seen.walked = 0;
      out.push({
        name: "step." + surfaceUnder(w.pos),
        at: { ...w.pos },
        gain: 0.55,
      });
    }
    if (this.others.size > walkers.length)
      for (const w of this.others.keys())
        if (!walkers.includes(w)) this.others.delete(w);
  }
}

// One sound is a few layers of filtered noise or a plain wave, each with
// its own pitch slide and fade. Times are in seconds, pitches in hertz.
export type Layer = {
  wave: "noise" | "sine" | "triangle" | "square" | "sawtooth";
  // Pitch of a wave, or the filter frequency of noise, sliding to `to`.
  from: number;
  to?: number;
  filter?: "lowpass" | "bandpass" | "highpass";
  q?: number;
  // Low-pass cut for a wave.
  cut?: number;
  attack?: number;
  decay: number;
  gain: number;
  delay?: number;
};
export type Recipe = {
  layers: Layer[];
  // Shortest time between two plays, and how far the sound carries.
  gap?: number;
  reach?: number;
};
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
const chime = (notes: number[], spacing: number, decay: number, gain = 0.22) =>
  notes.map((n, i) =>
    tone("triangle", n, n, decay, gain, { delay: i * spacing }),
  );
export const recipes: { [name: string]: Recipe } = {
  "step.concrete": {
    layers: [noise(750, 330, 0.08, 1, "bandpass", 1.2)],
    reach: 30,
  },
  "step.metal": {
    layers: [
      noise(2400, 2000, 0.09, 0.9, "bandpass", 6),
      tone("sine", 520, 500, 0.13, 0.12),
      tone("triangle", 1270, 1250, 0.08, 0.06),
    ],
    reach: 34,
  },
  "step.wood": {
    layers: [
      noise(430, 380, 0.09, 0.6, "bandpass", 3),
      tone("sine", 180, 120, 0.08, 0.3),
    ],
    reach: 30,
  },
  "step.grass": {
    layers: [noise(2600, 1800, 0.14, 0.25, "highpass", 0.7, { attack: 0.02 })],
    reach: 22,
  },
  "step.soft": {
    layers: [noise(280, 200, 0.12, 1.2, "lowpass")],
    reach: 20,
  },
  "step.water": {
    layers: [noise(1300, 500, 0.22, 0.8, "bandpass", 1, { attack: 0.01 })],
    reach: 30,
  },
  jump: {
    layers: [noise(500, 1400, 0.12, 0.9, "bandpass", 1.5, { attack: 0.02 })],
  },
  land: {
    layers: [
      noise(520, 150, 0.16, 0.8, "lowpass"),
      tone("sine", 110, 55, 0.14, 0.5),
    ],
  },
  landHard: {
    layers: [
      noise(700, 110, 0.3, 1, "lowpass"),
      tone("sine", 95, 38, 0.28, 0.8),
      noise(1800, 900, 0.1, 0.3, "bandpass", 1, { delay: 0.03 }),
    ],
    reach: 55,
  },
  roll: {
    layers: [noise(620, 200, 0.35, 1, "lowpass", 1, { attack: 0.05 })],
  },
  // The ground slide: a gritty scrape that dies away with the speed.
  slide: {
    layers: [
      noise(1500, 520, 0.8, 0.9, "bandpass", 1.4, { attack: 0.03 }),
      noise(3600, 1800, 0.5, 0.35, "highpass", 0.7, { attack: 0.02 }),
      noise(380, 160, 0.6, 0.7, "lowpass", 1, { attack: 0.04 }),
    ],
    gap: 0.3,
  },
  // A body landing flat on its chest: a dull, heavy thump and a short skid.
  thud: {
    layers: [
      tone("sine", 85, 45, 0.22, 0.9),
      noise(420, 120, 0.25, 1, "lowpass"),
      noise(900, 400, 0.3, 0.35, "bandpass", 1.2, { delay: 0.05 }),
    ],
  },
  // Cloth dragged over the ground while crawling: soft and close.
  scuff: {
    layers: [noise(1400, 800, 0.22, 0.45, "bandpass", 0.9, { attack: 0.06 })],
    gap: 0.2,
    reach: 14,
  },
  grab: {
    layers: [
      noise(900, 800, 0.06, 0.45, "bandpass", 2),
      tone("sine", 200, 140, 0.06, 0.2),
    ],
  },
  climb: {
    layers: [noise(1100, 700, 0.07, 0.9, "bandpass", 2)],
    gap: 0.12,
  },
  mantle: {
    layers: [noise(400, 900, 0.22, 0.9, "bandpass", 1, { attack: 0.06 })],
  },
  // The blink, timed with its look (blinkLook): an inward rush that swells
  // and is cut off as the mist collapses, then the burst where the player
  // reappears, a soft thump under a falling hiss and a glassy ring.
  blink: {
    layers: [
      noise(400, 2600, 0.03, 0.75, "bandpass", 1.6, { attack: 0.1 }),
      tone("sine", 220, 640, 0.03, 0.12, { attack: 0.1 }),
      noise(2800, 450, 0.42, 0.85, "bandpass", 1.1, { delay: 0.12 }),
      tone("sine", 150, 48, 0.24, 0.55, { delay: 0.12 }),
      tone("triangle", 1760, 1180, 0.38, 0.09, { delay: 0.125 }),
      tone("sine", 2640, 1990, 0.3, 0.05, { delay: 0.14 }),
    ],
  },
  whoosh: {
    layers: [noise(600, 2200, 0.16, 1.1, "bandpass", 2, { attack: 0.04 })],
  },
  // The air rushing past through a front flip, rising then falling.
  flip: {
    layers: [
      noise(450, 1600, 0.3, 0.9, "bandpass", 1.6, { attack: 0.1 }),
      noise(1600, 500, 0.28, 0.6, "bandpass", 1.6, {
        attack: 0.08,
        delay: 0.22,
      }),
    ],
  },
  swingHeavy: {
    layers: [noise(380, 1500, 0.26, 1.2, "bandpass", 2, { attack: 0.09 })],
  },
  // Sword swishes, one per move, timed so the rush peaks on the strike.
  swishRise: {
    layers: [noise(500, 2600, 0.15, 1, "bandpass", 2.4, { attack: 0.06 })],
  },
  swishBack: {
    layers: [noise(2400, 700, 0.15, 1, "bandpass", 2.2, { attack: 0.06 })],
  },
  swishWide: {
    layers: [
      noise(700, 1900, 0.22, 1, "bandpass", 1.6, { attack: 0.08 }),
      noise(3000, 2200, 0.12, 0.3, "highpass", 1, { delay: 0.1 }),
    ],
  },
  swishChop: {
    layers: [
      noise(420, 1800, 0.2, 1.1, "bandpass", 2.2, {
        attack: 0.06,
        delay: 0.14,
      }),
    ],
  },
  swishLunge: {
    layers: [noise(900, 2800, 0.18, 1, "bandpass", 3, { attack: 0.1 })],
  },
  swishPlunge: {
    layers: [noise(1600, 450, 0.3, 1, "bandpass", 1.8, { attack: 0.05 })],
  },
  // A plunge's blade and boots hitting the ground together.
  slam: {
    layers: [
      noise(600, 120, 0.25, 1, "lowpass"),
      tone("sine", 120, 45, 0.22, 0.7),
      noise(2600, 1500, 0.08, 0.35, "bandpass", 3),
    ],
    reach: 45,
  },
  hit: {
    layers: [
      noise(1200, 200, 0.09, 0.8, "lowpass"),
      tone("sine", 160, 70, 0.1, 0.5),
    ],
    reach: 50,
  },
  // A bare fist or foot landing: a dull, low thud.
  punch: {
    layers: [
      noise(500, 120, 0.08, 0.9, "lowpass"),
      tone("sine", 110, 55, 0.09, 0.6),
    ],
    reach: 40,
  },
  // A blade going in: a short, wet tearing hiss.
  stab: {
    layers: [
      noise(2600, 900, 0.07, 0.5, "bandpass", 3),
      noise(700, 250, 0.06, 0.4, "lowpass", 1, { delay: 0.02 }),
    ],
    reach: 40,
  },
  bow: {
    layers: [
      tone("triangle", 220, 110, 0.18, 0.4),
      noise(1800, 700, 0.12, 0.3, "bandpass", 3),
    ],
  },
  dry: { layers: [tone("square", 1800, 1700, 0.02, 0.2)] },
  // A bomb's lit fuse: a dry, crackling hiss, repeated while it burns.
  fuse: {
    layers: [
      noise(5200, 4200, 0.42, 0.35, "highpass", 0.8, { attack: 0.02 }),
      noise(2600, 2200, 0.3, 0.15, "bandpass", 4, { delay: 0.1 }),
    ],
    reach: 25,
  },
  equip: { layers: [noise(1500, 1100, 0.05, 0.9, "bandpass", 3)] },
  parry: {
    layers: [
      tone("triangle", 1900, 1700, 0.3, 0.3),
      tone("sine", 2850, 2800, 0.25, 0.15),
      noise(4000, 3500, 0.04, 0.3, "highpass"),
    ],
    reach: 50,
  },
  // Blades meeting in a parry: a bright strike and a ringing tail.
  clang: {
    layers: [
      noise(5200, 3000, 0.05, 0.8, "highpass"),
      tone("triangle", 1320, 1290, 0.45, 0.3),
      tone("sine", 2140, 2100, 0.35, 0.18),
      tone("sine", 3350, 3300, 0.22, 0.1),
    ],
    reach: 60,
  },
  // A blow knocked aside by a forearm: a dull slap.
  deflect: {
    layers: [
      noise(1400, 600, 0.07, 0.9, "bandpass", 1.5),
      tone("sine", 220, 140, 0.08, 0.35),
    ],
  },
  // The bow string creaking as it is drawn.
  draw: {
    layers: [
      noise(900, 1300, 0.45, 0.25, "bandpass", 6, { attack: 0.25 }),
      tone("sawtooth", 95, 120, 0.4, 0.04, { cut: 700, attack: 0.2 }),
    ],
    gap: 0.2,
  },
  // The bow stave striking a body.
  bash: {
    layers: [
      noise(700, 250, 0.1, 0.9, "lowpass"),
      tone("sine", 140, 80, 0.1, 0.45),
      noise(2200, 1600, 0.04, 0.3, "bandpass", 3),
    ],
  },
  block: {
    layers: [
      noise(800, 500, 0.08, 0.7, "lowpass"),
      tone("triangle", 300, 200, 0.1, 0.3),
    ],
  },
  hurt: {
    layers: [
      tone("sine", 300, 120, 0.18, 0.5),
      noise(900, 500, 0.1, 0.5, "lowpass"),
    ],
  },
  blast: {
    layers: [
      noise(2500, 80, 1.1, 1.2, "lowpass"),
      tone("sine", 90, 30, 0.8, 1),
      noise(3000, 800, 0.5, 0.3, "bandpass", 0.7, { delay: 0.12 }),
    ],
    reach: 150,
  },
  break: {
    layers: [
      noise(900, 300, 0.35, 0.8, "bandpass", 0.8),
      noise(3000, 2400, 0.15, 0.3, "highpass", 1, { delay: 0.04 }),
    ],
    reach: 60,
  },
  glass: {
    layers: [
      noise(5000, 4200, 0.3, 0.5, "highpass"),
      tone("sine", 3100, 3050, 0.12, 0.1),
      tone("sine", 4200, 4150, 0.15, 0.1, { delay: 0.05 }),
    ],
    reach: 60,
  },
  down: {
    layers: [
      tone("sine", 180, 60, 0.3, 0.5),
      noise(400, 200, 0.25, 0.6, "lowpass", 1, { delay: 0.12 }),
    ],
  },
  collect: {
    layers: [
      tone("sine", 660, 660, 0.08, 0.25),
      tone("sine", 990, 990, 0.12, 0.25, { delay: 0.07 }),
    ],
  },
  heal: {
    layers: [tone("sine", 440, 660, 0.3, 0.25, { attack: 0.05 })],
  },
  takedown: {
    layers: [
      noise(700, 150, 0.14, 0.8, "lowpass"),
      tone("sine", 120, 50, 0.2, 0.5),
    ],
  },
  whistle: {
    layers: [tone("sine", 1800, 2400, 0.18, 0.25, { attack: 0.03 })],
    reach: 60,
  },
  alarm: {
    layers: [
      tone("square", 700, 700, 0.16, 0.25, { cut: 2400 }),
      tone("square", 930, 930, 0.2, 0.25, { cut: 2400, delay: 0.18 }),
    ],
    reach: 100,
  },
  build: {
    layers: [
      noise(500, 420, 0.07, 0.7, "bandpass", 3),
      tone("sine", 150, 110, 0.09, 0.4),
      noise(560, 460, 0.07, 0.6, "bandpass", 3, { delay: 0.11 }),
    ],
    reach: 50,
  },
  remove: { layers: [noise(700, 300, 0.2, 1, "bandpass", 1)] },
  // A built piece giving way: a low crack, then rubble settling.
  crumble: {
    layers: [
      noise(1400, 200, 0.5, 1, "lowpass"),
      tone("sine", 110, 45, 0.4, 0.6),
      noise(2600, 900, 0.35, 0.4, "bandpass", 0.8, { delay: 0.1 }),
    ],
    reach: 80,
  },
  repair: {
    layers: [
      noise(2100, 1900, 0.05, 1, "bandpass", 7),
      tone("triangle", 880, 860, 0.1, 0.12),
      noise(2300, 2100, 0.05, 1, "bandpass", 7, { delay: 0.14 }),
    ],
  },
  door: {
    layers: [
      tone("sine", 140, 180, 0.2, 0.25),
      noise(320, 260, 0.2, 0.3, "bandpass", 2),
    ],
  },
  splash: {
    layers: [noise(1800, 400, 0.6, 0.9, "bandpass", 0.7, { attack: 0.01 })],
    reach: 60,
  },
  stroke: {
    layers: [noise(700, 300, 0.3, 0.9, "bandpass", 1, { attack: 0.08 })],
  },
  zip: {
    layers: [
      tone("sawtooth", 300, 500, 0.5, 0.15, { cut: 1200, attack: 0.1 }),
      noise(3000, 3400, 0.5, 0.2, "bandpass", 4, { attack: 0.1 }),
    ],
  },
  grapple: {
    layers: [
      noise(2500, 2300, 0.05, 0.5, "bandpass", 6),
      tone("sine", 900, 300, 0.2, 0.2),
    ],
  },
  "ui.click": { layers: [tone("sine", 880, 880, 0.04, 0.2)], gap: 0.02 },
  "ui.open": { layers: [tone("sine", 520, 780, 0.09, 0.2)] },
  "ui.back": { layers: [tone("sine", 620, 410, 0.09, 0.2)] },
  checkpoint: { layers: chime([659, 880], 0.09, 0.18) },
  objective: { layers: chime([784, 1047], 0.1, 0.2) },
  complete: { layers: chime([523, 659, 784, 1047], 0.13, 0.4) },
  failed: { layers: chime([392, 311, 247], 0.2, 0.45) },
  levelup: { layers: chime([523, 784, 1047, 1319, 1568], 0.09, 0.35) },
};
// From the first sound to the end of the last fade.
export const length = (r: Recipe) =>
  Math.max(
    ...r.layers.map((l) => (l.delay ?? 0) + (l.attack ?? 0.004) + l.decay),
  );

// Keeps the number of sounds playing at once within a budget, and stops
// one sound from stacking on itself.
export class Voices {
  private ends: number[] = [];
  private recent = new Map<string, number>();
  played = 0;
  dropped = 0;
  constructor(readonly limit = 24) {}
  admit(name: string, now: number, seconds: number, gap = 0.03) {
    this.ends = this.ends.filter((end) => end > now);
    const last = this.recent.get(name);
    if (
      (last !== undefined && now - last < gap) ||
      this.ends.length >= this.limit
    ) {
      this.dropped++;
      return false;
    }
    this.recent.set(name, now);
    this.ends.push(now + seconds);
    this.played++;
    return true;
  }
  get active() {
    return this.ends.length;
  }
}
export const audible = (at: Point, ear: Point, reach = 45) =>
  Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z) <= reach;

// Music: a slow four-chord loop with a few plucked notes over each chord,
// chosen by a fixed sequence so that it repeats exactly.
export const barSeconds = 8;
const chords = [
  [45, 57, 64, 69, 72],
  [41, 53, 60, 65, 69],
  [36, 55, 60, 64, 67],
  [43, 55, 62, 67, 71],
];
export const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export function phrase(bar: number) {
  const chord = chords[((bar % chords.length) + chords.length) % chords.length];
  let seed = (bar * 2654435761 + 97) >>> 0;
  const next = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const notes = [0, 1, 2, 3]
    .filter(() => next() < 0.7)
    .map((beat) => ({
      at: beat * 2 + Math.floor(next() * 2) * 0.5,
      midi: chord[1 + Math.floor(next() * 4)] + 12,
    }));
  return { chord, notes };
}
