import { materials } from "./catalog";
import type { Combat } from "./combat";

// Notices stack for a few seconds each instead of replacing one another.
export class Toasts {
  items: { text: string; until: number }[] = [];
  constructor(
    readonly seconds = 2.6,
    readonly limit = 4,
  ) {}
  // Returns true when the visible list changed.
  push(text: string, now: number) {
    if (!text) return false;
    const until = now + this.seconds * 1000,
      same = this.items.find((t) => t.text === text);
    if (same) {
      same.until = until;
      return false;
    }
    this.items.push({ text, until });
    if (this.items.length > this.limit) this.items.shift();
    return true;
  }
  expire(now: number) {
    const before = this.items.length;
    this.items = this.items.filter((t) => t.until > now);
    return this.items.length !== before;
  }
  clear() {
    const had = this.items.length > 0;
    this.items = [];
    return had;
  }
}
// Building materials and consumables carried, for the counters on the HUD.
export function resources(c: Combat) {
  return [
    ...materials.map((m, i) => ({ name: m.name, count: c.pack.stock[i] })),
    { name: "Bandage", count: c.pack.count(12) },
    { name: "Medkit", count: c.pack.count(13) },
    { name: "Grenade", count: c.pack.count(14) },
  ];
}
export const controls: [string, [string, string][]][] = [
  [
    "Movement",
    [
      ["W A S D", "Move"],
      ["Mouse", "Look. Wheel zooms"],
      ["Space", "Jump, vault, let go. Hold while falling to glide"],
      ["Shift", "Sprint"],
      ["C", "Crouch. Sink when swimming"],
      ["E", "Hold to climb and mantle. Grab ladders, lines and ropes"],
      ["F", "Roll"],
      ["V", "Dive"],
      ["Q", "Switch camera shoulder"],
    ],
  ],
  [
    "Combat",
    [
      ["Left mouse", "Attack or fire"],
      ["Right mouse", "Aim or block"],
      ["H", "Heavy strike"],
      ["T", "Reload"],
      ["1 - 6", "Choose weapon"],
      ["K", "Throw grenade"],
      ["J", "Takedown"],
      ["N", "Distract"],
    ],
  ],
  [
    "Gear and world",
    [
      ["G", "Collect or open"],
      ["Y", "Heal"],
      ["L", "Lift or put down"],
      ["I", "Field pack and workbench"],
      ["M", "City map"],
      ["Z", "Build mode"],
    ],
  ],
  [
    "Build mode",
    [
      ["Left mouse", "Place"],
      ["1 - 0", "Choose piece"],
      ["Q", "Rotate"],
      ["M", "Material"],
      ["Page Up", "Stack"],
      ["Arrows", "Nudge"],
      ["J / K / Delete", "Edit, repair, remove"],
      ["U", "Open or close a door"],
    ],
  ],
  [
    "Session",
    [
      ["P or Escape", "Pause"],
      ["R", "Restart the area or mission"],
      ["B", "Combat range"],
      ["F3", "Telemetry"],
    ],
  ],
];
