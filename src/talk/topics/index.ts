import type { Topic } from "../scene";
import { everyTrade } from "../trades";
import { deeds } from "./deeds";
import { law } from "./law";
import { news } from "./news";
import { places } from "./places";
import { river } from "./river";
import { road } from "./road";
import { small } from "./small";
import { tales } from "./tales";
import { time } from "./time";
import { work } from "./work";
import { you } from "./you";

// Everything there is to talk about. What a trade has to tell is somebody of
// that trade's to tell.
export const topics: Topic[] = [
  ...news,
  ...places,
  ...work,
  ...law,
  ...road,
  ...river,
  ...time,
  ...tales,
  ...you,
  ...small,
  ...deeds,
  ...everyTrade.map(
    (t): Topic => ({
      id: "t-" + t.n,
      about: "work",
      when: (_, me) => me.trade.n === t.n && 5,
      open: t.tale.open,
      thing: t.tale.thing,
      replies: t.tale.replies,
    }),
  ),
];
