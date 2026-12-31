import type { About, Kind } from "./scene";

// What holds a conversation together between one subject and the next: how
// the player asks about things, and how people answer the questions anybody
// might be asked.

// The player bringing something up.
export const asks: { [a in About]?: string[] } = {
  news: [
    "What's the talk of the town?",
    "Any news?",
    "What have I missed?",
    "Heard anything good?",
    "Who's in trouble today?",
  ],
  work: [
    "How's work?",
    "How's business?",
    "What do you do all day?",
    "Tell me about your trade.",
    "Is it a good living?",
  ],
  place: [
    "Tell me about this place.",
    "What goes on round here?",
    "Have you always lived here?",
    "What should I see?",
  ],
  road: [
    "What's the road like?",
    "Have you travelled much?",
    "Is it safe out there?",
  ],
  law: [
    "What are the guards like?",
    "Is there much trouble here?",
    "Who's in charge here?",
    "Should I be worried about the guards?",
  ],
  tale: [
    "Tell me something I don't know.",
    "Have you got a story?",
    "Say something surprising.",
    "Cheer me up.",
  ],
  time: ["How's your {part} going?", "What do you make of the {part}?"],
  self: [
    "What's on your mind?",
    "Tell me about yourself.",
    "How are you, really?",
  ],
  you: ["What do you make of me?", "Why are you looking at me like that?"],
};
export const guardAsks = [
  "Is it a quiet watch?",
  "Who are you looking for?",
  "What's it like, being a guard?",
];
export const roadAsks = [
  "Where are you bound?",
  "How's the road?",
  "Have you come far?",
];
export const leaves = [
  "I should go.",
  "I'll let you get on.",
  "Goodbye.",
  "That's me off.",
  "Take care.",
  "Another time.",
];

// ---- Asking somebody's name ----
export const nameAsks = [
  "What do I call you?",
  "I didn't catch your name.",
  "What's your name?",
];
export const names: string[] = [
  "{first}. {first} {surnamed}. {who} will tell you it's short for something. It isn't.",
  "{first} {surnamed}, of {home}. There's another one, by {place}, who owes people money. That isn't me.",
  "It's {first}. My {kin.rel} calls me something else, and you'll not get it out of me.",
  "{first}. I was nearly '{who.first}', but {who} got there first.",
  "{first} {surnamed}. It's been in the family {many} years. The {surnamed}, I mean. The {first}'s all mine.",
  "They call me {first}. {who} calls me other things, on {day}s.",
  "{first} {surnamed}. Say it as if you'd known it all along, and people will think that we're friends.",
  "{first}. Write it down, if you like. {who} has known me {many} years and still says 'you there'.",
  "I'm {first} {surnamed}, and I live by {home}, and that's {few} more things than {who} knows about me.",
  "{first}. {kin} got the good name.",
  "Didn't I say? {first} {surnamed}. I always think that people can tell.",
  "{first}. If you forget it, just shout '{trade.n}', and {few} of us will turn round, and I'm the one with the ears.",
  "It's {first} {surnamed}. There was a {first} before me, but the {beast} got him.",
  "{surnamed}. {first}'s for friends. ...Oh, go on, then. {first}.",
  "I've been {first} for {many} years, and I'm nearly used to it.",
  "{first} {surnamed}. {who} once carved it on a {thing}, and spelt it wrong, and I nearly changed it to match.",
  "Guess. No, that's not fair, you'd be here till {day}. {first}.",
  "{first}. My mother wanted {surname}, but that's no name to shout across {place}.",
  "{first}. It means 'well, here we are' in some language or other. {who} looked it up for me.",
  "I answer to {first}. I answer to most things, if there's {food} in them.",
  "{first} {surnamed}. You'll have heard of the {surnamed}s. No? Good. That's all been hushed up, then.",
  "Ah, now we're friends. {first}. If you tell me yours I'll only forget it, so let's leave it there.",
  "{first} {surnamed}. That's {few} letters I've never got a use for, and I'm too fond of them to stop.",
  "On the parish roll it's '{first}, {trade.n}'. {who} went and wrote 'loud' next to it.",
  "{first}. There were {few} of us at school, and I was the one they meant when they sighed.",
  "Do you want the long one? It takes till {day}. {first}'ll do.",
  "{first}. You can shorten it, if you're in a hurry, but I'd like to know what you do with the time.",
];
export const guardNames: string[] = [
  "We're not meant to say. It's {first}. {first} {surnamed}. If {office} asks, you guessed.",
  "{first} {surnamed}. It's on the inside of the helmet. {who}'s name is as well. It was {who.his} helmet.",
  "{first}. They've got a number for me as well. It's {many}. I like {first}.",
  "Who wants to know? ...Nobody ever has, that's all. {first} {surnamed}.",
  "{first} {surnamed}, at your service. No. At {office}'s service. But good {part}.",
  "'Guard' will do. ...It's {first}. Nobody's asked me that since {when}.",
  "{surnamed}. {first}, off duty. I'm off duty in {few} hours, so say 'Guard' till then.",
];

// ---- Asking where somebody is ----
export const whereAsks = [
  "Where would I find {x}?",
  "Have you seen {x}?",
  "Do you know {x}?",
];
export const wheres: string[] = [
  "{x.first}? By {at}, if {x.he}'s where I left {x.him}. If not, ask for {food} and follow the crumbs.",
  "I saw {x.him} not {few} minutes ago. {at}. {x.He} was talking to a {beast}, and it was going well.",
  "Try {at}. You'll know {x.him}. {x.He}'s the one who looks as if {x.he}'s waiting for {who}.",
  "{x}? The {x.trade}? {at}, at this time of the {part}. {x.He}'s as regular as {who}'s cough.",
  "{at}, I'd say. Everyone goes there to get away from {who}, and {who} goes there to find them.",
  "Down by {at}. If you get to {place}, you've gone past {x.him}, and {x.he}'ll have enjoyed that.",
  "{x.He} was at {at} when I came by, holding a {thing}. I didn't ask. You could.",
  "What day is it? Then it's {at}. On {day} it'd have been {place}, and you'd have needed a rope.",
  "Follow your nose to {at}, and then follow somebody else's. {x.He}'s behind whoever's talking.",
  "{at}. I know because I've just come from there, so as not to meet {x.him}.",
  "I sent somebody to {at} for {x.him} this morning, and they've not come back either. So it's a good spot.",
  "Funny, {who} was asking that. I said {at}. Then {who.he} said {place}. Then we had {food}.",
  "{x.first} doesn't get found, {x.he} turns up. But if I'd got to stand somewhere and wait for it, I'd stand at {at}.",
  "By {at}, sitting on something. {x.He} says it's the only place in the town with a proper wall to it.",
  "Do you hear that? No? Then {x.he}'s still at {at}. You'd hear it if {x.he} was coming.",
];
export const lost: string[] = [
  "{x.first}? I've not seen {x.him} since {when}. {x.He} lives over by {x.home}. Try the door, and then the window.",
  "Not today. Go and stand by {x.home}, and say '{food}' out loud. {x.He} comes to that.",
  "I couldn't tell you. {x.home} is where {x.he} sleeps. Where {x.he} goes in between is {who}'s business, and {who.he} makes it so.",
  "{x.He}'s about. {x.He}'s always about, till you want {x.him}. Look round by {x.home}.",
  "{x.first} went indoors {few} hours ago, and somebody drew the curtain. By {x.home}. It's the door with the dent.",
  "I heard {x.him}, but I didn't see {x.him}. It came from {x.home} way. It was either {x.him} or a {beast}.",
];

// ---- What they were on about last time ----
export const recalls = [
  "What came of {matter}?",
  "How's it going with {matter}?",
  "You were telling me about {matter}.",
];
export const cameOf: string[] = [
  "Oh, that. {who} took one end of it and {who2} took the other, and now nobody wants the middle.",
  "It's over. It finished on {when}, at about {few} in the afternoon. I felt it go.",
  "It got worse, and then it got funny. {who} tells it better. {who.He} does the voices.",
  "Do you know, you're the only one who's asked? {many} people I've told, and you're the one who came back for the end of it. There isn't one yet.",
  "I've decided not to think about that till {day}. Then I'm going to do nothing else.",
  "{kin} sorted it out. With {food}. That's how {kin.he} sorts out everything, and I've got to say that it mostly works.",
  "It's gone to {office}, and he's put it under a {thing}, and that's where it'll stay.",
  "It turns out that I had it the wrong way round. {who} pointed it out, in front of {few} people, and a {beast}.",
  "Well! You'll never guess. No, you won't, I'm still finding out myself. Ask {who}. Then come and tell me.",
  "Much the same. It's a bit bigger, and it's learnt to answer to its name.",
  "I got {sum} for my half of it. I've been trying to feel bad about that since {when}.",
  "You remembered! {who} was there for the whole of it and couldn't tell you what colour it was. It's fine. It's all fine. It's mostly fine.",
];

// ---- Being told what others say of them ----
export const hearsay = [
  "{by} told me {gist}.",
  "I hear {gist}. {by} was telling me.",
  "Is it true? {by} says {gist}.",
];
export const caught: string[] = [
  "{by.first} said that? {by.first}, who was stood right there, and laughed the loudest? ...It's true. But I'd like to have told you myself. I'd have started slower.",
  "It's a lie. It was {few}, not {few2}, and there was no {beast}. Otherwise it's what happened.",
  "Does everybody know? {who} knows, then. If {who} knows, they'll have it in {othertown} by {day}.",
  "And did {by.first} tell you whose idea it was? No. I thought not. Look at {by.him}, the next time. Look at the ears.",
  "I'm not ashamed of it. I was, up to about {when}, and then I found that people were buying me {drink}.",
  "That's {by.first} all over. {by.He} can't keep hold of a thing. You should ask {by.him} about the {thing}. Go on. Say that I sent you.",
  "It wasn't like that. It was... no, it was like that. Oh, it does sound bad, when it's somebody else's mouth.",
  "Yes. Well. It could have happened to {who}. It did happen to {who}, only {who.he} had the sense to do it indoors.",
  "I'll tell you what I told {office}. It was dark, I was holding {food}, and I'd do it again.",
  "Is that how it's told now? It's come on. Last week it hadn't got {who} in it. I'm quite looking forward to the next one.",
  "You go back and tell {by.first} that I've still got that letter. {by.He}'ll know. That's the last you'll hear from {by.him} till {season}.",
  "I've been waiting for somebody to say it to my face. I'd worked out an answer. It had {few} parts, and it was crushing. ...No. It's gone.",
];

// ---- Carrying word ----
export const takes = [
  "I'll tell {who.him}.",
  "I can do that.",
  "Leave it with me.",
];
export const taken: string[] = [
  "You're a good soul. {who.He} lives by {whohome}, but try {place} first. {who.He} likes to be found somewhere else.",
  "Would you? I'd have asked {who2}, but it would've got there with a beginning and an end, and {few} new people in it.",
  "There. That's off my chest. It's on yours now. You look strong. {whohome} way, that's where {who.he} is.",
  "I'll be about. Come and tell me what {who.he} did with {who.his} face. That's the bit that I want.",
  "Good. {who.He}'s easy to spot. {who.He}'ll be by {whohome}, a {who.trade}, looking as if it wasn't {who.him}.",
];
export const findAsks = [
  "Where do I find {who.him}?",
  "What does {who.he} look like?",
  "Who's {who.first}?",
];
export const finds: string[] = [
  "By {whohome}, most of the time. {who.He}'s a {who.trade}. If somebody tells you that they're not {who.first}, and you hadn't asked, that's {who.him}.",
  "A {who.trade}, lives by {whohome}. {who.He}'s got a way of standing. You'll see it, and you'll think, 'Oh, that'll be {who.him}.'",
  "Ask round {whohome}. Say it's about a {thing}. {who.He} always comes out for a {thing}.",
];
export const refuses = [
  "Tell {who.him} yourself.",
  "I'm not a messenger.",
  "I'd rather keep out of it.",
];
export const refused: string[] = [
  "I could, couldn't I? I could've done it any time since {when}. That's what frightens me.",
  "No. Quite right. I'll ask {who2}. {who2.He} gets everything wrong, but {who2.he} gets it wrong quickly.",
  "I'd do it with a letter, but {who.he} corrects them and sends them back.",
  "Fair enough. It'll keep. It's kept for {few2} years. I think that it's gone a bit hard at the edges.",
];
// Going from one thing to the next without being asked.
export const bridges: string[] = [
  "Anyway.",
  "That reminds me.",
  "Here's another thing.",
  "While I've got you.",
  "Now, listen.",
  "And that's not all.",
  "But never mind that.",
  "Oh! And another thing.",
  "What was the other thing? Yes.",
  "I'll tell you what, though.",
  "Since you're here.",
  "Now, this is the one I meant to tell you.",
  "Speaking of that. No, not of that.",
  "Before I forget.",
  "You'll like this one better.",
  "Which is nothing to what I heard this morning.",
  "I'll say this, and then I'll stop.",
  "Oh, you'll want to know this.",
  "Where was I? Here.",
  "Don't go yet.",
];
export const reports = [
  "I told {x.first}.",
  "{x.first} got your message.",
  "I found {x.first}, and passed it on.",
];
export const reported: string[] = [
  "You didn't! And? What did {x.he} do with {x.his} hands? ...That's good. That's better than I'd hoped. That's {x.first} all but dancing.",
  "Already? {who} would've been {few} days about it, and stopped for {food}. I owe you one. I'll write it on the door.",
  "Bless you. I'd half wanted you to forget. Now I shall have to go round there. I'll need a clean collar, and {drink}.",
  "And {x.he} heard you out? All of it? {x.He} never lets me get past the first {few} words. You've got a gift. Or a taller hat.",
  "Then it's done. {many} nights I've lain awake with that. I don't know what I'll do tonight. Sleep, I suppose. How does it go?",
  "I know. I heard {x.him} from here. The whole of {place} did. It's all right, that's how {x.he} does pleased.",
];

// ---- Nothing new to say ----
// The last resort, for somebody who has heard everything: {n} is how many
// conversations there have been, and no two of those are the same number.
export const counted: string[] = [
  "Do you know that this is conversation number {n}? I heard it from {who}. {who.He}'s been making marks on a wall.",
  "That makes {n}, that you've had, with one or another of us. We keep a tally at {place}. You're well ahead of {who}.",
  "{n}. That's how many times you've stopped somebody for a talk. {who} had {sum} on you giving up long ago.",
];
export const countedBye = [
  "Goodbye. That's {n}, if you're counting.",
  "Off you go. {n}, that makes.",
];
export const countedReplies = [
  "That many?",
  "Who's counting?",
  "Here's to the next one.",
];

// ---- What they have heard the player say of themselves ----
export const heard: {
  [key: string]: { open: string[]; replies: [string, string[]][] };
} = {
  from: {
    open: [
      "You're the one from {told}. {who} told me. {who.He} said you'd got the walk.",
      "{told}, isn't it, where you're from? It's gone round. {who2} is telling people that {who2.he} guessed it.",
      "I've been wanting to ask somebody from {told}. Is it true about the {food}?",
    ],
    replies: [
      [
        "Who told you that?",
        [
          "{who2}, who had it from {who}, who had it from you. You want to watch who you tell. No, you don't. It's nice. It's something to say on {day}.",
          "It was written up at {place}. No, it wasn't. But it might as well have been. {who} knows, and {who.he} has got a voice.",
        ],
      ],
      [
        "It is. All of it.",
        [
          "Well! I'll tell {kin}. {kin.He} said that nobody could live like that, and here you are, with both your boots on.",
          "I knew it. That's {sum} from {who}, and I'm going to have it in {food}.",
        ],
      ],
      [
        "That was a long time ago.",
        [
          "It always was, wherever it is. {who} is from {few} streets off, and talks about it as if it had sunk.",
          "You've still got it on your boots, if you don't mind me saying. It's a good colour.",
        ],
      ],
    ],
  },
  work: {
    open: [
      "{who} tells me that it's {told} with you. For a living. I said, 'There's a living in that?'",
      "So you're the one. '{told}', they said, for a living. Don't look so worried. {who} said it nicely.",
      "I've got a {kin.rel} who wants to go into {told}. Would you have a word? Say it's terrible.",
    ],
    replies: [
      [
        "It keeps me busy.",
        [
          "I dare say that it does. I saw you go past on {when}, and you'd a look on you like {who} with the rent.",
          "Better than {trade.doing}, I expect. But there, everything is, on {day}.",
        ],
      ],
      [
        "It is terrible.",
        [
          "Good. I'll tell {kin.him}. {kin.He} won't listen. {kin.He} took up the fiddle after we said that about that.",
          "Then why do you... No. Don't tell me. I've been asking myself the same thing for {many} years.",
        ],
      ],
      [
        "Don't spread it about.",
        [
          "Me? I've told {few} people at the most, and {who2}. ...It was the {who2}. I see that now.",
          "I'd say that it's a bit late. There's a song. It's to the tune of {song}.",
        ],
      ],
    ],
  },
  pets: {
    open: [
      "{who} says that it's {told} with you. I'd have put money on it. I did. I lost.",
      "You're the one who likes {told}. {who} has been telling everyone, as if {who.he}'d found out something awful.",
    ],
    replies: [
      [
        "What's wrong with {told}?",
        [
          "Nothing! I had one. It was a {beast}, really, but we didn't like to say so in front of it.",
          "Ask {who}. {who.He}'s got {few} reasons and a scar.",
        ],
      ],
      [
        "And you?",
        [
          "Oh, it's a {beast} for me. You know where you are with a {beast}. You're underneath it.",
          "I like anything that's pleased to see me. So that's {food}, and one of {who2}'s {few} children.",
        ],
      ],
    ],
  },
};
// How somebody is described before their name is known.
export const looks: { [k in Kind]?: string } = {
  watch: "one of the watch",
  guard: "a guard",
  sentry: "a rooftop sentry",
  warden: "a Warden",
  lookout: "a rooftop lookout",
  walker: "a traveller",
  rider: "a rider",
  carter: "a carter",
  horseman: "a rider",
  angler: "an angler",
  paddler: "somebody in a canoe",
};
