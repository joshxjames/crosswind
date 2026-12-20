import { expect, it } from "vitest";
import { length, recipes } from "../../src/sound";
import { peak, render, rms } from "./recipeRender";

const rate = 44100,
  names = ["sword.draw", "dagger.draw", "sword.sheathe", "dagger.sheathe"];
const at = (t: number) => Math.floor(t * rate);
const stretch = (a: Float32Array, t0: number, t1: number) =>
  a.subarray(at(t0), at(t1));
// The spectral centroid of a Hann-windowed stretch starting at t0: where
// the energy of the sound sits, in hertz. A plain DFT is quick enough here.
function centroid(a: Float32Array, t0: number, n = 1024) {
  const i0 = at(t0);
  let num = 0,
    den = 0;
  for (let k = 1; k < n / 2; k++) {
    let re = 0,
      im = 0;
    for (let j = 0; j < n; j++) {
      const x = a[i0 + j] * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / n)),
        w = (2 * Math.PI * k * j) / n;
      re += x * Math.cos(w);
      im -= x * Math.sin(w);
    }
    const m = Math.hypot(re, im);
    num += (m * k * rate) / n;
    den += m;
  }
  return num / den;
}
// When the click of a sheathe lands: its earliest delayed layer.
const click = (name: string) =>
  Math.min(
    ...recipes[name].layers
      .filter((l) => (l.delay ?? 0) > 0)
      .map((l) => l.delay!),
  );

it("has draw and sheathe sounds for the sword and dagger", () => {
  for (const name of names) {
    expect(recipes[name], name).toBeTruthy();
    const a = render(recipes[name]);
    expect(peak(a), name).toBeGreaterThan(0.1);
    expect(peak(a), name).toBeLessThanOrEqual(1);
    expect(rms(a), name).toBeGreaterThan(0.01);
  }
});
it("draws louder than it sheathes, and a dagger is shorter than a sword", () => {
  for (const blade of ["sword", "dagger"]) {
    const draw = render(recipes[blade + ".draw"]),
      sheathe = render(recipes[blade + ".sheathe"]);
    expect(peak(draw), blade).toBeGreaterThan(peak(sheathe) * 1.3);
    expect(rms(draw), blade).toBeGreaterThan(rms(sheathe));
  }
  expect(length(recipes["dagger.draw"])).toBeLessThan(
    length(recipes["sword.draw"]) * 0.6,
  );
  expect(length(recipes["dagger.sheathe"])).toBeLessThan(
    length(recipes["sword.sheathe"]) * 0.75,
  );
});
it("scrapes up brighter out of the scabbard, then rings", () => {
  const a = render(recipes["sword.draw"]);
  // The scrape climbs well up the spectrum on its way out.
  const early = centroid(a, 0.03),
    late = centroid(a, 0.19);
  expect(late).toBeGreaterThan(early * 1.5);
  // And grows louder until the tip clears.
  expect(rms(a, at(0.18), at(0.23))).toBeGreaterThan(
    rms(a, at(0.02), at(0.07)) * 3,
  );
  // The scrape has died away by 0.45 s but the blade is still ringing, a
  // tone a few kilohertz up, and is still faintly there at 0.8 s.
  const ring = rms(a, at(0.45), at(0.6));
  expect(ring).toBeGreaterThan(rms(a, at(0.18), at(0.23)) * 0.15);
  expect(rms(a, at(0.8), at(0.9))).toBeGreaterThan(0.002);
  const c = centroid(a, 0.5);
  expect(c).toBeGreaterThan(2000);
  expect(c).toBeLessThan(5000);
  // The dagger's ring sits higher than the sword's.
  const d = render(recipes["dagger.draw"]);
  expect(centroid(d, 0.25)).toBeGreaterThan(c);
});
it("ends a sheathe with the click of the hilt", () => {
  for (const name of ["sword.sheathe", "dagger.sheathe"]) {
    const a = render(recipes[name]),
      t = click(name),
      hit = peak(stretch(a, t, t + 0.02)),
      before = rms(a, at(t - 0.03), at(t - 0.002));
    // A sharp transient well above the slide it ends.
    expect(hit, name).toBeGreaterThan(before * 4);
    expect(hit, name).toBeGreaterThan(peak(stretch(a, 0, t - 0.002)));
    // And the slide is the duller of the two: lower than the draw's scrape.
    expect(centroid(a, t - 0.07, 1024), name).toBeLessThan(
      centroid(render(recipes[name.replace("sheathe", "draw")]), 0.07),
    );
  }
});
