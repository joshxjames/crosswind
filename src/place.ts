import type { Combat, Target } from "./combat";
import type { Point } from "./controller";
import { surveying } from "./crowd";
import { finish, Navigation } from "./navigation";
import { Horses, type Horse } from "./horses";
import { leewardSolids, leewardSpawn, leewardStreet } from "./leeward";
import { districtSpawn } from "./district";
import { Patrol } from "./patrol";
import {
  crosswind,
  leeward,
  outOf,
  play,
  within,
  type Settlement,
} from "./realm";
import { solids, type Box } from "./world";
import { Travellers } from "./travellers";

// Which of the two towns is being played in. Everything that touches or
// sees the world goes through one list of boxes (`solids`) and one patrol, a
// town's worth of each, so only the nearer town is in play: its boxes, its
// crowd, its guards and the horses in its streets. The other waits as it was
// left. They change over out on the moor, where neither town's people can be
// made out, and a few metres further on than halfway, so that nobody walking
// up and down the middle changes them over and over.
//
// The travellers on the road, the horses and carts by the gates and whatever
// the player is riding belong to neither and are there throughout.

const slack = 14;
type Held = {
  boxes: Box[];
  patrol?: Patrol;
  horses: Horse[];
  // What the player has built there.
  pieces: Combat["build"]["pieces"];
};
// Where someone who falls in a town comes round, and a street its people can
// all reach.
export const spawnOf = (town: Settlement): Point =>
  town === leeward ? leewardSpawn : districtSpawn;
const streetOf = (town: Settlement): Point =>
  town === leeward ? leewardStreet : districtSpawn;

export class Places {
  private held = new Map<Settlement, Held>();
  readonly travellers: Travellers;
  private ahead?: { work: Generator<void, Patrol>; done?: Patrol };
  constructor(readonly combat: Combat) {
    this.travellers = new Travellers(combat);
  }
  get town() {
    return play.town;
  }
  // Fills the town being played in, as the city starts (src/main.ts), and
  // sets the road going.
  begin() {
    const c = this.combat;
    c.patrol = finish(people(c, crosswind));
    c.horses = new Horses(c).populate(streetOf(crosswind));
    this.travellers.begin();
    return this;
  }
  // Every tick: the other town is got ready as the player nears the middle
  // of the way, and changed to once it is the nearer.
  step(p: Point) {
    const here = play.town,
      there = here === crosswind ? leeward : crosswind,
      from = outOf(here, p.x, p.z),
      to = outOf(there, p.x, p.z);
    if (from > 40) this.prepare(there, 2.5);
    // Not with someone in the player's hands (src/takedown.ts).
    if (to + slack < from && !this.combat.patrol?.takedowns.busy)
      this.go(there);
    this.travellers.step(p);
  }
  // Works at another town's people for `ms`, if they are not made yet.
  private prepare(town: Settlement, ms: number) {
    if (this.held.get(town)?.patrol) return;
    const ahead = (this.ahead ??= { work: people(this.combat, town) });
    if (ahead.done) return;
    const until = performance.now() + ms;
    within(town, () => {
      do {
        const step = ahead.work.next();
        if (step.done) ahead.done = step.value;
      } while (!ahead.done && performance.now() < until);
    });
  }
  // Changes the town in play.
  go(town: Settlement) {
    const c = this.combat,
      from = play.town;
    if (from === town) return;
    const horses = c.horses!,
      roaming = (h: Horse) => !h.town || h === horses.mine;
    c.patrol?.rest();
    this.held.set(from, {
      boxes: solids.slice(),
      patrol: c.patrol,
      horses: horses.list.filter((h) => !roaming(h)),
      pieces: c.build.pieces,
    });
    const next: Held = this.held.get(town) ?? {
      boxes: leewardSolids,
      horses: [],
      pieces: [],
    };
    solids.length = 0;
    for (const b of next.boxes) solids.push(b);
    play.town = town;
    const old = new Set<Target>(c.patrol?.agents.map((a) => a.target)),
      own = this.travellers.agents;
    for (const a of own) old.delete(a.target);
    c.targets = c.targets.filter((t) => !old.has(t));
    if (c.patrol) remove(c.patrol.agents, own);
    let fresh = false;
    if (next.patrol) c.patrol = next.patrol;
    else {
      fresh = true;
      const { done, work } = this.ahead ?? { work: people(c, town) };
      c.patrol = done ?? finish(work);
      this.ahead = undefined;
    }
    for (const a of c.patrol.agents) c.targets.push(a.target);
    c.patrol.agents.push(...own);
    c.patrol.nav.boxes = solids;
    horses.list = [...horses.list.filter(roaming), ...next.horses];
    if (fresh) horses.populate(streetOf(town));
    c.build.pieces = next.pieces;
    c.build.revision++;
    this.travellers.moved();
  }
  // Crosswind again, before the game is set up afresh.
  home() {
    if (play.town !== crosswind) this.go(crosswind);
  }
}
const remove = <T>(list: T[], gone: readonly T[]) => {
  const out = new Set(gone);
  for (let i = list.length - 1; i >= 0; i--)
    if (out.has(list[i])) list.splice(i, 1);
};
// A town's patrol and everyone it holds, a little at a time. While the
// player is still in the other town it is worked at `within` this one.
function* people(c: Combat, town: Settlement): Generator<void, Patrol> {
  if (town === crosswind) return new Patrol(c, true).populate(districtSpawn);
  const nav = new Navigation(leewardSolids);
  yield* surveying(nav, streetOf(town));
  // Those it adds to the fight wait until the town is in play.
  const put = c.targets.length,
    patrol = new Patrol(c, true, false, true, nav).populate(streetOf(town));
  c.targets.splice(put);
  return patrol;
}
