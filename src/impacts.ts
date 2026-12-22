import type { Layer, Recipe } from "./sound";

// Melee impact sounds, chosen by what is struck and what strikes it. The
// choice is made here, without touching the audio device; the recipes are
// merged into the sound table in sound.ts.

// What a blow lands on.
export const impactMaterials = [
  "flesh",
  "cloth",
  "leather",
  "mail",
  "plate",
  "shield",
  "straw",
  "wood",
  "stone",
  "metal",
  "glass",
] as const;
export type Material = (typeof impactMaterials)[number];
// What lands it.
export type Blow = "fist" | "kick" | "blade" | "dagger";

// The parts of a target the material is read from: its kind, a patrol
// agent's role, a prop's note, a built piece's material index, and whether
// a shield is turned towards the blow.
export type Struck = {
  kind: "bot" | "crate" | "structure" | "npc" | "prop";
  role?: string;
  note?: string;
  mat?: number;
  shielded?: boolean;
};
// Patrol roles by their outfits (src/figure.ts): the watch in mail, the
// man-at-arms in a gambeson behind a round shield, the elite in plate, the
// archer in leather, townsfolk in linen and wool.
const roleMaterial: { [role: string]: Material } = {
  Guard: "mail",
  Melee: "cloth",
  Elite: "plate",
  Archer: "leather",
  Civilian: "cloth",
  // The city watch wear the watch's mail under their tabards.
  Watchman: "mail",
};
// Built pieces by their material index in catalog.ts.
const builtMaterial: Material[] = ["wood", "stone", "metal"];
// The hero wears a leather jerkin under the cloak.
export const playerMaterial: Material = "leather";

export function materialOf(t: Struck): Material {
  switch (t.kind) {
    case "npc":
      if (t.shielded) return "shield";
      return roleMaterial[t.role ?? ""] ?? "flesh";
    // Training dummies and the archery butts are bound straw.
    case "bot":
    case "crate":
      return "straw";
    case "prop":
      return t.note === "Glass shattered" ? "glass" : "wood";
    case "structure":
      return builtMaterial[t.mat ?? 0] ?? "wood";
  }
}

// Whether a man-at-arms' shield, on the left forearm and raised when not
// swinging or reeling, faces a blow from `from`: within 60 degrees of the
// way the agent faces.
export function shieldFaces(
  yaw: number,
  at: { x: number; z: number },
  from: { x: number; z: number },
  busy: boolean,
) {
  if (busy) return false;
  const dx = from.x - at.x,
    dz = from.z - at.z,
    d = Math.hypot(dx, dz);
  if (d < 1e-6) return false;
  return (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d > 0.5;
}

// The blow a weapon and limb land: kicks are kicks whatever is carried.
export function blowOf(weapon: string, limb?: string): Blow {
  if (limb === "footL" || limb === "footR") return "kick";
  return weapon === "Sword" ? "blade" : weapon === "Dagger" ? "dagger" : "fist";
}
// Moves that land harder than the rest sound heavier: hooks, uppercuts,
// haymakers and hammer fists, the spinning, flying and axe kicks, and the
// big sword and dagger moves.
const heavyClip =
  /Hook|Uppercut|Haymaker|Backfist|Hammer|Roundhouse|SpinKick|FlyingKick|AirKick|AxeKick|SideKick|Cleave|Overhead|Chop|Plunge|Slash3|Double|Spin|Drop|Gut/;
export const heavyBlow = (clip = "", heavy = false) =>
  heavy || heavyClip.test(clip);

// The sound of `blow` on `material`, and how loud. Fists on armour are dull
// and quieter; a dagger rings less than a sword.
export function impactCue(
  blow: Blow,
  material: Material,
  heavy = false,
): { name: string; gain: number } {
  const g = heavy ? 1.15 : 1,
    at = (name: string, gain = 1) => ({
      name: "melee." + name,
      gain: gain * g,
    });
  if (material === "glass") return at("tink.glass", 0.8);
  if (blow === "fist" || blow === "kick") {
    const kick = blow === "kick",
      soft = kick ? 1 : 0.7;
    switch (material) {
      case "mail":
        return at("knock.mail", soft);
      case "plate":
      case "metal":
        return at("knock.plate", soft);
      case "shield":
      case "wood":
        return kick
          ? at("boom.shield", material === "wood" ? 0.8 : 1)
          : at("knock.wood");
      case "straw":
        return at("thump.straw", kick ? 1 : 0.8);
      case "stone":
        return at("knock.stone", soft);
      default:
        if (kick) return at(heavy ? "kick.heavy" : "kick");
        if (heavy) return at("punch.heavy");
        return at(material === "leather" ? "punch.leather" : "punch");
    }
  }
  const dagger = blow === "dagger",
    armour = dagger ? 0.75 : 1;
  switch (material) {
    case "mail":
    case "plate":
    case "shield":
    case "straw":
    case "wood":
    case "stone":
    case "metal":
      return at("blade." + material, material === "straw" ? 1 : armour);
    default:
      if (dagger) return at("stab");
      if (heavy) return at("slice.heavy");
      return at(material === "leather" ? "slice.leather" : "slice");
  }
}

// A blow met by the player's guard. `arms` is what the attacker swung:
// steel for the patrol's swords, straw for a training dummy's arm.
export function guardCue(
  weapon: string,
  parry: boolean,
  arms: "steel" | "straw" = "steel",
) {
  if (weapon === "Fists") return parry ? "deflect" : "block";
  if (arms === "straw") return "melee.blade.straw";
  if (weapon === "Dagger")
    return parry ? "melee.clang.light" : "melee.block.dagger";
  return parry ? "clang" : "melee.block.steel";
}
// The swish of a move with no sound of its own.
export function swingCue(weapon: string, limb: string, heavy: boolean) {
  if (heavy) return "swingHeavy";
  if (limb === "footL" || limb === "footR") return "melee.whoosh.kick";
  return weapon === "Dagger"
    ? "melee.whip"
    : weapon === "Fists"
      ? "melee.whip.fist"
      : "whoosh";
}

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
// Every layer moves by its own amount each play, so the balance of a
// sound's layers shifts a little as well as its pitch.
const varied = (layers: Layer[], vary: number) =>
  layers.map((l) => ({ vary, ...l }));
// Layers are written transient first, then body, then tail. `vary` gives
// each play its own small spread of pitch, level and timing.
const hit = (layers: Layer[], reach = 45, vary = 0.08): Recipe => ({
  layers: varied(layers, vary),
  reach,
  gap: 0.02,
});
export const impactRecipes: { [name: string]: Recipe } = {
  // A fist on flesh or cloth: a slap of the glove, a meaty thud under it.
  "melee.punch": hit([
    noise(2400, 1400, 0.025, 0.5, "bandpass", 0.9),
    noise(600, 150, 0.09, 0.9, "lowpass"),
    tone("sine", 120, 58, 0.1, 0.55),
  ]),
  // A gloved fist on a leather jerkin: a sharper, drier slap.
  "melee.punch.leather": hit([
    noise(3000, 1800, 0.03, 0.7, "bandpass", 1.4),
    noise(520, 160, 0.08, 0.8, "lowpass"),
    tone("sine", 135, 66, 0.08, 0.45),
  ]),
  // Hooks, uppercuts and haymakers: a crunch over a deeper thump.
  "melee.punch.heavy": hit(
    [
      noise(2200, 1300, 0.03, 0.55, "bandpass", 1),
      noise(1600, 900, 0.05, 0.45, "bandpass", 2, { delay: 0.008 }),
      noise(700, 120, 0.14, 1, "lowpass"),
      tone("sine", 95, 42, 0.16, 0.75),
    ],
    50,
  ),
  // A boot in the body: deeper than a fist, with a scuff of leather.
  "melee.kick": hit([
    noise(1500, 900, 0.04, 0.35, "bandpass", 1.2),
    noise(450, 100, 0.13, 1, "lowpass"),
    tone("sine", 90, 42, 0.15, 0.8),
  ]),
  // Spinning and flying kicks: a heavy, cracking thump and a flap of cloth.
  "melee.kick.heavy": hit(
    [
      noise(1800, 700, 0.05, 0.5, "bandpass", 1.5),
      noise(600, 90, 0.2, 1.1, "lowpass"),
      tone("sine", 75, 34, 0.24, 0.95),
      noise(900, 500, 0.12, 0.25, "bandpass", 1, { delay: 0.03 }),
    ],
    55,
  ),
  // A fist or boot on mail: a dull blow and the rings shaken in it.
  "melee.knock.mail": hit([
    noise(450, 150, 0.08, 0.7, "lowpass"),
    tone("sine", 140, 80, 0.08, 0.4),
    noise(5200, 4600, 0.09, 0.18, "bandpass", 5, { delay: 0.01 }),
    noise(4300, 3900, 0.07, 0.12, "bandpass", 5, { delay: 0.035 }),
  ]),
  // A fist or boot on plate: a hollow knock, no bright ring.
  "melee.knock.plate": hit([
    noise(900, 300, 0.05, 0.6, "lowpass"),
    tone("sine", 110, 70, 0.06, 0.35),
    tone("triangle", 420, 400, 0.12, 0.18),
    tone("sine", 240, 230, 0.15, 0.2),
  ]),
  // A fist on wood: a short, boxy knock.
  "melee.knock.wood": hit([
    noise(1300, 600, 0.02, 0.45, "bandpass", 1.5),
    noise(700, 500, 0.07, 0.7, "bandpass", 4),
    tone("sine", 200, 160, 0.09, 0.35),
  ]),
  // On stone: a dead thud and a little grit.
  "melee.knock.stone": hit([
    noise(1800, 1200, 0.02, 0.3, "bandpass", 2),
    noise(500, 150, 0.05, 0.8, "lowpass"),
    tone("sine", 130, 90, 0.05, 0.3),
  ]),
  // Into a shield or a barrel: a wooden boom with the board ringing.
  "melee.boom.shield": hit(
    [
      noise(1200, 300, 0.03, 0.6, "lowpass"),
      noise(500, 320, 0.14, 0.7, "bandpass", 3),
      tone("sine", 120, 85, 0.3, 0.7),
      tone("triangle", 240, 210, 0.18, 0.25),
    ],
    55,
  ),
  // A training dummy or a butt: a dull, soft thump and the straw rustling.
  "melee.thump.straw": hit([
    noise(380, 120, 0.1, 1.1, "lowpass"),
    tone("sine", 100, 60, 0.08, 0.5),
    noise(4000, 2800, 0.18, 0.22, "highpass", 0.7, {
      attack: 0.01,
      delay: 0.02,
    }),
    noise(2400, 1500, 0.12, 0.15, "bandpass", 1, { delay: 0.04 }),
  ]),
  // A sword through cloth and flesh: a thwack and a short, wet tear.
  "melee.slice": hit([
    noise(1500, 300, 0.04, 0.8, "lowpass"),
    noise(3200, 1200, 0.11, 0.55, "bandpass", 2),
    noise(900, 400, 0.08, 0.45, "bandpass", 3, { delay: 0.015 }),
    tone("sine", 150, 80, 0.07, 0.4),
  ]),
  // On leather: the blade snaps against the hide.
  "melee.slice.leather": hit([
    noise(1800, 400, 0.05, 0.85, "lowpass"),
    noise(2200, 1400, 0.06, 0.5, "bandpass", 2.5),
    noise(3500, 1500, 0.07, 0.3, "bandpass", 2, { delay: 0.01 }),
    tone("sine", 170, 90, 0.06, 0.4),
  ]),
  // A cleave or a chop: longer and lower, a heavy blow under the cut.
  "melee.slice.heavy": hit(
    [
      noise(1200, 150, 0.12, 1, "lowpass"),
      noise(2800, 700, 0.16, 0.6, "bandpass", 1.6),
      noise(700, 300, 0.12, 0.5, "bandpass", 3, { delay: 0.02 }),
      tone("sine", 110, 45, 0.16, 0.7),
    ],
    50,
  ),
  // A dagger going in: a quick, wet puncture.
  "melee.stab": hit([
    noise(2600, 900, 0.07, 0.7, "bandpass", 3),
    noise(700, 250, 0.06, 0.8, "lowpass", 1, { delay: 0.015 }),
    noise(1100, 500, 0.05, 0.3, "bandpass", 4, { delay: 0.03 }),
  ]),
  // A blade on mail: a gritty rattle of rings over the blow.
  "melee.blade.mail": hit(
    [
      noise(4500, 3500, 0.02, 0.5, "highpass", 0.8),
      noise(900, 250, 0.06, 0.55, "lowpass"),
      tone("sine", 160, 90, 0.06, 0.3),
      noise(5200, 4800, 0.06, 0.35, "bandpass", 6),
      noise(3900, 3600, 0.06, 0.3, "bandpass", 6, { delay: 0.018 }),
      noise(6400, 5800, 0.08, 0.22, "bandpass", 6, { delay: 0.04 }),
      noise(4700, 4300, 0.07, 0.15, "bandpass", 6, { delay: 0.065 }),
    ],
    50,
  ),
  // A blade on plate: a bright clang and an inharmonic, decaying ring.
  "melee.blade.plate": hit(
    [
      noise(6000, 4000, 0.03, 0.7, "highpass"),
      noise(800, 250, 0.06, 0.5, "lowpass"),
      tone("triangle", 1180, 1165, 0.55, 0.22),
      tone("sine", 2470, 2450, 0.42, 0.14),
      tone("sine", 3710, 3690, 0.3, 0.09),
      tone("sine", 5230, 5200, 0.18, 0.05),
    ],
    60,
    0.1,
  ),
  // A blade on a wooden shield: a deep thock and a splintering crack.
  "melee.blade.shield": hit(
    [
      noise(1400, 350, 0.04, 0.8, "lowpass"),
      noise(650, 420, 0.12, 0.75, "bandpass", 4),
      tone("sine", 180, 130, 0.12, 0.45),
      noise(3500, 2500, 0.05, 0.35, "highpass", 0.8, { delay: 0.012 }),
      noise(2200, 1600, 0.04, 0.25, "bandpass", 3, { delay: 0.03 }),
    ],
    55,
  ),
  // A blade in straw: a soft thump, a dry swish and the straw rustling.
  "melee.blade.straw": hit([
    noise(420, 130, 0.09, 1.1, "lowpass"),
    noise(3000, 1800, 0.08, 0.25, "bandpass", 1.5),
    noise(4200, 3000, 0.2, 0.25, "highpass", 0.7, {
      attack: 0.01,
      delay: 0.02,
    }),
    noise(2400, 1500, 0.12, 0.15, "bandpass", 1, { delay: 0.05 }),
  ]),
  // A blade biting into timber.
  "melee.blade.wood": hit([
    noise(1600, 400, 0.03, 0.7, "lowpass"),
    noise(900, 600, 0.09, 0.8, "bandpass", 3),
    tone("sine", 220, 170, 0.08, 0.3),
    noise(3000, 2400, 0.03, 0.25, "highpass", 1, { delay: 0.01 }),
  ]),
  // A blade on stone: a chink and grit.
  "melee.blade.stone": hit([
    noise(5000, 3500, 0.03, 0.6, "highpass"),
    tone("triangle", 2900, 2800, 0.09, 0.12),
    noise(1800, 900, 0.06, 0.45, "bandpass", 1.5),
    noise(600, 200, 0.04, 0.4, "lowpass"),
  ]),
  // A blade on a built metal piece: a lower, duller clank than plate.
  "melee.blade.metal": hit(
    [
      noise(5000, 3500, 0.03, 0.5, "highpass"),
      noise(900, 250, 0.05, 0.5, "lowpass"),
      tone("triangle", 640, 620, 0.3, 0.22),
      tone("sine", 1530, 1510, 0.25, 0.12),
    ],
    55,
  ),
  // Anything on a pane of glass: a light tink.
  "melee.tink.glass": hit([
    noise(6000, 5000, 0.02, 0.4, "highpass"),
    tone("sine", 3800, 3780, 0.12, 0.12),
  ]),
  // A sword blow met by the player's sword in a block: steel on steel,
  // duller and shorter than a parry, the weight of it through the arm.
  "melee.block.steel": hit(
    [
      noise(3200, 2200, 0.025, 0.35, "highpass"),
      noise(900, 300, 0.07, 0.7, "lowpass"),
      tone("triangle", 980, 960, 0.28, 0.2),
      tone("sine", 1650, 1630, 0.22, 0.1),
      noise(2600, 1500, 0.1, 0.2, "bandpass", 3, { delay: 0.01 }),
    ],
    55,
  ),
  // The same met by a dagger: lighter and higher.
  "melee.block.dagger": hit(
    [
      noise(5500, 4000, 0.025, 0.45, "highpass"),
      noise(900, 300, 0.06, 0.55, "lowpass"),
      tone("triangle", 1500, 1480, 0.2, 0.15),
    ],
    50,
  ),
  // A dagger parry: a bright, short ring and a scrape.
  "melee.clang.light": hit(
    [
      noise(7000, 5000, 0.025, 0.6, "highpass"),
      tone("triangle", 2100, 2080, 0.4, 0.2),
      tone("sine", 3300, 3280, 0.3, 0.12),
      noise(6000, 3500, 0.09, 0.2, "bandpass", 4, { delay: 0.01 }),
    ],
    55,
  ),
  // The riposte: the blade sliding off the other with a rising ring.
  "melee.schwing": {
    layers: varied(
      [
        noise(2500, 6500, 0.18, 0.35, "bandpass", 6, { attack: 0.03 }),
        tone("triangle", 1750, 1900, 0.3, 0.07, { attack: 0.03 }),
        tone("sine", 2600, 3100, 0.35, 0.08, { attack: 0.04 }),
      ],
      0.05,
    ),
  },
  // Swings: a dagger's quick whip, a fist's short puff of air and a kick's
  // lower rush of a leg and a skirt.
  "melee.whip": {
    layers: varied(
      [noise(1200, 3600, 0.07, 0.8, "bandpass", 3, { attack: 0.03 })],
      0.08,
    ),
  },
  "melee.whip.fist": {
    layers: varied(
      [noise(500, 1400, 0.06, 0.8, "bandpass", 1.6, { attack: 0.025 })],
      0.08,
    ),
  },
  "melee.whoosh.kick": {
    layers: varied(
      [
        noise(350, 1100, 0.12, 0.8, "bandpass", 1.4, { attack: 0.05 }),
        noise(260, 200, 0.1, 0.3, "lowpass", 1, { attack: 0.04 }),
      ],
      0.08,
    ),
  },
};
