import { type Pool, type Scene } from "../scene";

// Taking word from one person to another. Somebody asks the player to pass
// something on to {who}, one of the town's people, who can then be found and
// told; and they have something to say to that.
export type Errand = {
  id: string;
  when?: (s: Scene) => boolean;
  with?: { [slot: string]: Pool };
  // How the player is asked.
  open: string[];
  // How the player puts it to {who}, who is "you" in it.
  message: string;
  // What {who} makes of it. {from} is whoever sent it.
  react: string[];
};
export const errands: Errand[] = [
  {
    id: "owed",
    with: {
      owes: ["{sum}", "a {thing}", "{few} eggs", "an apology", "a ladder"],
    },
    open: [
      "You get about. If you see {who}, would you say I've not forgotten about the {owes}? Only that. Don't look cross when you say it.",
      "Do me a kindness. {who}, over by {whohome}. Say it's about the {owes}, and I'm not angry, and it's been {few2} months.",
    ],
    message: "{from} says that it's about the {owes}, and nobody's angry",
    react: [
      "{from} said 'not angry'? Oh dear. {from} says that when the smoke's coming out. I'll take it round. I'll take {food} with it.",
      "The {owes}! I'd thought that {from} owed me. We've both been hiding from each other since {when}.",
      "Nobody's angry. That's what frightens me. Tell {from}... no. I'll go myself. If I'm not back by {day}, you can have my {thing}.",
    ],
  },
  {
    id: "supper",
    open: [
      "If you're going by {whohome}, tell {who} that it's {food} tonight, and to come hungry. {who.He}'ll say no. Say I said that {who.he}'d say no.",
      "There's too much {food}. Would you tell {who} to come? {who.He} won't, if it's me that asks. {who.He} thinks I'm being kind.",
    ],
    message: "{from} says that it's {food} tonight, and to come hungry",
    react: [
      "Did {from} say that I'd say no? ...Well, I was going to. Tell {from} that I'll bring {drink}, and that I'm only coming for the {food}.",
      "{from}'s {food}? I've been smelling that since noon, and trying not to walk past. Is my collar straight?",
      "That's {from} being kind again. I'll go. You've got to let people. It took me {many} years to learn that.",
    ],
  },
  {
    id: "secret-sign",
    with: {
      code: [
        "the goose is in the chapel",
        "it's the {colour} one after all",
        "{few} o'clock, and bring the ladder",
        "she knows about the {food}",
        "it won't fit",
        "the {beast} says yes",
      ],
    },
    open: [
      "Could you find {who}, and just say, '{code}'? {who.He}'ll know. If {who.he} goes pale, that's all right.",
      "I can't be seen talking to {who}. But you could. Say, '{code}.' And then walk off, slowly. Don't run. {who.He}'ll run.",
    ],
    message: "{from} says, '{code}'",
    react: [
      "{code}. You're sure? In those words? ...Then it's tonight. You never saw me. You never saw {from}. You never saw a ladder.",
      "At last! {from} and I have had that arranged since {when}, and I'd clean forgotten what it means.",
      "Did {from} look worried? No? Then {from} hasn't thought about the {thing}. I've got to go. No, I've got to stay here and look normal. How's this?",
    ],
  },
  {
    id: "sorry",
    open: [
      "You don't know {who}, do you? Good. You could say it, then. Say that {first} says sorry. {who.He} knows what for. I've been trying for {few} years, and my mouth goes sideways.",
      "Would you tell {who} something? Tell {who.him} I was wrong about {place}. That's the whole of it. I'll be round this corner. No, I won't. But tell {who.him}.",
    ],
    message:
      "{from} says sorry, and to tell you that it was a mistake about {place}",
    react: [
      "{from} said that? Said sorry? ...I'll need a minute. It's the dust. {few} years. It was my fault, you know. I'd never have said.",
      "Well. Well, you can tell {from}... no. No, I'll put the kettle on, and leave the door open. {from} will see it. That's how we do things.",
      "Wrong! I've got that in front of a witness! ...I've been wanting to hear that since {when}. It's not as nice as I thought it'd be. I think that I'd sooner have had {from}.",
    ],
  },
  {
    id: "found-it",
    with: {
      lost: [
        "{thing}",
        "reading glass",
        "other glove",
        "{beast}",
        "house key",
        "good hat",
      ],
    },
    open: [
      "If you pass {who}, tell {who.him} that I've found the {lost}. It was in with the {food}. Don't say that bit.",
      "Tell {who} to stop looking for the {lost}! {who.He}'s had the floor up. I was sitting on it.",
    ],
    message: "{from} says that the {lost}'s been found",
    react: [
      "Found! I've had the floor up! I've accused {few} people! Where was it? No. Don't. Was it with the {food}?",
      "Oh, that's... I'd just got used to it being gone. I'd bought another. Tell {from} to hide it again.",
      "{from} had it. {from} always has it. Whatever's lost in this street, {from} is sitting on it. I'd not change it for the world.",
    ],
  },
  {
    id: "warning",
    with: {
      coming: [
        "{who.his} aunt's come to stay, with luggage",
        "the rent man's early",
        "{office} is going round looking at chimneys",
        "the {food} was off",
        "it's {who.his} turn to clean the pump",
      ],
    },
    open: [
      "Quick, you've got legs. Find {who}, by {whohome}, and tell {who.him} that {coming}. {who.He}'s got till the next bell to be out.",
      "Somebody ought to warn {who}. {coming}. I'd go, but if I go I'll be given something to hold.",
    ],
    message: "{from} sent me to warn you. {coming}",
    react: [
      "Not today! Of all the... Right. I'm out. I've been out since {when}. You've got a kind face, would you stand in my doorway and look like nobody?",
      "How long have I got? Never mind. {from} is a good soul. Which way's upwind?",
      "I knew it. My {thing} fell off the wall this morning. {from} saw it too, then? I'll be at {place}, under something.",
    ],
  },
  {
    id: "admirer",
    open: [
      "Could you say something to {who}? Say that somebody thinks well of {who.him}. Don't say who. Don't look over here. You're looking over here.",
      "There's a person who'd like {who} to know that {who.his} {food} is the best thing that happens all week. It's a friend of mine. My friend's very shy, and he's holding my {thing}.",
    ],
    message: "Somebody I spoke to thinks very well of you",
    react: [
      "Somebody does? Who? Is it {from}? It isn't {from}. It is. Oh, no. I've been so rude, I thought that {from} was after the {thing}.",
      "Me? ...You've got the wrong person. There's another one of me, by {place}, she's taller. No? Well. Well, I never. I'll have to go and sit somewhere.",
      "They might have said! I've had a face like a boot since {season}, thinking nobody'd noticed that I'd got one.",
    ],
  },
  {
    id: "recipe",
    open: [
      "Ask {who} what goes in the {food}, would you? Say it's you that wants to know. {who.He}'s never told me, and I've {few} times woken up shouting guesses.",
      "I'll owe you {drink} if you get {who} to tell you what's in that {food}. {many} years I've been asking.",
    ],
    message: "{from} would love to know what goes in your {food}",
    react: [
      "Did {from} send you? {from} sent you. You tell {from} that it's love. ...It's lard. It's a frightening amount of lard. But you tell {from} that it's love.",
      "Ah. Come here. Closer. It's vinegar. No, I'm lying. I tell everybody something different, and then I taste theirs, and I know who's been talking to whom.",
      "Nobody ever asked me before. They all ask each other. It's just the pan. It was my mother's, and nobody's washed it since. Don't tell {from} that bit.",
    ],
  },
  {
    id: "game",
    with: {
      move: [
        "queen's bishop to the baker's",
        "knight takes the pawn by the pepper pot",
        "it's {who.his} turn, and it's been {who.his} turn since {season}",
        "three spades",
        "check",
      ],
    },
    open: [
      "We play by messenger, me and {who}. It's been {few} years. Tell {who.him}, {move}. And watch {who.his} eyebrows for me.",
      "Would you say to {who}, '{move}'? It's a game. We don't meet. If we met we'd have to talk.",
    ],
    message: "{from} says, '{move}'",
    react: [
      "Would {from}, now? Would {from}! I've been waiting for that. No. Hold on. Oh, that's clever. That's very... what did my eyebrows just do?",
      "I'd given up on that game! I'd put the pieces away, there's an onion standing in for the king. Tell {from} that I'm thinking.",
      "Hm. Hmm. {from} has never done that before. Something's happened to {from}. I'll go round. No, I can't, it'd be cheating.",
    ],
  },
];
