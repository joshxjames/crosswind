// Action bindings. Gameplay reads actions, each known inside the game by a
// fixed token. This module maps the keys and mouse buttons the player
// chose onto those tokens, so no gameplay system looks at a physical key.
// It has no browser dependencies and is unit tested.
export type Context = "play" | "build";
export type Action = {
  id: string;
  label: string;
  group: string;
  context: Context;
  // What gameplay sees when the action's key is down.
  token: string;
  // The default key, as a KeyboardEvent code or Mouse0 to Mouse4.
  key: string;
  // Shown on the hint bar under this short name.
  hint?: string;
  // Keys to fall back on, in order, when the action is new to a stored set
  // of bindings that already uses its default key for something else.
  spare?: string[];
};
const act = (
  group: string,
  context: Context,
  id: string,
  label: string,
  token: string,
  hint?: string,
  key = token,
): Action => ({ id, label, group, context, token, key, hint });
export const actions: Action[] = [
  act("Movement", "play", "forward", "Move forward", "KeyW"),
  act("Movement", "play", "back", "Move back", "KeyS"),
  act("Movement", "play", "left", "Move left", "KeyA"),
  act("Movement", "play", "right", "Move right", "KeyD"),
  // The blink is earned from the witch (src/witch.ts); `jumpLabel` adds it.
  act("Movement", "play", "jump", "Jump, vault, let go", "Space"),
  // Moving is a walk. A tap of this key runs, another walks again, and
  // holding it sprints (src/gait.ts).
  act(
    "Movement",
    "play",
    "sprint",
    "Tap to run or walk again. Hold to sprint",
    "ShiftLeft",
    "Run / hold sprint",
  ),
  act(
    "Movement",
    "play",
    "walk",
    "Hold to walk slowly. Shorter, more precise jumps",
    "KeyX",
  ),
  act(
    "Movement",
    "play",
    "crouch",
    "Crouch. Slide while sprinting. Sink when swimming",
    "KeyC",
  ),
  {
    ...act(
      "Movement",
      "play",
      "prone",
      "Dive prone while running. Crouch otherwise. Get up when prone",
      "Prone",
      undefined,
      "ControlLeft",
    ),
    // Not T: that is the Sheathe key.
    spare: ["KeyC", "Digit9"],
  },
  act(
    "Movement",
    "play",
    "assist",
    "Hold to climb and mantle. Grab ladders, lines and ropes. Talk to somebody in front of you",
    "KeyE",
  ),
  act("Movement", "play", "roll", "Roll", "KeyF", "Roll"),
  act("Movement", "play", "dive", "Dive", "KeyV"),
  act("Movement", "play", "shoulder", "Switch camera shoulder", "KeyQ"),
  act("Combat", "play", "attack", "Attack or fire", "Fire", "Attack", "Mouse0"),
  act("Combat", "play", "aim", "Aim or block", "Aim", "Aim / block", "Mouse2"),
  act("Combat", "play", "heavy", "Heavy strike", "KeyH", "Heavy"),
  ...[1, 2, 3, 4].map((n) =>
    act("Combat", "play", "weapon" + n, "Weapon " + n, "Digit" + n),
  ),
  act("Combat", "play", "bomb", "Throw bomb", "KeyK", "Bomb"),
  act("Combat", "play", "takedown", "Takedown", "KeyJ", "Takedown"),
  act("Combat", "play", "distract", "Distract", "KeyN"),
  {
    // Puts a drawn weapon away at once (src/combat.ts). T is free in every
    // layout; an older save with something on T takes the first spare.
    ...act(
      "Combat",
      "play",
      "sheathe",
      "Sheathe or sling the weapon",
      "Sheathe",
      undefined,
      "KeyT",
    ),
    spare: ["Backquote", "Mouse3"],
  },
  {
    // Up to hide the face, and down again (src/hood.ts).
    ...act(
      "Combat",
      "play",
      "hood",
      "Pull the hood up or down",
      "Hood",
      undefined,
      "KeyO",
    ),
    spare: ["Digit7", "Digit8", "Mouse4"],
  },
  // Black magic, taught by the witch (src/spells.ts). 5 and 6 are free in
  // every layout: the weapons stop at 4.
  act(
    "Black magic",
    "play",
    "cast",
    "Cast the chosen spell",
    "Cast",
    undefined,
    "Digit5",
  ),
  act(
    "Black magic",
    "play",
    "nextSpell",
    "Choose the next spell",
    "NextSpell",
    undefined,
    "Digit6",
  ),
  act(
    "Gear and world",
    "play",
    "collect",
    "Collect, open, pick a pocket, or mount a horse",
    "KeyG",
    "Collect",
  ),
  act("Gear and world", "play", "heal", "Heal", "KeyY", "Heal"),
  act("Gear and world", "play", "lift", "Lift or put down", "KeyL", "Lift"),
  act("Gear and world", "play", "door", "Open or close a door", "KeyU"),
  act(
    "Gear and world",
    "play",
    "pack",
    "Field pack and workbench",
    "KeyI",
    "Pack",
  ),
  act("Gear and world", "play", "map", "City map", "KeyM"),
  act("Gear and world", "play", "build", "Build mode", "KeyZ", "Build"),
  act("Build mode", "build", "rotate", "Rotate piece", "KeyQ", "Rotate"),
  act("Build mode", "build", "material", "Change material", "KeyM", "Material"),
  act("Build mode", "build", "stack", "Stack on top", "PageUp", "Stack"),
  act("Build mode", "build", "auto", "Automatic placement", "KeyL", "Auto"),
  act("Build mode", "build", "edit", "Edit piece", "KeyJ", "Edit"),
  act("Build mode", "build", "repair", "Repair piece", "KeyK", "Repair"),
  act("Build mode", "build", "remove", "Remove piece", "Delete", "Remove"),
  act("Session", "play", "pause", "Pause", "KeyP", "Pause"),
  act(
    "Session",
    "play",
    "reset",
    "Restart the area or mission",
    "KeyR",
    "Reset",
  ),
  act(
    "Session",
    "play",
    "range",
    "Switch to the combat range",
    "KeyB",
    "Range",
  ),
  {
    // Held, shows the key list along the bottom of the screen. A stored set
    // with Tab already taken (the roadmap layout's pack) takes a spare.
    ...act(
      "Session",
      "play",
      "controls",
      "Hold to show the controls bar",
      "Controls",
      undefined,
      "Tab",
    ),
    spare: ["Backquote", "Backslash"],
  },
];
// The jump's description, which names the blink once the mist is earned.
export const jumpLabels = {
  locked: "Jump, vault, let go",
  mist: "Jump, vault, let go. Press again in the air to blink forward",
};
export function jumpLabel(mist: boolean) {
  const jump = actions.find((a) => a.id === "jump")!;
  jump.label = mist ? jumpLabels.mist : jumpLabels.locked;
  return jump.label;
}
// Keys that always do the same thing and cannot be bound.
export const fixed: [string, string][] = [
  ["Mouse", "Look. Wheel zooms"],
  ["Escape", "Pause, or close a screen"],
  ["F3", "Telemetry"],
  ["Enter", "Skip a tutorial step, when no action uses it"],
  ["Ctrl", "Also crouch, or slide while sprinting, when no action uses it"],
  ["1 - 0", "Choose a piece in build mode"],
  ["Arrows", "Nudge a piece in build mode"],
  ["Backspace", "Also removes a piece in build mode, as does the aim key"],
];
export type Bindings = { [id: string]: string };
export const defaults = (): Bindings =>
  Object.fromEntries(actions.map((a) => [a.id, a.key]));
// The layout from the master specification. Dive and reset move because V
// and R are taken there.
export const roadmapLayout = (): Bindings => ({
  ...defaults(),
  crouch: "ControlLeft",
  // Ctrl is crouch here, so diving prone takes the crouch key's old place.
  prone: "KeyC",
  roll: "AltLeft",
  collect: "KeyE",
  takedown: "KeyF",
  build: "KeyQ",
  rotate: "KeyR",
  pack: "Tab",
  controls: "Backquote",
  shoulder: "KeyV",
  dive: "KeyX",
  walk: "KeyZ",
  reset: "KeyO",
  hood: "Digit7",
});
// Right-hand modifiers count as the left ones.
export const normalise = (code: string) =>
  code.replace(/^(Shift|Control|Alt)Right$/, "$1Left");
const reserved = /^(Escape|F\d+|Meta.*|ContextMenu|.*Lock|PrintScreen|)$/;
export const bindable = (code: string) =>
  /^[A-Za-z0-9]{1,24}$/.test(code) && !reserved.test(code);
const names: { [code: string]: string } = {
  Mouse0: "Left mouse",
  Mouse1: "Middle mouse",
  Mouse2: "Right mouse",
  Mouse3: "Mouse 4",
  Mouse4: "Mouse 5",
  ShiftLeft: "Shift",
  ControlLeft: "Ctrl",
  AltLeft: "Alt",
  PageUp: "Page Up",
  PageDown: "Page Down",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
};
export const keyLabel = (code: string) =>
  names[code] ??
  code
    .replace(/^Key([A-Z])$/, "$1")
    .replace(/^Digit(\d)$/, "$1")
    .replace(/^Numpad(.+)$/, "Num $1");
// Stored bindings are checked one by one. Unknown actions are dropped and
// actions added since the save was written take their default key, or the
// first of their spare keys that no stored binding in the same context
// uses, when a stored binding already has the default.
export function sanitise(raw: unknown): Bindings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("Bindings must be an object");
  const out = defaults(),
    added: Action[] = [];
  for (const a of actions) {
    const code = (raw as { [id: string]: unknown })[a.id];
    if (code === undefined) {
      added.push(a);
      continue;
    }
    if (typeof code !== "string" || !bindable(code))
      throw Error("Bad binding for " + a.id);
    out[a.id] = code;
  }
  const taken = (a: Action, code: string) =>
    actions.some(
      (b) =>
        b !== a &&
        b.context === a.context &&
        !added.includes(b) &&
        out[b.id] === code,
    );
  for (const a of added)
    if (a.spare && taken(a, a.key))
      out[a.id] = a.spare.find((code) => !taken(a, code)) ?? a.key;
  return out;
}
export type Hit = { token: string; build: boolean };
// A key that also presses an action while no action is bound to it: Ctrl
// crouches and slides alongside the crouch key once diving prone is moved
// off it.
const aliases: { [code: string]: string } = { ControlLeft: "crouch" };
export class Keymap {
  constructor(public bindings: Bindings = defaults()) {}
  key(id: string) {
    return this.bindings[id] ?? "";
  }
  label(id: string) {
    return keyLabel(this.key(id));
  }
  // The tokens a physical key stands for right now. In build mode the
  // number and arrow keys are fixed, a build action on the key wins over a
  // play action on the same key, and Backspace and the aim key remove.
  tokens(code: string, building: boolean): Hit[] {
    code = normalise(code);
    if (building) {
      if (/^(Digit\d|Arrow.+)$/.test(code))
        return [{ token: code, build: true }];
      const build = actions.filter(
        (a) => a.context === "build" && this.bindings[a.id] === code,
      );
      if (build.length)
        return build.map((a) => ({ token: a.token, build: true }));
      // Many laptop keyboards have no handy Delete key. The aim key,
      // right mouse by default, removes too, opposite attack placing.
      if (code === "Backspace" || code === this.bindings.aim)
        return [{ token: "Delete", build: true }];
    }
    const play = actions
      .filter((a) => a.context === "play" && this.bindings[a.id] === code)
      .map((a) => ({ token: a.token, build: false }));
    const alias = this.alias(code);
    return play.length || !alias ? play : [{ token: alias, build: false }];
  }
  // Whether the key bound to an action removes a piece in build mode: the
  // aim key does unless a build action has taken it.
  removes(id: string) {
    const code = this.key(id);
    return (
      code !== this.key("remove") &&
      !/^(Digit\d|Arrow.+)$/.test(code) &&
      !actions.some(
        (a) => a.context === "build" && this.bindings[a.id] === code,
      )
    );
  }
  // Every token the key could have pressed, for releasing it.
  held(code: string) {
    code = normalise(code);
    const bound = actions
      .filter((a) => this.bindings[a.id] === code)
      .map((a) => a.token);
    const alias = this.alias(code);
    return bound.length || !alias ? bound : [alias];
  }
  // The token an unbound alias key presses, if any.
  private alias(code: string) {
    const id = aliases[code];
    if (!id || actions.some((a) => this.bindings[a.id] === code)) return "";
    return actions.find((a) => a.id === id)?.token ?? "";
  }
  // Actions that share a key with another action in the same context.
  shared() {
    const out = new Map<string, string[]>();
    for (const a of actions) {
      const others = actions.filter(
        (b) =>
          b !== a &&
          b.context === a.context &&
          this.bindings[b.id] === this.bindings[a.id],
      );
      if (others.length)
        out.set(
          a.id,
          others.map((b) => b.label),
        );
    }
    return out;
  }
  // The one-line reminder along the bottom of the screen.
  hints(building: boolean) {
    const rows = actions
      .filter((a) => a.hint && a.context === (building ? "build" : "play"))
      .map(
        (a) =>
          (a.id === "remove" && this.removes("aim")
            ? this.label("aim") + " / "
            : ""
          ).toUpperCase() +
          this.label(a.id).toUpperCase() +
          " " +
          a.hint!.toUpperCase(),
      );
    return building
      ? [
          this.label("attack").toUpperCase() + " PLACE",
          ...rows,
          "ARROWS MOVE",
          this.label("door").toUpperCase() + " DOOR",
          this.label("build").toUpperCase() + " EXIT",
        ].join(" | ")
      : rows.join(" | ");
  }
  // Rewrite the key names inside a message written for the default keys:
  // "G  Open supply chest", "Throw with K", "Hold W + E", "C to hide".
  relabel(text: string) {
    if (this.unchanged) return text;
    const swap = (name: string) => {
      const code =
        name === "Space" ? "Space" : name.length === 1 ? "Key" + name : name;
      const a = actions.find((x) => x.context === "play" && x.key === code);
      return a ? this.label(a.id) : name;
    };
    return (
      text
        // A key at the head of a prompt: one or more names, then two spaces.
        .replace(
          /(?<![A-Za-z])([A-Z]|Space)(?=(?: \/ (?:[A-Z]|Space))*  \S)/g,
          (_, k) => swap(k),
        )
        // A key named in a sentence.
        .replace(
          /(\b(?:with|[Pp]ress|[Hh]old) |\+ )([A-Z])\b/g,
          (_, lead, k) => lead + swap(k),
        )
        .replace(/^([A-Z])(?= to )/, (_, k) => swap(k))
    );
  }
  private get unchanged() {
    return actions.every((a) => this.bindings[a.id] === a.key);
  }
}
