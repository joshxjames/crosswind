import { recipes, type SurfaceKind } from "./surfaceRecipes";
import type { Surface } from "./textures";

// Procedural surfaces, made once each. Generating them all takes a few
// seconds of work, so while the page loads they are made in parallel by
// workers; anything asked for before they are back, or everything where
// workers cannot run, is made on the spot instead.
const made = new Map<SurfaceKind, Surface>();
export function surface(kind: SurfaceKind): Surface {
  let s = made.get(kind);
  if (!s) {
    const { make, size } = recipes[kind];
    made.set(kind, (s = make(size)));
  }
  return s;
}
let pending: Promise<void> | undefined;
// Starts the workers; resolves once every surface is back, or once the
// workers fail or take too long (the rest are then made on demand).
export function prepareSurfaces(timeout = 30000): Promise<void> {
  return (pending ??= start(timeout));
}
async function start(timeout: number) {
  if (typeof Worker === "undefined") return;
  const kinds = (Object.keys(recipes) as SurfaceKind[]).filter(
    (k) => !made.has(k),
  );
  // Dealt out biggest first, each to the least loaded worker, so that
  // they finish together. A facade costs a few times its size in pixels.
  const cost = (k: SurfaceKind) =>
    recipes[k].size ** 2 * (k === "house" ? 3.5 : 1);
  kinds.sort((a, b) => cost(b) - cost(a));
  const cores = navigator.hardwareConcurrency || 2,
    count = Math.max(1, Math.min(8, cores - 1, kinds.length)),
    shares = Array.from({ length: count }, () => ({
      load: 0,
      kinds: [] as SurfaceKind[],
    }));
  for (const k of kinds) {
    const least = shares.reduce((a, b) => (b.load < a.load ? b : a));
    least.load += cost(k);
    least.kinds.push(k);
  }
  let Maker: new () => Worker;
  try {
    Maker = (await import("./surfaceWorker.ts?worker&inline")).default;
  } catch {
    return;
  }
  const workers: Worker[] = [];
  await new Promise<void>((resolve) => {
    let left = kinds.length;
    const done = () => {
      for (const w of workers) w.terminate();
      resolve();
    };
    const timer = setTimeout(done, timeout);
    try {
      for (const share of shares) {
        const w = new Maker();
        workers.push(w);
        w.onmessage = (
          e: MessageEvent<{ kind: SurfaceKind; surface: Surface }>,
        ) => {
          if (!made.has(e.data.kind)) made.set(e.data.kind, e.data.surface);
          if (--left === 0) {
            clearTimeout(timer);
            done();
          }
        };
        w.onerror = (e) => {
          e.preventDefault();
          clearTimeout(timer);
          done();
        };
        w.postMessage(share.kinds);
      }
    } catch {
      clearTimeout(timer);
      done();
    }
  });
}
