import { isGuard, type Person, type Scene, type Temper } from "./scene";

// How people greet the player, take their leave of them, and talk: by how
// they are, and by what has passed between them.

// To somebody they have never spoken to.
const hello: { [t in Temper]: string[] } = {
  warm: [
    "Hello, there.",
    "Well, hello.",
    "Oh, come here and be talked to.",
    "Good {part} to you.",
    "Hello, you look as if you've come a long way.",
    "There's a new face, and a nice one.",
  ],
  blunt: [
    "What?",
    "Yes?",
    "If it's quick.",
    "You're in my light.",
    "Go on, then.",
    "I'm listening. I'm not stopping, but I'm listening.",
  ],
  gloomy: [
    "Oh. Hello.",
    "{part}. If you can call it that.",
    "I suppose that you want something.",
    "You've caught me at a bad time. They all are.",
    "Hello. It'll only end in goodbye, but hello.",
  ],
  merry: [
    "Ha! At last, somebody.",
    "Good {part}, good {part}!",
    "Stop! You'll do.",
    "Now, you look like fun.",
    "Hello, hello.",
    "You've got to hear this.",
  ],
  sly: [
    "Psst. You.",
    "I wondered when you'd come over.",
    "I saw you looking.",
    "Walk with me. No, stand still, and look as if you're walking.",
    "Hello, friend. We are friends, are we?",
  ],
  grand: [
    "Ah. You may approach.",
    "Good {part}. You've chosen well.",
    "You find me at leisure.",
    "One does like to be asked.",
    "Good {part}. I'll be brief, which is rare.",
  ],
  shy: [
    "Oh! Me? Hello.",
    "Um. Good {part}.",
    "Sorry. Was I in the way?",
    "Hello. I don't usually. But hello.",
    "Oh. You're talking to me.",
  ],
};
const guarded = [
  "Move along. No, wait. It's a slow watch.",
  "Halt. ...I only say it for the practice.",
  "Keep your hands where they are. Good {part}.",
  "State your business. Or don't, I've {few} hours to fill.",
  "Good {part}. That's as friendly as I'm allowed.",
  "Yes, citizen?",
];
const reined = [
  "Whoa, there.",
  "Steady! What is it?",
  "You want to be careful, stepping out like that.",
  "Whoa. ...She'll stand for a minute. She won't stand for two.",
  "Good {part}. Mind the hooves.",
];
// To somebody they know, by how long it has been.
const again = {
  soon: [
    "You're back quickly.",
    "Forget something?",
    "Twice in one {part}. People will talk.",
    "Still here? So am I.",
    "Oh, it's you again.",
    "I'd only just stopped thinking about you.",
  ],
  day: [
    "It's you.",
    "There you are again.",
    "I was hoping that you'd be by.",
    "I know that walk.",
    "Good {part}. We've met, I think. No, I know we have.",
  ],
  long: [
    "Well! I thought you'd gone for good.",
    "Look who it is.",
    "It's been days. You've got thinner. Or that's a better coat.",
    "I said that you'd be back. {who} owes me {sum}.",
    "You! I've been saving things up to tell you.",
  ],
};
const fond = [
  "There's my friend.",
  "Oh, good, it's you.",
  "I was only saying to {kin}, I hope that one comes by again.",
  "Here's somebody I'm pleased to see.",
];
const cold = [
  "Oh. You.",
  "I've not forgotten the last time.",
  "I'd half a mind to look the other way.",
  "You've got a nerve. But I suppose you've got ears, too.",
];
// Reminded of what they last talked about.
const recall = [
  "I've been thinking about {matter}, since we spoke.",
  "I told {kin} what you said about {matter}. {kin.He} laughed.",
  "There's no more news about {matter}, before you ask.",
  "Last time it was {matter}. This'll be a change.",
  "You left me thinking about {matter}. I hope you're pleased.",
  "I never did finish telling you about {matter}. Another day.",
  "I was awake half the night, over {matter}.",
  "I still say I was right about {matter}.",
];
export type Known = {
  // Times spoken before, game hours since the last, and how they feel.
  times: number;
  since: number;
  mood: number;
  last?: string;
};
// Which openings suit; the caller picks one it has not used.
export function greetings(me: Person, _: Scene, k: Known): string[] {
  if (!k.times)
    return isGuard(me.kind)
      ? guarded
      : me.kind === "rider" || me.kind === "horseman" || me.kind === "carter"
        ? reined
        : hello[me.temper];
  const base =
    k.mood <= -2
      ? cold
      : k.mood >= 3
        ? [...fond, ...again.day]
        : k.since < 3
          ? again.soon
          : k.since < 30
            ? again.day
            : again.long;
  return k.last
    ? base.flatMap((g) => recall.map((l) => g + " " + l))
    : base;
}
// Going: what they say when the player goes, and when it is they who must.
export const farewells: { [t in Temper]: string[] } = {
  warm: [
    "Go safely. If you pass {place}, wave to {who}. {who.He} waves back at anyone.",
    "Come again. There'll be {food}, if you come on {day}.",
    "Mind how you go. And eat something. {food}. Anything.",
    "Goodbye, then. I feel better, and I didn't know that I'd felt bad.",
    "Off you go. I'll tell {kin} that I met you. {kin.He}'ll want to know what you were wearing.",
    "Take care of yourself. I'll not be there to do it, I've {trade.ware} to see to.",
  ],
  blunt: [
    "Right. That's that. {trade.doing} won't do itself.",
    "Good. I've {few} things to do, and you weren't one of them.",
    "Go on, then. Shut the {place} behind you.",
    "Off you go. I've said more than I've said since {when}.",
    "That'll do. If you want more, it's {sum}.",
    "Done? Good. I've got {nuisance} to get back to.",
  ],
  gloomy: [
    "Goodbye. They all go. Next it'll be {who}, and then it'll rain.",
    "Well, that was nearly pleasant. I'll pay for it by {day}.",
    "Go on. I'll just stand here with {nuisance}.",
    "Goodbye. If I'm not here next time, look under {place}.",
    "Off you go, into it. Mind {nuisance}. It got {who}.",
    "I'd say come again, but you'd have to find me like this.",
  ],
  merry: [
    "Off with you! If anybody asks, I was witty.",
    "Go on, before I start on {song}.",
    "Mind the {beast}! ...There's no {beast}. Good, though, wasn't it?",
    "Goodbye! Tell {who} that I said something clever, and make it up.",
    "Go well! And if you can't go well, go loudly.",
    "Till next time. I'll have a better one about {food}.",
  ],
  sly: [
    "We never spoke. If {who} asks, I was telling you the way to {place}.",
    "Go left, then right, then look as if you'd meant to. You never saw me.",
    "Off you go. I'll count to {few}, and go the other way.",
    "Goodbye, friend. Check your pockets. Not for me. For {who}.",
    "I'll hear what you do next. I always do. {who} tells me on {day}.",
  ],
  grand: [
    "You may go. I've {office} at {few}, and he does like to be kept waiting.",
    "Good day. Do quote me. But get it right, {who} never does.",
    "I shall let you go. I've {many} admirers to disappoint.",
    "Our time is up. I give everyone the same. You had a little more.",
    "Farewell. If you're ever at {place}, mention my name, and see what it does.",
  ],
  shy: [
    "Oh. Bye, then. That was... I'll think of the word by {day}.",
    "Goodbye. I'm going to think of {few} better things to say, as soon as you've gone.",
    "Bye. Thank you for... for {food}. I mean, not {food}. I'm thinking of {food}.",
    "I'd better go. I've used up all my talking till {day}.",
    "Goodbye. I'll tell {who} that I spoke to somebody. {who.He} won't believe me.",
  ],
};
export const guardBye = [
  "Move along, then. If the sergeant asks, I asked you {few} questions and you answered them.",
  "On your way. Keep to the light by {place}. It's not an order. It's just nicer.",
  "Carry on, citizen. I'll be here. I'm always here. I'll be here on {day}.",
  "That's my {few} minutes. I've {place} to walk round, and it won't walk round itself.",
  "Go on, before {who} sees me being pleasant. It'd be all over {place}.",
  "Mind the {nuisance}. There's been {many} reports.",
];
export const roadBye = [
  "Good road to you. Mind {wayside}, there's {nuisance}.",
  "We'd best get on. It's {few} miles, and it's further if you think about it.",
  "Go well. If you meet {who} on the way, say that I'm behind, or in front.",
  "Off we go. I've {food} waiting at the far end, and somebody I owe {sum}.",
  "Good road. If you get there first, tell them it's {few} of us and we're hungry.",
];
// They have had enough of standing about: something calls them away.
export const mustGo = [
  "Is that the time? I'm due at {place}, and {who} counts.",
  "I'd better get on. There's {trade.doing}, and then there's {food}, and I'd like to be alive for the second.",
  "{who} is waving at me from {place}. Either it's urgent, or {who.he}'s got a wasp.",
  "I've got to go. I've left {food} on, and it's got a temper.",
  "That's me done. {many} words before supper, that's my limit.",
  "Well, this won't pay {who} the {sum} I owe {who.him}.",
  "I must be off. I promised {kin} that I'd be back before {kin.he} noticed.",
  "There's {trade.ware} wanting me. I can feel it in my elbow.",
];
// The player has gone quiet for a good while.
export const drifting = [
  "Are you still with me? ...No. {who} does that. I'll leave you to it.",
  "You've gone somewhere. I hope it's got {food}. I'll be getting along.",
  "Well, I can't stand here being looked at. I'm not {thing}.",
  "I'll take that as the end. I've had longer ones with a {beast}.",
];
// Something is happening: they break off.
export const breakOff = [
  "Look out!",
  "What was that?",
  "I'm not stopping for this!",
  "Another time!",
  "Inside, quick!",
];
// ---- Ways of talking ----
// Something a person says that is all their own, put in now and then after
// they have answered.
export const quirks: string[][] = [
  // Quotes a grandmother.
  [
    "My grandmother used to say, 'Never trust {food} that's been praised.'",
    "As my grandmother had it, 'You can't fold a {beast}.'",
    "'Least said, soonest {food},' my grandmother used to say.",
    "My grandmother would have had something to say about that. It would have been 'Sit up straight.'",
  ],
  // Counts things.
  [
    "That's {few} times I've said that today. I keep count.",
    "{many} people have gone past while I was saying that. {few} of them limped.",
    "It's {many} paces from here to {place}, since you didn't ask.",
    "I've had {few} good conversations this month. This is one of the {few2} others.",
  ],
  // Always hungry.
  [
    "I could eat {food}, saying that.",
    "Can you smell {food}? No? It's just me, then.",
    "Everything comes back to {food}, if you follow it.",
    "I'll think about it properly when I've had {food}.",
  ],
  // Oaths.
  [
    "{saint} preserve us.",
    "By {saint}, it's true.",
    "I swear it on {saint}, and {who}'s {thing}.",
    "{saint} knows I tried.",
  ],
  // Similes that don't quite.
  [
    "It's like a {beast} with {thing}, isn't it? You see it, but you don't know where to look.",
    "It fits like {food} in a boot.",
    "It's as plain as {office} in the bath.",
    "It went down like {thing} at a wedding.",
  ],
  // Interrupts themselves.
  [
    "Where was I? {food}. No.",
    "I had a point. It was about here.",
    "I'll come back to that. No, I won't.",
    "What was I holding? I had {thing} when I came out.",
  ],
  // Weather in the bones.
  [
    "My knee says that it'll be wet by {day}. It's never forgiven me.",
    "My elbow's gone. That's either rain or {who}.",
    "I can feel {season} in my teeth.",
    "When my ear itches it's news from {othertown}. It's itching.",
  ],
  // Writes everything down.
  [
    "I'll be putting that in the book. I've got as far as page {many}.",
    "Say that again, for the book. No? I'll make it up.",
    "That'll do for a chapter. It'll go in after {who}'s {thing}.",
    "I'm going to need another pencil.",
  ],
  // Superstitious.
  [
    "Touch wood. Not that wood. {who} painted that.",
    "Turn round once, now, or we'll have {nuisance} by {day}.",
    "Never say that near {place}. It hears.",
    "I'd cross my fingers, but I did that on {when} and look what happened.",
  ],
  // Knows somebody better or worse off.
  [
    "{who} had that, only worse, and on both sides.",
    "Still, I'm better off than {who}. {who.He}'s got my cousin.",
    "{who} would tell it better, but {who.he}'d want {sum}.",
    "You should have seen {who}'s face. You still can, {who.he}'s kept it.",
  ],
  // Thinks they're overheard.
  [
    "Don't look now. That's {who}. {who.He} reads lips. Say something about {food}.",
    "I'd say more, but the {beast}'s listening.",
    "Keep your voice down. That wall's {who}'s.",
    "If anyone asks, we were discussing {food}.",
  ],
  // Talks trade.
  [
    "It's the same with {trade.ware}, when you think about it.",
    "You could fix most of this with a {trade.tool}.",
    "I blame {trade.bane}. I blame it for most things.",
    "That's life. That, and {trade.doing}.",
  ],
];
