// Clip sources kept in their own files, one per family of moves, and merged
// with the core clips in clips.ts. Names must not clash with core clips.
import type { Source } from "../clips";
import { sword } from "./sword";
import { dagger } from "./dagger";
import { fists } from "./fists";
import { bow } from "./bow";
import { sling } from "./sling";
import { parry } from "./parry";
import { parkour } from "./parkour";
import { climb } from "./climb";
import { takedown } from "./takedown";
import { bomb } from "./bomb";
import { pluck } from "./pluck";
import { spell } from "./spell";
import { hood } from "./hood";
import { pickpocket } from "./pickpocket";
import { riding } from "./riding";

export const moves: { [name: string]: Source } = {
  ...sword,
  ...dagger,
  ...fists,
  ...bow,
  ...sling,
  ...parry,
  ...parkour,
  ...climb,
  ...takedown,
  ...bomb,
  ...pluck,
  ...spell,
  ...hood,
  ...pickpocket,
  ...riding,
};
