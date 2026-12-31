import type { Player, Point } from "./controller";
import type { Combat } from "./combat";
import type { DayCycle } from "./daylight";
import type { Weather } from "./weather";
import { layerNames, layers, type Layer } from "./debugShapes";
import { landmarks, town } from "./district";
import { cityAnchors } from "./anchors";
import { bridges, mill, northFace, quarter, southFace } from "./riverside";
import { weapons } from "./catalog";
import { bombCap, ids } from "./inventory";
import { powers } from "./powers";
import { spellbook } from "./spells";

// Developer mode: a panel for testing. It is loaded only in development
// builds or with ?dev in the address, so normal play never sees it.
export type DevState = {
  god: boolean;
  stamina: boolean;
  layers: Set<Layer>;
};
export const places: { name: string; at: Point; yaw?: number }[] = [
  { name: "Yard start", at: { x: 0, y: 0, z: -2 } },
  { name: "Rooftop course end", at: { x: 0, y: 0, z: 34 } },
  { name: "East roof", at: { x: 10.5, y: 4, z: 9 } },
  { name: "Combat range", at: { x: -19, y: 0, z: -17 } },
  { name: "Construction yard", at: { x: 20, y: 0, z: -18 } },
  { name: "Supply depot", at: { x: 11.05, y: 0, z: -22 } },
  {
    name: "Gadget tower ladder",
    at: { x: 24.2, y: 0, z: 2 },
    yaw: Math.PI / 2,
  },
  { name: "Grapple landing", at: { x: 28.9, y: 5.2, z: 14 } },
  { name: "Water tank deck", at: { x: -20.8, y: 2.8, z: 9.5 } },
  { name: "Vault plate", at: { x: -21.5, y: 0, z: 21 } },
  // Out of the South Gate (src/riverside.ts): through the gate, along the
  // north quay, on the Gate Bridge, by the mill and on a warehouse roof.
  { name: "Riverside: gate", at: { x: 0, y: 0, z: -126 }, yaw: Math.PI },
  {
    name: "Riverside: quay",
    at: { x: 60, y: 0, z: northFace(60) + 4 },
    yaw: -Math.PI / 2,
  },
  {
    name: "Riverside: bridge",
    at: {
      x: 0,
      y: bridges[0].deck,
      z: (bridges[0].north + bridges[0].south) / 2,
    },
    yaw: Math.PI / 2,
  },
  {
    name: "Riverside: mill",
    at: { x: mill.x - 9, y: 0, z: southFace(mill.x) - 4 },
    yaw: 0.6,
  },
  ...town.ladders
    .filter((l) => l.z < quarter.top)
    .slice(0, 1)
    .map((l) => ({
      name: "Riverside: rooftop",
      at: {
        x: l.x + l.nx * 2.5,
        y: l.top,
        z: l.z + l.nz * 2.5,
      },
      yaw: Math.atan2(l.nx, l.nz),
    })),
  ...landmarks.map((l) => ({
    name: "City: " + l.name,
    at: { x: l.x, y: l.height ?? 0, z: l.z },
  })),
  // Below the town's grapple hoists, facing the hook (src/anchors.ts).
  // Every tenth of them, from the towers down to the low roofs.
  ...cityAnchors
    .filter((_, i) => i % 10 === 0)
    .map((a, i) => ({
      name: "Grapple hoist " + (i * 10 + 1),
      at: a.from!,
      yaw: Math.atan2(a.x - a.from!.x, a.z - a.from!.z),
    })),
  // At the foot of some of the town's ladders, facing them (src/town.ts).
  ...town.ladders.slice(0, 6).map((l, i) => ({
    name: "Town ladder " + (i + 1),
    at: { x: l.x - l.nx * 0.5, y: 0, z: l.z - l.nz * 0.5 },
    yaw: Math.atan2(l.nx, l.nz),
  })),
];
export type DevHooks = {
  state: DevState;
  player: () => Player;
  combat: () => Combat;
  day: DayCycle;
  weather: () => Weather;
  teleport: (at: Point, yaw?: number) => void;
  // The point the camera is looking at, if any.
  aim: () => Point | undefined;
  close: () => void;
  changed: () => void;
};
export function devTools(h: DevHooks) {
  const root = document.createElement("div");
  root.id = "dev";
  root.hidden = true;
  const add = <K extends keyof HTMLElementTagNameMap>(
    parent: HTMLElement,
    tag: K,
    text = "",
  ) => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  const panel = add(root, "div");
  const head = add(panel, "div");
  head.className = "devHead";
  add(head, "h2", "Developer mode");
  const close = add(head, "button", "Return [F4]");
  close.onclick = () => h.close();
  const status = add(panel, "output");
  status.id = "devStatus";
  const say = (text: string) => {
    status.textContent = text;
    h.changed();
  };
  const section = (title: string) => {
    const box = add(panel, "section");
    add(box, "h3", title);
    return box;
  };
  const button = (parent: HTMLElement, text: string, act: () => string) => {
    const b = add(parent, "button", text);
    b.onclick = () => say(act());
    return b;
  };
  // Teleport.
  const move = section("Teleport");
  const pick = add(move, "select");
  pick.id = "devPlace";
  for (const [i, place] of places.entries())
    add(pick, "option", place.name).value = String(i);
  button(move, "Go", () => {
    const place = places[Number(pick.value)];
    h.teleport(place.at, place.yaw);
    return "Teleported to " + place.name;
  }).id = "devGo";
  const coords = add(move, "div");
  coords.className = "devCoords";
  const axis = ["x", "y", "z"].map((name) => {
    const input = add(coords, "input");
    input.type = "number";
    input.step = "0.5";
    input.id = "dev" + name.toUpperCase();
    input.setAttribute("aria-label", name);
    return input;
  });
  button(coords, "Go to x y z", () => {
    const [x, y, z] = axis.map((i) => Number(i.value));
    if (
      ![x, y, z].every(Number.isFinite) ||
      Math.max(Math.abs(x), Math.abs(z)) > 600 ||
      y < -8 ||
      y > 150
    )
      // Out past the walls too, down to the river bed.
      return "Coordinates must be within the world: x and z from -600 to 600, y from -8 to 150";
    h.teleport({ x, y, z });
    return "Teleported";
  });
  button(move, "To aim point", () => {
    const at = h.aim();
    if (!at) return "Nothing under the crosshair";
    h.teleport({ ...at, y: at.y + 0.05 });
    return "Teleported to the aim point";
  });
  // Resources.
  const give = section("Resources");
  button(give, "All weapons, arrows and bombs", () => {
    const c = h.combat();
    c.bag.forEach((g, i) => {
      g.owned = true;
      g.loaded = weapons[i].capacity;
    });
    c.pack.give(ids.arrows, 40);
    // Bombs fill to the carry cap; the panel keeps to it like a shop.
    c.pack.give(ids.bomb, bombCap);
    return "Every weapon, 40 arrows and a full pack of bombs";
  }).id = "devArm";
  button(give, "+200 of each material", () => {
    const c = h.combat();
    for (let i = 0; i < 3; i++) {
      c.pack.stock[i] += 200;
      c.build.stock[i] = c.pack.stock[i];
    }
    return "+200 wood, stone and metal";
  }).id = "devMaterials";
  button(give, "+5 medkits, bandages, bombs to the cap", () => {
    const c = h.combat();
    for (const id of [ids.bandage, ids.medkit, ids.bomb]) c.pack.give(id, 5);
    return "+5 bandages and medkits, bombs to " + bombCap;
  }).id = "devSupplies";
  button(give, "+100 silver", () => {
    h.combat().pack.give(ids.silver, 100);
    return "+100 silver for the shops";
  }).id = "devSilver";
  button(give, "Grant the mist (blink)", () => {
    powers.granted = !powers.granted;
    powers.mist ||= powers.granted;
    return powers.granted
      ? "Mist granted this session: Space again in mid-air"
      : "Mist back to what the save says";
  }).id = "devMist";
  button(give, "Grant every spell", () => {
    spellbook.granted = !spellbook.granted;
    return spellbook.granted
      ? "Every spell granted this session: 5 casts, 6 chooses"
      : "Spells back to what the save says";
  }).id = "devSpells";
  button(give, "Full health and stamina", () => {
    const p = h.player();
    p.health = p.stamina = p.breath = 100;
    return "Restored";
  });
  // Cheats.
  const rules = section("Rules");
  const toggle = (
    parent: HTMLElement,
    id: string,
    text: string,
    get: () => boolean,
    set: (on: boolean) => void,
  ) => {
    const label = add(parent, "label", text);
    const box = add(label, "input");
    box.type = "checkbox";
    box.id = id;
    box.checked = get();
    box.onchange = () => {
      set(box.checked);
      say(text + (box.checked ? " on" : " off"));
    };
    return box;
  };
  toggle(
    rules,
    "devGod",
    "Take no damage",
    () => h.state.god,
    (on) => (h.state.god = on),
  );
  toggle(
    rules,
    "devStamina",
    "Unlimited stamina",
    () => h.state.stamina,
    (on) => (h.state.stamina = on),
  );
  const freeze = toggle(
    rules,
    "devFreeze",
    "Freeze enemies",
    () => !!h.combat().patrol?.frozen,
    (on) => {
      const patrol = h.combat().patrol;
      if (patrol) patrol.frozen = on;
    },
  );
  const rain = toggle(
    rules,
    "devRain",
    "Force rain",
    () => h.weather().force !== undefined,
    (on) => (h.weather().force = on ? 1 : undefined),
  );
  const hour = add(add(rules, "label", "Hour"), "input");
  hour.type = "range";
  hour.min = "0";
  hour.max = "23.75";
  hour.step = "0.25";
  hour.id = "devHour";
  hour.oninput = () => {
    h.day.hour = Number(hour.value);
    say("Hour set");
  };
  // Subsystem tests.
  const tests = section("Test");
  button(tests, "Explode at aim point", () => {
    const at = h.aim();
    if (!at) return "Nothing under the crosshair";
    h.combat().explode(at);
    return "Explosion";
  }).id = "devBlast";
  button(tests, "Defeat every enemy", () => {
    const c = h.combat();
    const left =
      c.patrol?.agents.filter((a) => a.target.hp && a.role !== "Civilian") ??
      [];
    for (const a of left) c.damage({ target: a.target, amount: a.target.hp });
    for (const t of c.targets)
      if (t.hp && t.kind === "bot") c.damage({ target: t, amount: t.hp });
    return left.length
      ? "Defeated " + left.length
      : "No patrol here. Range bots defeated";
  });
  button(tests, "Take 25 damage", () => {
    const p = h.player();
    if (h.state.god) return "Take no damage is on";
    p.health = Math.max(1, p.health - 25);
    return "-25 HP";
  }).id = "devHurt";
  // Debug drawing.
  const draw = section("Debug drawing");
  for (const layer of layers)
    toggle(
      draw,
      "devLayer-" + layer,
      layerNames[layer],
      () => h.state.layers.has(layer),
      (on) => (on ? h.state.layers.add(layer) : h.state.layers.delete(layer)),
    );
  document.body.append(root);
  return {
    root,
    open() {
      // Reflect state that play may have changed.
      freeze.checked = !!h.combat().patrol?.frozen;
      rain.checked = h.weather().force !== undefined;
      hour.value = String(h.day.hour);
      const p = h.player();
      axis.forEach((input, i) => (input.value = [p.x, p.y, p.z][i].toFixed(1)));
      status.textContent = "";
      root.hidden = false;
    },
  };
}
