import { length, recipes } from "../src/sound";
import { voice } from "../src/audio";

// Render every recipe offline, measure it, and play it on click.
const rate = 44100;
function hiss(ctx: BaseAudioContext) {
  const buffer = ctx.createBuffer(1, rate * 2, rate),
    data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
let live: AudioContext | undefined, liveHiss: AudioBuffer;
const body = document.querySelector("tbody")!;
const results: {
  name: string;
  seconds: number;
  peak: number;
  rms: number;
}[] = [];
for (const [name, recipe] of Object.entries(recipes)) {
  const seconds = length(recipe);
  const ctx = new OfflineAudioContext(
    1,
    Math.ceil((seconds + 0.1) * rate),
    rate,
  );
  voice(ctx, hiss(ctx), recipe, ctx.destination, 0);
  const data = (await ctx.startRendering()).getChannelData(0);
  let peak = 0,
    sum = 0;
  for (const v of data) {
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
  }
  const rms = Math.sqrt(sum / data.length);
  results.push({ name, seconds, peak, rms });
  const row = body.insertRow();
  const play = Object.assign(document.createElement("button"), {
    textContent: "Play",
  });
  play.onclick = () => {
    live ??= new AudioContext();
    liveHiss ??= hiss(live);
    voice(live, liveHiss, recipe, live.destination);
  };
  row.insertCell().append(play);
  // Silent, or loud enough to clip before the limiter.
  const bad = peak < 0.02 || peak > 1.6 || !Number.isFinite(rms);
  for (const text of [
    name,
    seconds.toFixed(2),
    peak.toFixed(3),
    rms.toFixed(4),
    String(recipe.layers.length),
  ])
    row.insertCell().textContent = text;
  if (bad) row.className = "bad";
}
document.querySelector("#summary")!.textContent =
  results.length +
  " sounds rendered. " +
  results.filter((r) => r.peak < 0.02 || r.peak > 1.6).length +
  " outside the expected range.";
Object.assign(window, { soundResults: results });
