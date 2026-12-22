// The counter screen: talking to a shopkeeper or the witch, and buying.
// One panel, built on first use and laid over the game. Number keys pick a
// choice, Escape or E leaves. src/trade.ts decides what it shows.

export type Choice = {
  label: string;
  // Shown dimmed beside the label: a price, a note, or why it cannot be had.
  note?: string;
  disabled?: boolean;
  act: () => void;
};
export type Counter = {
  title: string;
  speaker: string;
  text: string;
  // A line under the speech: the purse, or a checklist.
  aside?: string;
  message?: string;
  choices: Choice[];
};
const style = `
#counterScreen {
  position: fixed; inset: 0; display: grid; place-items: center;
  background: radial-gradient(ellipse at center, #0a0f0c88 0%, #050806d8 75%);
  z-index: 40; font: 15px/1.45 Georgia, "Times New Roman", serif; color: #efe6d2;
}
#counterScreen[hidden] { display: none; }
#counterScreen .card {
  width: min(560px, 92vw); max-height: 86vh; overflow: auto;
  background: linear-gradient(#2a2119f2, #1b150ff2); border: 1px solid #8a6a3d;
  box-shadow: 0 10px 50px #000a, inset 0 0 0 3px #1b150f, inset 0 0 0 4px #5c4526;
  padding: 22px 26px 18px; border-radius: 3px;
}
#counterScreen h2 { margin: 0 0 2px; font-size: 22px; letter-spacing: .04em; color: #f3d08a; }
#counterScreen .who { margin: 0 0 12px; color: #b9a582; font-style: italic; }
#counterScreen .say { margin: 0 0 12px; }
#counterScreen .aside { margin: 0 0 12px; color: #d8c49a; white-space: pre-line; }
#counterScreen ol { list-style: none; margin: 0 0 10px; padding: 0; }
#counterScreen li button {
  display: flex; width: 100%; gap: 10px; align-items: baseline; text-align: left;
  margin: 3px 0; padding: 7px 10px; border: 1px solid #5c4526; border-radius: 2px;
  background: #3a2d1f; color: inherit; font: inherit; cursor: pointer;
}
#counterScreen li button:hover:not(:disabled) { background: #4d3b27; border-color: #b08a4c; }
#counterScreen li button:disabled { opacity: .5; cursor: default; }
#counterScreen li b { color: #f3d08a; min-width: 1.2em; }
#counterScreen li span { flex: 1; }
#counterScreen li small { color: #b9a582; }
#counterScreen .message { min-height: 1.4em; margin: 0 0 6px; color: #9fe0a8; }
#counterScreen .leave { color: #b9a582; font-size: 13px; }
#mistMoment {
  position: fixed; inset: 0; pointer-events: none; z-index: 35; display: grid;
  place-items: center; text-align: center; opacity: 0;
  background: radial-gradient(ellipse at center, #59ff7a00 25%, #1d5a2acc 100%);
  font-family: Georgia, "Times New Roman", serif; color: #d9ffe0;
  text-shadow: 0 0 18px #59ff7a, 0 0 4px #000;
}
#mistMoment h2 { font-size: 46px; margin: 0; letter-spacing: .12em; }
#mistMoment p { font-size: 19px; margin: 8px 0 0; }
`;
function ensureStyle() {
  if (document.getElementById("counterScreenStyle")) return;
  const s = Object.assign(document.createElement("style"), {
    id: "counterScreenStyle",
    textContent: style,
  });
  document.head.append(s);
}
export function counterScreen(close: () => void) {
  let root: HTMLElement | undefined,
    shown: Counter | undefined,
    // The key press that opened the screen is not also one that closes it.
    fresh = false;
  const el = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    text = "",
    className = "",
  ) =>
    Object.assign(document.createElement(tag), {
      textContent: text,
      className,
    });
  function build() {
    if (root) return root;
    ensureStyle();
    root = el("div");
    root.id = "counterScreen";
    root.hidden = true;
    document.body.append(root);
    window.addEventListener("keydown", (e) => {
      if (!root || root.hidden || !shown || fresh || e.repeat) return;
      if (e.code === "Escape" || e.code === "KeyE") {
        e.preventDefault();
        e.stopImmediatePropagation();
        hide();
        close();
        return;
      }
      const n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
      if (n) {
        e.preventDefault();
        const c = shown.choices[Number(n[2]) - 1];
        if (c && !c.disabled) c.act();
      }
    });
    return root;
  }
  function render(view: Counter) {
    const r = build();
    shown = view;
    const card = el("div", "", "card");
    card.append(el("h2", view.title), el("p", view.speaker, "who"));
    card.append(el("p", view.text, "say"));
    if (view.aside) card.append(el("p", view.aside, "aside"));
    const list = el("ol");
    view.choices.forEach((c, i) => {
      const b = el("button");
      b.disabled = !!c.disabled;
      b.append(el("b", String(i + 1)), el("span", c.label));
      if (c.note) b.append(el("small", c.note));
      b.onclick = () => !c.disabled && c.act();
      const li = el("li");
      li.append(b);
      list.append(li);
    });
    card.append(list, el("p", view.message ?? "", "message"));
    const leave = el("p", "Esc  Leave", "leave");
    leave.style.cursor = "pointer";
    leave.onclick = () => {
      hide();
      close();
    };
    card.append(leave);
    r.replaceChildren(card);
    if (r.hidden) {
      fresh = true;
      setTimeout(() => (fresh = false), 0);
    }
    r.hidden = false;
  }
  function hide() {
    if (root) root.hidden = true;
    shown = undefined;
  }
  return {
    show: render,
    hide,
    get open() {
      return !!root && !root.hidden;
    },
  };
}
// The moment the mist is drunk: the screen floods green and clears.
export function mistMoment(title: string, line: string) {
  if (!document.getElementById("mistMoment")) {
    ensureStyle();
    const d = document.createElement("div");
    d.id = "mistMoment";
    document.body.append(d);
  }
  const d = document.getElementById("mistMoment")!;
  const box = document.createElement("div");
  d.replaceChildren(box);
  box.append(
    Object.assign(document.createElement("h2"), { textContent: title }),
    Object.assign(document.createElement("p"), { textContent: line }),
  );
  d.animate(
    [
      { opacity: 0 },
      { opacity: 1, offset: 0.12 },
      { opacity: 1, offset: 0.7 },
      { opacity: 0 },
    ],
    { duration: 6500, easing: "ease-out" },
  );
}
