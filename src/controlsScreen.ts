import {
  actions,
  bindable,
  defaults,
  fixed,
  keyLabel,
  normalise,
  roadmapLayout,
  type Keymap,
} from "./bindings";

// The Controls tab: every action with its key. Click a key, then press the
// new one. Escape cancels.
export function controlsScreen(map: Keymap, changed: () => void) {
  const list = document.querySelector<HTMLElement>("#keys")!,
    note = document.querySelector<HTMLElement>("#keyNote")!;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text: string) =>
    Object.assign(document.createElement(tag), { textContent: text });
  const buttons = new Map<string, HTMLButtonElement>();
  let waiting = "",
    swallow = false,
    message = "";
  let group = "";
  for (const a of actions) {
    if (a.group !== group) list.append(el("h3", (group = a.group)));
    const b = el("button", "");
    b.dataset.action = a.id;
    b.onclick = () => {
      waiting = waiting === a.id ? "" : a.id;
      message = "";
      refresh();
    };
    buttons.set(a.id, b);
    const cell = document.createElement("dd");
    cell.append(b);
    list.append(el("dt", a.label), cell);
  }
  list.append(el("h3", "Fixed"));
  for (const [key, what] of fixed) {
    const cell = el("dd", key);
    cell.className = "fixed";
    list.append(el("dt", what), cell);
  }
  function refresh() {
    const shared = map.shared();
    for (const [id, b] of buttons) {
      b.textContent = waiting === id ? "Press a key" : map.label(id);
      b.className = waiting === id ? "waiting" : shared.has(id) ? "shared" : "";
      b.title = shared.has(id)
        ? "Shared with: " + shared.get(id)!.join(", ")
        : "";
    }
    note.textContent =
      message ||
      (waiting
        ? "Press the new key or mouse button. Escape cancels."
        : shared.size
          ? "Keys in amber are shared by more than one action."
          : "Click a key to change it.");
  }
  function assign(code: string) {
    if (!bindable(code)) {
      message = keyLabel(code) + " cannot be bound.";
    } else {
      map.bindings = { ...map.bindings, [waiting]: code };
      changed();
    }
    waiting = "";
    refresh();
  }
  // Capture phase, so the game never sees the key being assigned.
  window.addEventListener(
    "keydown",
    (e) => {
      if (!waiting) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === "Escape") {
        waiting = "";
        refresh();
      } else assign(normalise(e.code));
    },
    true,
  );
  // Pointer events, as the game uses: mousedown never fires on the canvas.
  window.addEventListener(
    "pointerdown",
    (e) => {
      // A click on any button, a tab or a layout or another key, works as
      // usual. Other mouse buttons, and clicks elsewhere, are bound.
      if (
        !waiting ||
        (e.button === 0 && (e.target as Element).closest?.("button"))
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      swallow = true;
      assign("Mouse" + e.button);
    },
    true,
  );
  // The click that follows a captured mouse button must not press anything.
  for (const type of ["click", "contextmenu", "auxclick"])
    window.addEventListener(
      type,
      (e) => {
        if (!swallow) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (type === "click" || type === "auxclick") swallow = false;
      },
      true,
    );
  const preset = (id: string, layout: () => typeof map.bindings) =>
    (document.querySelector<HTMLButtonElement>("#" + id)!.onclick = () => {
      map.bindings = layout();
      waiting = message = "";
      changed();
      refresh();
    });
  preset("keysDefault", defaults);
  preset("keysRoadmap", roadmapLayout);
  refresh();
  return {
    capturing: () => !!waiting,
    cancel() {
      waiting = "";
      refresh();
    },
  };
}
