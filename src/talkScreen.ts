// What is said and what can be said back, along the foot of the screen while
// the game goes on behind it. src/parley.ts has the talk itself. The numbers
// pick a reply, the wheel moves between them and the interact key or a click
// takes the one marked; on a touch screen they are tapped.

const style = `
#talk {
  position: fixed; left: 50%; bottom: max(3.2vh, env(safe-area-inset-bottom));
  transform: translateX(-50%); z-index: 6; width: min(600px, 92vw);
  box-sizing: border-box; padding: .7em 1.1em .5em; border-radius: 3px;
  background: linear-gradient(#2a2119ee, #1b150ff2); border: 1px solid #8a6a3d;
  box-shadow: 0 8px 40px #000a, inset 0 0 0 3px #1b150f, inset 0 0 0 4px #5c4526;
  font: clamp(12px, 1.75vh, 17px)/1.34 Georgia, "Times New Roman", serif; color: #efe6d2;
}
#talk[hidden] { display: none; }
#talk h2 { margin: 0 0 .15em; font-size: 1em; letter-spacing: .04em; color: #f3d08a; font-weight: bold; }
#talk p { margin: 0 0 .45em; font-size: 1.08em; }
#talk ol { list-style: none; margin: 0; padding: 0; }
#talk button {
  display: flex; width: 100%; gap: .7em; align-items: baseline; text-align: left;
  margin: 0; padding: .14em .6em; border: 1px solid transparent; border-radius: 2px;
  background: none; color: #d9ccb0; font: inherit; cursor: pointer;
}
#talk button.on { background: #4d3b27; border-color: #b08a4c; color: #fff4dc; }
#talk button b { color: #f3d08a; min-width: 1em; }
#talk small { display: block; margin-top: .3em; color: #a08c68; font: .72em/1.3 monospace; }
.talking aside, .talking article, .talking #tabHint, .talking #guide { visibility: hidden; }
.touch #talk { top: 8px; bottom: auto; width: min(560px, 74vw); font-size: 13px; }
.touch #talk button { padding: 6px 8px; }
`;
export type TalkView = {
  name: string;
  line: string;
  choices: string[];
  over: boolean;
};
export function talkScreen(pick: (i: number) => void, touch: () => boolean) {
  let root: HTMLElement | undefined,
    shown: string | undefined,
    marked = 0,
    buttons: HTMLButtonElement[] = [];
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "") =>
    Object.assign(document.createElement(tag), { textContent: text });
  function build() {
    if (root) return root;
    document.head.append(el("style", style));
    root = el("div");
    root.id = "talk";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-live", "polite");
    document.body.append(root);
    return root;
  }
  function mark(i: number) {
    marked = i;
    buttons.forEach((b, k) => (b.className = k === i ? "on" : ""));
  }
  return {
    // What to show, or nothing. Called every frame.
    show(view?: TalkView) {
      if (!view) {
        if (root) root.hidden = true;
        return;
      }
      const r = build(),
        key = view.name + "\n" + view.line + "\n" + view.choices.join("\n");
      if (key !== shown) {
        shown = key;
        const list = el("ol");
        buttons = view.choices.map((c, i) => {
          const b = el("button");
          b.type = "button";
          b.append(el("b", String(i + 1)), el("span", c));
          b.onclick = () => pick(i);
          b.onpointerenter = () => mark(i);
          const li = el("li");
          li.append(b);
          list.append(li);
          return b;
        });
        r.replaceChildren(el("h2", view.name), el("p", view.line));
        if (buttons.length) {
          r.append(list);
          if (!touch())
            r.append(
              el(
                "small",
                "1-" +
                  buttons.length +
                  " or wheel and E to answer, or walk away",
              ),
            );
        }
        r.className = view.over ? "over" : "";
        mark(0);
      }
      r.hidden = false;
    },
    // Moves the mark, round from the last to the first.
    turn(by: number) {
      if (buttons.length) mark((marked + by + buttons.length) % buttons.length);
    },
    get marked() {
      return marked;
    },
  };
}
