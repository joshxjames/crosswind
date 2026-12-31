// Running out of air under water: the edges of the picture redden and
// close in, a pulse beats in them, and the view trembles, gently as the air
// runs low and hard once it is gone and the swimmer is drowning
// (src/controller.ts `breathe`). One element over the canvas, like the
// underwater veil, so it costs nothing until the air runs low.

// From this much air left the effects begin.
export const airWarn = 35;
// How strongly it shows, 0 to 1, how hard the view shakes, 0 to 1, and how
// fast the pulse beats, a second. `choking` is whether the air is gone and
// health draining.
export function airStrain(breath: number, health: number) {
  if (breath >= airWarn) return { red: 0, shake: 0, beat: 0 };
  const low = 1 - breath / airWarn;
  if (breath > 0)
    return { red: 0.45 * low * low, shake: 0.12 * low * low, beat: 1.1 + low };
  // Drowning: worse with every point of health lost.
  const lost = 1 - Math.max(0, Math.min(100, health)) / 100;
  return {
    red: Math.min(1, 0.6 + 0.4 * Math.sqrt(lost)),
    shake: 0.28 + 0.3 * Math.sqrt(lost),
    beat: 2.4 + lost,
  };
}
export function airVeil(canvas: HTMLElement) {
  const veil = document.createElement("div");
  veil.className = "air";
  Object.assign(veil.style, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    opacity: "0",
    display: "none",
    background:
      "radial-gradient(ellipse at center, rgba(120,0,0,0) 30%, " +
      "rgba(140,0,0,0.55) 68%, rgba(60,0,0,0.95) 100%)",
  });
  // Next to the canvas, over the picture and the underwater tint and under
  // the HUD.
  canvas.after(veil);
  let shown = 0,
    phase = 0;
  return {
    // `red` from airStrain; the pulse is timed here, on the frame clock.
    update(red: number, beat: number, seconds: number) {
      shown = red > shown ? red : Math.max(red, shown - seconds * 1.5);
      if (!shown) {
        if (veil.style.display !== "none") veil.style.display = "none";
        return;
      }
      veil.style.display = "";
      phase = (phase + seconds * beat) % 1;
      // A heartbeat: a sharp swell and a slower fade.
      const pulse = Math.exp(-7 * phase),
        k = Math.min(1, shown * (0.75 + 0.35 * pulse));
      veil.style.opacity = k.toFixed(3);
      // The red closes in as it worsens.
      veil.style.transform = `scale(${(1.25 - 0.25 * shown).toFixed(3)})`;
    },
    dispose() {
      veil.remove();
    },
  };
}
