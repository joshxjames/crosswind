import { expect, it } from "vitest";
import {
  actions,
  bindable,
  defaults,
  keyLabel,
  Keymap,
  normalise,
  roadmapLayout,
  sanitise,
} from "../../src/bindings";

const tokens = (map: Keymap, code: string, building = false) =>
  map.tokens(code, building).map((h) => h.token);

it("gives every action a unique id and a bindable default", () => {
  expect(new Set(actions.map((a) => a.id)).size).toBe(actions.length);
  for (const a of actions) expect(bindable(a.key), a.id).toBe(true);
  // With the default keys no two actions in one context share a key.
  expect(new Keymap().shared().size).toBe(0);
});
it("maps the default keys to the tokens gameplay reads", () => {
  const map = new Keymap();
  expect(tokens(map, "KeyW")).toEqual(["KeyW"]);
  expect(tokens(map, "Mouse0")).toEqual(["Fire"]);
  expect(tokens(map, "Mouse2")).toEqual(["Aim"]);
  expect(tokens(map, "ShiftRight")).toEqual(["ShiftLeft"]);
  expect(tokens(map, "KeyO")).toEqual(["Hood"]);
  expect(tokens(map, "Digit9")).toEqual([]);
  // Walk is bound, so the controller's walk key is reachable.
  expect(tokens(map, "KeyX")).toEqual(["KeyX"]);
  expect(normalise("ControlRight")).toBe("ControlLeft");
  expect(normalise("KeyA")).toBe("KeyA");
});
it("lets build mode take over its own keys and no others", () => {
  const map = new Keymap();
  // Q is the camera shoulder in play and rotate in build mode.
  expect(map.tokens("KeyQ", false)).toEqual([{ token: "KeyQ", build: false }]);
  expect(map.tokens("KeyQ", true)).toEqual([{ token: "KeyQ", build: true }]);
  // Numbers and arrows are fixed in build mode.
  expect(map.tokens("Digit9", true)).toEqual([
    { token: "Digit9", build: true },
  ]);
  expect(map.tokens("ArrowUp", true)).toEqual([
    { token: "ArrowUp", build: true },
  ]);
  expect(map.tokens("ArrowUp", false)).toEqual([]);
  // Movement, the mouse and the door key work the same while building.
  expect(map.tokens("KeyW", true)).toEqual([{ token: "KeyW", build: false }]);
  expect(map.tokens("Mouse0", true)).toEqual([{ token: "Fire", build: false }]);
  expect(map.tokens("KeyU", true)).toEqual([{ token: "KeyU", build: false }]);
});
it("follows a rebinding and frees the old key", () => {
  const map = new Keymap({ ...defaults(), jump: "Digit9", attack: "Numpad5" });
  expect(tokens(map, "Digit9")).toEqual(["Space"]);
  expect(tokens(map, "Space")).toEqual([]);
  expect(tokens(map, "Numpad5")).toEqual(["Fire"]);
  expect(tokens(map, "Mouse0")).toEqual([]);
  expect(map.label("jump")).toBe("9");
  // A weapon moved to a letter does not pick a piece in build mode.
  const armed = new Keymap({ ...defaults(), weapon1: "KeyO", hood: "Digit9" });
  expect(armed.tokens("KeyO", true)).toEqual([
    { token: "Digit1", build: false },
  ]);
  // Releasing a key releases every token it could have pressed.
  expect(new Keymap().held("KeyQ").sort()).toEqual(["KeyQ", "KeyQ"]);
  expect(map.held("Digit9")).toEqual(["Space"]);
});
it("allows a shared key and reports it", () => {
  const map = new Keymap({ ...defaults(), collect: "KeyE" });
  expect(tokens(map, "KeyE").sort()).toEqual(["KeyE", "KeyG"]);
  const shared = map.shared();
  expect([...shared.keys()].sort()).toEqual(["assist", "collect"]);
  expect(shared.get("collect")![0]).toMatch(/climb/);
  // The same key in different contexts is not a clash.
  expect(new Keymap({ ...defaults(), rotate: "KeyR" }).shared().size).toBe(0);
});
it("offers the layout from the specification", () => {
  const map = new Keymap(roadmapLayout());
  expect(tokens(map, "ControlLeft")).toEqual(["KeyC"]);
  // Diving prone takes C, which crouch has left.
  expect(tokens(map, "KeyC")).toEqual(["Prone"]);
  expect(tokens(map, "AltRight")).toEqual(["KeyF"]);
  expect(tokens(map, "KeyE").sort()).toEqual(["KeyE", "KeyG"]);
  expect(tokens(map, "KeyF")).toEqual(["KeyJ"]);
  expect(tokens(map, "KeyQ")).toEqual(["KeyZ"]);
  // R rotates in build mode. There is no reload, so in play it is free.
  expect(tokens(map, "KeyR")).toEqual([]);
  expect(tokens(map, "KeyR", true)).toEqual(["KeyQ"]);
  expect(tokens(map, "Tab")).toEqual(["KeyI"]);
  expect(tokens(map, "KeyV")).toEqual(["KeyQ"]);
  // Interact and pick up share E by design. Nothing else clashes.
  expect([...map.shared().keys()].sort()).toEqual(["assist", "collect"]);
  expect(Object.keys(roadmapLayout()).sort()).toEqual(
    Object.keys(defaults()).sort(),
  );
});
it("binds diving prone to Ctrl, and finds it a free key in older saves", () => {
  const map = new Keymap();
  expect(map.key("prone")).toBe("ControlLeft");
  expect(tokens(map, "ControlLeft")).toEqual(["Prone"]);
  expect(tokens(map, "ControlRight")).toEqual(["Prone"]);
  expect(map.held("ControlLeft")).toEqual(["Prone"]);
  expect(map.label("prone")).toBe("Ctrl");
  // A save from before the action takes the default key...
  const old = defaults();
  delete old.prone;
  expect(sanitise(old)).toEqual(defaults());
  // ...unless the player had put another action on Ctrl: then the first
  // spare key nothing else uses, and nothing is shared.
  const roadmap = roadmapLayout();
  delete roadmap.prone;
  const loaded = sanitise(roadmap);
  expect(loaded.prone).toBe("KeyC");
  expect(loaded.crouch).toBe("ControlLeft");
  expect([...new Keymap(loaded).shared().keys()].sort()).toEqual([
    "assist",
    "collect",
  ]);
  const crowded = sanitise({ ...old, dive: "ControlLeft" });
  // T is the Sheathe key, so the next spare.
  expect(crowded.prone).toBe("Digit9");
  // A stored binding always wins over the spare logic.
  expect(sanitise({ ...defaults(), dive: "ControlLeft" }).prone).toBe(
    "ControlLeft",
  );
});
it("names keys and refuses reserved ones", () => {
  expect(keyLabel("KeyG")).toBe("G");
  expect(keyLabel("Digit4")).toBe("4");
  expect(keyLabel("Mouse0")).toBe("Left mouse");
  expect(keyLabel("ControlLeft")).toBe("Ctrl");
  expect(keyLabel("Tab")).toBe("Tab");
  for (const code of ["Escape", "F3", "F11", "MetaLeft", "CapsLock", ""])
    expect(bindable(code), code).toBe(false);
  for (const code of ["KeyA", "Tab", "Mouse1", "Numpad5", "Backquote"])
    expect(bindable(code), code).toBe(true);
  expect(() => sanitise(null)).toThrow();
  expect(() => sanitise({ jump: "Escape" })).toThrow();
  expect(() => sanitise({ jump: "<script>" })).toThrow();
  expect(sanitise({})).toEqual(defaults());
});
it("rewrites key names in messages written for the default keys", () => {
  const same = new Keymap();
  expect(same.relabel("G  Open supply chest")).toBe("G  Open supply chest");
  const map = new Keymap({
    ...defaults(),
    collect: "KeyX",
    jump: "KeyB",
    crouch: "ControlLeft",
    bomb: "Mouse1",
    forward: "ArrowUp",
    assist: "KeyO",
    takedown: "KeyF",
    dive: "KeyZ",
  });
  expect(map.relabel("G  Open supply chest")).toBe("X  Open supply chest");
  expect(map.relabel("C  Sink   /   Space  Rise")).toBe(
    "Ctrl  Sink   /   B  Rise",
  );
  expect(map.relabel("W / S  Climb   /   Space  Jump off")).toBe(
    "Up / S  Climb   /   B  Jump off",
  );
  expect(map.relabel("E  Climb ladder")).toBe("O  Climb ladder");
  expect(map.relabel("Throw with K")).toBe("Throw with Middle mouse");
  expect(map.relabel("Dropped at your feet. Press G to recover.")).toBe(
    "Dropped at your feet. Press X to recover.",
  );
  expect(map.relabel("C to hide")).toBe("Ctrl to hide");
  expect(map.relabel("Dive from the beam with V")).toBe(
    "Dive from the beam with Z",
  );
  expect(
    map.relabel("Hold W + E to pull onto the roof steps. Hold C and press J."),
  ).toBe("Hold Up + O to pull onto the roof steps. Hold Ctrl and press F.");
  // Ordinary text and numbers are left alone.
  for (const text of [
    "-35   /   65 HP",
    "A power cell lies on the bottom",
    "Guard  -14 HP",
    "RANGE CLEAR   1:05",
    "Objective: Reach the east roof",
    "LV 2   245 / 450 XP",
    "",
  ])
    expect(map.relabel(text)).toBe(text);
});
it("writes the hint bar from the current keys", () => {
  const map = new Keymap();
  expect(map.hints(false)).toContain("G COLLECT");
  expect(map.hints(false)).toContain("LEFT MOUSE ATTACK");
  expect(map.hints(false)).toContain("K BOMB | J TAKEDOWN");
  expect(new Keymap(roadmapLayout()).hints(false)).toContain("F TAKEDOWN");
  expect(map.hints(true)).toMatch(/^LEFT MOUSE PLACE \| Q ROTATE/);
  expect(map.hints(true)).toContain("U DOOR | Z EXIT");
  const moved = new Keymap({ ...defaults(), collect: "KeyX", build: "Tab" });
  expect(moved.hints(false)).toContain("X COLLECT");
  expect(moved.hints(false)).not.toContain("G COLLECT");
  expect(moved.hints(true)).toContain("TAB EXIT");
  expect(map.hints(true)).toContain("RIGHT MOUSE / DELETE REMOVE");
});
it("makes right mouse remove in build mode and aim outside it", () => {
  const map = new Keymap();
  expect(map.tokens("Mouse2", true)).toEqual([
    { token: "Delete", build: true },
  ]);
  expect(map.tokens("Mouse2", false)).toEqual([{ token: "Aim", build: false }]);
  // The remove key itself still works, and releasing right mouse lets go
  // of aim whichever mode it was pressed in.
  expect(tokens(map, "Delete", true)).toEqual(["Delete"]);
  expect(map.held("Mouse2")).toEqual(["Aim"]);
  expect(map.removes("aim")).toBe(true);
  // The removal follows the aim key when it is moved.
  const moved = new Keymap({ ...defaults(), aim: "KeyT" });
  expect(tokens(moved, "KeyT", true)).toEqual(["Delete"]);
  expect(tokens(moved, "Mouse2", true)).toEqual([]);
  // A build action bound to the aim key keeps it.
  const taken = new Keymap({ ...defaults(), rotate: "Mouse2" });
  expect(tokens(taken, "Mouse2", true)).toEqual(["KeyQ"]);
  expect(taken.removes("aim")).toBe(false);
  expect(taken.hints(true)).toContain("| DELETE REMOVE");
});
