import type { GameEvent } from "./catalog";
import { districtSpawn, landmarks } from "./district";
import { ids } from "./inventory";
import { challenges } from "./challenges";
import { leewardChallenges } from "./leewardChallenges";
import { witchMissions } from "./witch";
import { huntChallenges } from "./huntChallenges";

export type Mode =
  "yard" | "range" | "workshop" | "depot" | "patrol" | "city" | "stealth";
// What an objective listens for. Positions are metres in world space.
type Trigger =
  | { on: "reach"; x: number; z: number; y?: number; radius?: number }
  | { on: "height"; above: number; built?: boolean }
  | { on: "state"; states: string[] }
  | { on: "defeat"; target: "hostile" | "bot" | "prop" }
  | { on: "takedown"; method?: string }
  | { on: "collect"; item: number }
  | { on: "build"; plan?: number; material?: number }
  | { on: "distract" }
  | { on: "deliver" }
  // The city's challenges (src/challenges.ts). `use`: the interact key
  // pressed at a spot or beside a named actor, optionally crouched, unseen
  // by the watch and guards, or with a weapon drawn. `down`: the named actors
  // defeated or taken down, by anyone. `escort`: a named actor brought
  // within reach of a spot. `wait`: the stage held for a time.
  | {
      on: "use";
      x: number;
      z: number;
      y?: number;
      radius?: number;
      actor?: string;
      verb: string;
      crouch?: boolean;
      unseen?: boolean;
      armed?: boolean;
      // Something handed over there, taken from the pack.
      brings?: { id: number; qty: number };
    }
  | { on: "down"; actors: string[] }
  | { on: "escort"; actor: string; x: number; z: number; radius?: number }
  | { on: "wait"; seconds: number }
  // A wild animal brought down and taken up (src/hunt.ts), of a kind, or
  // cleanly. `hold`: so many of something in the pack, however come by.
  | { on: "hunt"; tribe?: string; clean?: boolean }
  | { on: "hold"; item: number };
export type Objective = Trigger & {
  text: string;
  count?: number;
  // Required objectives unlock stage by stage. Side objectives are optional.
  stage?: number;
  side?: boolean;
  bonus?: number;
  checkpoint?: boolean;
  // Objectives of one stage that carry a branch are alternatives: finishing
  // either settles the stage, and the branch taken is the mission's choice.
  // Each may pay its own silver and move the player's standing.
  branch?: "good" | "bad";
  silver?: number;
  renown?: number;
  infamy?: number;
};
export type Failure = "detected" | "civilian";
export type Mission = {
  id: string;
  name: string;
  kind: "Main" | "Side";
  category: string;
  brief: string;
  mode: Mode;
  objectives: Objective[];
  seconds?: number;
  fail?: Failure[];
  xp: number;
  requires?: string;
  // Named actors who must not fall: the mission fails if any is defeated.
  keep?: string[];
};
// Where the city's challenge actors stand this tick (src/challengeWorld.ts).
export type ActorFact = { x: number; y: number; z: number; down: boolean };
export type Facts = {
  x: number;
  y: number;
  z: number;
  state: string;
  grounded: boolean;
  built: boolean;
  detected: boolean;
  civilianHurt: boolean;
  // For the city's challenges, all optional: the interact key pressed this
  // tick, crouched, seen by the watch or a guard, a weapon drawn, and the
  // challenge actors by name.
  pressed?: boolean;
  crouched?: boolean;
  seen?: boolean;
  armed?: boolean;
  actors?: { [tag: string]: ActorFact };
  // How many of an item the player has on them.
  held?: (id: number) => number;
};
const place = (name: string) => {
  const l = landmarks.find((l) => l.name === name)!;
  return { x: l.x, z: l.z, y: (l as { height?: number }).height };
};
export const missions: Mission[] = [
  {
    id: "first-run",
    name: "Rooftop circuit",
    kind: "Main",
    category: "Parkour challenge",
    brief:
      "Run the yard course. Hold W + E to pull onto the roof steps, swing from the high bar, cross the beam and land in the teal pad.",
    mode: "yard",
    seconds: 150,
    xp: 150,
    objectives: [
      {
        on: "state",
        states: ["Mantle", "RunMantle"],
        text: "Mantle onto the roof steps",
      },
      {
        on: "state",
        states: ["Swing", "LedgeSwing"],
        text: "Swing from the high bar",
        stage: 1,
      },
      {
        on: "state",
        states: ["Balance"],
        text: "Cross the narrow beam",
        stage: 2,
        checkpoint: true,
      },
      {
        on: "state",
        states: ["SoftLanding"],
        text: "Drop into the teal landing pad",
        stage: 3,
      },
      {
        on: "state",
        states: ["Dive"],
        text: "Dive from the beam with V",
        side: true,
        bonus: 50,
      },
    ],
  },
  {
    id: "range-clear",
    name: "Clear the range",
    kind: "Main",
    category: "Enemy elimination",
    brief:
      "Three training bots hold the combat range. Put all of them down with the bow, a blade or a bomb.",
    mode: "range",
    xp: 150,
    requires: "first-run",
    objectives: [
      {
        on: "defeat",
        target: "bot",
        count: 3,
        text: "Defeat the training bots",
      },
      {
        on: "collect",
        item: 2,
        text: "Retrieve the dagger from the rack",
        side: true,
        bonus: 40,
      },
    ],
  },
  {
    id: "supply-run",
    name: "Stock the depot",
    kind: "Main",
    category: "Resource gathering",
    brief:
      "Harvest the three material piles at the supply depot with G until the quotas are met.",
    mode: "depot",
    xp: 150,
    requires: "range-clear",
    objectives: [
      { on: "collect", item: ids.wood, count: 24, text: "Gather wood" },
      { on: "collect", item: ids.stone, count: 18, text: "Gather stone" },
      { on: "collect", item: ids.metal, count: 12, text: "Gather metal" },
      {
        on: "collect",
        item: ids.medkit,
        text: "Open the supply chest",
        side: true,
        bonus: 40,
      },
    ],
  },
  {
    id: "watchtower",
    name: "Raise a watchtower",
    kind: "Main",
    category: "Construction challenge",
    brief:
      "Build upwards in the construction yard, then stand on your own work at least six metres above the ground. Press 6 for platforms and Page Up to stack.",
    mode: "workshop",
    xp: 200,
    requires: "supply-run",
    objectives: [
      { on: "build", count: 3, text: "Place structure pieces" },
      {
        on: "height",
        above: 6,
        built: true,
        text: "Stand on your structure, 6 m up",
        stage: 1,
      },
      {
        on: "build",
        material: 1,
        text: "Build one piece from stone",
        side: true,
        bonus: 50,
      },
    ],
  },
  {
    id: "silent-blade",
    name: "Silent blade",
    kind: "Main",
    category: "Stealth objective",
    brief:
      "Take down the yard guard without any hostile engaging you, then slip away to the south fence. Hold C in the shrubs and press J behind the guard.",
    mode: "stealth",
    fail: ["detected"],
    xp: 250,
    requires: "watchtower",
    objectives: [
      {
        on: "takedown",
        text: "Take down a guard unseen",
        checkpoint: true,
      },
      {
        on: "reach",
        x: 5,
        z: -24,
        radius: 3,
        text: "Extract at the south fence",
        stage: 1,
      },
      {
        on: "distract",
        text: "Send a distraction with N",
        side: true,
        bonus: 40,
      },
    ],
  },
  {
    id: "district-sweep",
    name: "Sweep the district",
    kind: "Main",
    category: "Timed elimination",
    brief:
      "Four hostiles patrol the yard. Defeat them all inside five minutes and leave the civilian unharmed.",
    mode: "patrol",
    seconds: 300,
    fail: ["civilian"],
    xp: 300,
    requires: "silent-blade",
    objectives: [
      {
        on: "defeat",
        target: "hostile",
        count: 4,
        text: "Defeat the hostiles",
      },
      {
        on: "takedown",
        text: "Finish one with a takedown",
        side: true,
        bonus: 60,
      },
    ],
  },
  {
    id: "market-survey",
    name: "Survey the market",
    kind: "Main",
    category: "Exploration and discovery",
    brief:
      "Walk the city's central route. Find the Spice Market, cross the Skywalk six metres up and reach the Exchange Hall.",
    mode: "city",
    xp: 250,
    requires: "district-sweep",
    objectives: [
      {
        on: "reach",
        ...place("Spice Market"),
        radius: 4,
        text: "Discover the Spice Market",
        checkpoint: true,
      },
      {
        on: "reach",
        ...place("Skywalk"),
        radius: 4,
        text: "Cross the Skywalk",
        checkpoint: true,
      },
      {
        on: "reach",
        ...place("Exchange Hall"),
        radius: 4,
        text: "Discover the Exchange Hall",
        checkpoint: true,
      },
      {
        on: "reach",
        ...place("Bell Court"),
        radius: 5,
        text: "Scout Bell Court",
        side: true,
        bonus: 50,
      },
    ],
  },
  {
    id: "gate-breach",
    name: "Exchange run",
    kind: "Main",
    category: "Retrieval and extraction",
    brief:
      "Break the market patrol, recover the medical supplies from the Exchange Hall chest and carry them back to the south entrance. The civilian must not be harmed.",
    mode: "city",
    fail: ["civilian"],
    xp: 350,
    requires: "market-survey",
    objectives: [
      {
        on: "defeat",
        target: "hostile",
        count: 2,
        text: "Defeat hostiles",
        checkpoint: true,
      },
      {
        on: "collect",
        item: ids.bandage,
        count: 2,
        text: "Recover bandages from the Exchange chest",
        stage: 1,
        checkpoint: true,
      },
      {
        on: "reach",
        x: districtSpawn.x,
        z: districtSpawn.z,
        radius: 3,
        text: "Extract at the south entrance",
        stage: 2,
      },
      {
        on: "takedown",
        text: "Use a stealth takedown",
        side: true,
        bonus: 60,
      },
    ],
  },
  {
    id: "courier",
    name: "Roof courier",
    kind: "Side",
    category: "Timed item retrieval",
    brief:
      "A metal cache sits on the east roof, four metres up. Take the stairs, collect it with G and be back at the start line within ninety seconds.",
    mode: "yard",
    seconds: 90,
    xp: 200,
    requires: "first-run",
    objectives: [
      {
        on: "collect",
        item: ids.metal,
        count: 24,
        text: "Collect the roof cache",
        checkpoint: true,
      },
      {
        on: "reach",
        x: 0,
        z: -2,
        radius: 2.5,
        text: "Return to the start line",
        stage: 1,
      },
    ],
  },
];
missions.push({
  id: "wire-and-wing",
  name: "Wire and wing",
  kind: "Side",
  category: "Traversal gadgets",
  brief:
    "Run the gadget course east of the yard. Press E at the tower ladder, ride the zip line from the roof, face the gold ring and press E to grapple up to the perch, then drop from the perch to the ground below. Once the witch's mist is yours, jump off and press Space again in the air to blink forward.",
  mode: "yard",
  xp: 200,
  requires: "first-run",
  objectives: [
    { on: "state", states: ["Ladder"], text: "Climb the tower ladder" },
    {
      on: "state",
      states: ["Zipline"],
      text: "Ride the zip line",
      stage: 1,
    },
    {
      on: "state",
      states: ["Grapple"],
      text: "Grapple to the perch",
      stage: 2,
    },
    {
      on: "reach",
      x: 29.5,
      z: 14,
      y: 5.2,
      radius: 1.6,
      text: "Stand on the perch",
      stage: 3,
      checkpoint: true,
    },
    // Then anywhere on the ground round the perch, a blink off it included.
    {
      on: "reach",
      x: 29.5,
      z: 14,
      y: 0,
      radius: 9,
      text: "Drop from the perch to the ground",
      stage: 4,
    },
    {
      on: "state",
      states: ["Blink"],
      text: "Blink: jump off, then press Space again in mid-air (needs the witch's mist)",
      side: true,
    },
  ],
});
missions.push({
  id: "salvage",
  name: "Salvage",
  kind: "Side",
  category: "Swimming and carrying",
  brief:
    "A power cell lies on the bottom of the water tank west of the yard. Take the stairs to the rim, dive in and hold C to sink. Press L to lift the cell, leave by the steps inside the tank and set it on the pedestal by the stairs. Watch your air.",
  mode: "yard",
  xp: 250,
  requires: "first-run",
  objectives: [
    {
      on: "state",
      states: ["Underwater"],
      text: "Dive under the surface",
    },
    {
      on: "deliver",
      text: "Carry the power cell to the pedestal",
      stage: 1,
    },
    {
      on: "state",
      states: ["Rope"],
      text: "Swing on the rope over the tank",
      side: true,
      bonus: 50,
    },
  ],
});
missions.push({
  id: "break-in",
  name: "Break in",
  kind: "Side",
  category: "Environmental puzzle",
  brief:
    "A locked vault stands north-west of the yard. Push the crate onto the gold pressure plate to open its gate, or break the window and climb through. Take what is inside. Mind the red barrels.",
  mode: "yard",
  xp: 200,
  requires: "first-run",
  objectives: [
    {
      on: "collect",
      item: ids.powder,
      count: 2,
      text: "Take the black powder from the vault chest",
    },
    {
      on: "defeat",
      target: "prop",
      text: "Break a pane or a barrel",
      side: true,
      bonus: 40,
    },
  ],
});
// The city's challenges follow the yard missions. Other modules append their
// own the same way (src/challenges.ts explains how).
missions.push(
  ...challenges,
  ...huntChallenges,
  ...witchMissions,
  ...leewardChallenges,
);
export const mission = (id: string) => missions.find((m) => m.id === id);
export type Progress = { progress: number[]; elapsed: number };
export class Tracker {
  progress: number[];
  // Simulation ticks, so the clock stops with the game.
  elapsed = 0;
  status: "active" | "complete" | "failed" = "active";
  reason = "";
  private last = "";
  // The tick the current stage opened, for objectives that hold for a time.
  private opened = 0;
  private current = 0;
  constructor(
    readonly mission: Mission,
    saved?: Progress,
  ) {
    this.progress = mission.objectives.map((o, i) =>
      Math.max(0, Math.min(o.count ?? 1, Math.floor(saved?.progress[i] ?? 0))),
    );
    this.elapsed = Math.max(0, Math.floor(saved?.elapsed ?? 0));
    this.opened = this.elapsed;
    this.current = this.stage;
  }
  done(i: number) {
    return this.progress[i] >= (this.mission.objectives[i].count ?? 1);
  }
  // A branch objective whose alternative in the same stage is finished.
  settled(i: number) {
    const o = this.mission.objectives[i];
    return (
      !!o.branch &&
      this.mission.objectives.some(
        (q, j) =>
          j !== i &&
          !!q.branch &&
          (q.stage ?? 0) === (o.stage ?? 0) &&
          this.done(j),
      )
    );
  }
  // The branch taken, once one is.
  get choice() {
    const i = this.mission.objectives.findIndex(
      (o, i) => o.branch && this.done(i),
    );
    return i < 0 ? undefined : this.mission.objectives[i];
  }
  get stage() {
    const open = this.mission.objectives
      .filter((o, i) => !o.side && !this.done(i) && !this.settled(i))
      .map((o) => o.stage ?? 0);
    return open.length ? Math.min(...open) : Infinity;
  }
  live(i: number) {
    const o = this.mission.objectives[i];
    return (
      this.status === "active" &&
      !this.done(i) &&
      !this.settled(i) &&
      (o.side || (o.stage ?? 0) === this.stage)
    );
  }
  get remaining() {
    const limit = this.mission.seconds;
    return limit === undefined
      ? undefined
      : Math.max(0, limit - this.elapsed / 60);
  }
  // XP for this run. Side objectives pay only when the mission is completed.
  get reward() {
    return this.mission.objectives.reduce(
      (sum, o, i) => sum + (o.side && this.done(i) ? (o.bonus ?? 0) : 0),
      this.mission.xp,
    );
  }
  private gain(o: Objective, f: Facts, events: GameEvent[]) {
    switch (o.on) {
      case "reach":
        return Math.hypot(o.x - f.x, o.z - f.z) <= (o.radius ?? 3) &&
          (o.y === undefined ? f.grounded : Math.abs(f.y - o.y) < 1.2)
          ? 1
          : 0;
      case "height":
        return f.grounded && f.y >= o.above && (!o.built || f.built) ? 1 : 0;
      case "state":
        return o.states.includes(f.state) && !o.states.includes(this.last)
          ? 1
          : 0;
      case "use": {
        if (!f.pressed) return 0;
        const who = o.actor ? f.actors?.[o.actor] : undefined;
        if (o.actor && (!who || who.down)) return 0;
        const at = who ?? { x: o.x, y: o.y ?? 0, z: o.z };
        return Math.hypot(at.x - f.x, at.z - f.z) <= (o.radius ?? 2) &&
          Math.abs(at.y - f.y) < 1.6 &&
          (!o.crouch || !!f.crouched) &&
          (!o.unseen || !f.seen) &&
          (!o.armed || !!f.armed) &&
          (!o.brings || (f.held?.(o.brings.id) ?? 0) >= o.brings.qty)
          ? 1
          : 0;
      }
      case "down": {
        const n = o.actors.filter((t) => f.actors?.[t]?.down).length;
        return Math.max(
          0,
          n - this.progress[this.mission.objectives.indexOf(o)],
        );
      }
      case "escort": {
        const who = f.actors?.[o.actor];
        return who &&
          !who.down &&
          Math.hypot(who.x - o.x, who.z - o.z) <= (o.radius ?? 3)
          ? 1
          : 0;
      }
      case "hold":
        return Math.max(
          0,
          (f.held?.(o.item) ?? 0) -
            this.progress[this.mission.objectives.indexOf(o)],
        );
      case "wait":
        return this.elapsed - this.opened >= o.seconds * 60 ? 1 : 0;
    }
    let total = 0;
    for (const e of events) {
      if (e.type !== o.on) continue;
      if (e.type === "defeat" && o.on === "defeat")
        // The city watch are not the hostiles a mission sends you after.
        total += +(o.target === "hostile"
          ? e.kind === "npc" && e.role !== "Civilian" && e.role !== "Watchman"
          : e.kind === o.target);
      else if (e.type === "takedown" && o.on === "takedown")
        total += +(!o.method || o.method === e.method);
      else if (e.type === "collect" && o.on === "collect")
        total += e.id === o.item ? e.qty : 0;
      else if (e.type === "build" && o.on === "build")
        total += +(
          (o.plan === undefined || o.plan === e.slot) &&
          (o.material === undefined || o.material === e.mat)
        );
      else if (e.type === "hunt" && o.on === "hunt")
        total += +(
          (!o.tribe || o.tribe === e.tribe) &&
          (!o.clean || e.clean)
        );
      else if (e.type === "distract" || e.type === "deliver") total++;
    }
    return total;
  }
  // Advance one simulation tick. Returns the objectives finished during it.
  update(f: Facts, events: GameEvent[] = []) {
    const finished: number[] = [];
    if (this.status !== "active") return finished;
    this.elapsed++;
    if (this.stage !== this.current) {
      this.current = this.stage;
      this.opened = this.elapsed;
    }
    const live = this.mission.objectives.map((_, i) => this.live(i));
    this.mission.objectives.forEach((o, i) => {
      if (!live[i]) return;
      const gain = this.gain(o, f, events);
      if (!gain) return;
      this.progress[i] = Math.min(o.count ?? 1, this.progress[i] + gain);
      if (this.done(i)) finished.push(i);
    });
    this.last = f.state;
    if (this.stage === Infinity) {
      this.status = "complete";
      return finished;
    }
    const rules = this.mission.fail ?? [];
    const limit = this.mission.seconds;
    if (limit !== undefined && this.elapsed >= limit * 60) this.fail("Time up");
    else if (this.mission.keep?.some((t) => f.actors?.[t]?.down))
      this.fail("Your charge was struck down");
    else if (rules.includes("civilian") && f.civilianHurt)
      this.fail("Civilian harmed");
    else if (rules.includes("detected") && f.detected) this.fail("Detected");
    return finished;
  }
  fail(reason: string) {
    this.status = "failed";
    this.reason = reason;
  }
  snapshot(): Progress {
    return { progress: [...this.progress], elapsed: this.elapsed };
  }
}
