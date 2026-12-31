import { person } from "../../src/talk/people";
import { topics } from "../../src/talk/topics";
import { seeded, pick, type Rand } from "../../src/talk/text";
import {
  places,
  type Kind,
  type Person,
  type Scene,
  type Town,
} from "../../src/talk/scene";

// People and moments to talk in, made up at random for the tests.
export function townsfolk(town: Town) {
  const out: Person[] = [];
  for (let index = 0; index < 70; index++)
    out.push(
      person({
        town,
        group: "town",
        index,
        kind: "folk",
        female: index % 5 === 1 || index % 5 === 3,
        carry:
          index % 7 === 0
            ? pick(["sack", "crate", "bucket"], seeded(index))
            : "",
        stall: index % 9 === 0,
      }),
    );
  return out;
}
const kinds: [Kind, "town" | "road" | "river" | "shop"][] = [
  ["watch", "town"],
  ["guard", "town"],
  ["sentry", "town"],
  ["warden", "town"],
  ["lookout", "town"],
  ["horseman", "town"],
  ["walker", "road"],
  ["rider", "road"],
  ["carter", "road"],
  ["angler", "river"],
  ["paddler", "river"],
  ["keeper", "shop"],
];
export function everybody() {
  const folk = {
    crosswind: townsfolk("crosswind"),
    leeward: townsfolk("leeward"),
  };
  const others: Person[] = [];
  for (const town of ["crosswind", "leeward"] as const)
    kinds.forEach(([kind, group], k) => {
      if (
        kind === "warden" || kind === "lookout"
          ? town === "crosswind"
          : town === "leeward" &&
            (group === "river" ||
              kind === "watch" ||
              kind === "sentry" ||
              kind === "guard")
      )
        return;
      for (let i = 0; i < (group === "shop" ? 1 : 8); i++)
        others.push(
          person({
            town,
            group,
            index: 100 + k * 10 + i,
            kind,
            female:
              (kind === "sentry" ||
                kind === "lookout" ||
                group === "road" ||
                group === "river") &&
              i % 2 === 0,
            ...(group === "shop" ? { shop: "tavern" } : {}),
          }),
        );
    });
  return { folk, all: [...folk.crosswind, ...folk.leeward, ...others] };
}
const finished = [
  ...new Set(
    topics
      .filter((t) => t.about === "deed")
      .map((t) => t.id.replace(/^d-|-bad$/g, "")),
  ),
];
export function moment(me: Person, folk: Person[], rand: Rand): Scene {
  const road =
      me.kind === "walker" || me.kind === "rider" || me.kind === "carter",
    here = pick(places[me.town], rand),
    deeds = Array.from({ length: 3 }, () => pick(finished, rand));
  return {
    town: me.town,
    road,
    here,
    way: rand(),
    hour: rand() * 24,
    rain: rand() < 0.2 ? rand() : 0,
    speaker: {
      carry:
        rand() < 0.15 ? pick(["sack", "crate", "bucket"] as const, rand) : "",
      stall: rand() < 0.1,
      coat:
        me.kind === "rider" || me.kind === "horseman"
          ? pick(["bay", "grey", "chestnut"], rand)
          : "",
      ...(road ? { bound: rand() < 0.5 ? "crosswind" : "leeward" } : {}),
    },
    player: {
      mounted: rand() < 0.1,
      hood: rand() < 0.2,
      hurt: rand() < 0.1,
      wet: rand() < 0.05,
      roof: me.kind === "sentry" || me.kind === "lookout",
      sword: true,
      bow: rand() < 0.5,
      renown: Math.floor(rand() * 200),
      infamy: rand() < 0.3 ? Math.floor(rand() * 60) : 0,
      silver: Math.floor(rand() * 500),
      leave: pick(["", "", "writ", "toll", "stamp"] as const, rand),
      found: rand() < 0.2 ? [] : ["a", "b", "c", "d"],
      deeds,
      choices: Object.fromEntries(
        deeds.map((id) => [id, rand() < 0.5 ? "good" : "bad"]),
      ),
      mist: rand() < 0.1,
    },
    alarm: rand() < 0.05,
    folk,
    whereabouts: (key) =>
      key.charCodeAt(key.length - 1) % 4
        ? pick(places[me.town], rand)
        : undefined,
  };
}
