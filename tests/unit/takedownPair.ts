import { expect } from "vitest";
import { Combat, weapons } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { move, spawn, type Player } from "../../src/controller";
import { specs, type Style } from "../../src/takedown";
import { clips } from "../../src/clips";
import { sample } from "../../src/animator";
import {
  clutch,
  grips,
  layHands,
  toPlayer,
  weightAt,
  worldOf,
} from "../../src/takedownPose";
import {
  index,
  restPose,
  solve,
  type Solved,
  type Vec,
} from "../../src/skeleton";
import {
  armBones,
  clearance,
  figure,
  figureBody,
  modelBody,
  pressed,
  proceduralBody,
  scaled,
  type Figure,
} from "./pairDepth";

// Test helper for the paired takedowns: each one played through the sim,
// both figures posed as the renderers pose them, and how far either goes
// into the other.

export type Frame = {
  k: number;
  at: { x: number; y: number; z: number; facing: number };
  a: { x: number; y: number; z: number };
  yaw: number;
};
// A takedown played through the sim in the training yard: where the
// player and the target stand every tick of the paired clips.
export function record(style: Style): Frame[] {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c, false, true));
  const p: Player = { ...spawn(), z: -7.25 };
  const [guard, civilian, ...rest] = patrol.agents;
  const put = (a: typeof guard, x: number, z: number, yaw: number) => {
    a.pos = { x, y: 0, z };
    a.points.splice(0, a.points.length, { ...a.pos }, { ...a.pos });
    a.yaw = yaw;
    Object.assign(a.target.body, { x, y: 0.91, z });
  };
  rest.forEach((a, i) => put(a, 40 + i * 6, 40, 0));
  if (style === "pommel" || style === "sleeper") {
    put(guard, 30, 30, 0);
    put(civilian, 0, -9, Math.PI);
  }
  const weapon =
    style === "dagger"
      ? "Dagger"
      : style === "sword" || style === "pommel"
        ? "Sword"
        : "Fists";
  const slot = weapons.findIndex((w) => w.name === weapon);
  c.bag[slot].owned = true;
  c.equip(slot);
  c.cooldown = 0;
  if (style === "aerial")
    Object.assign(p, { grounded: false, y: 2, z: -8.4, vy: -3 });
  const tick = (keys: string[] = []) => {
    const held = new Set(keys);
    move(p, patrol.takedowns.filter(held), Math.PI, false);
    c.step(p, held, Math.PI, 0, p);
  };
  tick(["KeyJ"]);
  expect(patrol.takedowns.active?.style).toBe(style);
  const frames: Frame[] = [];
  for (let i = 0; i < 400 && patrol.takedowns.busy; i++) {
    tick();
    const t = patrol.takedowns.active;
    if (!t) break;
    const k = t.tick - 1 - t.close;
    if (k >= 0)
      frames.push({ k, at: { ...t.at }, a: { ...t.a.pos }, yaw: t.yaw });
  }
  return frames;
}
// Both figures posed for a frame, the player's hands laid on the target
// and the target's on the player, and each one's space into the other's.
export function posed(style: Style, f: Frame, player: Figure, victim: Figure) {
  const spec = specs[style],
    prig = player.body.rig,
    vrig = victim.body.rig;
  const step = Math.min(1, f.k / spec.ticks);
  const vpose = sample(clips[spec.victim], step, vrig, restPose());
  const ppose = sample(clips[spec.player], step, prig, restPose());
  const toP = (v: Vec) => toPlayer(f.at, worldOf(v, f.a, f.yaw));
  const toV = (v: Vec) =>
    toPlayer({ ...f.a, facing: f.yaw }, worldOf(v, f.at, f.at.facing));
  layHands(prig, ppose, style, step, solve(vrig, vpose), toP);
  const ps = solve(prig, ppose);
  clutch(vrig, vpose, style, step, ps, toV);
  const vs = solve(vrig, vpose);
  return { step, ps, vs, toP, toV };
}
// The deepest either figure goes into the other through a takedown, every
// `every`th tick: the body, and the hands and forearms.
export function measure(
  style: Style,
  frames: Frame[],
  player: Figure,
  victim: Figure,
  every = Number(process.env.TD_EVERY ?? 3),
) {
  const worst = {
    body: -1,
    grip: -1,
    step: 0,
    where: "",
    gripStep: 0,
    // The least air between the bodies while the hands are on (see space).
    air: { gap: Infinity, step: 0, where: [-1, -1] as number[] },
  };
  for (const f of frames) {
    if (f.k % every && f.k !== frames[frames.length - 1].k) continue;
    const { step, ps, vs, toP, toV } = posed(style, f, player, victim);
    const pv = pressed(player, ps, toV, victim, vs),
      vp = pressed(victim, vs, toP, player, ps);
    for (const [d, who] of [
      [pv, "player>target"],
      [vp, "target>player"],
    ] as const) {
      if (d.body > worst.body) {
        worst.body = d.body;
        worst.step = step;
        worst.where = who + " " + d.bodyAt.join(">");
      }
      if (d.grip > worst.grip) {
        worst.grip = d.grip;
        worst.gripStep = step;
      }
    }
    if (f.k % every || !handsOn(style, step)) continue;
    const c = airOf(style, player, ps, toV, victim, vs);
    if (c.gap < worst.air.gap) worst.air = { gap: c.gap, step, where: c.at };
  }
  return worst;
}
// Whether the player's hands are on the target at clip progress `step`:
// any grip laying a hand on a spot of it at least half in.
export const handsOn = (style: Style, step: number) =>
  grips[style].some((g) => g.spot && weightAt(g.weight, step) >= 0.5);
// The aerial's knee on the back does the work there, as the hands do.
const working: { [s in Style]?: Set<number> } = {
  aerial: new Set([
    ...armBones,
    index.RightUpperLeg,
    index.RightLowerLeg,
    index.RightFoot,
  ]),
};
// The least air between the two bodies, arms left out (and the aerial's
// kneeling leg).
const airOf = (
  style: Style,
  player: Figure,
  ps: Solved,
  toV: (v: Vec) => Vec,
  victim: Figure,
  vs: Solved,
) =>
  clearance(player, ps, toV, victim, vs, working[style] ?? armBones, armBones);
// The figures each role wears (src/patrolVisuals.ts), and the player's.
const roles = {
  Guard: { model: "ranger", height: 1.81, shoulders: 1, wear: [] },
  Melee: { model: "ranger", height: 1.86, shoulders: 1.08, wear: [] },
  Elite: { model: "ranger", height: 1.96, shoulders: 1.16, wear: [] },
  Archer: { model: "rangerf", height: 1.76, shoulders: 0.96, wear: ["hood"] },
} as const;
const folk = [
  { model: "peasant", wear: ["hair", "beard"], outfit: 0 },
  { model: "peasantf", wear: ["hair"], outfit: 1 },
] as const;
export type Pair = { name: string; player: Figure; victim: Figure };
export function pairs(stride = 3) {
  const ranger = figure(modelBody("ranger"), stride),
    procedural = figure(figureBody(), stride);
  const hostile: Pair[] = Object.entries(roles).flatMap(([role, r]) => [
    {
      name: role + " " + r.model,
      player: ranger,
      victim: figure(
        scaled(modelBody(r.model, undefined, [...r.wear]), r.height),
        stride,
      ),
    },
    {
      name: role + " procedural",
      player: procedural,
      victim: figure(
        proceduralBody(r.height, r.shoulders, role as keyof typeof roles),
        stride,
      ),
    },
  ]);
  const civil: Pair[] = folk.flatMap((t) => [
    {
      name: "Civilian " + t.model,
      player: ranger,
      victim: figure(
        scaled(modelBody(t.model, undefined, [...t.wear]), 1.68),
        stride,
      ),
    },
    {
      name: "Civilian procedural " + t.outfit,
      player: procedural,
      victim: figure(proceduralBody(1.68, 0.92, t.outfit), stride),
    },
  ]);
  return { hostile, civil, all: [...hostile, ...civil] };
}
