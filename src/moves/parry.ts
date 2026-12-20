import type { Key, Source } from "../clips";

// Parries, ripostes and the stagger of a parried enemy, merged into the
// clip table by name. A parry clip is scrubbed: its first 45 per cent is
// the guard snapping up through the parry window, the rest the turn-aside
// played after a blow is deflected.
type Pose = Omit<Key, "t">;
const at = (t: number, p: Pose): Key => ({ t, ...p });
// Both forearms up in front of the face.
const guard: Pose = {
  chest: [4, -8],
  armR: [-62, -22, 18],
  foreR: [-112],
  armL: [-54, 26, -16],
  foreL: [-118],
};
export const parry: { [name: string]: Source } = {
  // Sword: the blade angled up across the body to catch the blow, then the
  // wrist turns it aside and the chest follows.
  parrySword: {
    seconds: 0.5,
    events: [[0.45, "deflect"]],
    // Both hands on the hilt (src/twoHand.ts): the blade comes up angled
    // across the face to the left, catches the blow, and the wrists turn
    // it aside to the right before it comes back to the guard.
    keys: [
      at(0, {
        chest: [4, -4],
        spine: [2, -2],
        armR: [-88, -122, 108],
        foreR: [61],
        handR: [-74, -34, 49],
        armL: [-13, -39, 57],
        foreL: [2],
        handL: [-56, 42, 26],
      }),
      at(0.45, {
        chest: [4, -8],
        spine: [2, -4],
        armR: [-64, 144, -149],
        foreR: [75],
        handR: [-59, -51, 32],
        armL: [-19, -38, 69],
        foreL: [2],
        handL: [-55, 30, 19],
      }),
      at(0.7, {
        chest: [4, 8],
        spine: [2, 4],
        head: [0, -6],
        armR: [-49, 61, -79],
        foreR: [21],
        handR: [-46, -21, 1],
        armL: [-19, -79, 67],
        foreL: [34],
        handL: [-32, 55, 43],
      }),
      at(1, {
        chest: [3, -4],
        spine: [2, -2],
        armR: [-68, 133, -142],
        foreR: [68],
        handR: [-60, -42, 25],
        armL: [-20, -40, 66],
        foreL: [2],
        handL: [-54, 31, 19],
      }),
    ],
  },
  // The sword's guard held: the parry's catch, the hilt before the chest in
  // both hands and the blade angled up across the face.
  blockSword: {
    seconds: 1,
    loop: true,
    keys: [
      at(0, {
        chest: [4, -8],
        spine: [2, -4],
        armR: [-64, 144, -149],
        foreR: [75],
        handR: [-59, -51, 32],
        armL: [-19, -38, 69],
        foreL: [2],
        handL: [-55, 30, 19],
      }),
    ],
  },
  // Dagger: both hands meet the attacking arm, catch it on the blade and
  // the free hand, then twist it away to the side.
  parryDagger: {
    seconds: 0.5,
    events: [[0.45, "deflect"]],
    keys: [
      at(0, {
        chest: [4, -4],
        armR: [-50, -20, 10],
        foreR: [-90],
        armL: [-50, 26, -16],
        foreL: [-100],
      }),
      at(0.45, {
        chest: [4, -8],
        armR: [-57, -15, 1],
        foreR: [-75],
        handR: [0, 0, -40],
        armL: [-71, 15, 21],
        foreL: [-34],
        handL: [0, 0, 20],
      }),
      at(0.75, {
        chest: [4, -20],
        spine: [2, -10],
        head: [0, 10],
        armR: [-61, -11, -22],
        foreR: [-26],
        handR: [0, 40, -20],
        armL: [-29, 3, 4],
        foreL: [-57],
      }),
      at(1, {
        chest: [3, -6],
        armR: [-50, -20, 10],
        foreR: [-90],
        armL: [-50, 26, -16],
        foreL: [-100],
      }),
    ],
  },
  // Fists: the lead forearm snaps up across the face to take the blow,
  // then the head and shoulders slip off the line to the side.
  parryFists: {
    seconds: 0.5,
    events: [[0.45, "deflect"]],
    keys: [
      at(0, guard),
      at(0.45, {
        chest: [4, 10],
        spine: [2, 6],
        head: [4, -6],
        armR: [-52, -18, -17],
        foreR: [-102],
        armL: [-94, 15, 17],
        foreL: [-49],
      }),
      at(0.75, {
        chest: [6, 24],
        spine: [4, 10, -10],
        head: [6, 12, -12],
        armR: [-44, -19, -20],
        foreR: [-96],
        armL: [-49, -14, -21],
        foreL: [-86],
      }),
      at(1, guard),
    ],
  },
  // Ripostes: the counter straight out of the parry, into the opening.
  riposteSword: {
    seconds: 0.2,
    events: [[0.4, "strike"]],
    keys: [
      at(0, {
        chest: [4, 20],
        spine: [2, 10],
        armR: [-50, -5, 24],
        foreR: [-63],
        armL: [-50, 30, -20],
        foreL: [-90],
      }),
      at(0.4, {
        chest: [10, -12],
        spine: [6, -6],
        head: [-6, 8],
        armR: [-78, -4, -5],
        foreR: [-19],
        handR: [-10],
        armL: [-20, 10, -30],
        foreL: [-50],
      }),
      at(1, {
        chest: [6, -6],
        armR: [-60, -10, 10],
        foreR: [-50],
        armL: [-30, 20, -20],
        foreL: [-80],
      }),
    ],
  },
  riposteDagger: {
    seconds: 0.2,
    events: [[0.35, "strike"]],
    keys: [
      at(0, {
        chest: [4, -20],
        armR: [-30, -10, -10],
        foreR: [-100],
        armL: [-40, 20, -10],
        foreL: [-70],
      }),
      at(0.35, {
        chest: [14, -4],
        spine: [8],
        armR: [-60, -8, -4],
        foreR: [-14],
        handR: [-30],
        armL: [-60, 40, -10],
        foreL: [-60],
      }),
      at(0.6, {
        chest: [14, 8],
        spine: [8, 4],
        armR: [-58, -12, -4],
        foreR: [-16],
        handR: [-30, 0, 60],
        armL: [-60, 40, -10],
        foreL: [-60],
      }),
      at(1, {
        chest: [4],
        armR: [-50, -20, 10],
        foreR: [-90],
        armL: [-50, 26, -16],
        foreL: [-100],
      }),
    ],
  },
  riposteFists: {
    seconds: 0.2,
    events: [[0.4, "strike"]],
    keys: [
      at(0, {
        chest: [4, 24],
        spine: [2, 10],
        armR: [-40, -10, 30],
        foreR: [-120],
        armL: [-70, 20, -10],
        foreL: [-100],
      }),
      at(0.4, {
        chest: [6, -20],
        spine: [4, -10],
        armR: [-84, -14, -2],
        foreR: [-8],
        armL: [-60, 26, -16],
        foreL: [-120],
      }),
      at(1, guard),
    ],
  },
  // An enemy whose blow was parried, or who took a bow bash: thrown back
  // off balance, arms flung out, then recovering.
  stagger: {
    seconds: 0.8,
    events: [[0, "stagger"]],
    keys: [
      at(0, {
        spine: [-12, 10],
        chest: [-20, 14],
        head: [-18, -10],
        armR: [-40, 0, 55],
        foreR: [-30],
        armL: [-30, 0, -45],
        foreL: [-40],
      }),
      at(0.35, {
        spine: [-6, -6],
        chest: [-10, -10],
        head: [-8, 8],
        armR: [-20, 0, 40],
        foreR: [-50],
        armL: [-20, 0, -50],
        foreL: [-30],
      }),
      at(1, {
        spine: [2],
        chest: [4],
        armR: [-10, 0, 10],
        foreR: [-30],
        armL: [-10, 0, -10],
        foreL: [-30],
      }),
    ],
  },
};
