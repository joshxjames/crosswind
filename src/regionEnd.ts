// The end of a region: shown when the player hands over Crosswind's writ of
// passage at Leeward's Toll Gate. It closes Crosswind's story with the
// player's record and lets them on into the next city. Built here, so the page markup is
// left alone.
import type { ChallengeWorld } from "./challengeWorld";

type Summary = ReturnType<ChallengeWorld["summary"]>;
export function regionEnd(keepPlaying: () => void, toMenu: () => void) {
  const root = document.createElement("div");
  root.id = "regionEnd";
  root.hidden = true;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Region complete");
  Object.assign(root.style, {
    position: "fixed",
    inset: "0",
    display: "grid",
    placeItems: "center",
    background: "radial-gradient(ellipse at 50% 30%, #23476acc, #07121ef2 70%)",
    zIndex: "9",
    color: "#e6f3f8",
    font: "16px system-ui, sans-serif",
  });
  const card = document.createElement("div");
  Object.assign(card.style, {
    width: "min(640px, 92vw)",
    padding: "32px 36px",
    background: "#102335",
    borderTop: "4px solid #64ffe1",
    boxShadow: "0 20px 60px #0009",
    lineHeight: "1.6",
  });
  root.append(card);
  const style = document.createElement("style");
  style.textContent =
    "#regionEnd[hidden]{display:none!important}" +
    "#regionEnd button{margin:18px 12px 0 0;padding:10px 18px;border:0;" +
    "font:600 15px system-ui,sans-serif;cursor:pointer;background:#64ffe1;color:#102335}" +
    "#regionEnd button+button{background:#31475b;color:#fff}" +
    "#regionEnd dl{display:grid;grid-template-columns:auto 1fr;gap:4px 18px;margin:18px 0}" +
    "#regionEnd dt{font:11px monospace;text-transform:uppercase;letter-spacing:.08em;color:#ffcf70;padding-top:4px}" +
    "#regionEnd dd{margin:0}";
  document.head.append(style);
  document.body.append(root);
  const hide = () => (root.hidden = true);
  return {
    get open() {
      return !root.hidden;
    },
    show(s: Summary) {
      const el = <K extends keyof HTMLElementTagNameMap>(
        tag: K,
        text: string,
        css: Partial<CSSStyleDeclaration> = {},
      ) => {
        const e = document.createElement(tag);
        e.textContent = text;
        Object.assign(e.style, css);
        return e;
      };
      const list = document.createElement("dl");
      for (const [k, v] of [
        ["Known as", s.title],
        ["Standing", s.standing],
        ["Deeds", s.deeds],
        ["Your way", s.honour],
        ["Quarters", s.quarters],
        ["Purse", s.silver + " silver"],
        ["Landmarks", s.found + " discovered"],
      ])
        list.append(el("dt", k), el("dd", v));
      const stay = el("button", "Into Leeward");
      stay.onclick = () => {
        hide();
        keepPlaying();
      };
      const menu = el("button", "Main menu");
      menu.onclick = () => {
        hide();
        toMenu();
      };
      card.replaceChildren(
        el("small", "Crosswind / Region complete", {
          font: "11px monospace",
          letterSpacing: "0.1em",
          color: "#64ffe1",
          textTransform: "uppercase",
        }),
        el("h2", "Region complete", { margin: "6px 0 4px", fontSize: "30px" }),
        el(
          "p",
          "The toll keeper turns your writ over, looks at the seal, and stands aside. Crosswind is behind you, and Leeward is yours to walk.",
          { color: "#bdece5", margin: "0" },
        ),
        list,
        el(
          "p",
          "Your progress is saved. Both cities stay open and the road runs between them: Leeward has deeds of its own, and Crosswind's are still there to finish.",
          { color: "#9fb6c4", fontSize: "14px", margin: "0" },
        ),
        stay,
        menu,
      );
      root.hidden = false;
      stay.focus();
    },
    hide,
  };
}
