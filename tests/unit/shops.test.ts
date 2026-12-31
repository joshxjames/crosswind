import { afterEach, expect, test } from "vitest";
import { installCity } from "../../src/district";
import {
  counters,
  installFurnishing,
  installInteriors,
} from "../../src/interiors";
import { Inventory, bombCap, ids, retired } from "../../src/inventory";
import {
  bombPrices,
  buy,
  priceOf,
  refusal,
  shop,
  shops,
} from "../../src/shops";
import { move, spawn } from "../../src/controller";
import { powers } from "../../src/powers";
import { jumpLabel, jumpLabels, actions } from "../../src/bindings";
import { mission, missions, Tracker } from "../../src/missions";
import {
  draughtId,
  herbs,
  herbsShown,
  stage,
  witchMission,
} from "../../src/witch";
import { blank, parse } from "../../src/save";
import { solids } from "../../src/world";
import { nearCounter } from "../../src/trade";

installCity();
installInteriors();
installFurnishing();
afterEach(() => {
  powers.mist = true;
  jumpLabel(false);
});
const purse = (silver: number) => {
  const pack = new Inventory();
  pack.give(ids.silver, silver);
  return pack;
};

test("every shop on the row has a counter and wares with prices", () => {
  for (const c of counters) expect(shop(c.shop), c.shop).toBeDefined();
  for (const s of shops) {
    expect(s.wares.length).toBeGreaterThan(1);
    // In silver, or in something brought in for it.
    for (const w of s.wares)
      expect(w.price > 0 || !!w.takes?.qty, w.name).toBe(true);
  }
});

test("buying spends silver and hands over the goods", () => {
  const pack = purse(30),
    p = spawn(),
    arrows = shop("fletcher")!.wares.find((w) => w.item === ids.arrows)!;
  const before = pack.count(ids.arrows);
  const r = buy(arrows, pack, p);
  expect(r.ok).toBe(true);
  expect(pack.count(ids.arrows)).toBe(before + arrows.qty!);
  expect(pack.count(ids.silver)).toBe(30 - arrows.price);
});

test("bombs are sold by the smithy, the provisioner and the witch, to the cap", () => {
  const selling = shops
    .filter((s) => s.wares.some((w) => w.item === ids.bomb))
    .map((s) => s.id);
  expect(selling.sort()).toEqual(["provisioner", "smithy", "witch"]);
  // Priced about a challenge's pay each, the smithy cheapest.
  for (const id of selling) {
    const w = shop(id)!.wares.find((w) => w.item === ids.bomb)!;
    expect(w.price).toBe(bombPrices[id as keyof typeof bombPrices]);
    expect(w.qty).toBe(1);
  }
  expect(bombPrices.smithy).toBeLessThan(bombPrices.provisioner);
  expect(bombPrices.provisioner).toBeLessThan(bombPrices.witch);
  expect(bombPrices.smithy).toBeGreaterThanOrEqual(25);
  // Nothing sells the old bomb ingredients or black powder any more.
  for (const s of shops)
    for (const w of s.wares)
      expect([...retired, ids.powder], s.id + " " + w.name).not.toContain(
        w.item,
      );
  const pack = purse(500),
    p = spawn(),
    bomb = shop("smithy")!.wares.find((w) => w.item === ids.bomb)!;
  for (let i = 0; i < bombCap; i++) expect(buy(bomb, pack, p).ok).toBe(true);
  expect(pack.count(ids.bomb)).toBe(3);
  expect(pack.count(ids.silver)).toBe(500 - 3 * bomb.price);
  // A full pack: refused, and no silver taken.
  expect(refusal(bomb, pack, p)).toBe("You can carry 3 bombs");
  expect(buy(bomb, pack, p)).toEqual({
    ok: false,
    message: "You can carry 3 bombs",
  });
  expect(pack.count(ids.bomb)).toBe(3);
  expect(pack.count(ids.silver)).toBe(500 - 3 * bomb.price);
  // Throw one and there is room again.
  pack.spend(ids.bomb);
  expect(refusal(bomb, pack, p)).toBe("");
});

test("a purchase that cannot be paid for changes nothing", () => {
  const pack = purse(2),
    p = spawn(),
    medkit = shop("provisioner")!.wares.find((w) => w.item === ids.medkit)!;
  expect(refusal(medkit, pack, p)).toBe("Not enough silver");
  expect(buy(medkit, pack, p).ok).toBe(false);
  expect(pack.count(ids.silver)).toBe(2);
  expect(pack.count(ids.medkit)).toBe(0);
});

test("food is eaten on the spot and not sold to the full", () => {
  const pack = purse(20),
    p = spawn(),
    stew = shop("tavern")!.wares.find((w) => w.health && !w.item)!;
  expect(refusal(stew, pack, p)).not.toBe("");
  p.health = 50;
  expect(buy(stew, pack, p).ok).toBe(true);
  expect(p.health).toBe(50 + stew.health!);
  expect(pack.count(ids.silver)).toBe(20 - stew.price);
});

test("a weapon is sold only to someone without one, and comes ready", () => {
  const pack = purse(200),
    p = spawn(),
    bow = shop("fletcher")!.wares.find((w) => w.weapon !== undefined)!;
  pack.gear[bow.weapon!].owned = false;
  expect(buy(bow, pack, p).ok).toBe(true);
  expect(pack.gear[bow.weapon!].owned).toBe(true);
  expect(refusal(bow, pack, p)).toBe("Already carried");
});

test("prices follow the standing factor, never below a coin", () => {
  const w = shop("tavern")!.wares[0];
  expect(priceOf(w, 1)).toBe(w.price);
  expect(priceOf(w, 1.5)).toBe(Math.round(w.price * 1.5));
  expect(priceOf({ ...w, price: 1 }, 0.1)).toBe(1);
  const pack = purse(priceOf(w, 1.5) - 1),
    p = { ...spawn(), health: 20 };
  expect(buy(w, pack, p, 1.5).ok).toBe(false);
  expect(buy(w, pack, p, 1).ok).toBe(true);
});

test("the interact key reaches a counter only from in front of it", () => {
  for (const c of counters) expect(nearCounter(c.customer)?.shop).toBe(c.shop);
  expect(nearCounter({ x: -89, y: 0, z: 2 })).toBeUndefined();
  // Not from the floor above.
  const c = counters[0];
  expect(nearCounter({ ...c.customer, y: 3 })).toBeUndefined();
});

// A player in the air over open ground, with the jump pressed again.
function airborne() {
  const p = spawn();
  Object.assign(p, { x: -64, y: 0, z: -25, grounded: true });
  move(p, new Set(), 0, true);
  for (let i = 0; i < 8; i++) move(p, new Set(["KeyW"]), 0, false);
  expect(p.grounded).toBe(false);
  return p;
}
test("locked, a second jump in the air does nothing special", () => {
  powers.mist = false;
  const p = airborne(),
    z = p.z;
  move(p, new Set(["KeyW"]), 0, true);
  expect(p.tr.warps).toBe(0);
  expect(p.state).not.toBe("Blink");
  expect(p.z - z).toBeLessThan(0.5);
});

test("with the mist, a second jump in the air blinks forward", () => {
  powers.mist = true;
  const p = airborne(),
    z = p.z;
  move(p, new Set(["KeyW"]), 0, true);
  expect(p.tr.warps).toBe(1);
  expect(p.state).toBe("Blink");
  expect(p.z - z).toBeGreaterThan(3);
});

test("the controls name the blink only once it is earned", () => {
  const jump = () => actions.find((a) => a.id === "jump")!.label;
  expect(jump()).toBe(jumpLabels.locked);
  expect(jump()).not.toMatch(/blink/i);
  jumpLabel(true);
  expect(jump()).toMatch(/blink/i);
});

test("the witch's errand runs from asking to drinking", () => {
  const profile = blank().profile;
  expect(stage(profile)).toBe("unmet");
  expect(stage(profile, draughtId)).toBe("gathering");
  expect(mission(draughtId)).toBe(witchMission);
  expect(missions).toContain(witchMission);
  // Herbs show while their objective is open.
  const t = new Tracker(witchMission);
  expect(herbsShown(draughtId, (i) => t.done(i))).toEqual(
    herbs.map(() => true),
  );
  expect(herbsShown(undefined, () => false)).toEqual(herbs.map(() => false));
  profile.missions[draughtId] = { runs: 1, best: 300 };
  expect(stage(profile)).toBe("brewed");
  profile.mist = true;
  expect(stage(profile)).toBe("drunk");
});

test("the witch's errand can be walked through by its triggers", () => {
  const t = new Tracker(witchMission),
    c = counters.find((c) => c.shop === "witch")!.customer;
  const at = (x: number, y: number, z: number) => ({
    x,
    y,
    z,
    state: "Idle",
    grounded: true,
    built: false,
    detected: false,
    civilianHurt: false,
  });
  t.update(at(c.x, 0, c.z));
  for (const h of herbs) {
    t.update(at(h.x, h.y, h.z));
    t.update(at(0, 0, 0));
  }
  expect(t.status).toBe("active");
  t.update(at(c.x, 0, c.z));
  expect(t.status).toBe("complete");
});

test("every rooftop herb grows on a top at its height", () => {
  for (const h of herbs)
    expect(
      solids.some(
        (b) =>
          Math.abs(b.x - h.x) <= b.w / 2 &&
          Math.abs(b.z - h.z) <= b.d / 2 &&
          Math.abs(b.y + b.h / 2 - h.y) < 0.02 &&
          !b.angle,
      ),
      h.name,
    ).toBe(true);
});

test("the drunk draught is kept in the save, and older saves have none", () => {
  const save = blank();
  expect(
    parse(JSON.parse(JSON.stringify(save))).save!.profile.mist,
  ).toBeUndefined();
  save.profile.mist = true;
  expect(parse(JSON.parse(JSON.stringify(save))).save!.profile.mist).toBe(true);
});
