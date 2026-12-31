import type { Player, Point } from "./controller";
import type { Box } from "./world";
import { logTop } from "./logs";
import { rockTop } from "./rocks";
import { sheer, terrainAt } from "./terrain";
import { waterAt } from "./waterBody";
import { materials } from "./catalog";
import { lawns } from "./district";
import { turnsMade } from "./grapple";
import { ladderShape } from "./ladder";
import {
  impactMaterials,
  impactRecipes,
  materialOf,
  playerMaterial,
  type Struck,
} from "./impacts";

// What should be heard, decided without touching the audio device. The
// engine in audio.ts turns these names into sound.
// `pitch` scales every frequency of the sound, 1 as written.
export type Cue = { name: string; at?: Point; gain?: number; pitch?: number };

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
  const wet = waterAt(p.x, p.z, p.y);
  if (wet && p.y < wet.surface - 0.05) return "water";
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
  if (!b && Math.abs(logTop(p.x, p.z) - p.y) < 0.25) return "wood";
  if (!b && Math.abs(rockTop(p.x, p.z) - p.y) < 0.25) return "concrete";
  if (!b && Math.abs(terrainAt(p.x, p.z) - p.y) < 0.25 && !sheer(p.x, p.z))
    return "grass";
  return "concrete";
}

type Walker = { pos: Point; quiet?: boolean };
// Metres either way within which footsteps of others are played.
const earshot = 28;
const stride: { [state: string]: number } = { Sprint: 1.3, Sneak: 0.7 },
  loud: { [state: string]: number } = { Sprint: 0.72, Sneak: 0.22, Walk: 0.34 };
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
      hook: t.ride?.hook?.phase ?? "",
      turns: t.ride?.hook ? turnsMade(t.ride.hook) : 0,
      anchor: t.ride?.hook?.anchor,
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
    this.patrol(walkers, out, at);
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
          gain: loud[now.state] ?? 0.45,
        });
      }
    }
    if (now.grip || now.ride === "ladder") {
      this.climbed += moved;
      // On a ladder, one knock for each rung climbed.
      if (this.climbed >= (now.grip ? 0.55 : ladderShape.gap - 0.01)) {
        this.climbed = 0;
        out.push({ name: "climb", at });
      }
    }
    if (now.grip && !was.grip) out.push({ name: "grab", at });
    // The grapple sounds its own wind-up, throw and catch (below).
    if (now.ride && !was.ride && now.ride !== "grapple")
      out.push({ name: now.ride === "zip" ? "zip" : "grab", at });
    // A whoosh each time the hook comes round, rising as it quickens; the
    // throw; and the clink of the hook biting.
    if (now.hook === "wind" && was.hook === "wind" && now.turns > was.turns)
      out.push({ name: "grapple.spin", at, pitch: 1 + 0.08 * now.turns });
    if (now.hook === "cast" && was.hook === "wind")
      out.push({ name: "grapple", at });
    if (was.hook === "cast" && (now.hook === "swing" || now.hook === "pull"))
      out.push({ name: "grapple.catch", at: now.anchor ?? at });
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
  // Only those within earshot are heard: a busy city has hundreds walking.
  private patrol(walkers: Walker[], out: Cue[], ear: Point) {
    for (const w of walkers) {
      const seen = this.others.get(w);
      if (!seen) {
        this.others.set(w, { at: { ...w.pos }, walked: 0 });
        continue;
      }
      const d = Math.hypot(w.pos.x - seen.at.x, w.pos.z - seen.at.z);
      seen.at = { ...w.pos };
      if (
        w.quiet ||
        d > 3 ||
        Math.abs(w.pos.x - ear.x) > earshot ||
        Math.abs(w.pos.z - ear.z) > earshot
      )
        continue;
      seen.walked += d;
      if (seen.walked < 0.95) continue;
      seen.walked = 0;
      out.push({
        name: "step." + surfaceUnder(w.pos),
        at: { ...w.pos },
        gain: 0.42,
      });
    }
    if (this.others.size > walkers.length) {
      const live = new Set(walkers);
      for (const w of this.others.keys())
        if (!live.has(w)) this.others.delete(w);
    }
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
  // Each play moves the layer's pitch or filter by up to this fraction, so
  // repeats of one sound are never quite alike.
  vary?: number;
};
export type Recipe = {
  layers: Layer[];
  // Shortest time between two plays, and how far the sound carries.
  gap?: number;
  reach?: number;
  // Heard late at a distance, as sound travels (src/blast.ts travelDelay).
  travel?: boolean;
  // Within this many metres it leaves the ears ringing and muffled.
  deafen?: number;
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
  // A shod hoof on the cobbles: a hollow knock with a ring of iron.
  hoof: {
    layers: [
      noise(1500, 620, 0.05, 1, "bandpass", 3, { vary: 0.12 }),
      tone("sine", 260, 130, 0.07, 0.4, { vary: 0.1 }),
      tone("triangle", 1900, 1700, 0.04, 0.05),
    ],
    reach: 45,
  },
  // A blown breath through the nose.
  snort: {
    layers: [
      noise(620, 300, 0.32, 0.9, "bandpass", 1.4, { attack: 0.03 }),
      tone("sawtooth", 62, 48, 0.28, 0.12, { attack: 0.03 }),
    ],
    reach: 26,
    gap: 0.6,
  },
  // The wild animals (src/hunt.ts). A deer's alarm, one hoarse bark; a boar's
  // grunt, and its squeal when it comes for somebody; a fox's yap; a rabbit
  // thumping the ground; and one going down in the grass.
  "beast.bark": {
    layers: [
      tone("sawtooth", 430, 250, 0.16, 0.2, { attack: 0.012, cut: 1500 }),
      tone("square", 215, 130, 0.14, 0.08, { attack: 0.012, cut: 900 }),
      noise(1100, 600, 0.17, 0.5, "bandpass", 1.6, { attack: 0.01 }),
    ],
    reach: 95,
    gap: 1,
  },
  "beast.grunt": {
    layers: [0, 0.17, 0.31].flatMap((delay) => [
      tone("sawtooth", 92, 64, 0.11, 0.2, { attack: 0.02, delay, cut: 520 }),
      noise(480, 260, 0.1, 0.55, "bandpass", 2, { attack: 0.02, delay }),
    ]),
    reach: 48,
    gap: 0.8,
  },
  "beast.squeal": {
    layers: [
      tone("sawtooth", 620, 880, 0.2, 0.12, { attack: 0.03, cut: 2600 }),
      tone("sawtooth", 860, 420, 0.34, 0.13, {
        attack: 0.02,
        delay: 0.2,
        cut: 2400,
      }),
      noise(1500, 700, 0.5, 0.35, "bandpass", 2, { attack: 0.03 }),
    ],
    reach: 80,
    gap: 1.2,
  },
  "beast.yap": {
    layers: [0, 0.2].flatMap((delay) => [
      tone("sawtooth", 900, 520, 0.09, 0.1, { attack: 0.008, delay, cut: 2800 }),
      noise(1900, 1200, 0.08, 0.28, "bandpass", 2, { delay }),
    ]),
    reach: 65,
    gap: 1,
  },
  "beast.thump": {
    layers: [0, 0.13].map((delay) =>
      tone("sine", 95, 55, 0.09, 0.5, { attack: 0.004, delay }),
    ),
    reach: 26,
    gap: 0.6,
  },
  "beast.fall": {
    layers: [
      noise(260, 120, 0.26, 1.1, "lowpass"),
      tone("sine", 78, 44, 0.2, 0.5),
      noise(2300, 1500, 0.4, 0.2, "highpass", 0.7, { attack: 0.04, delay: 0.05 }),
    ],
    reach: 60,
  },
  // A whinny, high and falling in shakes.
  neigh: {
    layers: [
      tone("sawtooth", 1050, 760, 0.2, 0.13, { attack: 0.04 }),
      tone("sawtooth", 980, 640, 0.2, 0.13, { attack: 0.03, delay: 0.16 }),
      tone("sawtooth", 860, 520, 0.22, 0.12, { attack: 0.03, delay: 0.32 }),
      tone("sawtooth", 700, 380, 0.34, 0.1, { attack: 0.03, delay: 0.5 }),
      noise(1800, 900, 0.7, 0.25, "bandpass", 1.5, { attack: 0.05 }),
    ],
    reach: 60,
    gap: 1.2,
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
  // The two-handed overhead strike: a soft rush as the blade goes up over
  // the head, then a deep, heavy whoosh down through the strike, 0.45 s in.
  swishOverhead: {
    layers: [
      noise(300, 900, 0.18, 0.35, "bandpass", 1.6, { attack: 0.1 }),
      noise(320, 1500, 0.26, 1.2, "bandpass", 2, { attack: 0.08, delay: 0.33 }),
      noise(1400, 2400, 0.12, 0.3, "bandpass", 1.4, { delay: 0.4 }),
    ],
  },
  // The spin: the blade comes round level twice as fast as a sweep, a
  // whoosh that swells as it passes in front, again behind, and dies away.
  swishSpin: {
    layers: [
      noise(450, 1700, 0.16, 0.9, "bandpass", 1.8, {
        attack: 0.07,
        delay: 0.22,
      }),
      noise(380, 1300, 0.16, 0.75, "bandpass", 1.8, {
        attack: 0.06,
        delay: 0.36,
      }),
      noise(600, 2000, 0.2, 0.55, "bandpass", 1.6, {
        attack: 0.06,
        delay: 0.47,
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
  // Drawing a sword: the blade scraping up out of the scabbard's throat,
  // brighter as it slides faster, a thin whine of the steel rising with
  // it, then a tick as the tip clears the mouth and the blade rings out
  // free in a few inharmonic partials, two of them close enough to shimmer.
  "sword.draw": {
    layers: [
      noise(2400, 7200, 0.07, 0.6, "bandpass", 3, { attack: 0.24, vary: 0.06 }),
      noise(1100, 2400, 0.06, 0.22, "bandpass", 2, { attack: 0.22 }),
      noise(5000, 9000, 0.05, 0.16, "highpass", 0.7, {
        attack: 0.13,
        delay: 0.1,
      }),
      tone("sine", 1900, 3100, 0.05, 0.05, { attack: 0.23 }),
      noise(7500, 6000, 0.02, 0.45, "highpass", 0.8, { delay: 0.24 }),
      tone("sine", 2960, 2950, 1.15, 0.26, { delay: 0.245, vary: 0.03 }),
      tone("sine", 2978, 2968, 1, 0.15, { delay: 0.245, vary: 0.03 }),
      tone("sine", 4470, 4460, 0.7, 0.12, { delay: 0.245, vary: 0.03 }),
      tone("triangle", 1870, 1865, 0.7, 0.07, { delay: 0.245 }),
      tone("sine", 6390, 6380, 0.35, 0.05, { delay: 0.245 }),
    ],
    gap: 0.3,
    reach: 35,
  },
  // A dagger: a shorter, higher scrape and a small, quick ring.
  "dagger.draw": {
    layers: [
      noise(3600, 9000, 0.05, 0.5, "bandpass", 3, { attack: 0.13, vary: 0.06 }),
      noise(1800, 3200, 0.04, 0.16, "bandpass", 2, { attack: 0.12 }),
      noise(8000, 6500, 0.015, 0.35, "highpass", 0.8, { delay: 0.13 }),
      tone("sine", 4250, 4240, 0.42, 0.13, { delay: 0.134, vary: 0.03 }),
      tone("sine", 4275, 4265, 0.36, 0.07, { delay: 0.134, vary: 0.03 }),
      tone("sine", 6420, 6400, 0.25, 0.06, { delay: 0.134, vary: 0.03 }),
      tone("triangle", 2680, 2670, 0.3, 0.04, { delay: 0.134 }),
    ],
    gap: 0.2,
    reach: 25,
  },
  // Putting a sword away: a duller slide down into the scabbard, falling a
  // little in pitch as the leather takes it, then the click and soft thunk
  // of the hilt seating on the mouth.
  "sword.sheathe": {
    layers: [
      noise(2600, 1500, 0.14, 0.28, "bandpass", 2, {
        attack: 0.18,
        vary: 0.06,
      }),
      noise(900, 600, 0.14, 0.2, "lowpass", 1, { attack: 0.17 }),
      tone("sine", 2100, 1900, 0.12, 0.015, { attack: 0.17 }),
      noise(3600, 3000, 0.012, 0.42, "bandpass", 3, { delay: 0.23 }),
      tone("triangle", 1300, 1100, 0.04, 0.12, { delay: 0.23 }),
      tone("sine", 190, 110, 0.08, 0.3, { delay: 0.232 }),
      noise(700, 300, 0.06, 0.2, "lowpass", 1, { delay: 0.232 }),
    ],
    gap: 0.3,
    reach: 20,
  },
  // A dagger put away: the same, shorter and lighter.
  "dagger.sheathe": {
    layers: [
      noise(3200, 2000, 0.08, 0.24, "bandpass", 2, { attack: 0.1, vary: 0.06 }),
      noise(1100, 700, 0.08, 0.12, "lowpass", 1, { attack: 0.1 }),
      noise(4400, 3800, 0.01, 0.34, "bandpass", 3, { delay: 0.12 }),
      tone("triangle", 1800, 1500, 0.03, 0.08, { delay: 0.12 }),
      tone("sine", 260, 160, 0.05, 0.18, { delay: 0.122 }),
    ],
    gap: 0.2,
    reach: 16,
  },
  // The bow and its arrows ("bow", "draw", "bow.*", "arrow.*") are in
  // archeryRecipes below.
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
  // Brighter and longer than a block (melee.block.steel): a hard strike,
  // four inharmonic partials of the blades ringing on, and a scrape as the
  // edges slide apart.
  clang: {
    layers: [
      noise(6500, 4500, 0.03, 0.8, "highpass", 1, { vary: 0.08 }),
      tone("triangle", 1480, 1460, 0.7, 0.26, { vary: 0.05 }),
      tone("sine", 2310, 2290, 0.6, 0.16, { vary: 0.05 }),
      tone("sine", 3550, 3520, 0.45, 0.1, { vary: 0.05 }),
      tone("sine", 4890, 4860, 0.3, 0.06, { vary: 0.05 }),
      noise(5200, 3000, 0.14, 0.25, "bandpass", 4, {
        attack: 0.01,
        delay: 0.01,
        vary: 0.1,
      }),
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
  // Black powder going off: a sharp crack, a deep boom that sinks into a
  // long low rumble, then grit and iron pattering down.
  blast: {
    layers: [
      // The crack: a broad, very short burst of high noise.
      noise(7000, 2500, 0.05, 1.1, "highpass", 0.7, { attack: 0.001 }),
      noise(3200, 900, 0.16, 0.9, "bandpass", 0.6, { attack: 0.002 }),
      // The boom: a falling low thump and the body of the blast.
      tone("sine", 78, 26, 1.1, 1.2, { attack: 0.006, vary: 0.06 }),
      tone("triangle", 140, 40, 0.45, 0.5, { attack: 0.004, vary: 0.06 }),
      noise(1800, 70, 1.3, 1.2, "lowpass", 0.9, { attack: 0.008 }),
      // The rumble rolling on and off the walls.
      noise(260, 45, 2.1, 0.75, "lowpass", 1.2, { attack: 0.12, delay: 0.08 }),
      // Debris falling: short ticks of grit and a clank or two of iron.
      ...[0.42, 0.55, 0.63, 0.78, 0.9, 1.05, 1.24, 1.4].map((delay, i) =>
        noise(
          2600 + (i % 3) * 900,
          1500,
          0.05,
          0.16 - i * 0.012,
          "bandpass",
          2.5,
          {
            delay,
            vary: 0.25,
          },
        ),
      ),
      tone("triangle", 1850, 1780, 0.12, 0.05, { delay: 0.7, vary: 0.2 }),
      tone("triangle", 2400, 2300, 0.09, 0.04, { delay: 1.12, vary: 0.2 }),
    ],
    reach: 150,
    travel: true,
    deafen: 7,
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
  // The hook whirled round on its rope: a short swish of air.
  "grapple.spin": {
    layers: [noise(500, 1500, 0.14, 0.55, "bandpass", 2.2, { attack: 0.05 })],
    gap: 0.05,
  },
  // Iron biting on iron and timber: a bright clink, a ring, a knock.
  "grapple.catch": {
    layers: [
      tone("triangle", 2350, 2280, 0.12, 0.28),
      tone("sine", 3720, 3600, 0.18, 0.1, { delay: 0.005 }),
      noise(4200, 3000, 0.03, 0.6, "bandpass", 5),
      tone("sine", 260, 150, 0.08, 0.25),
    ],
    reach: 40,
  },
  "ui.click": { layers: [tone("sine", 880, 880, 0.04, 0.2)], gap: 0.02 },
  "ui.open": { layers: [tone("sine", 520, 780, 0.09, 0.2)] },
  "ui.back": { layers: [tone("sine", 620, 410, 0.09, 0.2)] },
  checkpoint: { layers: chime([659, 880], 0.09, 0.18) },
  objective: { layers: chime([784, 1047], 0.1, 0.2) },
  complete: { layers: chime([523, 659, 784, 1047], 0.13, 0.4) },
  failed: { layers: chime([392, 311, 247], 0.2, 0.45) },
  levelup: { layers: chime([523, 784, 1047, 1319, 1568], 0.09, 0.35) },
  // Melee impacts by weapon and material, blocks and swings (impacts.ts).
  ...impactRecipes,
};
// ---- The bow and its arrows ----------------------------------------------

// What an arrow lands on: the melee materials (impacts.ts), and the open
// ground and water an arrow can reach that a blade cannot.
export const arrowMaterials = [...impactMaterials, "earth", "water"] as const;
export type ArrowMaterial = (typeof arrowMaterials)[number];
// Where an arrow struck: a target (read by materialOf in impacts.ts), the
// player, or a plain box of the world; and the point hit.
export type ArrowStruck = {
  target?: Struck;
  player?: boolean;
  box?: Box;
  at: Point;
};
function hsv(hex: string) {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16) || 0,
    r = ((n >> 16) & 255) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255,
    v = Math.max(r, g, b),
    c = v - Math.min(r, g, b);
  let h = 0;
  if (c)
    h =
      v === r
        ? ((g - b) / c + 6) % 6
        : v === g
          ? (b - r) / c + 2
          : (r - g) / c + 4;
  return { h: h * 60, s: v ? c / v : 0, v };
}
const built: ArrowMaterial[] = ["wood", "stone", "metal"];
// The material an arrow struck, for the sound of the hit. Pure: reads only
// what it is given and the fixed world data (water, lawns, build stock).
export function arrowMaterial(s: ArrowStruck): ArrowMaterial {
  const p = s.at;
  const wet = waterAt(p.x, p.z, p.y);
  if (wet && p.y < wet.surface + 0.05) return "water";
  if (s.player) return playerMaterial;
  if (s.target) return materialOf(s.target);
  const b = s.box;
  if (!b) return "earth";
  if (b.feature === "bot") return "straw";
  // The verdigris landing pads are stuffed canvas.
  if (b.feature === "soft" || b.colour === soft) return "cloth";
  if (b.built)
    return built[materials.findIndex((m) => m.colour === b.colour)] ?? "wood";
  if (metal.includes(b.colour)) return "metal";
  // The ground: turf on the lawns, paving elsewhere.
  if (b.w >= 200 && Math.abs(p.y - (b.y + b.h / 2)) < 0.15)
    return lawns.some((l) => Math.hypot(p.x - l.x, p.z - l.z) < l.r)
      ? "earth"
      : "stone";
  // Timber by its colour (as materials.ts tells oak and planks), leaves
  // and turf by theirs; anything else is stone.
  const { h, s: sat, v } = hsv(b.colour);
  if (h >= 12 && h <= 48 && sat >= 0.26 && sat <= 0.78 && v < 0.86)
    return "wood";
  if (h >= 65 && h <= 165 && sat > 0.15) return "earth";
  return "stone";
}
// The cue an arrow makes on what it struck. A shield is wood to an arrow;
// plate turns a glancing arrow aside with a ricochet; the player gets a
// close thunk of their own.
export function arrowCue(s: ArrowStruck, glancing = false) {
  if (s.player) return "arrow.player";
  const m = arrowMaterial(s);
  if (m === "shield") return "arrow.wood";
  return m === "plate" && glancing ? "arrow.glance" : "arrow." + m;
}
// Draw sounds follow the draw: how strong and how high the creak of the
// limbs is at `k` of a full draw (0 to 1).
export const creak = (k: number) => ({
  gain: 0.3 + 0.5 * k,
  pitch: 0.78 + 0.6 * k,
});
// The release, by how much of the draw's strength went into the arrow: a
// snap shot is lighter and a little higher, a full draw deep and loud.
export const twang = (k: number) => ({
  gain: 0.55 + 0.45 * k,
  pitch: 1.07 - 0.12 * k,
});
// Two close tones beat against each other: the wobble of an arrow shaft
// quivering where it stuck.
const quiver = (hz: number, decay: number, gain: number): Layer[] => [
  tone("triangle", hz, hz * 0.94, decay, gain, { delay: 0.012 }),
  tone("triangle", hz * 1.075, hz * 1.01, decay * 0.92, gain * 0.8, {
    delay: 0.012,
  }),
];
export const archeryRecipes: { [name: string]: Recipe } = {
  // Taking the string: the shooting glove rubs on the string and grip, the
  // fingertips settle and the limbs give a first creak.
  draw: {
    layers: [
      noise(1100, 1500, 0.18, 0.35, "bandpass", 1.2, {
        attack: 0.04,
        vary: 0.1,
      }),
      noise(380, 520, 0.22, 0.6, "bandpass", 9, { attack: 0.08, vary: 0.08 }),
      noise(3500, 2800, 0.06, 0.12, "highpass", 0.7, { attack: 0.02 }),
    ],
    gap: 0.2,
    reach: 20,
  },
  // One grain of the creak of yew limbs bending and the string stretching,
  // played every few ticks through the draw. Grains overlap into one creak
  // that the cue's pitch and gain raise with the draw.
  "bow.creak": {
    layers: [
      noise(420, 470, 0.1, 1, "bandpass", 12, { attack: 0.06, vary: 0.06 }),
      noise(760, 820, 0.08, 0.45, "bandpass", 14, { attack: 0.05, vary: 0.08 }),
      tone("sawtooth", 82, 86, 0.1, 0.05, { cut: 600, attack: 0.06 }),
      noise(1300, 1200, 0.08, 0.12, "bandpass", 1, { attack: 0.05 }),
    ],
    gap: 0.06,
    reach: 20,
  },
  // Held at full draw: a faint, high, long strain of the wood.
  "bow.strain": {
    layers: [
      noise(600, 640, 0.25, 0.6, "bandpass", 16, { attack: 0.1, vary: 0.04 }),
      tone("sawtooth", 110, 112, 0.25, 0.03, { cut: 700, attack: 0.1 }),
      noise(1500, 1400, 0.2, 0.05, "bandpass", 1, { attack: 0.1 }),
    ],
    gap: 0.15,
    reach: 16,
  },
  // Held too long: short, uneven creaks and a shaky glove, wavering.
  "bow.tremble": {
    layers: [
      noise(560, 640, 0.07, 0.7, "bandpass", 14, { attack: 0.04, vary: 0.1 }),
      tone("sawtooth", 108, 116, 0.08, 0.035, { cut: 700, attack: 0.04 }),
      noise(1800, 1500, 0.05, 0.08, "bandpass", 1.5, { attack: 0.02 }),
    ],
    gap: 0.06,
    reach: 16,
  },
  // A draw let down without a shot: the creak falling away.
  "bow.ease": {
    layers: [
      noise(560, 360, 0.25, 0.6, "bandpass", 10, { attack: 0.03 }),
      tone("sawtooth", 100, 78, 0.22, 0.03, { cut: 600, attack: 0.02 }),
      noise(1200, 900, 0.15, 0.12, "bandpass", 1, { attack: 0.03 }),
    ],
    reach: 16,
  },
  // The release: a bright snap of the string off the glove, the low thump
  // of the limbs coming forward, the string's beating thrum, and the
  // fletching hissing away.
  bow: {
    layers: [
      noise(6000, 3500, 0.025, 0.7, "highpass", 0.8),
      tone("triangle", 2300, 1500, 0.03, 0.25),
      tone("sine", 120, 55, 0.12, 0.8),
      noise(500, 300, 0.06, 0.35, "lowpass"),
      tone("triangle", 196, 182, 0.28, 0.22, { delay: 0.005 }),
      tone("triangle", 205, 190, 0.24, 0.12, { delay: 0.005 }),
      noise(2200, 800, 0.16, 0.4, "bandpass", 1.6, {
        attack: 0.015,
        vary: 0.1,
      }),
    ],
    reach: 60,
  },
  // The next arrow pulled from the quiver, just after the release: shafts
  // rattling together, the shaft sliding over the lip and a wooden knock.
  "bow.quiver": {
    layers: [
      noise(3200, 2600, 0.03, 0.4, "bandpass", 5, { delay: 0.14, vary: 0.15 }),
      noise(2400, 2000, 0.03, 0.3, "bandpass", 5, { delay: 0.18, vary: 0.15 }),
      noise(3800, 3300, 0.025, 0.25, "bandpass", 5, {
        delay: 0.23,
        vary: 0.15,
      }),
      noise(2900, 2500, 0.03, 0.18, "bandpass", 5, { delay: 0.27, vary: 0.15 }),
      noise(1600, 2600, 0.16, 0.25, "bandpass", 2, {
        attack: 0.08,
        delay: 0.17,
      }),
      tone("sine", 900, 820, 0.03, 0.12, { delay: 0.2 }),
    ],
    reach: 20,
  },
  // The nock clicking onto the string.
  "bow.nock": {
    layers: [
      noise(5200, 4800, 0.012, 0.5, "bandpass", 4),
      tone("sine", 3400, 3200, 0.02, 0.15),
      tone("triangle", 1500, 1300, 0.025, 0.12, { delay: 0.004 }),
      noise(1800, 1200, 0.04, 0.1, "bandpass", 2, { delay: 0.01 }),
    ],
    gap: 0.05,
    reach: 15,
  },
  // An arrow passing close: a rush of air falling in pitch as it goes by,
  // with the whistle of the fletching.
  "arrow.flyby": {
    layers: [
      noise(1800, 700, 0.22, 0.8, "bandpass", 3, { attack: 0.09, vary: 0.1 }),
      tone("sine", 1300, 820, 0.2, 0.08, { attack: 0.09, vary: 0.05 }),
      noise(4200, 2500, 0.15, 0.25, "highpass", 0.7, { attack: 0.08 }),
    ],
    gap: 0.05,
    reach: 25,
  },
  // Impacts: a short transient, the body of the hit and a tail.
  // Unarmoured flesh: a dull, wet thunk.
  "arrow.flesh": {
    layers: [
      noise(1100, 220, 0.07, 0.9, "lowpass", 1, { vary: 0.1 }),
      tone("sine", 150, 70, 0.09, 0.6),
      noise(2400, 1400, 0.03, 0.2, "bandpass", 2),
    ],
    reach: 45,
  },
  // Padded cloth: duller, with a tear of fibres.
  "arrow.cloth": {
    layers: [
      noise(800, 200, 0.08, 0.85, "lowpass", 1, { vary: 0.1 }),
      tone("sine", 125, 65, 0.09, 0.5),
      noise(3000, 1800, 0.06, 0.3, "bandpass", 1.5, {
        delay: 0.005,
        vary: 0.12,
      }),
    ],
    reach: 45,
  },
  // Hardened leather: a tight thwack.
  "arrow.leather": {
    layers: [
      noise(1600, 700, 0.045, 0.9, "bandpass", 1.4, { vary: 0.1 }),
      tone("sine", 190, 95, 0.07, 0.45),
      noise(700, 250, 0.07, 0.5, "lowpass", 1, { delay: 0.005 }),
    ],
    reach: 45,
  },
  // Mail: a metallic tick, the rings rattling and the blow beneath.
  "arrow.mail": {
    layers: [
      tone("sine", 4300, 4200, 0.035, 0.25, { vary: 0.05 }),
      tone("triangle", 3100, 3000, 0.05, 0.15),
      noise(5200, 4600, 0.025, 0.35, "bandpass", 6, {
        delay: 0.02,
        vary: 0.2,
      }),
      noise(4400, 4000, 0.025, 0.28, "bandpass", 6, {
        delay: 0.045,
        vary: 0.2,
      }),
      noise(5800, 5200, 0.025, 0.2, "bandpass", 6, { delay: 0.07, vary: 0.2 }),
      noise(4800, 4400, 0.03, 0.12, "bandpass", 6, { delay: 0.1, vary: 0.2 }),
      noise(700, 200, 0.07, 0.6, "lowpass"),
      tone("sine", 140, 70, 0.08, 0.35),
    ],
    reach: 50,
  },
  // Plate, struck square: a hard ping and the dent of the bodkin.
  "arrow.plate": {
    layers: [
      noise(7000, 5000, 0.015, 0.6, "highpass", 0.8),
      tone("triangle", 2650, 2600, 0.28, 0.25, { vary: 0.04 }),
      tone("sine", 4100, 4050, 0.2, 0.12, { vary: 0.04 }),
      tone("sine", 1720, 1700, 0.22, 0.1),
      tone("sine", 230, 150, 0.06, 0.35),
    ],
    reach: 55,
  },
  // Plate, struck at a slant: the ping, then the arrow whining away.
  "arrow.glance": {
    layers: [
      noise(7000, 5000, 0.015, 0.6, "highpass", 0.8),
      tone("triangle", 2650, 2600, 0.22, 0.22, { vary: 0.04 }),
      tone("sine", 4100, 4050, 0.16, 0.1, { vary: 0.04 }),
      tone("sine", 2600, 700, 0.4, 0.12, {
        attack: 0.02,
        delay: 0.03,
        vary: 0.08,
      }),
      noise(2600, 900, 0.3, 0.3, "bandpass", 2, { attack: 0.02, delay: 0.02 }),
    ],
    reach: 55,
  },
  // Wood (a shield, crate, barrel, post or plank): a deep thock and the
  // shaft quivering where it stuck.
  "arrow.wood": {
    layers: [
      noise(3000, 2000, 0.012, 0.4, "highpass"),
      tone("sine", 220, 150, 0.09, 0.75, { vary: 0.06 }),
      tone("triangle", 460, 430, 0.05, 0.25),
      noise(900, 550, 0.05, 0.6, "bandpass", 3, { vary: 0.1 }),
      ...quiver(92, 0.45, 0.12),
      tone("sawtooth", 92, 88, 0.35, 0.04, { cut: 500, delay: 0.012 }),
    ],
    reach: 50,
  },
  // Straw (a dummy or a butt): a soft thud, a rustle and a gentle quiver.
  "arrow.straw": {
    layers: [
      noise(500, 150, 0.09, 0.8, "lowpass"),
      tone("sine", 100, 60, 0.08, 0.35),
      noise(3600, 2600, 0.2, 0.3, "highpass", 0.7, {
        attack: 0.015,
        vary: 0.15,
      }),
      noise(1900, 1300, 0.12, 0.2, "bandpass", 1.2, { delay: 0.03 }),
      ...quiver(88, 0.3, 0.06),
    ],
    reach: 40,
  },
  // Stone: a sharp crack of the head, the shaft snapping and splinters.
  "arrow.stone": {
    layers: [
      noise(5000, 3200, 0.02, 0.9, "highpass", 0.8),
      noise(2400, 1100, 0.05, 0.6, "bandpass", 2, { vary: 0.15 }),
      tone("sine", 3100, 2900, 0.02, 0.15, { vary: 0.08 }),
      noise(1300, 900, 0.025, 0.5, "bandpass", 5, { delay: 0.018, vary: 0.15 }),
      noise(4200, 3000, 0.07, 0.25, "highpass", 1, { delay: 0.025 }),
      tone("sine", 300, 180, 0.04, 0.2),
    ],
    reach: 50,
  },
  // Earth or turf: a dull thud as it buries itself, and a short quiver.
  "arrow.earth": {
    layers: [
      noise(420, 120, 0.1, 0.9, "lowpass", 1, { vary: 0.1 }),
      tone("sine", 95, 50, 0.09, 0.55),
      noise(1500, 900, 0.05, 0.15, "bandpass", 1, { delay: 0.01 }),
      ...quiver(85, 0.25, 0.05),
    ],
    reach: 35,
  },
  // Iron: a clank with an inharmonic ring.
  "arrow.metal": {
    layers: [
      noise(4000, 3000, 0.02, 0.6, "highpass"),
      tone("triangle", 880, 860, 0.3, 0.25, { vary: 0.05 }),
      tone("sine", 1410, 1390, 0.25, 0.14),
      tone("square", 620, 600, 0.1, 0.05, { cut: 2000 }),
      tone("sine", 2350, 2330, 0.15, 0.06),
    ],
    reach: 55,
  },
  // Water: a plop, a splash and a bubble.
  "arrow.water": {
    layers: [
      tone("sine", 500, 1400, 0.05, 0.35, { vary: 0.1 }),
      noise(1400, 500, 0.18, 0.45, "bandpass", 1, { delay: 0.005 }),
      tone("sine", 900, 1600, 0.04, 0.12, { delay: 0.06, vary: 0.1 }),
    ],
    reach: 40,
  },
  // Leaded glass: a bright tick and a crackle. The pane's own break follows.
  "arrow.glass": {
    layers: [
      noise(6000, 4500, 0.08, 0.5, "highpass"),
      tone("sine", 3600, 3550, 0.1, 0.12),
    ],
    reach: 45,
  },
  // An arrow hitting the player: close and heavy, a beat after its flyby.
  "arrow.player": {
    layers: [
      noise(5000, 3000, 0.015, 0.35, "highpass", 0.8, { delay: 0.05 }),
      tone("sine", 130, 55, 0.15, 0.85, { delay: 0.05 }),
      noise(1200, 180, 0.11, 1, "lowpass", 1, { delay: 0.05 }),
      noise(2600, 1300, 0.04, 0.3, "bandpass", 2, { delay: 0.05 }),
    ],
  },
};
Object.assign(recipes, archeryRecipes);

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
