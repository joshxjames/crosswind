import { Places, spawnOf } from "./place";
import { crosswind, inRealm, leeward, play as playing } from "./realm";
import { riverLife } from "./riverLife";
import { laps, step as mark, steps } from "./ledger";
import { anglers } from "./anglers";
import { plantCover, coverStatus, opportunity } from "./stealth";
import { promptText } from "./takedown";
import { Parley } from "./parley";
import { talkScreen } from "./talkScreen";
import { Survey, districtSpawn, landmarks } from "./district";
import { leewardLandmarks } from "./leeward";
import { fixture as nearFixture, surface } from "./traversal";
import { installProps, resetProps, stepProps } from "./props";
import { Weather } from "./weather";
import { DayCycle, clock, sky, skyLabel, startHour } from "./daylight";
import { carryPrompt, installPool, resetPool, stepCarry } from "./pool";
import { installRides } from "./rides";
import type { GameEvent } from "./catalog";
import { Governor, Profiler } from "./profile";
import { climbable, collect, count, type Layer } from "./debugShapes";
import type { DevState } from "./devtools";
import { Navigation } from "./navigation";
import { surveying } from "./crowd";
import { chores } from "./chores";
import { traversal } from "./traversal";
import {
  label as presetName,
  resolve,
  type Custom,
  type Graphics,
} from "./quality";
import { Fitter, recall, remember as keepTier, startTier } from "./fit";
import { createAudio } from "./audio";
import { installInteriors } from "./interiors";
import { createTrade } from "./trade";
import { adjust, priceFactor } from "./standing";
import { Grimoire, known } from "./spells";
import { Cues, surfaceUnder } from "./sound";
import { minimap, type Blip } from "./minimap";
import { Toasts, resources } from "./hud";
import { Keymap, normalise } from "./bindings";
import { controlsScreen } from "./controlsScreen";
import { solids } from "./world";
import { groundAt } from "./terrain";
import { submerged } from "./waterBody";
import { covered, shake, soundSpeed } from "./blast";
import { airStrain, airVeil } from "./airVeil";
import {
  mission as findMission,
  Tracker,
  type Facts,
  type Mission,
  type Mode,
} from "./missions";
import {
  award,
  discover,
  hunted,
  next,
  perks,
  points,
} from "./progression";
import { capture, restore, type Run } from "./checkpoint";
import { Vault, browserStore, notices } from "./save";
import { board, standing, trackerText } from "./missionHud";
import { cityMap } from "./cityMap";
import { Patrol, trainingStart } from "./patrol";
import { bowSlot, ids, installSites, sites } from "./inventory";
import { packScreen } from "./packScreen";
import { materials, plans } from "./building";
import { Combat, restoreRange, weapons } from "./combat";
import { create } from "./babylon";
import { prepareSurfaces } from "./surfaces";
import { spawn, dt, move, footing } from "./controller";
import { gait, stepGait } from "./gait";
import { Rig, edgePush, lookPitch, mouseDelta } from "./camera";
import { ChallengeWorld, gate as gateOpen, offered } from "./challengeWorld";
import { challengeVisuals } from "./challengeVisuals";
import { isChallenge } from "./challenges";
import { Entry } from "./wardens";
import { Hunt } from "./hunt";
import { wildLand } from "./wild";
import { regionEnd } from "./regionEnd";
import { sight } from "./sight";
import { Warmup } from "./warmup";
import { touchControls, touchScreen } from "./touch";
import { follow, followStep, looked } from "./followCamera";
import { Tutorial, resumeAt, steps as lessons } from "./tutorial";
import {
  equip as lessonGear,
  lessonMarks,
  lessonPanel,
  observe,
  seat,
} from "./tutorialRun";
const sensitivity = document.querySelector<HTMLInputElement>("#sensitivity")!;
const field = document.querySelector<HTMLInputElement>("#field")!;
const cameraMode = document.querySelector<HTMLSelectElement>("#cameraMode")!;
const hud = document.querySelector("aside")!;
const reticle = document.querySelector("i")!;
const health = document.querySelector<HTMLProgressElement>("#health")!;
const stamina = document.querySelector<HTMLProgressElement>("#stamina")!;
const mode = document.querySelector("output")!;
let rig = new Rig();
// Blasts already felt, and the player's wish for less motion.
const shaken = new WeakSet<object>(),
  calm = matchMedia("(prefers-reduced-motion: reduce)");
let weather = new Weather();
// The day runs on through resets. ?hour=22 starts the session at that time.
const day = new DayCycle(
  Number(new URLSearchParams(location.search).get("hour") ?? startHour),
);
// Mouse buttons 4 and 5 are browser Back and Forward. They may be bound,
// so they must never leave the game.
window.addEventListener(
  "mouseup",
  (e) => {
    if (e.button === 3 || e.button === 4) e.preventDefault();
  },
  true,
);
// A canoe's deck keeps a walker on its free part (src/riverLife.ts).
footing.keep = (q) => riverLife.keep(q);
const canvas = document.querySelector("canvas")!;
// The red that closes in as the air runs out under water.
const air = airVeil(canvas);
const menu = document.querySelector("section")!;
const title = document.querySelector("h1")!;
const blurb = document.querySelector("p")!;
// Result text keeps its line breaks, so the intro must not carry the markup's.
const intro = (blurb.textContent = blurb
  .textContent!.replace(/\s+/g, " ")
  .trim());
const objectives = document.querySelector<HTMLElement>("#tracker")!;
const banner = document.querySelector<HTMLElement>("#banner")!;
const rank = document.querySelector<HTMLElement>("#rank")!;
const careerLine = document.querySelector<HTMLElement>("#career")!;
const stats = document.querySelector("pre")!;
const readout = document.querySelector("article")!;
const belt = document.querySelector("nav")!;
const info = document.querySelector("strong")!;
const message = document.querySelector("em")!;
const slots = weapons.map((w, i) => {
  const el = document.createElement("span");
  el.textContent = i + 1 + " " + w.name;
  belt.append(el);
  return el;
});
const panel = document.querySelector<HTMLElement>("#builder")!;
const label = document.querySelector<HTMLElement>("#plan")!;
const detail = document.querySelector<HTMLElement>("#detail")!;
const supply = document.querySelector<HTMLElement>("#supply")!;
const hint = document.querySelector<HTMLElement>("#hint")!;
const foot = document.querySelector("footer")!;
const tabHint = document.querySelector<HTMLElement>("#tabHint")!;
const drawLesson = lessonPanel(document.querySelector<HTMLElement>("#lesson")!);
const choices = plans.map((plan, i) => {
  const el = document.createElement("span");
  el.textContent = ((i + 1) % 10) + " " + plan.name;
  panel.querySelector("div")!.append(el);
  return el;
});
const button = (id: string) =>
  document.querySelector<HTMLButtonElement>("#" + id)!;
const tutorialButton = button("tutorial"),
  skipButton = button("skipTutorial");
const start = button("start"),
  restart = button("restart"),
  range = button("range"),
  workshop = button("workshop");
const loading = document.querySelector<HTMLElement>("#loading")!;
const loadBar = document.querySelector<HTMLProgressElement>("#loadBar")!;
const loadStep = document.querySelector<HTMLElement>("#loadStep")!;
const report = (fraction: number, step: string) => {
  loadBar.value = fraction;
  loadStep.textContent = step;
};
const toastBox = document.querySelector<HTMLElement>("#toasts")!;
const prompt = document.querySelector<HTMLElement>("#prompt")!;
const healthText = document.querySelector<HTMLElement>("#healthText")!;
const staminaText = document.querySelector<HTMLElement>("#staminaText")!;
// Black magic's essence and the spell chosen (src/spells.ts).
const magicHud = document.querySelector<HTMLElement>("#magicHud")!,
  essence = document.querySelector<HTMLProgressElement>("#essence")!,
  essenceText = document.querySelector<HTMLElement>("#essenceText")!,
  spellName = document.querySelector<HTMLElement>("#spellName")!;
const resourceRow = document.querySelector<HTMLElement>("#resources")!;
// Menu tabs: Play, Settings and Controls.
const tabs = Array.from(
  document.querySelectorAll<HTMLButtonElement>("#tabs button"),
);
function showTab(name: string) {
  for (const t of tabs) {
    const on = t.dataset.tab === name;
    t.setAttribute("aria-selected", String(on));
    document.querySelector<HTMLElement>("#tab-" + t.dataset.tab)!.hidden = !on;
  }
}
for (const t of tabs) t.onclick = () => showTab(t.dataset.tab!);
function fail(reason: unknown) {
  loading.hidden = true;
  showTab("play");
  menu.hidden = false;
  title.textContent = "Start failed";
  blurb.textContent = String(reason);
  start.disabled = false;
  start.textContent = "Retry";
  start.onclick = () => location.reload();
}
async function launch() {
  mark("script");
  // Textures are made by workers while the rest loads (src/surfaces.ts).
  void prepareSurfaces();
  installSites();
  // Shop Row about the West Arcade, before the world is drawn.
  installInteriors();
  installRides();
  installProps();
  installPool();
  plantCover();
  mark("town plan");
  const pack = packScreen((text) => keymap.relabel(text));
  const depot = document.querySelector<HTMLButtonElement>("#depot")!;
  let stealthStart = false;
  let cityStart = false,
    expanded = false,
    survey = new Survey();
  mark("pack screen");
  const drawMap = cityMap((text) => keymap.relabel(text));
  mark("map sheets");
  let depotStart = false,
    patrolStart = false;
  const district = document.querySelector<HTMLButtonElement>("#district")!;
  const intel = document.querySelector<HTMLElement>("#intel")!;
  restoreRange();
  report(0.1, "Reading saved progress");
  const vault = await Vault.open(browserStore());
  const profile = () => vault.save.profile;
  // One tab saves at a time: the newest. An older tab hears about it and
  // stops writing, so two tabs cannot overwrite each other's career.
  let menuReady = false;
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel("crosswind-save");
    channel.onmessage = () => {
      if (vault.writable) vault.status = "elsewhere";
      // Another tab can open while this one is still loading the menu.
      if (menuReady) menuState();
    };
    channel.postMessage("opened");
  }
  sensitivity.value = String(vault.save.settings.sensitivity);
  field.value = String(vault.save.settings.field);
  const graphics = document.querySelector<HTMLSelectElement>("#graphics")!;
  graphics.value = vault.save.settings.graphics;
  sensitivity.onchange = field.onchange = () => {
    vault.save.settings = {
      ...vault.save.settings,
      sensitivity: Number(sensitivity.value),
      field: Number(field.value),
    };
    vault.commit();
  };
  // The camera follows behind on a touch screen unless set free; only a
  // touch screen shows the choice.
  cameraMode.value = vault.save.settings.camera ?? "follow";
  document.querySelector<HTMLElement>("#cameraRow")!.hidden = !touchScreen();
  cameraMode.onchange = () => {
    vault.save.settings = {
      ...vault.save.settings,
      camera: cameraMode.value === "free" ? "free" : "follow",
    };
    vault.commit();
  };
  // Sound starts on the first click or key press, as browsers require.
  const audio = createAudio(vault.save.settings.audio);
  const wake = () => audio.start();
  window.addEventListener("pointerdown", wake);
  window.addEventListener("keydown", wake);
  document.addEventListener("click", (e) => {
    if ((e.target as Element).closest?.("button"))
      audio.play({ name: "ui.click" });
  });
  for (const key of ["master", "music", "environment", "effects"] as const) {
    const slider = document.querySelector<HTMLInputElement>(
      "#vol" + key[0].toUpperCase() + key.slice(1),
    )!;
    slider.value = String(Math.round(vault.save.settings.audio[key] * 100));
    slider.oninput = () => {
      const volumes = {
        ...vault.save.settings.audio,
        [key]: Number(slider.value) / 100,
      };
      vault.save.settings = { ...vault.save.settings, audio: volumes };
      audio.set(volumes);
    };
    slider.onchange = () => {
      vault.commit();
      audio.play({ name: "ui.click" });
    };
  }
  // Keys and mouse buttons reach gameplay only through the keymap.
  const keymap = new Keymap(vault.save.settings.bindings);
  const rebinding = controlsScreen(keymap, () => {
    vault.save.settings = {
      ...vault.save.settings,
      bindings: keymap.bindings,
    };
    vault.commit();
    closePack.textContent = "Return [" + keymap.label("pack") + "]";
  });
  const closePack = button("closePack");
  closePack.textContent = "Return [" + keymap.label("pack") + "]";
  for (const t of tabs) t.addEventListener("click", rebinding.cancel);
  let cues = new Cues();
  const toasts = new Toasts();
  const drawMini = minimap();
  // The city's challenges, their markers and the region's end screen
  // (src/challengeWorld.ts).
  const deeds = new ChallengeWorld({
    profile,
    commit: () => void vault.commit(),
    notify: (text) => combat.notify(text),
  });
  // Leave to walk the next city's streets (src/wardens.ts).
  const entry = new Entry({
    profile,
    sealed: () => gateOpen(profile()).open,
    commit: () => void vault.commit(),
    notify: (text) => combat.notify(text),
  });
  const drawDeeds = challengeVisuals();
  const ending = regionEnd(
    () => play(),
    () => {},
  );
  let shownResources = "";
  // The wild animals of the hills, whichever game is being played
  // (src/hunt.ts).
  const hunt = new Hunt(wildLand(), (q) => sight.sees(q.x, q.y + 0.8, q.z, 2));
  const stalk = document.querySelector<HTMLElement>("#stalk")!,
    pins = document.querySelector<HTMLElement>("#pins")!;
  let shownPins = "";
  let combat = new Combat();
  combat.hunt = hunt;
  combat.conditions.hour = day.hour;
  combat.apply(perks(profile()));
  // The mission in progress, a checkpoint waiting for safe footing, and a
  // result to present once the current simulation step has finished.
  let tracker: Tracker | undefined,
    due = false,
    outcome: { heading: string; detail: string } | undefined;
  let bannerUntil = 0,
    shownObjectives = "",
    shownRank = "";
  let arena = false,
    construction = false;
  let lastEye = { x: 0, y: 2, z: -7 };
  // Shop Row's counters, the witch's errand and the mist (src/trade.ts).
  const trade = createTrade({
    profile,
    commit: () => void vault.commit(),
    combat: () => combat,
    player: () => p,
    hold() {
      if (!active) return false;
      active = false;
      letGo();
      taps.clear();
      jump = false;
      debt = 0;
      release();
      hud.hidden = true;
      return true;
    },
    resume: () => play(),
    accept(m) {
      if (tracker?.status === "active") return false;
      take(m);
      return true;
    },
    tracker: () => tracker,
    factor: () => priceFactor(profile()),
    notify: (text) => combat.notify(text),
    announce,
    sound: (name) => audio.play({ name }),
    relabel: (text) => keymap.relabel(text),
    chat(keeper) {
      if (parley.start(p, yaw, keeper)) turning = 1.1;
    },
    learned(name) {
      magic.learn(known(profile()));
      announce(
        name +
          " learned\n" +
          keymap.label("cast") +
          " casts, " +
          keymap.label("nextSpell") +
          " chooses the next spell",
        6,
      );
    },
  });
  // Talking to anybody at all (src/parley.ts), with the replies along the
  // foot of the screen (src/talkScreen.ts).
  const parley = new Parley(
      {
        combat: () => combat,
        profile,
        travellers: () => places?.travellers.agents ?? [],
        river: riverLife,
        anglers,
        keep(voice, talk) {
          vault.save.voice = voice;
          vault.save.talk = talk;
          void vault.commit();
        },
      },
      vault.save.voice,
      vault.save.talk,
    ),
    talking = talkScreen(answer, () => !!touch);
  // The view turns by itself as a talk begins, to have both of them in it,
  // unless the player is looking about.
  let turning = 0;
  function answer(i: number) {
    if (parley.choose(i)) audio.play({ name: "ui.click" });
  }
  // The witch's black magic for the session (src/spells.ts).
  const magic = new Grimoire();
  mark("menu parts");
  const view = await create(canvas, report);
  // Where people can go about the city, worked out while the menu is up: it is
  // asked for the moment play is pressed (src/crowd.ts).
  chores.add("ways", surveying(new Navigation(), districtSpawn), true);
  // Graphics: a preset, or the player's own mix under Custom. Auto and
  // adaptive Custom lower the resolution when frames run long, and Auto also
  // draws less or more to suit the machine (src/fit.ts).
  const renderer = view.stats?.(false).renderer ?? "",
    firstTier = () => startTier(renderer, !!view.software);
  let kept: Storage | undefined;
  try {
    kept = localStorage;
  } catch {
    // Storage is blocked: measure on every visit.
  }
  let fitter = new Fitter((kept && recall(kept, renderer)) ?? firstTier());
  const auto = () => vault.save.settings.graphics === "auto";
  const level = () =>
    presetName(vault.save.settings.graphics, !!view.software, fitter.tier);
  const fitNote = document.querySelector<HTMLElement>("#fitNote")!;
  function describeFit() {
    fitNote.hidden = !auto();
    fitNote.textContent =
      "Fitted to this computer: " +
      level() +
      " detail, " +
      Math.round(100 / governor.scale) +
      "% resolution";
  }
  let governor = new Governor(),
    adaptive = false;
  const customBox = document.querySelector<HTMLElement>("#customGraphics")!;
  const option = <T extends HTMLElement>(id: string) =>
    document.querySelector<T>("#" + id)!;
  const shadowPick = option<HTMLSelectElement>("gfxShadows"),
    grassPick = option<HTMLInputElement>("gfxGrass"),
    postPick = option<HTMLInputElement>("gfxPost"),
    resolutionPick = option<HTMLInputElement>("gfxResolution"),
    adaptivePick = option<HTMLInputElement>("gfxAdaptive");
  // A tier chosen in play waits for a calm moment (see frame), as its
  // shaders compile behind the loading screen.
  let refitDue = false,
    stillFor = 0;
  function applyGraphics() {
    refitDue = false;
    const s = vault.save.settings,
      q = resolve(s.graphics, s.custom, !!view.software, fitter.tier);
    view.quality?.(q);
    governor = new Governor(q.scale, Math.max(2, q.scale));
    adaptive = q.adaptive;
    customBox.hidden = s.graphics !== "custom";
    describeFit();
  }
  // Auto moved to another tier: apply it and keep it for the next visit.
  function refit() {
    applyGraphics();
    if (kept) keepTier(kept, renderer, fitter.tier);
  }
  {
    const c = vault.save.settings.custom;
    shadowPick.value = c.shadows;
    grassPick.checked = c.grass;
    postPick.checked = c.post;
    resolutionPick.value = String(c.resolution);
    adaptivePick.checked = c.adaptive;
  }
  applyGraphics();
  graphics.onchange =
    shadowPick.onchange =
    grassPick.onchange =
    postPick.onchange =
    resolutionPick.onchange =
    adaptivePick.onchange =
      () => {
        // Choosing Auto measures the machine afresh.
        if (graphics.value === "auto" && !auto())
          fitter = new Fitter(firstTier());
        vault.save.settings = {
          ...vault.save.settings,
          graphics: graphics.value as Graphics,
          custom: {
            shadows: shadowPick.value as Custom["shadows"],
            grass: grassPick.checked,
            post: postPick.checked,
            resolution: Number(resolutionPick.value),
            adaptive: adaptivePick.checked,
          },
        };
        vault.commit();
        applyGraphics();
      };
  const keys = new Set<string>();
  const taps = new Set<string>();
  // The guided tutorial while it runs (src/tutorial.ts), whether it is
  // choosing its own area, and seconds played, for the controls reminder.
  let tutor: Tutorial | undefined,
    staging = false,
    played = 0;
  // Walk, run or sprint, from taps and holds of the sprint key.
  const stride = gait();
  let p = spawn(),
    yaw = 0,
    pitch = 0.31,
    active = false,
    jump = false;
  // Without pointer lock the free cursor's last position, -1 until a move
  // inside the window, and the direction it last moved on each axis.
  let freeLook = false,
    cursor = -1,
    cursorY = -1,
    pushX = 0,
    pushY = 0;
  // Where shots and building aim: the middle of the screen, captured or not.
  let aimYaw = 0,
    aimPitch = 0.31;
  // Programs not yet compiled on entering play compile behind the loading
  // screen, which shows only while some are (src/warmup.ts). ?nowarm
  // leaves them to compile in play, for comparison.
  const warmup = new Warmup(),
    warmable = !new URLSearchParams(location.search).has("nowarm");
  let previous = performance.now(),
    debt = 0,
    frames = 0,
    last = previous,
    fps = 0;
  // The towns and the road between them, while the city is being played.
  let places: Places | undefined,
    // Whether the player has been told the hills go nowhere, this time.
    turned = false;
  function reset() {
    parley.end();
    places?.home();
    places = undefined;
    magic.clear();
    combat.build.clear();
    view.sync?.(combat.build);
    restoreRange();
    resetProps();
    resetPool();
    weather = new Weather();
    cues = new Cues();
    combat = new Combat();
    combat.hunt = hunt;
    combat.conditions.hour = day.hour;
    combat.apply(perks(profile()));
    p = spawn();
    rig = new Rig();
    yaw = 0;
    pitch = 0.31;
    survey = new Survey();
    expanded = false;
    // The fighting starts hand out the bow and a quiver, the practice
    // areas a few bombs to try on targets and structures. Practice bombs
    // are lent: they stop at the cap and are taken back on the way out.
    const arm = (arrows: number, bombs: number) => {
      const bow = combat.bag[bowSlot];
      bow.owned = true;
      bow.loaded = 1;
      combat.pack.give(ids.arrows, arrows);
      combat.pack.lend(ids.bomb, bombs);
      combat.equip(bowSlot);
    };
    if (cityStart) {
      Object.assign(p, districtSpawn);
      pitch = 0.16;
      arm(15, 0);
      // The busy city: crowds, the watch and roof sentries (src/crowd.ts),
      // and the road to the next one (src/place.ts).
      mark("menu");
      places = new Places(combat).begin();
      mark("people");
    }
    if (stealthStart) {
      p.x = trainingStart.x;
      p.z = trainingStart.z;
      yaw = Math.PI;
      pitch = 0.18;
      combat.bag[2].owned = true;
      combat.equip(2);
      combat.patrol = new Patrol(combat, false, true);
    }
    if (patrolStart) {
      p.z = -20;
      pitch = 0.04;
      rig.offset = rig.restingOffset = 0.8;
      yaw = -0.06;
      arm(15, 0);
      // The city watch keeps the peace about the start line.
      combat.patrol = new Patrol(combat, false, false, true);
    }
    if (depotStart) {
      p.x = 11.05;
      p.z = -22;
      pitch = 0.26;
    }
    if (construction) {
      p.x = 20;
      p.z = -18;
      pitch = 0.29;
      combat.build.active = true;
      combat.pack.lend(ids.bomb, 3);
    }
    if (arena) {
      p.x = -19;
      p.z = -17;
      rig.offset = rig.restingOffset = 0.82;
      yaw = -0.149;
      pitch = 0.04;
      arm(12, 3);
    }
    // The tutorial puts the player at its station with its gear.
    if (tutor) {
      const view = seat(tutor, p, combat);
      yaw = view.yaw ?? yaw;
      pitch = view.pitch ?? pitch;
    }
    jump = false;
    keys.clear();
    taps.clear();
    debt = 0;
  }
  function play() {
    pack.root.hidden = true;
    if (devPanel) devPanel.root.hidden = true;
    started = true;
    armed = false;
    active = true;
    menu.hidden = true;
    hud.hidden = false;
    readout.hidden = false;
    if (auto() && (refitDue || fitter.climb())) refit();
    fitter.restart();
    previous = performance.now();
    if (view.warm && warmable) warmup.begin(previous);
    cursor = -1;
    pushX = pushY = 0;
    if (touch) unlocked();
    else
      try {
        canvas.requestPointerLock()?.catch(unlocked);
      } catch {
        unlocked();
      }
  }
  // Embedded previews and some browsers refuse pointer lock. The mouse still
  // turns the camera from its movement, and a later click on the canvas
  // retries the lock.
  function unlocked() {
    if (document.pointerLockElement || freeLook) return;
    freeLook = true;
    // A touch screen looks with the sticks; there is no mouse to capture.
    if (active && !touch)
      combat.notify("Mouse not captured - click the game to capture it");
  }
  function choose(mode: Mode) {
    // Any other change of area ends the tutorial.
    if (!staging) tutor = undefined;
    arena = mode === "range";
    construction = mode === "workshop";
    depotStart = mode === "depot";
    patrolStart = mode === "patrol";
    cityStart = mode === "city";
    stealthStart = mode === "stealth";
  }
  function announce(text: string, seconds = 4) {
    banner.textContent = text;
    bannerUntil = performance.now() + seconds * 1000;
  }
  function abandon() {
    tracker = undefined;
    due = false;
    if (vault.save.run) {
      vault.save.run = undefined;
      vault.commit();
    }
  }
  function free(mode: Mode) {
    abandon();
    choose(mode);
    reset();
    play();
  }
  // The guided tutorial is one walk through the grounds. Starting or
  // restarting it resets the area it has reached and puts the player at
  // the station there (src/tutorialRun.ts seat); moving on never does.
  function stage() {
    if (!tutor) return;
    staging = true;
    choose(tutor.area);
    staging = false;
    reset();
  }
  // Walking into a practice area sets it up round the player, who stays
  // where they are: the stealth yard's guards, build mode, the city's people.
  function enterArea(mode: Mode) {
    parley.end();
    staging = true;
    choose(mode);
    staging = false;
    combat.build.active = mode === "workshop";
    // The yard lends practice bombs; anywhere else takes back what is left.
    if (mode === "workshop") combat.pack.lend(ids.bomb, 3);
    else if (mode !== "range") combat.pack.settle();
    combat.horses?.release(p);
    combat.horses = undefined;
    places?.home();
    places = undefined;
    combat.patrol =
      mode === "stealth" ? new Patrol(combat, false, true) : undefined;
    if (mode === "city") places = new Places(combat).begin();
    survey = new Survey();
  }
  function remember(done = !!vault.save.tutorial?.done) {
    vault.save.tutorial = { done, step: tutor && !done ? tutor.step.id : "" };
    vault.commit();
  }
  function teach(from = resumeAt(vault.save.tutorial)) {
    abandon();
    tutor = new Tutorial(from);
    stage();
    remember();
    play();
    announce("Tutorial\n" + tutor.step.section);
  }
  // Finished, or skipped: the city is next either way.
  function graduate(skipped: boolean) {
    const was = tutor;
    tutor = undefined;
    remember(true);
    if (skipped || !was) return free("city");
    audio.play({ name: "complete" });
    announce("Tutorial complete\nThe city is yours", 5);
  }
  // Enter, or Skip on a touch screen, moves past a tutorial step. Skipping
  // a walk puts the player where it led.
  function skipLesson() {
    if (!tutor) return;
    const goal = tutor.praise ? undefined : tutor.step.goal;
    if (goal) {
      const y = goal.y ?? 0;
      combat.horses?.release(p);
      Object.assign(p, { x: goal.x, y, z: goal.z, vx: 0, vy: 0, vz: 0 });
      p.grounded = y < 0.05;
      p.tr = traversal();
      if (goal.yaw !== undefined) yaw = p.facing = goal.yaw;
    }
    lesson(tutor.next());
  }
  function lesson(step: ReturnType<Tutorial["next"]>) {
    if (!tutor) return;
    // The chime when a step is done; the next follows after a moment.
    if (step.finished) audio.play({ name: "objective" });
    if (!step.advanced) return;
    if (step.done) return graduate(false);
    const was = tutor.list[tutor.index - 1]?.section;
    if (step.enter) enterArea(step.enter);
    if (tutor.step.section !== was) announce(tutor.step.section, 2.5);
    lessonGear(combat, tutor.step.gear);
    remember();
  }
  function checkpoint() {
    if (!tracker) return;
    vault.save.run = capture(combat, p, yaw, pitch, tracker);
    vault.commit();
    due = false;
  }
  function begin(m: Mission) {
    choose(m.mode);
    reset();
    tracker = new Tracker(m);
    checkpoint();
    play();
    announce(m.name + "\n" + m.category);
  }
  // Rebuild the session for the mission's area, then lay the checkpoint over it.
  function resume(run: Run) {
    const m = findMission(run.mission);
    if (!m) return;
    choose(m.mode);
    reset();
    if (run.town === "leeward") places?.go(leeward);
    restore(run, combat, p);
    yaw = run.yaw;
    pitch = run.pitch;
    tracker = new Tracker(m, run);
    due = false;
    view.sync?.(combat.build);
  }
  // Take up a city challenge where the player stands, without a reset.
  function take(m: Mission) {
    tracker = new Tracker(m);
    due = false;
    checkpoint();
    announce(m.name + "\n" + m.category);
    audio.play({ name: "objective" });
  }
  function facts(): Facts {
    const agents = combat.patrol?.agents ?? [];
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      state: p.state,
      grounded: p.grounded,
      built: p.grounded && !!surface(p)?.built,
      detected: agents.some(
        (a) => a.target.hp && a.role !== "Civilian" && a.group === "Engaged",
      ),
      // Harm done by the player, not the city watch's bullying.
      civilianHurt: !!combat.patrol?.civilianHurt,
      ...deeds.facts(),
    };
  }
  // Apply an XP gain everywhere it shows, and describe it.
  function credit(gain: ReturnType<typeof award>, headline: string) {
    combat.apply(perks(profile()));
    vault.commit();
    audio.play({ name: gain.levelled ? "levelup" : "objective" });
    return (
      headline +
      "   +" +
      gain.xp +
      " XP" +
      (gain.levelled
        ? "\nLevel " +
          gain.level +
          " reached. Upgrade point earned." +
          (gain.unlocked.length
            ? "\nUnlocked " + gain.unlocked.join(", ") + "."
            : "")
        : "")
    );
  }
  // The main menu offers New game and Continue until play begins. After
  // that the same panel is the pause menu.
  let started = false,
    armed = false;
  const hasCareer = () => {
    const c = profile();
    return c.xp > 0 || c.found.length > 0 || Object.keys(c.missions).length > 0;
  };
  function advance(events: GameEvent[]) {
    const t = tracker;
    if (!t || t.status !== "active") return;
    for (const i of t.update(facts(), events)) {
      const o = t.mission.objectives[i];
      combat.notify((o.side ? "Side objective: " : "Objective: ") + o.text);
      deeds.handOver(o);
      audio.play({ name: "objective" });
      // No checkpoint so late in a timed mission that it cannot be won.
      if (o.checkpoint && (t.remaining === undefined || t.remaining > 15))
        due = true;
    }
    const status = t.status as Tracker["status"];
    // A city challenge settles in the street, without leaving play.
    if (status !== "active" && isChallenge(t.mission)) {
      const head =
        status === "complete"
          ? credit(award(profile(), t), t.mission.name)
          : t.mission.name;
      tracker = undefined;
      vault.save.run = undefined;
      announce(head + deeds.settle(t), 6);
      if (status === "failed") audio.play({ name: "failed" });
      vault.commit();
      return;
    }
    if (status === "complete") {
      vault.save.run = undefined;
      outcome = {
        heading: "Mission complete",
        detail: credit(award(profile(), t), t.mission.name),
      };
    } else if (status === "failed")
      outcome = {
        heading: "Mission failed",
        detail:
          t.mission.name +
          ": " +
          t.reason +
          ". Retry returns to the last checkpoint.",
      };
    else if (
      due &&
      p.grounded &&
      p.health > 0 &&
      !p.tr.grip &&
      !p.tr.action &&
      !p.tr.dive
    ) {
      checkpoint();
      combat.notify("Checkpoint saved");
      audio.play({ name: "checkpoint" });
    }
  }
  function menuState() {
    const run = tracker ? undefined : vault.save.run;
    const saved = run && findMission(run.mission);
    resumeButton.hidden = !saved && (started || !hasCareer());
    resumeButton.textContent = saved ? "Continue: " + saved.name : "Continue";
    if (!started)
      start.textContent = armed ? "Erase progress and start over" : "New game";
    // Tutorial replays, or carries on from the station it was left at.
    const taught = vault.save.tutorial;
    tutorialButton.textContent = tutor
      ? "Restart tutorial"
      : taught?.step && !taught.done
        ? "Continue tutorial"
        : "Tutorial";
    skipButton.hidden = !tutor && (started || !!taught?.done);
    // In the tutorial it ends it, wherever it has got to; before, it skips.
    skipButton.textContent = tutor ? "End tutorial" : "Skip tutorial";
    const spare = points(profile());
    careerLine.textContent = [
      standing(profile()) +
        (spare
          ? "   /   " + spare + " upgrade point" + (spare > 1 ? "s" : "")
          : ""),
      notices[vault.status],
    ]
      .filter(Boolean)
      .join("\n");
  }
  function pause(heading = "Paused", detail = intro) {
    if (!active) return;
    active = false;
    letGo();
    taps.clear();
    jump = false;
    menu.hidden = false;
    hud.hidden = true;
    readout.hidden = true;
    title.textContent = heading;
    blurb.textContent = detail;
    showTab("play");
    audio.play({
      name:
        heading === "Mission complete"
          ? "complete"
          : heading === "Mission failed"
            ? "failed"
            : "ui.back",
    });
    start.textContent =
      tracker?.status === "failed"
        ? "Retry"
        : tracker?.status === "complete"
          ? "Keep exploring"
          : "Resume";
    restart.hidden = false;
    menuState();
    document.exitPointerLock();
  }
  const resumeButton = document.querySelector<HTMLButtonElement>("#resume")!;
  menuReady = true;
  const missionsButton =
    document.querySelector<HTMLButtonElement>("#missions")!;
  const career = board(
    profile,
    // A city challenge is taken up from its giver: the board shows the way.
    (m) => {
      if (!isChallenge(m)) return begin(m);
      deeds.tracked = m.id;
      if (cityStart && started) play();
      else free("city");
    },
    () => {
      combat.apply(perks(profile()));
      vault.commit();
    },
    () => {
      abandon();
      vault.erase();
      parley.forget();
      combat.apply(perks(profile()));
    },
    (text) => keymap.relabel(text),
  );
  missionsButton.disabled = false;
  missionsButton.onclick = () =>
    career.open(tracker?.mission ?? next(profile()));
  document.querySelector<HTMLButtonElement>("#closeBoard")!.onclick = () => {
    career.root.hidden = true;
    menuState();
  };
  resumeButton.onclick = () => {
    if (!vault.save.run) return free("city");
    resume(vault.save.run);
    play();
  };
  menuState();
  start.disabled = false;
  start.onclick = () => {
    if (!started) {
      // Starting over erases the career, so it takes a second click.
      if ((hasCareer() || vault.save.run) && !armed) {
        armed = true;
        return menuState();
      }
      if (armed) {
        abandon();
        vault.erase();
        parley.forget();
        combat.apply(perks(profile()));
      }
      // The tutorial first, until it has been finished or skipped once.
      return vault.save.tutorial?.done ? free("city") : teach(0);
    }
    if (tracker?.status === "failed") {
      // Out of time: a checkpoint would only run out again.
      if (vault.save.run && tracker.reason !== "Time up")
        resume(vault.save.run);
      else return begin(tracker.mission);
    } else if (tracker?.status === "complete") tracker = undefined;
    play();
  };
  tutorialButton.disabled = false;
  tutorialButton.onclick = () => teach(tutor ? 0 : undefined);
  skipButton.onclick = () => graduate(true);
  // The practice areas are for development and tests: ?areas shows their
  // buttons, ?area=range starts in one, ?lesson=bow at a tutorial step.
  const query = new URLSearchParams(location.search);
  document.querySelector<HTMLElement>("#practice")!.hidden = !(
    import.meta.env.DEV ||
    query.has("dev") ||
    query.has("areas")
  );
  button("yard").disabled = false;
  button("yard").onclick = () => free("yard");
  workshop.disabled = false;
  workshop.onclick = () => free("workshop");
  range.disabled = false;
  range.onclick = () => free("range");
  restart.onclick = () => {
    if (tracker) return begin(tracker.mission);
    reset();
    play();
  };
  canvas.onclick = () => {
    if (active && !document.pointerLockElement) play();
  };
  // Opening the pack or the developer panel releases the mouse, and the
  // browser reports that later. Closing them quickly can resume play before
  // the report arrives, so a release the game asked for is not a pause.
  let releasing = false;
  function release() {
    if (document.pointerLockElement) releasing = true;
    document.exitPointerLock();
  }
  document.onpointerlockchange = () => {
    if (document.pointerLockElement) freeLook = false;
    else if (releasing) releasing = false;
    else pause();
  };
  document.onpointerlockerror = unlocked;
  document.documentElement.onmouseleave = () => {
    cursor = -1;
    pushX = pushY = 0;
  };
  window.onblur = () => pause();
  const cityButton = document.querySelector<HTMLButtonElement>("#city")!;
  cityButton.disabled = false;
  cityButton.onclick = () => free("city");
  const stealth = document.querySelector<HTMLButtonElement>("#stealth")!;
  stealth.disabled = false;
  stealth.onclick = () => free("stealth");
  district.disabled = false;
  district.onclick = () => free("patrol");
  depot.disabled = false;
  depot.onclick = () => free("depot");
  closePack.onclick = play;
  function togglePack() {
    if (!pack.root.hidden) {
      play();
      return;
    }
    if (!active) return;
    active = false;
    letGo();
    taps.clear();
    jump = false;
    debt = 0;
    release();
    hud.hidden = true;
    combat.previous.clear();
    pack.open(combat, p);
    audio.play({ name: "ui.open" });
  }
  // A physical key or mouse button went down. Fixed keys are handled
  // here. Everything else is looked up in the keymap and pressed by token.
  function down(code: string, e: Event) {
    if (rebinding.capturing()) return;
    const mouse = code.startsWith("Mouse");
    const hits = keymap.tokens(code, active && combat.build.active);
    if (
      (!mouse && hits.some((h) => h.token === "KeyI")) ||
      (!pack.root.hidden && code === "Escape")
    ) {
      e.preventDefault();
      togglePack();
      return;
    }
    if (!pack.root.hidden) return;
    if (!career.root.hidden) {
      if (code === "Escape") {
        career.root.hidden = true;
        menuState();
      }
      return;
    }
    if (code === "F3") {
      e.preventDefault();
      stats.hidden = !stats.hidden;
    }
    if (
      devPanel &&
      (code === "F4" || (code === "Escape" && !devPanel.root.hidden))
    ) {
      e.preventDefault();
      return toggleDev();
    }
    if (devPanel && !devPanel.root.hidden) return;
    if (!active) return;
    if (code === "Escape") return pause();
    // Enter skips a tutorial step, unless it is bound to an action.
    if (code === "Enter" && tutor && !hits.length) {
      e.preventDefault();
      return skipLesson();
    }
    // Whatever the number keys are bound to, they answer somebody first.
    const said = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (said && parley.turn && !parley.turn.over) {
      e.preventDefault();
      return answer(Number(said[1]) - 1);
    }
    // Bound keys must not also scroll the page or move the focus.
    if (hits.length && !mouse) e.preventDefault();
    for (const h of hits) press(h.token, h.build);
  }
  // Whether the interact key has something nearer to hand than a talk.
  const busyHands = () =>
    !!nearFixture(p, yaw)?.prompt || !!carryPrompt(p) || riverLife.boarding;
  function press(code: string, building: boolean) {
    if (!active) return;
    if (code === "KeyI") return togglePack();
    if (code === "KeyP") return pause();
    const b = combat.build;
    // The interact key and the attack take the reply that is marked.
    if (
      (code === "KeyE" || code === "Fire") &&
      !b.active &&
      parley.turn &&
      !parley.turn.over
    )
      return answer(talking.marked);
    if (code === "Fire" || code === "Aim") {
      if (b.active) {
        // In build mode the aim key arrives as remove instead, and Z
        // leaves build mode.
        if (code === "Fire") {
          b.aim(p, lastEye, aimYaw, aimPitch);
          if (p.tr.grip || p.tr.dive || p.tr.action)
            b.notify("Finish movement first");
          else b.input("Fire", p, yaw);
          view.sync?.(b);
        }
        return;
      }
      keys.add(code);
      if (code === "Fire") taps.add("Fire");
      return;
    }
    if (cityStart && code === "KeyM" && !b.active) {
      expanded = !expanded;
      return;
    }
    if (code === "KeyZ") {
      expanded = false;
      b.active = !b.active;
      b.cursor = undefined;
      b.ticks = 0;
      keys.delete("Fire");
      keys.delete("Aim");
      taps.clear();
      return;
    }
    if (b.active && building) {
      b.aim(p, lastEye, aimYaw, aimPitch);
      b.input(code, p, yaw);
      view.sync?.(b);
      return;
    }
    if (code === "KeyU") {
      b.aim(p, lastEye, aimYaw, aimPitch);
      b.input("KeyU", p, yaw);
      view.sync?.(b);
      return;
    }
    // E at a counter on Shop Row talks to whoever serves, and is not also
    // a climb (src/trade.ts). G is the challenges'.
    if (code === "KeyE" && !combat.horses?.mine && trade.use(p)) return;
    // Then anybody else in front of them who could be talked to, unless it
    // is for a ladder or the like, or to climb with on the move.
    const wall = keys.has("KeyW") && climbable(p, 1.5).length > 0;
    if (code === "KeyE" && !wall && !busyHands() && parley.start(p, yaw)) {
      turning = 1.1;
      audio.play({ name: "ui.open" });
      return;
    }
    if (code === "KeyQ") rig.shoulder *= -1;
    if (code === "KeyB") {
      if (tutor)
        return combat.notify(
          "Finish the tutorial first, or end it from the menu",
        );
      abandon();
      choose(arena ? "yard" : "range");
      reset();
      return;
    }
    if (code === "KeyR") return tracker ? begin(tracker.mission) : reset();
    if (code === "NextSpell") {
      const next = magic.next();
      if (next) combat.notify("Spell: " + magic.status);
      return;
    }
    // A released and re-pressed key can span less than one physics tick.
    combat.previous.delete(code);
    if (code === "Space") jump = true;
    if (
      [
        // A tap of the sprint key shorter than a frame still toggles the run.
        "ShiftLeft",
        "KeyN",
        "KeyJ",
        "KeyK",
        "KeyL",
        "KeyE",
        "KeyF",
        "KeyC",
        "KeyV",
        "KeyH",
        "KeyG",
        "KeyY",
        "Digit1",
        "Digit2",
        "Digit3",
        "Digit4",
        "Cast",
        "Hood",
      ].includes(code)
    )
      taps.add(code);
    keys.add(code);
  }
  const up = (code: string) => {
    for (const token of keymap.held(code)) keys.delete(token);
  };
  // Keys held through a pause keep repeating. Take the held movement
  // keys back from those repeats, since their first press was cleared.
  const holds = ["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "KeyC", "KeyE"];
  window.onkeydown = (e) => {
    if (!e.repeat) return down(normalise(e.code), e);
    if (!active || rebinding.capturing()) return;
    for (const h of keymap.tokens(normalise(e.code), combat.build.active))
      if (!h.build && holds.includes(h.token)) keys.add(h.token);
  };
  // Leaving play forgets held keys, except the grip on a wall or a ride,
  // which would otherwise drop the player on the next tick.
  function letGo() {
    const gripping = (p.tr.grip || p.tr.ride) && keys.has("KeyE");
    keys.clear();
    // A sprint key let go of this way is neither a tap nor a sprint.
    stride.held = 0;
    if (gripping) keys.add("KeyE");
    // Forgotten too, so a bow drawn on attack is dropped, not loosed.
    combat.previous.delete("Fire");
  }
  window.onkeyup = (e) => up(e.code);
  canvas.oncontextmenu = (e) => e.preventDefault();
  // Babylon cancels pointerdown on the canvas, and then the browser never
  // sends mousedown or mouseup. So buttons are read from pointer events.
  // A second button pressed while another is held comes as a pointermove
  // with a new set of buttons, so every event compares the whole set.
  const bits = [
    [1, 0],
    [2, 2],
    [4, 1],
    [8, 3],
    [16, 4],
  ];
  let held = 0;
  function buttons(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    for (const [bit, button] of bits) {
      if (e.buttons & bit && !(held & bit)) down("Mouse" + button, e);
      else if (!(e.buttons & bit) && held & bit) up("Mouse" + button);
    }
    held = e.buttons;
  }
  window.addEventListener("pointerdown", buttons);
  window.addEventListener("pointerup", buttons);
  window.addEventListener("blur", () => (held = 0));
  // Ctrl crouches and slides, and Chrome never lets a page keep Ctrl+W for
  // itself: ask before the tab closes mid-game while Ctrl is down.
  window.addEventListener("beforeunload", (e) => {
    if (active && ctrl) e.preventDefault();
  });
  let ctrl = false;
  for (const kind of ["keydown", "keyup"] as const)
    window.addEventListener(kind, (e) => (ctrl = e.ctrlKey));
  window.addEventListener("blur", () => (ctrl = false));
  window.onwheel = (e) => {
    if (active && parley.turn && !parley.turn.over)
      return talking.turn(Math.sign(e.deltaY));
    if (active)
      rig.distance = Math.max(
        2,
        Math.min(8, rig.distance + Math.sign(e.deltaY) * 0.5),
      );
  };
  function look(dx: number, dy: number) {
    if (Math.abs(dx) > 0.004) turning = 0;
    yaw += dx;
    pitch = Math.max(lookPitch.up, Math.min(lookPitch.down, pitch + dy));
  }
  // On a touch screen the view swings round behind the player as they
  // move (src/followCamera.ts), so one thumb can run and steer.
  const followCam = follow();
  // Phones and tablets: sticks and buttons on screen (src/touch.ts) send
  // the same tokens the keys do.
  const touch = touchScreen()
    ? touchControls(document.querySelector<HTMLElement>("#touch")!, {
        press: (token) => press(token, false),
        release: (token) => {
          keys.delete(token);
        },
        // A drag looks round by hand, and the follow camera waits.
        look(dx, dy) {
          look(dx, dy);
          looked(followCam);
        },
        sensitivity: () => Number(sensitivity.value),
        skip: () => {
          if (active && tutor) skipLesson();
        },
      })
    : undefined;
  document.documentElement.classList.toggle("touch", !!touch);
  // What the tutorial calls an action: its touch control on a touch screen.
  const actionLabel = (id: string) =>
    (touch && touch.label(id)) || keymap.label(id);
  window.onpointermove = (e) => {
    buttons(e);
    if (!active) return;
    const scale = Number(sensitivity.value) * 0.001;
    if (document.pointerLockElement) {
      cursor = -1;
      look(e.movementX * scale, e.movementY * scale);
      return;
    }
    // Without capture the mouse turns the camera from its movement just the
    // same. The first move after starting or re-entering the window only
    // finds the cursor, since its jump there is not a look.
    const known = cursor >= 0,
      { dx, dy } = mouseDelta(e, { x: cursor, y: cursorY });
    cursor = e.clientX;
    cursorY = e.clientY;
    if (!known) return;
    if (dx) pushX = Math.sign(dx);
    if (dy) pushY = Math.sign(dy);
    look(dx * scale, dy * scale);
  };
  const profiler = new Profiler();
  let ticks = 0;
  // Developer mode: a development build, or ?dev in the address. Its code
  // is loaded only then.
  const dev: DevState = {
    god: false,
    stamina: false,
    layers: new Set<Layer>(),
  };
  let devPanel: { root: HTMLElement; open(): void } | undefined,
    devNav: Navigation | undefined,
    drawn = false,
    debugCount = 0;
  if (import.meta.env.DEV || new URLSearchParams(location.search).has("dev")) {
    const { devTools } = await import("./devtools");
    devPanel = devTools({
      state: dev,
      player: () => p,
      combat: () => combat,
      day,
      weather: () => weather,
      teleport(at, facing) {
        combat.horses?.release(p);
        Object.assign(p, { ...at, vx: 0, vy: 0, vz: 0, grounded: false });
        if (facing !== undefined) yaw = p.facing = facing;
        p.tr = traversal();
        rig = new Rig();
      },
      aim() {
        const hit = combat.cast(
          lastEye,
          {
            x: Math.sin(aimYaw) * Math.cos(aimPitch),
            y: -Math.sin(aimPitch),
            z: Math.cos(aimYaw) * Math.cos(aimPitch),
          },
          80,
        );
        // Stand off the surface, so the player is not put inside it.
        if (!hit.body) return undefined;
        const back = 0.45;
        return {
          x: hit.point.x - Math.sin(aimYaw) * Math.cos(aimPitch) * back,
          y: hit.point.y + Math.sin(aimPitch) * back,
          z: hit.point.z - Math.cos(aimYaw) * Math.cos(aimPitch) * back,
        };
      },
      close: () => toggleDev(),
      changed: () => audio.play({ name: "ui.click" }),
    });
    document.querySelector("header")!.append(" / DEV  F4");
  }
  function toggleDev() {
    if (!devPanel) return;
    if (!devPanel.root.hidden) return play();
    if (!active) return;
    active = false;
    letGo();
    taps.clear();
    jump = false;
    debt = 0;
    release();
    devPanel.open();
  }
  let perf: string[] = [];
  // ?bench exposes the measurements to the benchmark script, and lets the
  // picture tour (tests/tour.cjs) stand anywhere and look about.
  const bench = new URLSearchParams(location.search).has("bench");
  if (bench)
    Object.assign(window, {
      crosswindBench: {
        report: () => ({
          ...profiler.report(),
          ...view.stats?.(true),
          laps: laps.report(),
        }),
        reset() {
          profiler.reset();
          laps.reset();
        },
        steps: () => steps,
        census: () => view.census?.(),
        programs: () => view.programs?.(),
        treeLife: view.treeLife,
        animals: hunt.show,
        // Hurts the nearest animal and lets some seconds go by, and puts
        // things in the pack, for pictures of a hunt.
        wound(seconds: number) {
          const [m] = hunt.wild.list
            .filter(
              (a) => a.doing !== "gone" && a.doing !== "down" && a.size > 0.75,
            )
            .sort(
              (a, b) =>
                Math.hypot(a.pos.x - p.x, a.pos.z - p.z) -
                Math.hypot(b.pos.x - p.x, b.pos.z - p.z),
            );
          if (!m) return;
          hunt.calm = false;
          hunt.step(p, combat);
          hunt.hit(combat, m, 60, "arrow", "haunch", p);
          for (let i = 0; i < seconds * 60; i++) hunt.step(p, combat);
          return { kind: m.kind, doing: m.doing, at: m.pos };
        },
        give: (id: number, qty: number) => combat.pack.give(id, qty),
        drawnWith: (program: string) => view.drawnWith?.(program),
        go(x: number, z: number, facing: number, tilt = 0.12, y?: number) {
          combat.horses?.release(p);
          Object.assign(p, {
            x,
            z,
            y: y ?? groundAt(x, z),
            vx: 0,
            vy: 0,
            vz: 0,
            grounded: true,
          });
          yaw = p.facing = facing;
          pitch = tilt;
          p.tr = traversal();
          rig = new Rig();
        },
        // Aims for as long as it is told to: a mouse button held by a script
        // is let go again by the browser's own idea of the mouse.
        aim(on: boolean) {
          if (on) keys.add("Aim");
          else keys.delete("Aim");
        },
        at: () => ({ x: p.x, y: p.y, z: p.z, state: p.state }),
        hour(h: number) {
          day.hour = h;
        },
        clear() {
          weather.force = 0;
        },
        // Stands the player before the nearest person of a kind and, unless
        // they are only to be looked at, begins to talk and answers.
        meet(kind: string, picks?: number[], off = 1.9) {
          const { patrol } = combat;
          if (!patrol) return;
          const near = [...parley.town(patrol).by.values()]
            .filter(
              (a) =>
                a.target.hp &&
                !a.inside &&
                !a.hostile &&
                parley.kindOf(a) === kind,
            )
            .sort(
              (a, b) =>
                Math.hypot(a.pos.x - p.x, a.pos.z - p.z) -
                Math.hypot(b.pos.x - p.x, b.pos.z - p.z),
            );
          for (const a of near) {
            this.go(
              a.pos.x + Math.sin(a.yaw) * off,
              a.pos.z + Math.cos(a.yaw) * off,
              a.yaw + Math.PI,
              0.1,
              a.pos.y,
            );
            if (parley.mark(p, yaw)?.agent !== a) continue;
            if (picks) {
              parley.start(p, yaw);
              for (const i of picks) answer(i);
              yaw = parley.facing(p, rig.shoulder) ?? yaw;
            }
            return parley.turn ?? parley.prompt(p, yaw);
          }
        },
      },
    });
  // Live detail for the telemetry panel, worked out only while it shows.
  function inspect() {
    const b = combat.build,
      agents = combat.patrol?.agents ?? [];
    const near = nearFixture(p, yaw)?.prompt,
      carry = carryPrompt(p),
      pick = combat.pack.prompt(p),
      opening = combat.patrol && opportunity(combat.patrol, p, yaw);
    const actions = [
      near,
      carry,
      pick,
      opening ? opening.kind + " takedown" : "",
    ].filter(Boolean);
    const short = (n: number) => n.toFixed(2);
    return [
      "STEP  " + ticks + " ticks this frame",
      "MOVE  " +
        p.state +
        (p.tr.action ? " / " + p.tr.action : "") +
        (p.tr.ride ? " / ride " + p.tr.ride.kind : "") +
        (p.tr.grip ? " / grip " + p.tr.grip.kind : "") +
        (p.tr.swim ? " / swim" : "") +
        " / " +
        (p.grounded ? "grounded" : "airborne"),
      "VEL  " +
        [p.vx, p.vy, p.vz].map(short).join("   ") +
        "   /   " +
        Math.hypot(p.vx, p.vz).toFixed(2) +
        " m/s",
      "TRAV  " +
        (actions.length ? actions.join("   /   ") : "none") +
        "   /   " +
        climbable(p, 1.5).length +
        " climbable in reach",
      "ENT  " +
        agents.filter((a) => a.target.hp).length +
        "/" +
        agents.length +
        " agents   /   " +
        combat.targets.filter((t) => t.hp).length +
        " targets   /   " +
        (combat.bombs.length + combat.arrows.length) +
        " projectiles   /   " +
        b.pieces.length +
        " pieces",
      ...(agents.length
        ? [
            "NPC  " +
              agents
                .map(
                  (a) =>
                    a.role +
                    " " +
                    (a.target.hp ? a.traversing || a.state : "down") +
                    " " +
                    Math.round(a.alert * 100) +
                    "%",
                )
                .join("  |  "),
          ]
        : []),
      ...(b.active
        ? ["BUILD  " + b.snap + "   /   " + (b.reason || "valid placement")]
        : []),
      ...(devPanel
        ? [
            "DEV  " +
              (dev.god ? "no damage   " : "") +
              (dev.stamina ? "unlimited stamina   " : "") +
              (dev.layers.size
                ? dev.layers.size + " layers / " + debugCount + " lines"
                : "no layers"),
          ]
        : []),
    ];
  }
  function frame(now: number) {
    if (active) profiler.commit(now - previous);
    ticks = 0;
    if (active && !warmup.active) {
      const interval = now - previous;
      if (
        auto() &&
        !refitDue &&
        fitter.step(interval, profiler.work, governor.spent)
      )
        refitDue = true;
      // Never mid-leap or in a fight: the player stands still, unwatched.
      stillFor =
        refitDue &&
        p.grounded &&
        Math.hypot(p.vx, p.vz) < 0.3 &&
        !p.tr.action &&
        !p.tr.grip &&
        !p.tr.ride &&
        !keys.size &&
        !combat.aiming &&
        !combat.pulling &&
        !combat.patrol?.agents.some((a) => a.target.hp && a.group === "Engaged")
          ? stillFor + interval
          : 0;
      if (stillFor > 600) {
        stillFor = 0;
        refit();
        fitter.restart();
        // No loading screen for this: it came up unasked in play. A note
        // says why the world pauses a moment, if it does.
        if (view.warm && warmable) {
          warmup.begin(now, true);
          combat.notify("Adjusting graphics");
        }
      } else if (adaptive && !(auto() && fitter.processor)) {
        // Fewer pixels do nothing for a busy processor.
        if (governor.step(interval)) {
          view.scale?.(governor.scale);
          describeFit();
        }
      }
    }
    profiler.begin();
    const elapsed = Math.min(0.15, Math.max(0, (now - previous) / 1000));
    if (active) debt += elapsed;
    // Play holds still while its shaders compile.
    if (warmup.active) debt = 0;
    previous = now;
    // A free cursor halts at the window edge. Resting there after moving
    // towards it keeps the camera turning that way.
    const free = active && !document.pointerLockElement;
    if (free && cursor >= 0) {
      const rate = Number(sensitivity.value) * 0.6 * elapsed;
      look(
        edgePush(cursor, innerWidth, pushX) * rate,
        edgePush(cursorY, innerHeight, pushY) * rate * 0.5,
      );
    }
    // The follow camera waits while the player aims (the bow, a bomb, the
    // attack stick or building) and leaves climbs and wall runs to the
    // move. It follows the way the player is actually going, so a stick
    // held forward does not wander.
    if (touch && active && cameraMode.value !== "free") {
      const t = p.tr;
      ({ yaw, pitch } = followStep(followCam, {
        yaw,
        pitch,
        heading: Math.atan2(p.vx, p.vz),
        speed: Math.hypot(p.vx, p.vz),
        aiming:
          keys.has("Aim") ||
          combat.aiming ||
          combat.pulling ||
          combat.draw > 0 ||
          !!combat.lit ||
          combat.build.active ||
          touch.aiming(),
        held: !!(t.grip || t.ride),
        dt: elapsed,
      }));
      pitch = Math.max(lookPitch.up, Math.min(lookPitch.down, pitch));
    }
    rig.talking = !!parley.turn && !parley.turn.over;
    const facing = parley.facing(p, rig.shoulder);
    if (active && turning > 0 && facing !== undefined) {
      const by = Math.min(1, elapsed * 5) * Math.min(1, turning);
      turning -= elapsed;
      yaw += Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw)) * by;
      pitch += (0.07 - pitch) * by;
    }
    aimYaw = yaw;
    aimPitch = pitch;
    canvas.style.cursor = free ? "none" : "";
    while (debt >= dt) {
      const input = stepGait(
        stride,
        taps.size ? new Set([...keys, ...taps]) : keys,
      );
      // The touch stick's push sets the pace (src/touchStick.ts).
      for (const t of touch?.extras() ?? []) input.add(t);
      const before = p.respawns,
        airborne = !p.grounded && !p.tr.swim && !p.tr.grip && !p.tr.ride;
      const pushing = stepProps(p, input, yaw);
      const carried = stepCarry(p, input);
      // No damage: health high enough that one fall cannot empty it.
      if (dev.god) p.health = 1e6;
      // A takedown under way holds the player (src/takedown.ts), and so
      // does pulling an arrow out (src/combat.ts stepPluck).
      const held = combat.patrol?.takedowns;
      // In the saddle the horse does the moving (src/horses.ts). A purse or
      // a challenge at hand has the interact key first.
      const horses = combat.horses,
        use =
          taps.has("KeyG") &&
          !!horses &&
          (horses.mounted ||
            (!held?.busy &&
              !deeds.prompt(p, tracker) &&
              !hunt.fell(p) &&
              !combat.pockets.opening(combat.patrol!, p, yaw))),
        riding = horses?.step(p, input, yaw, jump, use);
      if (use && riding) {
        input.delete("KeyG");
        keys.delete("KeyG");
        taps.delete("KeyG");
      }
      // Climbing aboard a canoe, the river does the moving.
      if (!riding && !riverLife.boarding)
        move(
          p,
          combat.holdStill(held?.filter(input) ?? input),
          yaw,
          jump && !held?.busy && !combat.pluck && !combat.pockets.job,
          riverLife.ground(view.ground),
          pitch,
        );
      // Fish and canoes on the river: a swimmer is pushed off a hull or
      // climbs aboard with the climb key, and a rider is carried with the
      // canoe they stand in, after the step that walked them about on it
      // (src/riverLife.ts).
      riverLife.step(dt, p, riding ? undefined : input);
      // Anglers on the quays, looking up at someone close and keeping
      // them out of where they sit (src/anglers.ts).
      anglers.step(dt, p, riverLife);
      if (dev.god) p.health = 100;
      if (dev.stamina) p.stamina = 100;
      ticks++;
      places?.step(p);
      parley.step(p);
      // At the end of the world the hills go on and the player does not.
      if (cityStart && !inRealm(p.x, p.z, 4)) {
        if (!turned) combat.notify("Only moor for days that way. Turn back");
        turned = true;
      } else turned = false;
      if (pushing && p.grounded && !p.tr.action && !p.tr.grip) p.state = "Push";
      // Weather turns only where there are enemies to notice it.
      const hour = day.step(),
        outdoors = patrolStart || cityStart;
      const air =
        outdoors || weather.force !== undefined
          ? weather.step()
          : { sight: 1, hearing: 1, rain: 0 };
      // Darkness shortens enemy sight too.
      combat.conditions = {
        ...air,
        sight: air.sight * (outdoors ? sky(hour).sight : 1),
        hour,
      };
      const hp = p.health;
      combat.muzzle = view.muzzle?.();
      // The interact key at a challenge is not for combat.
      if (
        cityStart &&
        (deeds.claim(p, tracker, taps.has("KeyG")) ||
          (!riding && entry.claim(p, taps.has("KeyG"))))
      ) {
        input.delete("KeyG");
        keys.delete("KeyG");
      }
      combat.step(p, input, aimYaw, aimPitch, lastEye);
      hunt.step(p, combat);
      // Thefts that were seen are remembered.
      if (combat.infamy) {
        adjust(profile(), 0, combat.infamy);
        combat.infamy = 0;
        vault.commit();
      }
      // Black magic: the witch's spells, cast with their key.
      magic.learn(known(profile()));
      magic.step({ p, combat });
      if (taps.has("Cast") && magic.known.length && !tutor) {
        const said = magic.cast({
          p,
          combat,
          eye: lastEye,
          yaw: aimYaw,
          pitch: aimPitch,
          infamy(n) {
            adjust(profile(), 0, n);
            vault.commit();
          },
        });
        if (said) combat.notify(said);
      }
      if (dev.god) p.health = 100;
      // Sound: what the movement did this tick, then what combat reported.
      for (const cue of cues.watch(
        p,
        // A canoe's bottom boards sit a little below the river outside.
        riverLife.aboard(p) ? "wood" : surfaceUnder(p, surface(p)),
        combat.patrol?.agents.filter((a) => a.target.hp && !a.traversing),
      ))
        audio.play(cue);
      for (const cue of combat.cues.splice(0)) audio.play(cue);
      if (cityStart && survey.update(p)) combat.pack.stock[0] += 30;
      view.sync?.(combat.build);
      if (combat.build.ticks) combat.build.ticks--;
      if (hp > p.health)
        hud.animate(
          [{ backgroundColor: "#ac2038" }, { backgroundColor: "#102335dc" }],
          350,
        );
      if (!p.health || before !== p.respawns) {
        const run = tracker?.status === "active" ? vault.save.run : undefined;
        // The controller respawns a fatal fall itself, so say why it happened.
        const fell = airborne && before !== p.respawns,
          where = playing.town;
        if (run) resume(run);
        else {
          reset();
          // Whoever falls in the other city comes round outside its gate.
          if (places && where !== crosswind) {
            const at = spawnOf(where);
            Object.assign(p, { ...at, y: groundAt(at.x, at.z) });
            places.go(where);
          }
        }
        p.respawns = before + 1;
        combat.notify(
          (fell ? "Fell too far - " : "") +
            (run ? "back to checkpoint" : "respawned"),
        );
        break;
      }
      const events = combat.events.splice(0);
      if (carried === "delivered") {
        events.push({ type: "deliver" });
        combat.notify("Power cell delivered");
        audio.play({ name: "objective" });
      }
      if (cityStart)
        for (const e of events)
          if (e.type === "hunt") {
            const gain = hunted(profile(), e.kind, e.clean);
            if (gain) announce(credit(gain, "First clean " + e.kind));
            vault.commit();
          }
      if (cityStart)
        for (const l of [...landmarks, ...leewardLandmarks]) {
          if (Math.hypot(l.x - p.x, l.z - p.z) > 6) continue;
          const gain = discover(profile(), l.name);
          if (gain) announce(credit(gain, "Discovered " + l.name));
        }
      deeds.sync(combat);
      if (cityStart) {
        const deed = deeds.step(p, combat, tracker);
        if (deed.start) take(deed.start);
        if (entry.step(p, combat).writ) {
          ending.show(deeds.leave());
          outcome = { heading: "Region complete", detail: intro };
        }
      }
      advance(events);
      if (outcome) break;
      if (tutor) {
        const step = tutor.tick(
          observe(p, combat, yaw, pitch, input, events, expanded),
        );
        lesson(step);
      }
      taps.clear();
      jump = false;
      debt -= dt;
    }
    profiler.end("sim");
    if (outcome) {
      pause(outcome.heading, outcome.detail);
      outcome = undefined;
    }
    {
      let changed = false;
      for (const note of combat.notes.splice(0))
        changed = toasts.push(keymap.relabel(note), now) || changed;
      changed = toasts.expire(now) || changed;
      if (changed)
        toastBox.replaceChildren(
          ...toasts.items.map((t) =>
            Object.assign(document.createElement("div"), {
              textContent: t.text,
            }),
          ),
        );
      toastBox.hidden = !active;
    }
    banner.hidden = !active || now > bannerUntil;
    objectives.hidden = !active || !tracker || !pack.root.hidden || expanded;
    if (tracker && !objectives.hidden) {
      const text = keymap.relabel(trackerText(tracker, p, yaw, deeds.where));
      if (text !== shownObjectives)
        objectives.textContent = shownObjectives = text;
    }
    const grade = standing(profile());
    if (grade !== shownRank) rank.textContent = shownRank = grade;
    const aim = keys.has("Aim");
    // Each new blast shakes the camera when its wave arrives.
    for (const b of combat.blasts) {
      if (shaken.has(b)) continue;
      shaken.add(b);
      const d = Math.hypot(b.x - lastEye.x, b.y - lastEye.y, b.z - lastEye.z);
      rig.kick(
        shake(d, !covered(b, lastEye, solids), calm.matches),
        d / soundSpeed,
      );
    }
    // Out of air, the view trembles and reddens (src/airVeil.ts); a
    // reduced-motion setting keeps a little of the tremble.
    const strain = active
      ? airStrain(p.breath, p.health)
      : { red: 0, shake: 0, beat: 0 };
    rig.strain = strain.shake * (calm.matches ? 0.25 : 1);
    air.update(strain.red, strain.beat, active ? elapsed : 0);
    const eye = rig.follow(
      p,
      yaw,
      pitch,
      aim,
      Number(field.value),
      active ? elapsed : 0,
    );
    lastEye = eye;
    const build = combat.build;
    if (build.active && active) build.aim(p, eye, aimYaw, aimPitch);
    panel.hidden = !active || !build.active;
    readout.hidden = !active || build.active;
    const controls = keymap.hints(build.active);
    if (foot.textContent !== controls) foot.textContent = controls;
    // The key list shows only while its key is held. For the first minute
    // of play and through the tutorial a line says so.
    if (active) played += elapsed;
    foot.hidden = !active || !keys.has("Controls");
    drawLesson(tutor, active && pack.root.hidden, actionLabel, p, !!touch);
    touch?.update(active && pack.root.hidden && career.root.hidden, !!tutor);
    touch?.swimming(p.tr.swim);
    tabHint.hidden =
      !active || !foot.hidden || !pack.root.hidden || !(tutor || played < 60);
    if (!tabHint.hidden) {
      const ask = "Hold " + keymap.label("controls") + " for controls";
      if (tabHint.textContent !== ask) tabHint.textContent = ask;
    }
    if (!panel.hidden) {
      const plan = plans[build.slot],
        mat = materials[build.mat],
        s = build.focus;
      choices.forEach(
        (el, i) => (el.className = i === build.slot ? "active" : ""),
      );
      label.textContent =
        mat.name +
        " " +
        plan.name +
        "  /  " +
        build.cost(build.slot) +
        " units  /  " +
        build.turn * 90 +
        " deg";
      supply.textContent = materials
        .map((m, i) => m.name + " " + build.stock[i])
        .join("   |   ");
      detail.textContent =
        build.pieces.length +
        " built" +
        (s
          ? "  /  " +
            plans[s.slot].name +
            " " +
            s.target.hp +
            "/" +
            s.max +
            " HP" +
            (s.slot === 8
              ? " / " + keymap.label("door") + (s.open ? " Close" : " Open")
              : "") +
            " / " +
            (build.removable === s
              ? (keymap.removes("aim") ? keymap.label("aim") + " / " : "") +
                keymap.label("remove") +
                " Remove"
              : build.refusal(s, p))
          : "");
      hint.textContent = build.ticks
        ? build.note
        : build.reason || build.snap + " - ready";
      hint.style.color = build.reason && !build.ticks ? "#ff8d89" : "#63f3d5";
    }
    drawMap(
      p,
      yaw,
      survey,
      cityStart && active && pack.root.hidden && !build.active,
      expanded,
      deeds,
    );
    // Debug drawing, rebuilt every sixth frame, before the scene renders.
    combat.rays = dev.layers.has("rays") ? (combat.rays ?? []) : undefined;
    if (dev.layers.size && frames % 6 === 0) {
      const shapes = collect(dev.layers, {
        p,
        eye,
        combat,
        rays: combat.rays?.splice(0) ?? [],
        links: dev.layers.has("navigation")
          ? (combat.patrol?.nav ?? (devNav ??= new Navigation())).around(p)
          : undefined,
      });
      debugCount = count(shapes);
      view.debug?.(shapes);
      drawn = true;
    } else if (!dev.layers.size && drawn) {
      view.debug?.({});
      drawn = false;
      debugCount = 0;
    }
    profiler.end("hud");
    // Through the tutorial its walk markers stand in for the challenges.
    drawDeeds(
      cityStart || !!tutor,
      eye,
      tutor ? [] : offered(profile()),
      tutor ? lessonMarks(tutor) : deeds.marks(tracker),
      cityStart && !tutor ? deeds.writAt(p) : undefined,
      now / 1000,
    );
    if (warmup.active && view.warm) {
      const w = view.warm(p),
        linking = warmup.linking,
        ready = warmup.step(now, w);
      if (linking && !warmup.linking) mark("shaders");
      if (ready) {
        mark("first views");
        if (warmup.shown && !warmup.quiet) loading.hidden = true;
      } else if (warmup.shown && warmup.quiet) {
        if (!loading.hidden) loading.hidden = true;
      } else if (warmup.shown) {
        const { ready, made, fraction } = warmup.progress(w);
        report(
          fraction,
          warmup.linking
            ? "Compiling shaders  " + ready + " / " + made
            : "Drawing the view",
        );
        loading.hidden = false;
      }
    }
    sight.all = warmup.active && warmup.linking;
    view.draw(
      p,
      eye,
      // Behind the loading screen the view turns to draw all round.
      yaw + rig.jolt.yaw + (warmup.active ? (warmup.turn * Math.PI) / 2 : 0),
      pitch + rig.jolt.pitch,
      rig.field,
      combat,
      active ? elapsed : 0,
    );
    profiler.end("draw");
    // Townsfolk gone indoors (src/crowd.ts) are off the map.
    const agents =
      combat.patrol?.agents.filter((a) => a.target.hp && !a.inside) ?? [];
    audio.update({
      eye,
      yaw,
      pitch,
      active,
      outdoors: patrolStart || cityStart,
      rain: combat.conditions.rain,
      night: sky(day.hour).night,
      underwater: !!submerged(eye),
      tension: agents.some(
        (a) => a.role !== "Civilian" && a.group === "Engaged",
      )
        ? 1
        : 0,
    });
    // Minimap: enemies, range bots, supplies and the live waypoint.
    const mapped = active && pack.root.hidden && !expanded;
    const blips: Blip[] = [];
    if (mapped) {
      combat.pack.remaining.forEach((left, i) => {
        if (left) blips.push({ ...sites[i], colour: "#90caff" });
      });
      for (const t of combat.targets)
        if (t.kind === "bot" && t.hp)
          blips.push({ x: t.body.x, z: t.body.z, colour: "#ffb44a" });
      for (const a of agents)
        blips.push({
          x: a.pos.x,
          z: a.pos.z,
          colour:
            a.role === "Civilian"
              ? "#c6d4de"
              : a.group === "Engaged"
                ? "#ff5d5d"
                : // The city watch, at peace with the player.
                  !a.hostile
                  ? "#c58fb8"
                  : "#ffb44a",
        });
      for (const h of combat.horses?.list ?? [])
        if (!h.rider && h !== combat.horses!.mine)
          blips.push({ x: h.pos.x, z: h.pos.z, colour: "#b98a5a" });
      // One brought down, so as not to lose it in the grass.
      for (const m of hunt.wild.list)
        if (m.doing === "down" && Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < 200)
          blips.push({ x: m.pos.x, z: m.pos.z, colour: "#e8c98a", edge: true });
      const goal = tracker?.mission.objectives.find(
        (o, i) => o.on === "reach" && tracker!.live(i),
      );
      if (goal?.on === "reach")
        blips.push({ x: goal.x, z: goal.z, colour: "#ffcf70", edge: true });
      // The tutorial's next station, held on the rim when out of range.
      for (const m of lessonMarks(tutor))
        blips.push({ x: m.x, z: m.z, colour: "#ffcf70", edge: true });
      if (cityStart && !tutor) blips.push(...deeds.blips(p, tracker));
    }
    drawMini(mapped, p, yaw, blips);
    reticle.hidden =
      !active || (!build.active && !aim && combat.weapon.mode === "melee");
    reticle.textContent = combat.hit ? "X" : "+";
    const w = combat.weapon,
      a = combat.ammo,
      drop = combat.pack.prompt(p);
    const ride = p.tr.ride,
      counter = trade.prompt(p);
    const fixture = build.active
      ? ""
      : ride
        ? ride.kind === "ladder"
          ? "W / S  Climb   /   Space  Jump off"
          : "Space  Let go"
        : p.tr.swim
          ? carryPrompt(p) ||
            (riverLife.boardable(p)
              ? "E  Climb aboard"
              : "C  Sink   /   Space  Rise   /   Look down + W  Dive")
          : carryPrompt(p) || counter || (nearFixture(p, yaw)?.prompt ?? "");
    const patrol = combat.patrol;
    intel.hidden = !active || !patrol;
    if (patrol && active) {
      const contact = patrol.agents
        .filter((a) => a.target.hp && a.role !== "Civilian")
        .sort(
          (a, b) =>
            Math.hypot(a.pos.x - p.x, a.pos.z - p.z) -
            Math.hypot(b.pos.x - p.x, b.pos.z - p.z),
        )[0];
      if (
        cityStart &&
        contact &&
        Math.hypot(contact.pos.x - p.x, contact.pos.z - p.z) > 32
      )
        intel.hidden = true;
      intel.textContent = contact
        ? contact.title +
          " / " +
          (contact.traversing || contact.state) +
          " / " +
          Math.round(contact.alert * 100) +
          "% alert"
        : "District clear";
    }
    const guide = document.querySelector<HTMLElement>("#guide")!;
    guide.hidden =
      !active || !patrol || build.active || !pack.root.hidden || expanded;
    if (patrol && !guide.hidden) {
      // Seen by a hostile; the city watch at peace does not count.
      const spotted = patrol.agents.some(
        (a) => a.target.hp && a.hostile && a.visible,
      );
      guide.textContent = [
        (spotted ? "Seen" : keymap.relabel(coverStatus(p)) || "Out of sight") +
          (combat.hood.up ? ", hooded" : ""),
        patrol.alarm
          ? "Guards on alert " + Math.ceil(patrol.alarm / 60) + "s"
          : "",
        patrol.lure
          ? "Lure " + Math.ceil(patrol.lure / 60) + "s"
          : keymap.label("distract") + " Distract",
        combat.hood.up ? "" : keymap.label("hood") + " Hood up",
        patrolStart || cityStart ? weather.label : "",
        patrolStart || cityStart ? skyLabel(sky(day.hour)) : "",
      ]
        .filter(Boolean)
        .join("  /  ");
    }
    // Out after game: what a hunter would notice, and the sight on the bow.
    {
      const open = active && !build.active && pack.root.hidden && !expanded,
        text = open ? hunt.panel(p, combat, eye, aimYaw, aimPitch) : "";
      stalk.hidden = !text;
      if (text && stalk.textContent !== text) stalk.textContent = text;
      const marks =
          open && combat.weapon.mode === "arrow" && hunt.afield(p)
            ? hunt.pins(combat.draw)
            : [],
        half = Math.tan((rig.field * Math.PI) / 360),
        at = marks
          .map((m) =>
            Math.round((Math.tan(m.angle) / half) * (innerHeight / 2)),
          )
          .join();
      pins.hidden = !marks.length;
      if (at !== shownPins) {
        shownPins = at;
        pins.replaceChildren(
          ...at
            .split(",")
            .filter(Boolean)
            .map((y, i) => {
              const el = document.createElement("span"),
                b = document.createElement("b");
              el.style.top = y + "px";
              el.style.width = 18 - i * 4 + "px";
              el.style.left = i * 2 - 9 + "px";
              b.textContent = String(marks[i].d);
              el.append(b);
              return el;
            }),
        );
      }
    }
    const warning = combat.targets.some(
      (t) =>
        t.hp &&
        t.kind === "bot" &&
        t.windup &&
        Math.hypot(t.body.x - p.x, t.body.z - p.z) < 2.25,
    );
    slots.forEach(
      (el, i) =>
        (el.className =
          combat.slot === i ? "active" : combat.bag[i].owned ? "" : "locked"),
    );
    info.textContent =
      w.name +
      "   " +
      (combat.reload
        ? "Nocking"
        : w.capacity
          ? a.loaded + " / " + a.reserve
          : combat.guard
            ? "Guard"
            : "") +
      (patrol
        ? "   |   Hostiles " + patrol.remaining + "/4"
        : "   |   Bots " + combat.kills + "/3");
    message.textContent = patrol?.agents.some(
      (a) => a.target.hp && a.target.windup,
    )
      ? "Attack incoming - roll or take cover"
      : warning
        ? "Incoming strike - block or roll"
        : combat.kills === 3
          ? "Range clear - " + keymap.label("reset") + " to restart"
          : "";
    // An open takedown takes the prompt over anything else at hand, under
    // the key it is bound to, as combat takes it: not in build mode or
    // while carrying.
    const opening =
      patrol && active && !build.active && !p.tr.carry && pack.root.hidden
        ? opportunity(patrol, p, yaw)
        : undefined;
    // A purse in reach is offered beside it, or on its own.
    const purse =
        patrol && active && pack.root.hidden
          ? combat.pockets.opening(patrol, p, yaw)?.prompt
          : "",
      saddle = combat.horses?.prompt(p, yaw),
      // Somebody who could be talked to is offered beside whatever else.
      word =
        active && pack.root.hidden && !fixture && !riverLife.boarding
          ? parley.prompt(p, yaw)
          : "";
    const ask = opening
      ? promptText(keymap.label("takedown"), opening.label) +
        (purse ? "   /   " + keymap.relabel(purse) : "") +
        (word ? "   /   " + keymap.relabel(word) : "")
      : keymap.relabel(
          (combat.horses?.mine
            ? [saddle, word].filter(Boolean).join("   /   ") || " "
            : "") ||
            fixture ||
            (cityStart ? deeds.prompt(p, tracker) || entry.prompt(p) : "") ||
            hunt.prompt(p, combat) ||
            [purse, word].filter(Boolean).join("   /   ") ||
            saddle ||
            drop ||
            "",
        );
    prompt.classList.toggle("takedown", !!opening);
    document.documentElement.classList.toggle("talking", !!parley.turn);
    talking.show(
      active && pack.root.hidden && !expanded && parley.turn
        ? { name: parley.name, ...parley.turn }
        : undefined,
    );
    prompt.hidden = !active || !ask || !pack.root.hidden || !!parley.turn;
    if (ask && prompt.textContent !== ask) prompt.textContent = ask;
    const carried = resources(combat),
      counts = carried.map((r) => r.count).join();
    if (counts !== shownResources) {
      shownResources = counts;
      resourceRow.replaceChildren(
        ...carried.map((r) => {
          const el = Object.assign(document.createElement("span"), {
            textContent: r.name,
          });
          el.append(
            Object.assign(document.createElement("b"), {
              textContent: String(r.count),
            }),
          );
          return el;
        }),
      );
    }

    health.value = p.health;
    stamina.value = p.stamina;
    healthText.textContent = String(Math.ceil(p.health));
    staminaText.textContent = String(Math.ceil(p.stamina));
    magicHud.hidden = !magic.known.length;
    if (magic.known.length) {
      essence.value = magic.essence;
      essenceText.textContent = String(Math.floor(magic.essence));
      const line = touch
        ? magic.status
        : keymap.label("cast") +
          " " +
          magic.status +
          (magic.known.length > 1
            ? "   " + keymap.label("nextSpell") + " next"
            : "");
      if (spellName.textContent !== line) spellName.textContent = line;
    }
    touch?.spell(magic.known.length ? magic.badge : "");
    mode.textContent =
      (p.tr.grip
        ? "Traversal"
        : p.tr.action.endsWith("Land")
          ? "Recovery"
          : p.grounded
            ? "Ground"
            : "Air") +
      " / " +
      p.state +
      " / " +
      Math.ceil(p.health) +
      " HP / " +
      Math.ceil(p.stamina) +
      " STA" +
      (p.breath < 100 ? " / AIR " + Math.ceil(p.breath) : "") +
      (p.respawns ? " / Respawns " + p.respawns : "");

    frames++;
    if (now - last > 500) {
      fps = Math.round((frames * 1000) / (now - last));
      frames = 0;
      last = now;
      // Timings are summarised twice a second, and only while shown.
      perf = [];
      if (!stats.hidden) {
        const t = profiler.report(),
          r = view.stats?.(true),
          heap = (performance as { memory?: { usedJSHeapSize: number } })
            .memory;
        perf.push(
          "TIME  " +
            t.frame.mean.toFixed(1) +
            " ms  p95 " +
            t.frame.p95.toFixed(1) +
            "   /   sim " +
            t.sim.mean.toFixed(2) +
            "  draw " +
            t.draw.mean.toFixed(2) +
            "  hud " +
            t.hud.mean.toFixed(2),
        );
        if (r)
          perf.push(
            "GPU  " +
              (r.gpu ? r.gpu.toFixed(1) + " ms" : "n/a") +
              "   /   " +
              r.calls +
              " calls   /   " +
              r.active +
              " of " +
              r.meshes +
              " meshes   /   " +
              r.chunks +
              " chunks   /   scale " +
              Math.round(r.scale * 100) / 100,
          );
        if (heap)
          perf.push(
            "MEM  " + Math.round(heap.usedJSHeapSize / 2 ** 20) + " MB",
          );
      } else view.stats?.(false);
    }
    stats.textContent = [
      view.name,
      Math.round(rig.field) +
        " FOV / " +
        (rig.shoulder === 1 ? "Right" : "Left") +
        " / " +
        rig.distance +
        " m",
      fps + " FPS   /   " + (p.grounded ? "GROUND" : "AIR"),
      ...(view.anim ? ["ANIM  " + view.anim()] : []),
      ...(view.assets ? ["ASSETS  " + view.assets] : []),
      "AUDIO  " + audio.status,
      ...perf,
      ...(stats.hidden ? [] : inspect()),
      ...(view.quality
        ? ["GFX  " + level() + "   /   " + clock(day.hour)]
        : []),
      [p.x, p.y, p.z].map((n) => n.toFixed(2)).join("   "),
    ].join("\n");
    profiler.end("hud");
    requestAnimationFrame(frame);
  }
  window.addEventListener("pagehide", (e) => {
    if (!e.persisted) view.dispose();
  });
  loading.hidden = true;
  const area = query.get("area") as Mode | null,
    at = lessons.findIndex((s) => s.id === query.get("lesson"));
  if (at >= 0) teach(at);
  else if (
    area &&
    [
      "yard",
      "range",
      "workshop",
      "depot",
      "patrol",
      "city",
      "stealth",
    ].includes(area)
  )
    free(area);
  frame(previous);
}
launch().catch(fail);
