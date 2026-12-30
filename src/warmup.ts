// Shader warm-up on entering play. A new area (the city above all) brings
// materials, shadow casters, instanced and mirrored variants that have not
// been drawn yet, and on Windows (ANGLE over Direct3D 11) each program is
// built twice: when it is linked (in parallel, off the page), and again at
// its first draw into the scene's several targets, one after another on
// the GPU's own thread, holding up every frame behind it. Rather than let
// that land in the first seconds of play, play waits behind the loading
// screen, and the screen shows only while there is something to build: an
// area that is ready goes straight on.
//
// First every program the scene would draw is linked, with nothing drawn
// meanwhile (a draw would make the page wait on the GPU), so the count on
// the screen goes up as they finish. Then the scene is drawn behind the
// screen facing four ways, and play goes on once frames come at their
// usual pace again.
//
// The view reports each frame whether all it holds is linked (starting
// any program that is not) and how many programs it has made and how many
// of those are ready; those already ready on entering are not counted.

export type Warmth = { ready: boolean; done: number; total: number };

// Frames in a row the scene must be found ready before it is drawn: one
// check can stream in chunks, and so programs, that the last did not have.
export const settledFrames = 2;
// Quarter turns drawn behind the screen, one frame each.
export const views = 4;
// A frame this short means the GPU has caught up with the first draws.
export const paced = 100;
// The longest wait for that pace once every way is drawn: a slow machine
// (or a busy one) may never get there, and nothing is left to build.
export const paceLimit = 3_000;
// Play goes on after this long whatever is left: anything still compiling
// then finishes in play, as it did before.
export const warmLimit = 40_000;

export class Warmup {
  active = false;
  // Whether the loading screen is up.
  shown = false;
  // A quiet warm-up (the graphics refitted in play) shows no loading
  // screen and does not turn the view to draw all round: play only holds
  // while the programs build, the player standing still.
  quiet = false;
  // Linking, with nothing drawn; else drawing.
  linking = true;
  // The view to draw, in quarter turns from where the player looks.
  turn = 0;
  private start = 0;
  private last = 0;
  private base = 0;
  private calm = 0;
  private steps = 0;
  private drawn = 0;
  private drewAt = 0;
  begin(now: number, quiet = false) {
    this.quiet = quiet;
    this.active = this.linking = true;
    this.shown = false;
    this.start = this.last = now;
    this.calm = this.steps = this.drawn = this.turn = 0;
  }
  // Before each frame's draw while active. Returns whether play may go on.
  step(now: number, w: Warmth) {
    if (!this.active) return true;
    const gap = now - this.last;
    this.last = now;
    if (this.steps++ === 0) this.base = w.done;
    // The screen goes up at the first frame found not ready.
    if (!w.ready) this.shown = true;
    if (now - this.start > warmLimit) return this.finish();
    if (!w.ready) {
      // Something new to link, perhaps found by a draw: back to linking.
      this.linking = true;
      this.calm = this.drawn = this.turn = 0;
      return false;
    }
    if (this.linking) {
      if (++this.calm < settledFrames) return false;
      // Nothing was built: nothing to draw first either.
      if (!this.shown) return this.finish();
      this.linking = false;
      this.calm = 0;
    }
    // Draw each way once, then wait for the frames to come at pace.
    if (this.quiet) this.drawn = views;
    if (this.drawn < views) {
      this.turn = this.drawn++;
      this.drewAt = now;
      return false;
    }
    this.turn = 0;
    if (now - this.drewAt > paceLimit) return this.finish();
    this.calm = gap < paced ? this.calm + 1 : 0;
    return this.calm >= settledFrames ? this.finish() : false;
  }
  // Of the programs not ready on entering or made since, those now ready.
  progress(w: Warmth) {
    const made = Math.max(0, w.total - this.base),
      ready = Math.max(0, Math.min(made, w.done - this.base));
    return { ready, made, fraction: made ? ready / made : 0 };
  }
  private finish() {
    this.active = this.linking = false;
    this.turn = 0;
    return true;
  }
}
