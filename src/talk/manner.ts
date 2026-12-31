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
    "Oh, good. Somebody to talk to.",
    "Hello! Mind that puddle. There, now you're here.",
    "Come out of the road, and say hello.",
    "Good {part}! You've got a face that wants {food}.",
  ],
  blunt: [
    "What?",
    "Yes?",
    "If it's quick.",
    "You're in my light.",
    "Go on, then.",
    "I'm listening. I'm not stopping, but I'm listening.",
    "You've got till I get bored.",
    "Say it, then.",
    "If you're selling, no. If you're buying, still no.",
    "Good {part}. That's the pleasantries.",
  ],
  gloomy: [
    "Oh. Hello.",
    "Good {part}. If you can call it that.",
    "I suppose that you want something.",
    "You've caught me at a bad time. They all are.",
    "Hello. It'll only end in goodbye, but hello.",
    "I knew it. I knew that somebody'd stop.",
    "Hello. Don't stand too close, it might be catching.",
    "Oh, it's a person. I'd hoped that it was a cloud.",
    "Yes? What's gone wrong?",
  ],
  merry: [
    "Ha! At last, somebody.",
    "Good {part}, good {part}!",
    "Stop! You'll do.",
    "Now, you look like fun.",
    "Hello, hello.",
    "You've got to hear this.",
    "There you are! I don't know who you are, but there you are.",
    "Oh, perfect timing.",
    "Come here, come here, come here.",
    "Good {part}! Isn't it? No? It will be.",
  ],
  sly: [
    "Psst. You.",
    "I wondered when you'd come over.",
    "I saw you looking.",
    "Walk with me. No, stand still, and look as if you're walking.",
    "Hello, friend. We are friends, are we?",
    "Don't look round. Good {part}.",
    "You'll be wanting something, then. Everybody does.",
    "Ah. I've heard about you. Or somebody your height.",
    "You didn't get this from me.",
  ],
  grand: [
    "Ah. You may approach.",
    "Good {part}. You've chosen well.",
    "You find me at leisure.",
    "One does like to be asked.",
    "Good {part}. I'll be brief, which is rare.",
    "At last, an audience.",
    "Do stand in the light. There.",
    "You'll want to remember this.",
    "I was just thinking that somebody ought to be told.",
  ],
  shy: [
    "Oh! Me? Hello.",
    "Um. Good {part}.",
    "Sorry. Was I in the way?",
    "Hello. I don't usually. But hello.",
    "Oh. You're talking to me.",
    "Hello. Is it... did you want somebody else?",
    "Good {part}. I practised that.",
    "Oh, no. I mean, yes. Hello.",
    "Hello. I was just going. I wasn't, really.",
  ],
};
const guarded = [
  "Move along. No, wait. It's a slow watch.",
  "Halt. ...I only say it for the practice.",
  "Keep your hands where they are. Good {part}.",
  "State your business. Or don't, I've {few} hours to fill.",
  "Good {part}. That's as friendly as I'm allowed.",
  "Yes, citizen?",
  "What's all this, then? Oh, it's just you.",
  "Eyes front. Not you. I'm telling myself.",
  "You there. Yes. Good {part}.",
  "Not so close. ...That's fine. That's a nice distance.",
  "If you're lost, so am I. Officially, I'm not.",
  "Is it trouble? Say that it isn't trouble.",
  "Stop where you are. Now, what's the news from out there?",
];
const reined = [
  "Whoa, there.",
  "Steady! What is it?",
  "You want to be careful, stepping out like that.",
  "Whoa. ...She'll stand for a minute. She won't stand for two.",
  "Good {part}. Mind the hooves.",
  "Hold up, hold up. Good girl. ...Not you.",
  "I nearly had you, then. Good {part}.",
  "What's the matter? Is the road out?",
  "You've got a nerve, standing there. I like that.",
  "Easy, now. She doesn't care for hoods. Or hats. Or {day}.",
];
const afoot = [
  "Good {part}. Which way have you come?",
  "Somebody else! I thought I'd got the whole road to myself.",
  "Hold on, let me get this off my shoulder. There.",
  "Well met. I'd begun to talk to the milestones.",
  "Are you real? Good. The last one wasn't.",
  "Good {part}. Is it much further? Don't tell me.",
  "You're walking as if you know the way. I'll stand near you.",
  "Oh, thank goodness, an excuse to stop.",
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
    "I've hardly had time to do anything worth telling.",
    "Couldn't keep away?",
    "Again! I'll have to start charging.",
    "You've not aged a day. That's because it's been no time at all.",
  ],
  day: [
    "It's you.",
    "There you are again.",
    "I was hoping that you'd be by.",
    "I know that walk.",
    "Good {part}. We've met, I think. No, I know we have.",
    "I said to {kin}, 'I'll bet I see that one again.' {kin.He} wouldn't take the bet.",
    "Ah! You've got the same boots on. Good.",
    "I saw you coming, and I thought of {few} things to say, and they've gone.",
    "Hello again. You've caught me on a better day.",
    "Now, where had we got to?",
  ],
  long: [
    "Well! I thought you'd gone for good.",
    "Look who it is.",
    "It's been days. You've got thinner. Or that's a better coat.",
    "I said that you'd be back. {who} owes me {sum}.",
    "You! I've been saving things up to tell you.",
    "They said that you'd been taken. Or married. Somebody had been.",
    "I'd given your place to a {beast}. You can have it back.",
    "Where've you been? No, don't, I'd only be jealous.",
  ],
};
const fond = [
  "There's my friend.",
  "Oh, good, it's you.",
  "I was only saying to {kin}, I hope that one comes by again.",
  "Here's somebody I'm pleased to see.",
  "You! Good. Stand here. This is where you stand.",
  "I'd have saved you some {food}, if I'd known. I'd have had to fight {who} for it.",
  "It's been dull without you. {who} has been trying, bless {who.him}.",
];
const cold = [
  "Oh. You.",
  "I've not forgotten the last time.",
  "I'd half a mind to look the other way.",
  "You've got a nerve. But I suppose you've got ears, too.",
  "What is it this time?",
  "I'm talking to you because I'm polite. Don't mix it up with anything.",
  "Come to say sorry? No. I didn't think so.",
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
  "Everybody I've met since has had to hear about {matter}. That's your fault.",
  "Don't ask me about {matter}. All right, do. But later.",
  "I dreamt about {matter}. You were in it. You were no help.",
  "{who} says that I went on too long about {matter}. I'll be quicker, today.",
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
        : me.kind === "walker"
          ? [...afoot, ...hello[me.temper]]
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
  return k.last ? base.flatMap((g) => recall.map((l) => g + " " + l)) : base;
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
    "Go on, then. Don't let {place} fall on you.",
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
// And some that anybody might say.
export const anyBye = [
  "Till next time. I'll have found out about {who} by then.",
  "Goodbye, then. If you see a {thing} lying about, it's mine. So's the {thing2}.",
  "Go on, then. I'll be here, or by {place}, or at home with {food}. I'm not hard to find.",
  "Good {part} to you. If it rains, blame {who}.",
  "Right you are. I'll stand here and think about {food}.",
  "Off you go, then. Watch the step by {place}. It moves.",
  "Well, goodbye. That's {few} people I've spoken to today, and you're in the top {few2}.",
  "Bye, now. Come by on {day}, if you want to hear about {who}'s {beast}.",
  "Is that all? Good. I mean, what a shame. {trade.doing}, that's what I should be at.",
  "Mind yourself. {who} said that to me on {when}, and I didn't, and look.",
  "Go gently. There's {nuisance} about.",
  "Farewell. I'd wave, but I've only just got this arm comfortable.",
  "I'll see you before you see me. Most people do. I mean the other way about.",
  "All right. I'll finish that story when you've got an hour and I've got {drink}.",
  "Goodbye. I'm going to walk to {place} and tell the whole thing to {who}, and I'm going to be much funnier.",
  "You go on. I'm waiting for {who}. I've been waiting since {when}, so it can't be long.",
  "Then I'll say good {part}. I had a longer word for it, but {who} borrowed it.",
  "There you go. Everybody goes. It's what the streets are for.",
];
export const guardBye = [
  "Move along, then. If the sergeant asks, I asked you {few} questions and you answered them.",
  "On your way. Keep to the light by {place}. It's not an order. It's just nicer.",
  "Carry on, citizen. I'll be here. I'm always here. I'll be here on {day}.",
  "Go on, before {who} sees me being pleasant. It'd be all over {place}.",
  "Mind the {beast}. There's been {many} reports.",
  "Right. Nothing to see. There never is. I've been looking for {few} years.",
  "Off you go. Keep off the roofs. ...I've got to say that. I say it to everybody. I've said it to a {beast}.",
  "Go home. Or go to {place}. Only go somewhere, or I'll have to write it down.",
  "Stay out of trouble. If you can't, have it over by {place}. That's {who}'s side.",
  "Good {part}, citizen. That was the best {few} minutes I'll have till {day}.",
  "Be off with you. And if anybody asks who told you about that, it was {who}.",
  "Go careful. There's a loose stone by {place}. I've been guarding it since {when}.",
];
export const roadBye = [
  "Good road to you. Mind {wayside}. {who} didn't.",
  "Go well. If you meet {who} on the way, say that I'm behind, or in front.",
  "Off we go. I've {food} waiting at the far end, and somebody I owe {sum}.",
  "Good road. If you get there first, tell them it's {few} of us and we're hungry.",
  "Keep to the middle, and whistle by {wayside}. I don't know why. {who} told me to, and I've never dared not.",
  "Goodbye. I'll think about that as far as {wayside}, and then I'll think of what I should have said.",
  "Safe road. There's a dry spot by {wayside}, if it comes on. It's big enough for {few}, if they're friends.",
  "Till we meet again. It'll be here. It's always about here.",
];
// They have had enough of standing about: something calls them away.
export const mustGo = [
  "Is that the time? I'm due at {place}, and {who} counts.",
  "I'd better get on. There's {trade.doing}, and then there's {food}, and I'd like to be alive for the second.",
  "{who} is waving at me from over there. Either it's urgent, or {who.he}'s got a wasp.",
  "I've got to go. I've left {food} on, and it's got a temper.",
  "That's me done. {many} words before supper, that's my limit.",
  "Well, this won't pay {who} the {sum} I owe {who.him}.",
  "I must be off. I promised {kin} that I'd be back before {kin.he} noticed.",
  "There's {trade.ware} wanting me. I can feel it in my elbow.",
  "I only came out for {few} minutes, and that was a while ago. They'll have sold my chair.",
  "I'm going to have to leave you there. If I'm late for {who} once more, {who.he}'s keeping my {thing}.",
  "Hold that thought. No, I mean it, you hold it. I've got {trade.doing} to do.",
  "Right. Legs. Come on, legs. I'm wanted by {place}.",
  "I could stand here all {part}. I've done it before, and that's why I'm not allowed to.",
  "I'd best go, before {who} finishes my {food} for me.",
  "And that's as much as you're getting for nothing. I'm off to {place}.",
  "Listen to that. That's {who} shouting. It isn't always for me, but I like to be ready.",
  "Now I'm behind. I was {few} things behind when I got up. I'll see you about.",
  "I've got a {beast} tied up round the corner, and it's just occurred to me that I can't hear it.",
  "I said that I'd be at {place} by the bell. I didn't say which bell. But there are limits.",
  "Look at that sky. If I don't start now it'll be {day} before I'm done with {trade.doing}.",
  "I'll let you go. That's what people say when it's them who wants to go. I want {food}.",
  "There, you've cheered me up, and I was due to be miserable with {who}. I'll have to work at it on the way.",
  "You'll have to excuse me. My {kin.rel} is making {food}, and somebody has to stop {kin.him}.",
  "I had something to do. I wrote it on my hand. It says '{thing}'. I'd better find out why.",
  "I'm late, and I've got no excuse, so I'll need the walk to think of one. It worked on {when}.",
  "Off I go. {trade.ware} by {day}, I told {who}. I didn't tell {who.him} how many.",
  "Somebody's got to be {trade.n} round here, and {who} says that it's me.",
  "Well! If I stop any longer I'll be furniture. They'll put a {thing} on me.",
  "I'm wanted. I don't know what for. {who} just stands at {place} and points.",
  "You've made me late, and I've enjoyed it. I'll tell {who} it was a funeral.",
  "I'm going to go, while I'm still ahead. It hasn't happened since {when}.",
  "That's my {trade.tool} getting cold. They do, you know. I can't stop.",
  "I'll have to run. Well. I'll have to walk, and look as if I'd been running, by {place}.",
  "Enough. My mouth's had its turn. It's my hands that get paid, and it's {sum} if I'm done by dark.",
  "I've just remembered {trade.bane}. Oh, no. Oh, I've got to go.",
  "I'm supposed to be holding a ladder for {who}. I was. I only came over to see who you were.",
  "If I'm not back by {place} soon, {who} starts singing, and then nobody's back.",
  "Here's where I leave you. I've {few} doors to knock on, and a face to get ready for each.",
  "{who} is looking for me. I can tell by the way that everybody's pretending not to know where I am.",
  "I'll be off. Don't watch me go. I've got a hole in the back of this, and I'd sooner you remembered the talk.",
  "That's all I've got in me today. I'll get some more in by {day}.",
  "If I'm not wrong, that was the bell. If I am wrong, it was {who}. I've got to go, either way.",
  "I've been told not to stand about with strangers. It was {who} who told me, and I'd only just met {who.him}.",
  "I'd like to stay and hear the end of us. But I've got {trade.ware} due at {place}.",
  "Good. Well. That's put me right for the day. I'm going to go before it wears off.",
  "Oh, now it's {few}, and I said that I'd be there at {few2}. I'll walk in backwards. They'll think I'm leaving.",
  "{food} waits for nobody. It's the one thing that {food} and I don't have in common.",
  "There's a man over there who's been pretending to read that wall for {few} minutes. I think that he's after me.",
  "I've used up my sitting-down time, and I did it standing up. I'll be off.",
  "I'll have to love you and leave you. Well. I'll have to leave you.",
  "My ears are full. I'll come back when I've tipped some of it out on {who}.",
  "Did you see which way my {thing} went? No, it's all right. I can hear it. I'm coming!",
  "Mind if I go first? If you go first, I stand here thinking about it. I'm off to {place}.",
  "I've got to see {who} about a {thing}. It isn't a manner of speaking. It's really a {thing}.",
  "They'll be ringing for me, if they've found the bell. I hid the bell. Good {part} to you.",
  "Any longer, and I'll tell you about {when}. Nobody deserves that. Off I go.",
  "That's my {kin.rel}'s whistle. {kin.He} thinks I can't tell it from the kettle.",
  "And now I'm going to turn round and walk away, and I'd like you to notice how well I do it.",
  "I've {few} people to be rude to before supper, and I like to take my time over it.",
];
export const guardGo = [
  "That's my {few} minutes. The sergeant can hear a man leaning from two streets away.",
  "I've got to walk to {place} and back, now, and try to look surprised when I get there.",
  "Move along. Not for the law. It's only that {who} is coming, and I owe {who.him} {sum}.",
  "Somebody's watching from {place}. It might be the captain. It might be a chimney. Go on, to be safe.",
  "I'm meant to be looking out for something. If it's gone past while we've been talking, you were never here.",
  "There's {few} more hours of this, and I can't use up all the good talk in one go. On your way.",
  "I'd better shout at somebody. It's expected. Not you. Go that way, I'll shout at {who}.",
  "Back to work. If you see anything, tell me. If it's bigger than me, tell {who}.",
  "That'll do. We're allowed to be civil. We're not allowed to be sat down. I've {place} to get to.",
  "Stand up straight, I've got to be seen moving you on. Thank you. That was very good. Mind the {beast}.",
  "The next watch is late. They're always late on {day}. I'd better look like {few} people.",
  "Right. I've had my quiet minute, and I'll have to make it last till {day}.",
  "I can hear boots. They're either mine, or they're {office}'s. Off you go.",
  "Time I was somewhere else. {place}, by the rota. I've never seen the rota. {who} has got it.",
];
export const roadGo = [
  "We'd best get on. It's {few} miles, and it's further if you think about it.",
  "I'll have to move. If I stop any longer my feet will start to like it.",
  "The light won't wait. I've asked it. I want to be past {wayside} before it goes.",
  "That's my rest over. I give myself {few} a day, and I've had {few2}.",
  "I've got to be in {to} for {food}. They don't keep it for you. They say they will.",
  "I'd better go, while I still remember which way I was facing.",
  "On I go. If I don't get there, tell them that I was {many} paces off, and singing.",
  "I'm losing the road, standing here. It's got a way of getting longer behind your back.",
  "Somebody's waiting for me in {to}. At least, they were on {when}.",
  "I'd stop longer, but the last time that I stood still out here a {beast} took me for a post.",
  "It's going to rain by {wayside}. It always does. It's got a favourite cloud.",
  "Good. That's the stiffness gone. I'll need it all back by {to}.",
  "I must be off. They shut the good inn early on {day}, and the other one's got {nuisance}.",
];
// The player has gone quiet for a good while.
export const drifting = [
  "Are you still with me? ...No. {who} does that. I'll leave you to it.",
  "You've gone somewhere. I hope it's got {food}. I'll be getting along.",
  "Well, I can't stand here being looked at. I'm not a {thing}.",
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
    "My grandmother held that '{food} is no excuse.' She never said for what.",
    "'It'll all come out in the {season},' my grandmother said. It mostly did.",
    "My grandmother had a word for people like that. She'd save it for {day}s.",
    "'Never lend a {thing} to a man who runs,' said my grandmother.",
  ],
  // Counts things.
  [
    "That's {few} times I've said that today. I keep count.",
    "{many} people have gone past while I was saying that. {few} of them limped.",
    "It's {many} paces from here to {place}, since you didn't ask.",
    "I've had {few} good conversations this month. This is one of the {few2} others.",
    "I make that {few} lies and {few2} truths. That's about usual.",
    "It took you {few} breaths to say that. I'm not judging. I just notice.",
    "{many} windows on this street, and I've been looked at out of {few} of them.",
    "There were {few} of those yesterday, and I only told {who} about {few2}.",
  ],
  // Always hungry.
  [
    "I could eat {food}, saying that.",
    "Can you smell {food}? No? It's just me, then.",
    "Everything comes back to {food}, if you follow it.",
    "I'll think about it properly when I've had {food}.",
    "You've got a look of {food} about you. I mean it nicely.",
    "Sorry. I heard '{food}'. Did you say '{food}'?",
    "I'd give {sum} for {food}, this minute. I'd give two for the pan.",
    "It's a long time till supper. It's always a long time till supper.",
  ],
  // Oaths.
  [
    "{saint} preserve us.",
    "By {saint}, it's true.",
    "I swear it on {saint}, and {who}'s {thing}.",
    "{saint} knows I tried.",
    "{saint} give me strength. Or {food}. Whichever's quicker.",
    "On {saint}'s left foot, I never saw the like.",
    "I lit a candle to {saint} about that. {who} blew it out.",
    "{saint} never had to put up with {who}.",
  ],
  // Similes that don't quite.
  [
    "It's like a {beast} with a {thing}, isn't it? You see it, but you don't know where to look.",
    "It fits like {food} in a boot.",
    "It's as plain as {office} in the bath.",
    "It went down like a {thing} at a wedding.",
    "It's as good as a {thing} on a {beast}. That's what we say. I've never known why.",
    "That's {who} all over, like jam on a {thing}.",
    "You could've knocked me down with {food}.",
    "It's neither fish nor {day}.",
  ],
  // Interrupts themselves.
  [
    "Where was I? {food}. No.",
    "I had a point. It was about here.",
    "I'll come back to that. No, I won't.",
    "What was I holding? I had a {thing} when I came out.",
    "Now I've lost the end of it. It had {who} in it. They all do.",
    "No, I tell a lie. It wasn't {who}, it was the {beast}.",
    "What I meant was... no, you had it.",
    "And another... no. No, that was it.",
  ],
  // Weather in the bones.
  [
    "My knee says that it'll be wet by {day}. It's never forgiven me.",
    "My elbow's gone. That's either rain or {who}.",
    "I can feel {season} in my teeth.",
    "When my ear itches it's news from {othertown}. It's itching.",
    "There's a pressure on. Can you feel it? Just here. That's {day}, that is.",
    "My feet have gone cold. Someone's walking over {place}.",
    "It'll be {season} before we know it. My shoulder knows it already.",
    "I get it in the thumb when it's thunder, and in the hip when it's {who}.",
  ],
  // Writes everything down.
  [
    "I'll be putting that in the book. I've got as far as page {many}.",
    "Say that again, for the book. No? I'll make it up.",
    "That'll do for a chapter. It'll go in after {who}'s {thing}.",
    "I'm going to need another pencil.",
    "That's going in, under '{thing}'. I've got a system.",
    "I had it all written out, once, and the {beast} ate {many} pages. It's been wiser since.",
    "Hold on. 'And then... the stranger... said...' Right. Go on.",
    "I'll have to change your name, in the book. You'll be '{surname}'.",
  ],
  // Superstitious.
  [
    "Touch wood. Not that wood. {who} painted that.",
    "Turn round once, now, or we'll have {nuisance} by {day}.",
    "Never say that near {place}. It hears.",
    "I'd cross my fingers, but I did that on {when} and look what happened.",
    "Don't step on that crack. {who} did, and it was {food} for a week.",
    "That's three. If a {beast} goes by now, we'll have to start again.",
    "Spit. No? Then I'll do it for both of us.",
    "I've got a lucky {thing} at home. I'd feel better if it was here.",
  ],
  // Knows somebody better or worse off.
  [
    "{who} had that, only worse, and on both sides.",
    "Still, I'm better off than {who}. {who.He}'s got my cousin.",
    "{who} would tell it better, but {who.he}'d want {sum}.",
    "You should have seen {who}'s face. You still can, {who.he}'s kept it.",
    "At least we're not {who}. I say that every morning, and so does {who}, about me.",
    "{who} paid {sum} for one of those, and it bit {who.him}.",
    "I knew somebody who tried that. {who.He}'s called '{surname}', now, and lives in {othertown}.",
    "There's always {who}, if you want to feel better about it.",
  ],
  // Thinks they're overheard.
  [
    "Don't look now. That's {who}. {who.He} reads lips. Say something about {food}.",
    "I'd say more, but the {beast}'s listening.",
    "Keep your voice down. That wall's {who}'s.",
    "If anyone asks, we were discussing {food}.",
    "Did you hear a click? That's {office}. He clicks.",
    "I'll say it louder, for {who}, who's behind the {thing}. It's {food} for supper!",
    "I never talk by a window. Windows have {who} in them.",
    "Nod, as if I'd told you the time.",
  ],
  // Talks trade.
  [
    "It's the same with {trade.ware}, when you think about it.",
    "You could fix most of this with a {trade.tool}.",
    "I blame {trade.bane}. I blame it for most things.",
    "That's life. That, and {trade.doing}.",
    "We've a saying, us in the trade. 'Mind the {trade.tool}.' That's all of it.",
    "Show me somebody's {trade.ware} and I'll tell you if they're happy.",
    "It's all in the wrist. Everything is. I'd say so to a bishop.",
    "I dream about {trade.ware}. They don't dream about me.",
  ],
];
