import {
  items,
  rarity,
  colours,
  supplies,
  recipes,
  recipeText,
  ids,
  bowSlot,
  bombCap,
  retired,
  spoils,
} from "./inventory";
import type { Player } from "./controller";
import type { Combat } from "./combat";

// `say` rewrites key names for the player's own bindings.
export function packScreen(say = (text: string) => text) {
  const root = document.querySelector<HTMLElement>("#pack")!;
  const status = root.querySelector("output")!;
  const grid = root.querySelector("main")!;
  const action = root.querySelector<HTMLButtonElement>("#use")!;
  const discard = root.querySelector<HTMLButtonElement>("#discard")!;
  const all = root.querySelector<HTMLButtonElement>("#all")!;
  let selected = 1,
    combat: Combat,
    player: Player;
  const cards = items.map((item, id) => {
    const button = document.createElement("button");
    button.style.setProperty("--tone", colours[item.tier]);
    button.onclick = () => {
      selected = id;
      refresh();
    };
    grid.append(button);
    return button;
  });
  const bench = root.querySelector<HTMLElement>("#craft")!;
  const makers = recipes.map((recipe, i) => {
    const button = document.createElement("button");
    button.textContent = recipeText(recipe);
    button.onclick = () => refresh(combat.pack.craft(i));
    bench.append(button);
    return button;
  });
  function refresh(note = "") {
    const pack = combat.pack;
    makers.forEach((el, i) => (el.disabled = !pack.canCraft(i)));
    cards.forEach((el, id) => {
      const item = items[id],
        qty = pack.count(id),
        weapon = pack.gear[id];
      const label = weapon
        ? combat.slot === id
          ? "Equipped"
          : qty
            ? "Ready"
            : "Missing"
        : id === ids.bomb
          ? "× " + qty + " / " + bombCap
          : "× " + qty;
      el.innerHTML =
        "<small>" +
        rarity[item.tier] +
        "</small>" +
        item.name +
        "<b>" +
        label +
        "</b>";
      el.setAttribute("aria-pressed", String(selected === id));
      el.className = qty ? "" : "empty";
      // The old bomb ingredients show only while some are still carried.
      el.hidden = retired.includes(id) && !qty;
    });
    const owned = !!pack.count(selected),
      weapon = selected < ids.wood;
    const supply = supplies[selected - ids.wood];
    const canHeal = !!supply?.heal;
    const busy = !!(player.tr.grip || player.tr.action || player.tr.dive);
    action.textContent = weapon
      ? "Equip"
      : canHeal
        ? "Heal +" + supply.heal
        : selected === ids.bomb
          ? say("Throw with K")
          : spoils.includes(selected)
            ? "Sold on Shop Row"
          : "Used automatically";
    action.disabled =
      busy ||
      !owned ||
      (!weapon && (!canHeal || player.health >= 100)) ||
      (weapon && combat.slot === selected);
    discard.disabled = busy || !owned || !player.grounded || selected === 0;
    discard.textContent = weapon
      ? "Drop weapon"
      : "Drop " + Math.min(pack.count(selected), supply.drop);
    all.hidden = weapon;
    all.disabled = discard.disabled;
    const detail =
      selected === bowSlot && owned
        ? pack.gear[selected].loaded +
          " nocked / " +
          pack.gear[selected].reserve +
          " arrows"
        : items[selected].name;
    status.textContent =
      say(note) ||
      (busy
        ? "Finish your movement to change equipment"
        : detail + "   /   " + Math.ceil(player.health) + " HP");
  }
  action.onclick = () => {
    if (selected < ids.wood) {
      combat.equip(selected);
      refresh();
    } else refresh(combat.pack.heal(player, selected));
  };
  function drop(stack: boolean) {
    refresh(
      combat.discard(player, selected, stack)
        ? "Dropped at your feet. Press G to recover."
        : "Cannot drop here",
    );
  }
  discard.onclick = () => drop(false);
  all.onclick = () => drop(true);
  return {
    root,
    open(c: Combat, p: Player) {
      combat = c;
      player = p;
      selected = c.slot;
      root.hidden = false;
      refresh();
    },
  };
}
