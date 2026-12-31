// Work that has to be done before the player walks into the world, but not
// before they can press play: laying out the streets' dressing, the towns as
// they look from afar, the map's sheets. It is done a few milliseconds a
// frame while the menu is up, in the order it was added, and whatever is left
// when play begins is finished behind the loading screen (src/babylon.ts
// `warm`) before anything is shown.

// Runs work that comes in pieces through to its end.
export function finish<T>(work: Generator<unknown, T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
export type Work = Generator<unknown, unknown>;
export class Chores {
  private list: { name: string; work: Work }[] = [];
  constructor(private clock: () => number = () => performance.now()) {}
  // Work in steps, each yield a chance to stop for this frame. Something
  // that cannot be split up is one step. `urgent` work goes ahead of the rest.
  add(name: string, work: Work | (() => unknown), urgent = false) {
    this.list[urgent ? "unshift" : "push"]({
      name,
      work:
        typeof work === "function"
          ? (function* () {
              yield;
              work();
            })()
          : work,
    });
  }
  get left() {
    return this.list.map((c) => c.name);
  }
  // Works for up to `ms`, always at least one step. True once all is done.
  step(ms: number) {
    const until = this.clock() + ms;
    while (this.list.length) {
      const [c] = this.list;
      if (c.work.next().done) this.list.shift();
      if (this.clock() >= until) break;
    }
    return !this.list.length;
  }
  // Everything there is, now.
  finish() {
    while (!this.step(Infinity));
  }
}
export const chores = new Chores();
