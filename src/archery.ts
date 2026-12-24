import type { Combat } from "./combat";
import type { Player } from "./controller";

// Bow handling and the melee parry, kept apart from combat.ts so that the
// numbers and the choice of animation can be read and tested on their own.

// Ticks of holding attack or right mouse with an arrow nocked to reach a
// full draw.
export const fullDraw = 45;
// Held at full draw this long, the arms start to tremble.
export const trembleAfter = 180;
// What a full draw adds over a snap shot: damage, arrow speed and range.
export const drawBonus = { damage: 0.6, speed: 14, range: 0.45 };
export const arrowSpeed = 26;
// How far through the draw the string is, 0 to 1.
export const drawn = (ticks: number) =>
  Math.min(1, Math.max(0, ticks / fullDraw));
// A press this short is a snap shot whatever its exact length, so a click
// looses the same arrow however the frames fell between press and release.
export const snapTicks = 6;
// Damage, speed and range multipliers for an arrow loosed after `ticks` of
// draw. The strength builds from the end of a snap shot to a full draw.
export function release(ticks: number) {
  const k = Math.min(
    1,
    Math.max(0, (ticks - snapTicks) / (fullDraw - snapTicks)),
  );
  return {
    k,
    damage: 1 + drawBonus.damage * k,
    speed: arrowSpeed + drawBonus.speed * k,
    range: 1 + drawBonus.range * k,
    // The follow-through lasts longer after a heavy draw.
    recoil: 8 + Math.round(6 * k),
  };
}
// A swipe with the bow stave at close range, when not aiming.
export const bash = {
  reach: 1.8,
  damage: 10,
  stun: 24,
  ticks: 18,
  cooldown: 26,
  stamina: 7,
};
// Parry: the first ticks of a guard deflect a melee blow. A guard that
// misses locks the next one out of the window for a moment, so spamming
// right mouse does not keep it open.
export const parryWindow = 12,
  parryLockout = 24,
  // Ticks to play the turn-aside after a deflection.
  deflectTicks = 18,
  // After a parry the next light attack is a riposte for bonus damage.
  riposteTicks = 36,
  riposteBonus = 2,
  // How long a parried enemy reels: interrupted and open to the riposte.
  staggerTicks = 48;

type Upper = { upper: string; scrub?: number };
const melee = ["Fists", "Sword", "Dagger"];
// The melee guard and parry. Takes priority over the weapon's own attacks
// for melee weapons, except that a riposte is its own swing.
export function parryUpper(c: Combat): Upper | undefined {
  const name = c.weapon.name;
  if (!melee.includes(name)) return;
  if (c.swing)
    return c.riposting
      ? {
          upper: "riposte" + name,
          scrub: 1 - c.swing / Math.max(c.swing, c.move?.ticks ?? 12),
        }
      : undefined;
  if (c.deflected)
    return {
      upper: "parry" + name,
      scrub: 0.45 + 0.55 * (1 - c.deflected / deflectTicks),
    };
  if (!c.guard) return;
  if (c.guard <= parryWindow)
    return { upper: "parry" + name, scrub: (0.45 * c.guard) / parryWindow };
  // The sword holds its guard two-handed, its own way.
  return { upper: name === "Sword" ? "blockSword" : "block" };
}
// The bow's upper body: a bash, the release, nocking the next arrow, the
// draw and holding it. Nothing to do leaves the bow held ready.
export function bowUpper(c: Combat): Upper | undefined {
  if (c.weapon.mode !== "arrow") return;
  if (c.bash) return { upper: "bowBash", scrub: 1 - c.bash / bash.ticks };
  if (c.recoil)
    return {
      upper: c.loose,
      scrub: 1 - c.recoil / Math.max(c.recoil, c.recoilTicks),
    };
  if (c.reload)
    return {
      upper: "bowNock",
      scrub: 1 - c.reload / Math.max(c.reload, c.nockTicks),
    };
  if (c.draw)
    return c.draw < fullDraw
      ? { upper: "bowDraw", scrub: drawn(c.draw) }
      : {
          // The arms tremble on a long hold, or sooner as stamina fails.
          upper:
            c.draw > trembleAfter || c.sway.yaw || c.sway.pitch
              ? "bowTremble"
              : "bowHold",
        };
}
// Which release clip suits the moment: in the air, on the move, from the
// hip or from a full draw.
export function looseClip(p: Player, k: number) {
  if (!p.grounded) return "bowAirShot";
  if (Math.hypot(p.vx, p.vz) > 1.5) return "bowRunShot";
  return k >= 0.5 ? "bowRelease" : "bowQuickShot";
}
// What the renderer draws on the bow: an arrow on the string whenever one
// is nocked, and how far the string is pulled back.
export function bowString(c: Combat) {
  const arrow =
    c.weapon.mode === "arrow" &&
    c.ammo.loaded > 0 &&
    !c.reload &&
    !c.bash &&
    !c.recoil &&
    // Off the string while the bow goes over the shoulder.
    c.sling.pos < 0.3;
  return { arrow, pull: arrow ? drawn(c.draw) : 0 };
}
// Holding a full draw: the first `comfort` ticks cost nothing, then the
// arms tire and stamina drains by `drain` a tick. Below `shakeBelow` the
// aim wavers, up to `sway` radians as stamina runs out; at none, or after
// `most` ticks at full draw whatever is left, the fingers give and the
// arrow goes by itself, weaker (`damage`) and off the line (`spread`
// radians at most), and stamina waits `wait` seconds before it returns.
export const holdStrain = {
  comfort: 90,
  drain: 0.3,
  most: 600,
  shakeBelow: 40,
  sway: 0.035,
  damage: 0.75,
  spread: 0.03,
  wait: 1.4,
};
// Ticks of the draw spent past the comfortable hold, 0 until then.
export const strained = (ticks: number) =>
  Math.max(0, ticks - fullDraw - holdStrain.comfort);
// How far the aim has wandered off the line after `ticks` of draw with
// `stamina` left, in radians of yaw and pitch: nothing until the hold
// strains and stamina is low, then a tremor growing as it empties.
export function drawSway(ticks: number, stamina: number) {
  if (!strained(ticks) || stamina >= holdStrain.shakeBelow)
    return { yaw: 0, pitch: 0 };
  const low = Math.min(1, Math.max(0, 1 - stamina / holdStrain.shakeBelow)),
    a = holdStrain.sway * low,
    d = ticks;
  return {
    yaw: a * (0.7 * Math.sin(d * 0.37) + 0.3 * Math.sin(d * 1.13 + 2)),
    pitch: a * (0.6 * Math.cos(d * 0.29) + 0.4 * Math.sin(d * 0.91 + 1)),
  };
}
// Whether a draw held `ticks` with `stamina` left gives out this tick.
export const drawGivesOut = (ticks: number, stamina: number) =>
  strained(ticks) > 0 && (stamina <= 0 || ticks - fullDraw >= holdStrain.most);
// Arrows left where they struck: the newest `keep` stay. The arrow is
// `length` from nock to point, and its point goes `depth` into what it
// hit: a body, timber, or the ground and stone. `reach` is how near the
// player must be to pull one out with the collect key, and `grip` how far
// back from the point the hand closes on the shaft to pull it.
export const stuckArrows = {
  keep: 64,
  length: 0.81,
  depth: { body: 0.14, wood: 0.09, hard: 0.05 },
  reach: 1.6,
  grip: 0.3,
};
