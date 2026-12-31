// What the camera sees from under water, over the rendered picture: a tint
// that darkens with depth towards the bottom of the screen and pale shafts
// of light slanting down from the surface, drifting slowly. It is one
// element over the canvas, faded in and out, so it costs nothing on dry
// land and next to nothing under water on any graphics setting. The fog
// itself closes in through src/atmosphere.ts.
const looks = {
  // The river: a murky green.
  murky: {
    tint: "linear-gradient(to bottom, rgba(70,130,105,0.32), rgba(6,32,30,0.62))",
    strength: 1,
  },
  // A tank: clearer and bluer.
  clear: {
    tint: "linear-gradient(to bottom, rgba(90,170,200,0.16), rgba(10,50,70,0.4))",
    strength: 0.6,
  },
};
const shafts =
  "repeating-linear-gradient(105deg, rgba(0,0,0,0) 0 70px, " +
  "rgba(210,255,235,0.07) 85px 110px, rgba(0,0,0,0) 130px 230px)";
export function underwaterVeil(canvas: HTMLElement) {
  const veil = document.createElement("div");
  veil.className = "underwater";
  Object.assign(veil.style, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    opacity: "0",
    display: "none",
  });
  const light = document.createElement("div");
  Object.assign(light.style, {
    position: "absolute",
    inset: "-10% -40%",
    backgroundImage: shafts,
    // The shafts fade out with depth, towards the bottom of the screen.
    maskImage: "linear-gradient(to bottom, black, transparent 75%)",
    webkitMaskImage: "linear-gradient(to bottom, black, transparent 75%)",
  });
  veil.append(light);
  canvas.after(veil);
  let shown = 0,
    look: keyof typeof looks = "murky",
    time = 0;
  return {
    update(under: boolean | "murky", seconds: number) {
      if (under) {
        const next = under === "murky" ? "murky" : "clear";
        if (next !== look || veil.style.display === "none") {
          look = next;
          veil.style.background = looks[look].tint;
          veil.style.display = "";
        }
      }
      const target = under ? looks[look].strength : 0;
      // In at once on going under, out over a moment on surfacing.
      shown = under ? target : Math.max(0, shown - seconds * 3);
      veil.style.opacity = shown.toFixed(3);
      if (!shown) {
        veil.style.display = "none";
        return;
      }
      // The shafts sway as the surface above moves.
      time += seconds;
      const sway = Math.sin(time * 0.35) * 60 + Math.sin(time * 0.13) * 40;
      light.style.transform = `translateX(${sway.toFixed(1)}px)`;
    },
    dispose() {
      veil.remove();
    },
  };
}
