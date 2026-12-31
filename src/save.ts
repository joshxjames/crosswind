import { materials, weapons } from "./catalog";
import { plans } from "./building";
import {
  capOf,
  ids,
  items,
  retiredSites,
  sites,
  spoils,
  supplies,
} from "./inventory";
import { beasts } from "./animalFigure";
import { landmarks } from "./district";
import { leewardLandmarks } from "./leewardMarks";
import { edge } from "./realm";
import { mission } from "./missions";
import { fresh, level, maxRank, spent, type Profile } from "./progression";
import { spellIds } from "./spells";
import type { Run } from "./checkpoint";
import { parseTutorial, type TutorialSave } from "./tutorial";
import { parseKnown, parseVoice, type Known, type Voice } from "./talk/book";
import {
  defaults as defaultBindings,
  sanitise,
  type Bindings,
} from "./bindings";
import {
  defaultCustom,
  graphicsLevels,
  shadowChoices,
  type Custom,
  type Graphics,
} from "./quality";

// Raise this with every change to the stored shape and add a step to
// migrations that turns the previous version into the new one.
export const VERSION = 7;
export type Save = {
  version: number;
  profile: Profile;
  settings: {
    sensitivity: number;
    field: number;
    graphics: Graphics;
    custom: Custom;
    audio: Volumes;
    bindings: Bindings;
    // The touch screen's camera (src/followCamera.ts): it swings behind
    // the player, or only turns by hand. Absent means follow, so older
    // saves need no migration.
    camera?: CameraMode;
  };
  run?: Run;
  // The guided tutorial: finished, or the step reached (src/tutorial.ts).
  // Absent in older saves, so it needs no migration.
  tutorial?: TutorialSave;
  // Talking to people (src/parley.ts): everything that has ever been said to
  // the player, which outlasts a career, and what people know of them, which
  // does not. Absent in older saves, so they need no migration.
  voice?: Voice;
  talk?: Known;
};
export type CameraMode = "follow" | "free";
// Each volume runs from 0 to 1.
export type Volumes = {
  master: number;
  music: number;
  environment: number;
  effects: number;
};
export const defaultVolumes = (): Volumes => ({
  master: 0.8,
  music: 0.5,
  environment: 0.7,
  effects: 0.8,
});
export { graphicsLevels, type Graphics };
type Step = (old: Dict) => Dict;
type Dict = { [key: string]: unknown };
export const migrations: { [from: number]: Step } = {
  // Version 2 added grenades to the carried supplies and a vault chest to
  // the loot sites. A checkpoint from version 1 gains an empty count and an
  // unopened chest.
  1: (old) => {
    const run = old.run as Dict | undefined;
    if (run && Array.isArray(run.other) && Array.isArray(run.remaining))
      old = {
        ...old,
        run: {
          ...run,
          other: [...run.other, 0],
          remaining: [...run.remaining, 1],
        },
      };
    return { ...old, version: 2 };
  },
  // Version 3 added the graphics quality setting.
  2: (old) => ({
    ...old,
    version: 3,
    settings: { ...(old.settings as Dict), graphics: "auto" },
  }),
  // Version 4 added the four volume settings.
  3: (old) => ({
    ...old,
    version: 4,
    settings: { ...(old.settings as Dict), audio: defaultVolumes() },
  }),
  // Version 5 added the custom graphics options.
  4: (old) => ({
    ...old,
    version: 5,
    settings: { ...(old.settings as Dict), custom: defaultCustom() },
  }),
  // Version 6 added the key bindings.
  5: (old) => ({
    ...old,
    version: 6,
    settings: { ...(old.settings as Dict), bindings: defaultBindings() },
  }),
  // Version 7 took out the pistol, the rifle and their rounds, turned
  // grenades into crafted bombs, added the bomb materials and put four
  // mineral piles at the end of the loot sites.
  6: (old) => {
    const out: Dict = { ...old, version: 7 };
    const profile = old.profile as Dict | undefined;
    // Ranks bought for the guns are dropped, which hands the points back.
    if (profile && Array.isArray(profile.weapons))
      out.profile = { ...profile, weapons: profile.weapons.slice(0, 4) };
    const settings = old.settings as Dict | undefined;
    const keys = settings?.bindings as Dict | undefined;
    if (keys && typeof keys === "object" && "grenade" in keys) {
      const { grenade, ...rest } = keys;
      out.settings = { ...settings, bindings: { ...rest, bomb: grenade } };
    }
    const run = old.run as Dict | undefined;
    if (run && typeof run === "object") out.run = sevenRun(run);
    return out;
  },
};
// Version 6 item ids in version 7, or -1 for a gun or its rounds.
export const itemsSix = [0, 1, 2, 3, -1, -1, 4, 5, 6, 7, -1, -1, 8, 9, 10];
function sevenRun(run: Dict): Dict {
  const out = { ...run };
  // A gun in hand gives way to bare fists.
  if (typeof run.slot === "number") out.slot = run.slot > 3 ? 0 : run.slot;
  if (Array.isArray(run.gear)) out.gear = run.gear.slice(0, 4);
  // Arrows, pistol rounds, rifle rounds, bandages, medkits, grenades become
  // arrows, bandages, medkits, bombs and five empty bomb materials.
  const o = run.other;
  if (Array.isArray(o) && o.length === 6)
    out.other = [o[0], o[3], o[4], o[5], 0, 0, 0, 0, 0];
  if (Array.isArray(run.remaining))
    out.remaining = [...run.remaining, 3, 3, 3, 3];
  if (Array.isArray(run.drops))
    out.drops = run.drops.flatMap((d) => {
      if (!d || typeof d !== "object") return [d];
      const id = (d as Dict).id;
      if (typeof id !== "number") return [d];
      const next = itemsSix[id] ?? -1;
      return next < 0 ? [] : [{ ...d, id: next }];
    });
  return out;
}
export const blank = (): Save => ({
  version: VERSION,
  profile: fresh(),
  settings: {
    sensitivity: 3,
    field: 65,
    graphics: "auto",
    custom: defaultCustom(),
    audio: defaultVolumes(),
    bindings: defaultBindings(),
  },
});

class Invalid extends Error {}
const dict = (v: unknown): Dict => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Invalid();
  return v as Dict;
};
const num = (v: unknown, lo: number, hi: number) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi)
    throw new Invalid();
  return v;
};
const int = (v: unknown, lo: number, hi: number) => {
  if (!Number.isInteger(v)) throw new Invalid();
  return num(v, lo, hi);
};
const list = <T>(v: unknown, length: number, each: (item: unknown) => T) => {
  if (!Array.isArray(v) || (length >= 0 && v.length !== length))
    throw new Invalid();
  return v.map(each);
};
const preset = (v: unknown) => {
  if (!graphicsLevels.includes(v as Graphics)) throw new Invalid();
  return v as Graphics;
};
const big = 1e6,
  // As far as the open world goes (src/realm.ts), up and across.
  world = Math.max(-edge.x0, edge.x1, -edge.z0, edge.z1) + 2,
  sky = 170;
function profile(raw: unknown): Profile {
  const r = dict(raw),
    p = fresh();
  p.xp = int(r.xp, 0, 1e9);
  p.weapons = list(r.weapons, weapons.length, (n) => int(n, 0, maxRank));
  p.reinforced = int(r.reinforced, 0, maxRank);
  p.thrift = int(r.thrift, 0, maxRank);
  // Ranks beyond what the level has earned are refunded, never trusted.
  if (spent(p) > level(p.xp) - 1) {
    p.weapons = weapons.map(() => 0);
    p.reinforced = p.thrift = 0;
  }
  for (const [id, value] of Object.entries(dict(r.missions))) {
    if (!mission(id)) continue;
    const tally = dict(value);
    p.missions[id] = {
      runs: int(tally.runs, 1, big),
      best: int(tally.best, 0, 1e9),
    };
  }
  const names = list(r.found, -1, String);
  p.found = [...landmarks, ...leewardLandmarks]
    .map((l) => l.name)
    .filter((n) => names.includes(n));
  // The city's challenges (src/challenges.ts): purse, standing, the choices
  // made and the region's end. Absent in older saves, so all optional.
  if (r.silver !== undefined) p.silver = int(r.silver, 0, 1e9);
  // Bought bombs: more than the pack can carry are cut back to what it can
  // (src/inventory.ts capOf), not taken as a damaged save.
  if (r.bombs !== undefined)
    p.bombs = Math.min(capOf(ids.bomb), int(r.bombs, 0, 1e9));
  if (r.renown !== undefined) p.renown = int(r.renown, 0, 1000);
  if (r.infamy !== undefined) p.infamy = int(r.infamy, 0, 1000);
  if (r.choices !== undefined)
    for (const [id, pick] of Object.entries(dict(r.choices)))
      if (mission(id) && (pick === "good" || pick === "bad"))
        p.choices[id] = pick;
  if (r.region !== undefined) {
    const done = dict(r.region);
    p.region = {
      complete: done.complete === true,
      at: int(done.at ?? 0, 0, 1e15),
    };
  }
  // Leave to walk Leeward (src/wardens.ts). Absent in older saves.
  if (r.leave === "writ" || r.leave === "toll" || r.leave === "stamp")
    p.leave = r.leave;
  // The witch's draught, drunk (src/witch.ts). Absent in older saves.
  if (r.mist === true) p.mist = true;
  // The witch's spells learned since (src/spells.ts). Unknown names are
  // dropped, and none are kept without the draught.
  if (p.mist && Array.isArray(r.spells)) {
    const learned = spellIds.filter((id) =>
      (r.spells as unknown[]).includes(id),
    );
    if (learned.length) p.spells = learned;
  }
  // What hunting has brought in (src/hunt.ts). Absent in older saves.
  if (Array.isArray(r.spoils))
    p.spoils = spoils.map((id, i) =>
      Math.min(capOf(id), int((r.spoils as unknown[])[i] ?? 0, 0, 1e9)),
    );
  if (r.hunted !== undefined) {
    const all = dict(r.hunted),
      kept: NonNullable<Profile["hunted"]> = {};
    for (const kind of beasts) {
      if (all[kind] === undefined) continue;
      const t = dict(all[kind]),
        taken = int(t.taken, 1, big);
      kept[kind] = { taken, clean: int(t.clean ?? 0, 0, taken) };
    }
    if (Object.keys(kept).length) p.hunted = kept;
  }
  return p;
}
// Supplies added at the end of the list (the silver purse) come in at none,
// so an older checkpoint needs no migration step.
const carried = (v: unknown) => {
  const n = supplies.length - materials.length;
  if (!Array.isArray(v) || v.length > n) throw new Invalid();
  // Capped supplies (bombs) held past the cap in older saves are cut back.
  return [...v, ...Array(n - v.length).fill(0)].map((x, i) =>
    Math.min(int(x, 0, big), capOf(ids.arrows + i)),
  );
};
// The loot sites' harvests left. Saves from before the bomb cap count the
// four powder mineral piles that used to end the list; they are dropped.
const harvests = (v: unknown) =>
  list(
    Array.isArray(v) && v.length === sites.length + retiredSites
      ? v.slice(0, sites.length)
      : v,
    sites.length,
    (n) => int(n, 0, 99),
  );
function run(raw: unknown): Run {
  const r = dict(raw),
    m = mission(String(r.mission));
  if (!m) throw new Invalid();
  const player = dict(r.player);
  return {
    mission: m.id,
    progress: list(r.progress, m.objectives.length, (n) => int(n, 0, big)),
    elapsed: int(r.elapsed, 0, 1e9),
    ...(r.town === "leeward" ? { town: "leeward" as const } : {}),
    player: {
      x: num(player.x, -world, world),
      y: num(player.y, -12, sky),
      z: num(player.z, -world, world),
      health: num(player.health, 1, 100),
      stamina: num(player.stamina, 0, 100),
      facing: num(player.facing, -big, big),
    },
    yaw: num(r.yaw, -big, big),
    pitch: num(r.pitch, -0.12, 1.15),
    slot: int(r.slot, 0, weapons.length - 1),
    stock: list(r.stock, 3, (n) => int(n, 0, big)),
    other: carried(r.other),
    gear: list(r.gear, weapons.length, (g) => ({
      owned: dict(g).owned === true,
      loaded: int(dict(g).loaded, 0, 999),
    })),
    remaining: harvests(r.remaining),
    drops: list(r.drops, -1, (d) => {
      const v = dict(d),
        id = int(v.id, 0, items.length - 1);
      return {
        x: num(v.x, -world, world),
        y: num(v.y, -12, sky),
        z: num(v.z, -world, world),
        id,
        qty: int(v.qty, 1, big),
        ...(v.own === true ? { own: true } : {}),
        ...(id < weapons.length
          ? {
              loaded: int(v.loaded ?? 0, 0, 999),
              bonus: int(v.bonus ?? 0, 0, 999),
            }
          : {}),
      };
    }).slice(0, 200),
    targets: list(r.targets, -1, (n) => num(n, 0, 1000)).slice(0, 32),
    // Every agent of the busy city (src/crowd.ts), not only the patrol.
    agents: list(r.agents, -1, (n) => num(n, 0, 1000)).slice(0, 1024),
    builds: list(r.builds, -1, (b) => {
      const v = dict(b);
      return {
        x: num(v.x, -world, world),
        y: num(v.y, 0, 30),
        z: num(v.z, -world, world),
        slot: int(v.slot, 0, plans.length - 1),
        mat: int(v.mat, 0, 2),
        turn: int(v.turn, 0, 3),
        open: v.open === true,
        health: num(v.health, 0, 1),
      };
    }).slice(0, 400),
  };
}
export type Parsed =
  | { save: Save; issue?: undefined }
  | { save?: undefined; issue: "corrupt" | "newer" };
// Validate stored data, upgrading older versions one step at a time.
export function parse(
  raw: unknown,
  steps = migrations,
  current = VERSION,
): Parsed {
  try {
    let data = dict(raw),
      version = int(data.version, 1, big);
    if (version > current) return { issue: "newer" };
    while (version < current) {
      const step = steps[version];
      if (!step) throw new Invalid();
      data = dict(step(data));
      version++;
    }
    const settings = dict(data.settings),
      audio = dict(settings.audio),
      custom = dict(settings.custom);
    if (!shadowChoices.includes(custom.shadows as Custom["shadows"]))
      throw new Invalid();
    const save: Save = {
      version: current,
      profile: profile(data.profile),
      settings: {
        sensitivity: num(settings.sensitivity, 1, 8),
        field: num(settings.field, 55, 90),
        graphics: preset(settings.graphics),
        custom: {
          shadows: custom.shadows as Custom["shadows"],
          grass: custom.grass === true,
          post: custom.post === true,
          resolution: num(custom.resolution, 50, 100),
          adaptive: custom.adaptive === true,
        },
        audio: {
          master: num(audio.master, 0, 1),
          music: num(audio.music, 0, 1),
          environment: num(audio.environment, 0, 1),
          effects: num(audio.effects, 0, 1),
        },
        bindings: sanitise(settings.bindings),
      },
    };
    if (settings.camera === "free" || settings.camera === "follow")
      save.settings.camera = settings.camera;
    const tutorial = parseTutorial(data.tutorial);
    if (tutorial) save.tutorial = tutorial;
    const voice = parseVoice(data.voice);
    if (voice) save.voice = voice;
    if (data.talk !== undefined) save.talk = parseKnown(data.talk);
    // A damaged checkpoint costs only the mission in progress.
    try {
      if (data.run !== undefined) save.run = run(data.run);
    } catch {
      /* Keep the career. */
    }
    return { save };
  } catch {
    return { issue: "corrupt" };
  }
}
export type Store = {
  read(key: string): Promise<unknown>;
  write(key: string, value: unknown): Promise<void>;
};
export function memoryStore(data = new Map<string, unknown>()): Store {
  return {
    read: async (key) => data.get(key),
    write: async (key, value) => void data.set(key, structuredClone(value)),
  };
}
// One object store holding the save under a fixed key. The database version
// covers the store layout. The save's own version covers its contents.
export function browserStore(name = "crosswind"): Store {
  let db: Promise<IDBDatabase> | undefined;
  const open = () =>
    (db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("state"))
          request.result.createObjectStore("state");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(Error("Save database is blocked"));
    }));
  const use = async <T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ) => {
    const database = await open();
    return new Promise<T>((resolve, reject) => {
      const tx = database.transaction("state", mode);
      const request = action(tx.objectStore("state"));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  return {
    read: (key) => use("readonly", (s) => s.get(key)),
    write: async (key, value) =>
      void (await use("readwrite", (s) => s.put(value, key))),
  };
}
const patient = <T>(work: Promise<T>, ms = 4000) =>
  Promise.race([
    work,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(Error("Save storage timed out")), ms),
    ),
  ]);
export type Status =
  "new" | "ready" | "recovered" | "newer" | "unavailable" | "elsewhere";
export const notices: { [S in Status]: string } = {
  new: "",
  ready: "",
  recovered: "Saved progress was damaged. A new career has been started.",
  newer:
    "Saved progress comes from a newer version. This session will not be saved.",
  unavailable:
    "Browser storage is unavailable. This session will not be saved.",
  elsewhere:
    "Crosswind was opened in another tab, which now does the saving. This tab will not save.",
};
export class Vault {
  save = blank();
  status: Status = "new";
  private queue: Promise<void> = Promise.resolve();
  private constructor(private store: Store) {}
  static async open(store: Store) {
    const vault = new Vault(store);
    let raw: unknown;
    try {
      raw = await patient(store.read("save"));
    } catch {
      vault.status = "unavailable";
      return vault;
    }
    if (raw === undefined) return vault;
    const parsed = parse(raw);
    if (parsed.save) {
      vault.save = parsed.save;
      vault.status = "ready";
    } else if (parsed.issue === "newer") vault.status = "newer";
    else {
      vault.status = "recovered";
      // Keep the damaged record for inspection before it is overwritten.
      await patient(store.write("save.corrupt", raw)).catch(() => {});
    }
    return vault;
  }
  get writable() {
    return (
      this.status !== "newer" &&
      this.status !== "unavailable" &&
      this.status !== "elsewhere"
    );
  }
  // Writes run one at a time, each storing the state at the moment it starts.
  // A write that fails turns saving off; a slow one is waited for. A page
  // frozen for seconds (shaders compiling on a higher preset) made healthy
  // writes look timed out, which silently stopped saving for the session.
  commit() {
    if (!this.writable) return this.queue;
    this.queue = this.queue.then(async () => {
      if (!this.writable) return;
      try {
        await this.store.write("save", JSON.parse(JSON.stringify(this.save)));
      } catch {
        this.status = "unavailable";
      }
    });
    return this.queue;
  }
  erase() {
    // Settings and the tutorial outlast an erased career, and so does what
    // people have said: a new one hears nothing over again.
    const { settings, tutorial, voice } = this.save;
    this.save = {
      ...blank(),
      settings,
      ...(tutorial && { tutorial }),
      ...(voice && { voice }),
    };
    return this.commit();
  }
}
