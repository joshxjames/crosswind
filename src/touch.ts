// On-screen controls for phones and tablets. A thumb anywhere on the left
// of the screen puts down a movement stick where it lands; on the right a
// fixed attack stick attacks when pressed, aims while dragged (a bow draws
// while held and looses on release), and lets go when lifted. Smaller
// buttons wrap round it for the other moves, a row along the top holds the
// menus, and a drag anywhere else on the right looks round. Everything
// reaches gameplay as the same tokens keys do (src/bindings.ts), so the
// simulation cannot tell a thumb from a keyboard.
import { paceTokens, stickKeys, type Pace } from "./touchStick";

export type TouchHooks = {
  // A token goes down or comes up, as a bound key would send it.
  press(token: string): void;
  release(token: string): void;
  // Turn the view by radians.
  look(dx: number, dy: number): void;
  // The look sensitivity setting, 1 to 8.
  sensitivity(): number;
  // Skip the tutorial step.
  skip(): void;
};
type Button = {
  id: string;
  token: string;
  text: string;
  // Stays down after a tap until tapped again, as crouching does.
  toggle?: boolean;
};
// Round the attack stick: the near arc for what a fight or a climb needs at
// once, the far arc for the rest.
const near: Button[] = [
  { id: "jump", token: "Space", text: "Jump" },
  { id: "assist", token: "KeyE", text: "Climb" },
  { id: "crouch", token: "KeyC", text: "Crouch", toggle: true },
  { id: "aim", token: "Aim", text: "Block" },
  { id: "roll", token: "KeyF", text: "Roll" },
];
const far: Button[] = [
  { id: "heavy", token: "KeyH", text: "Heavy" },
  { id: "takedown", token: "KeyJ", text: "Take-\ndown" },
  { id: "collect", token: "KeyG", text: "Use" },
  { id: "bomb", token: "KeyK", text: "Bomb" },
];
// Black magic (src/spells.ts): cast, and choose the next spell. Shown only
// once the witch has taught one, beside the far arc.
const magic: Button[] = [
  { id: "cast", token: "Cast", text: "Spell" },
  { id: "nextSpell", token: "NextSpell", text: "Next" },
];
const top: Button[] = [
  { id: "pause", token: "KeyP", text: "II" },
  { id: "map", token: "KeyM", text: "Map" },
  { id: "pack", token: "KeyI", text: "Pack" },
  { id: "sheathe", token: "Sheathe", text: "Sheathe" },
  { id: "hood", token: "Hood", text: "Hood" },
  { id: "heal", token: "KeyY", text: "Heal" },
  { id: "build", token: "KeyZ", text: "Build" },
];
// What the tutorial and prompts call each action on a touch screen.
const names: Record<string, string> = {
  forward: "the left stick",
  back: "the left stick",
  left: "the left stick",
  right: "the left stick",
  sprint: "the left stick",
  attack: "the attack stick",
  weapon1: "1 on the weapon bar",
  weapon2: "2 on the weapon bar",
  weapon3: "3 on the weapon bar",
  weapon4: "4 on the weapon bar",
  reset: "Pause, then Restart",
  pause: "II",
};
for (const b of [...near, ...far, ...magic, ...top])
  names[b.id] ??= b.text.replace(/-\n/, "");
// Is this a touch screen? ?touch forces the controls on, ?touch=0 off.
export function touchScreen(query = new URLSearchParams(location.search)) {
  const forced = query.get("touch");
  if (forced !== null) return forced !== "0";
  // The main pointer is a finger: phones and tablets. A laptop with a touch
  // screen keeps its mouse and keyboard controls.
  return (
    !!matchMedia?.("(pointer: coarse)").matches ||
    !!matchMedia?.("(hover: none)").matches
  );
}
// Keep a pointer's moves coming to the control it went down on, even off
// it. A pointer the browser no longer knows is not worth failing over.
function capture(e: Element, ev: PointerEvent) {
  try {
    e.setPointerCapture(ev.pointerId);
  } catch {
    // Gone already: its moves simply stop.
  }
}
export function touchControls(root: HTMLElement, hooks: TouchHooks) {
  const el = (tag: string, cls: string, parent: HTMLElement = root) => {
    const e = document.createElement(tag);
    e.className = cls;
    parent.append(e);
    return e;
  };
  // The movement stick, put down where the thumb lands.
  const moveBase = el("div", "stick move"),
    moveKnob = el("div", "knob", moveBase);
  moveBase.hidden = true;
  // The attack stick, fixed at the bottom right.
  const attack = el("div", "stick attack"),
    attackKnob = el("div", "knob", attack);
  attackKnob.textContent = "Attack";
  const made = new Map<string, HTMLButtonElement>();
  // In the water Jump becomes Rise and Crouch becomes Dive, held rather
  // than latched, so a thumb can sink and come up again.
  let swimming = false;
  const crouchOff: (() => void)[] = [];
  const button = (b: Button, cls: string, parent = root) => {
    const e = el("button", "pad " + cls, parent) as HTMLButtonElement;
    e.textContent = b.text;
    e.dataset.touch = b.id;
    e.type = "button";
    made.set(b.id, e);
    let pointer = -1,
      latched = false,
      // This press latches (a toggle on land) rather than holds.
      latching = false;
    e.onpointerdown = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (pointer >= 0) return;
      capture(e, ev);
      pointer = ev.pointerId;
      latching = !!b.toggle && !swimming;
      if (latching) {
        latched = !latched;
        e.classList.toggle("on", latched);
        if (latched) hooks.press(b.token);
        else hooks.release(b.token);
      } else {
        e.classList.add("on");
        hooks.press(b.token);
      }
    };
    const lift = (ev: PointerEvent) => {
      if (ev.pointerId !== pointer) return;
      pointer = -1;
      if (latching) return;
      e.classList.remove("on");
      hooks.release(b.token);
    };
    e.onpointerup = e.onpointercancel = lift;
    if (b.toggle)
      crouchOff.push(() => {
        if (!latched) return;
        latched = false;
        e.classList.remove("on");
        hooks.release(b.token);
      });
    e.oncontextmenu = (ev) => ev.preventDefault();
    return e;
  };
  for (const b of near) button(b, "near");
  for (const b of far) button(b, "far");
  for (const b of magic) button(b, "far magic").hidden = true;
  const bar = el("div", "topbar");
  for (const b of top) button(b, "top", bar);
  const skip = el("button", "pad top skip", bar) as HTMLButtonElement;
  skip.textContent = "Skip";
  skip.type = "button";
  skip.onpointerdown = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    hooks.skip();
  };

  // Sizes follow the screen: a phone held sideways is about 380 points
  // high, an iPad about 800.
  let unit = 1,
    reach = 56;
  function layout() {
    unit = Math.max(
      0.72,
      Math.min(1.25, Math.min(innerWidth, innerHeight) / 430),
    );
    root.style.setProperty("--u", String(unit));
    reach = 56 * unit;
    // Round the attack stick, whose centre stands this far in from the
    // bottom right corner.
    const cx = 92 * unit,
      cy = 92 * unit;
    const arc = (list: Button[], radius: number, from: number, to: number) =>
      list.forEach((b, i) => {
        const a =
          ((from + ((to - from) * i) / Math.max(1, list.length - 1)) *
            Math.PI) /
          180;
        const e = made.get(b.id)!;
        e.style.right = cx - Math.cos(a) * radius * unit + "px";
        e.style.bottom = cy + Math.sin(a) * radius * unit + "px";
      });
    // Angles from the right, anticlockwise: 90 is straight up.
    arc(near, 112, 192, 78);
    arc(far, 176, 172, 98);
    // The spell under the far arc's end, its Next further out beside it.
    magic.forEach((b, i) => {
      const e = made.get(b.id)!;
      e.style.right = cx + (168 + 56 * i) * unit + "px";
      e.style.bottom = cy - (40 + 8 * i) * unit + "px";
    });
    attack.style.right = cx + "px";
    attack.style.bottom = cy + "px";
  }
  layout();
  addEventListener("resize", layout);

  // The movement stick.
  let movePointer = -1,
    origin = { x: 0, y: 0 },
    held: string[] = [],
    pace: Pace = "still";
  function steer(x: number, y: number) {
    const dx = x - origin.x,
      dy = y - origin.y,
      length = Math.hypot(dx, dy),
      clamp = length > reach ? reach / length : 1;
    moveKnob.style.transform = `translate(${dx * clamp}px, ${dy * clamp}px)`;
    const s = stickKeys(dx / reach, dy / reach);
    for (const k of held) if (!s.keys.includes(k)) hooks.release(k);
    for (const k of s.keys) if (!held.includes(k)) hooks.press(k);
    held = s.keys;
    pace = s.pace;
  }
  function stopMoving() {
    for (const k of held) hooks.release(k);
    held = [];
    pace = "still";
    movePointer = -1;
    moveBase.hidden = true;
    moveKnob.style.transform = "";
  }
  // A drag on the right that is not on a control looks round.
  let lookPointer = -1,
    lookFrom = { x: 0, y: 0 };
  const lookScale = () => hooks.sensitivity() * 0.0042;
  // The attack stick: down attacks, a drag aims, up lets go.
  let attackPointer = -1,
    attackFrom = { x: 0, y: 0 };
  attack.onpointerdown = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (attackPointer >= 0) return;
    capture(attack, ev);
    attackPointer = ev.pointerId;
    attackFrom = { x: ev.clientX, y: ev.clientY };
    attack.classList.add("on");
    hooks.press("Fire");
  };
  attack.onpointermove = (ev) => {
    if (ev.pointerId !== attackPointer) return;
    const k = lookScale();
    hooks.look(
      (ev.clientX - attackFrom.x) * k,
      (ev.clientY - attackFrom.y) * k,
    );
    attackFrom = { x: ev.clientX, y: ev.clientY };
  };
  const attackUp = (ev: PointerEvent) => {
    if (ev.pointerId !== attackPointer) return;
    attackPointer = -1;
    attack.classList.remove("on");
    hooks.release("Fire");
  };
  attack.onpointerup = attack.onpointercancel = attackUp;

  root.onpointerdown = (ev) => {
    if (ev.target !== root) return;
    ev.preventDefault();
    capture(root, ev);
    if (ev.clientX < innerWidth * 0.45 && movePointer < 0) {
      movePointer = ev.pointerId;
      origin = { x: ev.clientX, y: ev.clientY };
      moveBase.style.left = origin.x + "px";
      moveBase.style.top = origin.y + "px";
      moveBase.hidden = false;
      steer(ev.clientX, ev.clientY);
    } else if (lookPointer < 0) {
      lookPointer = ev.pointerId;
      lookFrom = { x: ev.clientX, y: ev.clientY };
    }
  };
  root.onpointermove = (ev) => {
    if (ev.pointerId === movePointer) steer(ev.clientX, ev.clientY);
    else if (ev.pointerId === lookPointer) {
      const k = lookScale();
      hooks.look((ev.clientX - lookFrom.x) * k, (ev.clientY - lookFrom.y) * k);
      lookFrom = { x: ev.clientX, y: ev.clientY };
    }
  };
  root.onpointerup = root.onpointercancel = (ev) => {
    if (ev.pointerId === movePointer) stopMoving();
    if (ev.pointerId === lookPointer) lookPointer = -1;
  };
  root.oncontextmenu = (ev) => ev.preventDefault();

  // Tapping a slot on the weapon bar takes up that weapon.
  document.addEventListener("pointerdown", (ev) => {
    if (root.hidden || ev.pointerType === "mouse") return;
    const slot = (ev.target as HTMLElement | null)?.closest?.("nav span");
    const n = Number(slot?.textContent?.trim()[0]);
    if (!slot || !(n >= 1 && n <= 4)) return;
    ev.preventDefault();
    hooks.press("Digit" + n);
    hooks.release("Digit" + n);
  });

  // Everything held is let go, as when play pauses.
  function letGo() {
    stopMoving();
    if (attackPointer >= 0) hooks.release("Fire");
    attackPointer = lookPointer = -1;
    attack.classList.remove("on");
    for (const b of [...near, ...far, ...magic, ...top]) {
      const e = made.get(b.id)!;
      if (e.classList.contains("on")) {
        e.classList.remove("on");
        hooks.release(b.token);
      }
    }
  }
  return {
    // Shown while playing; the tutorial's Skip only during the tutorial.
    update(visible: boolean, tutorial: boolean) {
      if (!visible && !root.hidden) letGo();
      root.hidden = !visible;
      skip.hidden = !tutorial;
    },
    // Swimming or not: relabel Jump and Crouch as Rise and Dive, and let go
    // of a latched crouch going in so it does not drag the swimmer down.
    swimming(on: boolean) {
      if (on === swimming) return;
      swimming = on;
      if (on) for (const off of crouchOff) off();
      made.get("jump")!.textContent = on ? "Rise" : "Jump";
      made.get("crouch")!.textContent = on ? "Dive" : "Crouch";
    },
    // The spell chosen, shown on the Spell button; none hides both.
    spell(name: string) {
      const cast = made.get("cast")!,
        next = made.get("nextSpell")!;
      cast.hidden = next.hidden = !name;
      const text = name || "Spell";
      if (cast.textContent !== text) cast.textContent = text;
    },
    // Tokens the stick's pace adds after the gait (src/gait.ts).
    extras: () => paceTokens(pace),
    // What a touch screen calls an action, for the tutorial's text.
    label: (id: string): string | undefined => names[id],
    // The attack stick is down: attacking, drawing or aiming with it, so
    // the follow camera (src/followCamera.ts) keeps out of the way.
    aiming: () => attackPointer >= 0,
    letGo,
  };
}
