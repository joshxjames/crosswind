import { r, isGuard, type Topic } from "../scene";

// The player: how they look, what they have on them, what they have been
// seen to be, and who they are, which nobody can tell but them. What they
// say about themselves is remembered (`tell`) and comes up again.
export const you: Topic[] = [
  {
    id: "u-from",
    about: "you",
    when: () => 1.4,
    open: [
      "You're not from {place}, are you? I know everybody from {place}. Where is it you're from?",
      "I can't place you. {who} says the coast, and I said the hills. There's {sum} on it.",
    ],
    thing: "where you come from",
    replies: [
      r(
        "The coast.",
        [
          "I knew it, you stand as if the floor might move. Is it true that it goes all the way to the edge?",
          "The coast! {who} went, once. {who.He} said it was too much, and all at once, and nowhere to look at it from.",
        ],
        [
          r(
            "Do you want to see it?",
            "I've got a shell. You hold it up and there it is. {who} says that it's only my ear, but I've heard my ear, it doesn't have gulls.",
          ),
          r(
            "I don't miss it.",
            "No. You said that very quickly, though.",
          ),
        ],
        { tell: ["from", "the coast"] },
      ),
      r(
        "The hills.",
        [
          "Then stairs'll be nothing to you. And you'll think that we've all got thin voices.",
          "Ah. My {kin.rel} married somebody from the hills. Very quiet. We thought {kin.he}'d upset them. It was just how they were pleased.",
        ],
        undefined,
        { tell: ["from", "the hills"] },
      ),
      r(
        "Nowhere in particular.",
        [
          "That's a long way off. I've met a few who come from there. They've all got good boots.",
          "Everybody's from somewhere. But I'll put it down as you say. It's between {place} and {place2}, is it, Nowhere?",
        ],
        [
          r(
            "Further than that.",
            "Well. You've got here, then. Sit down a minute. It must have been tiring.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I'd rather not say.",
            "Then I'll guess, and you needn't tell me. That's better anyway. You'd be amazed at where I've got you from already.",
          ),
        ],
        { tell: ["from", "nowhere"] },
      ),
    ],
  },
  {
    id: "u-trade",
    about: "you",
    when: () => 1.2,
    open: [
      "What do you do, if it's not rude? I've been guessing. I've got as far as '{who.trade}', and it doesn't fit round the shoulders.",
      "Let me see your hands. Hm. That's not {trade.doing}. What is it that you do?",
    ],
    thing: "what you do for a living",
    replies: [
      r(
        "I carry things for people.",
        [
          "Letters? Parcels? No. You said that like somebody who's been asked not to say. Good. I like that in a carrier.",
          "Then you'll never be short. Nobody ever wants a thing to be where it is.",
        ],
        undefined,
        { tell: ["work", "carrying things"] },
      ),
      r(
        "I climb.",
        [
          "For money? They pay you to go up? What do they pay you to come down?",
          "Ah, that's the hands, then. {who} said that there was somebody. {who.He} heard feet over the ceiling, and thought, whoever that is, they're very polite about it.",
        ],
        [
          r(
            "Sorry about the ceiling.",
            "{who.first} rather likes it. {who.He} says that it's like having rain with somewhere to be.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What's the best roof?",
            "How would I know? {place}. The north end. You can see right down into the good bakery. So I'm told.",
          ),
        ],
        { tell: ["work", "climbing"] },
      ),
      r(
        "Whatever's going.",
        [
          "That's honest. So does everyone. Most of us just picked one of them and got it painted on a board.",
          "Is anything? Going, I mean? I only ask because {kin} is after something. {kin.He} can count, and {kin.he}'s good with a {beast}.",
        ],
        undefined,
        { tell: ["work", "this and that"] },
      ),
    ],
  },
  {
    id: "u-hood",
    about: "you",
    when: (s) => s.player.hood && 5,
    open: [
      "Is that hood for the cold, or for me? I only ask because {who} ran past in one on {when}, and there was a bell ringing.",
      "I can't see your face in there. That's all right. I'll just talk to where I think that it is.",
      "Lovely hood. {who} had one. {who.He} said it kept off the sun, the rain, and {office}.",
    ],
    thing: "that hood of yours",
    replies: [
      r(
        "I like my privacy.",
        [
          "In {town}? You'd need a bigger hood.",
          "Then don't stand about in a hood. Nobody looks at a face. Everybody looks at a hood. That's {few} people now.",
        ],
        [
          r(
            "I'll take it off, then.",
            "No, no. I've got used to it. If you turned out to have a face now, I'd have to start again.",
          ),
          r(
            "Good advice.",
            "I'm full of it. I used to be somebody that people looked for. That was {many} years ago, and it was only for the rent.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "It's a cold morning.",
        [
          "It isn't, and it isn't. But I'll go along with it.",
          "It'll be a cold one for somebody, I dare say.",
        ],
      ),
      r(
        "You've seen nothing.",
        [
          "I never do. My eyes are terrible. Is that a hood? I thought that you were a very short priest.",
          "You're quite right. I'm talking to myself. I've got {food} on, and I'm talking to myself in the street.",
        ],
      ),
    ],
  },
  {
    id: "u-hurt",
    about: "you",
    when: (s) => s.player.hurt && 7,
    open: [
      "You're bleeding. Did you know that you're bleeding? {who} fainted the last time I pointed that out to somebody, so I'm saying it gently.",
      "Sit down before you fall down. There. What've you done to yourself?",
      "That wants seeing to. I've got {drink}, and a clean bit of {colour} cloth, and I've watched {who} do it once.",
    ],
    thing: "the state you were in",
    replies: [
      r(
        "It's nothing.",
        [
          "It's a red sort of nothing. It's all down your sleeve. Put something round it, or I'll have to go on looking at it.",
          "That's what {who} said, and there's a bench by {place} with {who.his} name on.",
        ],
        [
          r(
            "All right. Thank you.",
            "There. Hold that. Go and see Old Tobin for a proper one. And try not to do whatever it was. Or do it better.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I've had worse.",
            "I can see that you have. They've healed in all directions.",
          ),
        ],
      ),
      r(
        "I fell.",
        [
          "Off what? No. I don't want to know. Up to what, that's what I ought to be asking.",
          "Did you? Onto somebody's sword, by the look of it. The streets are a disgrace.",
        ],
      ),
      r(
        "You should see the other one.",
        [
          "I'd sooner not. Is he about? Did he see which way you came?",
          "They all say that. I've always wanted to meet him. He must be in a terrible way, he's been in so many of them.",
        ],
      ),
    ],
  },
  {
    id: "u-wet",
    about: "you",
    when: (s) => s.player.wet && s.rain < 0.2 && 7,
    open: [
      "You're dripping. It hasn't rained since {day}. Is that weed?",
      "Have you been in the river? {who} went in, on {when}, and {who.he} had an excuse. {who.He} was after {who.his} {beast}.",
    ],
    thing: "you being wet through",
    replies: [
      r(
        "I fancied a swim.",
        [
          "In your boots. Well, I've heard of keenness.",
          "Did you see it? The big one, under the bridge? It winked at {who}. {who.He}'s not washed since.",
        ],
      ),
      r(
        "I was chased.",
        [
          "By whom? Never mind. Stand on this side of me. A bit to the left. There, you're a shadow, and I'm admiring the view.",
          "And it worked, did it? I'll remember that. I can't swim, but I'll remember it.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "It's a long story.",
        [
          "It's a long puddle. You start, and I'll tell you when it's reached the gutter.",
          "They're the only sort worth being wet for.",
        ],
        [
          r(
            "I missed a jump.",
            "Ah. Then it's quite a short story, with a long middle.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Another time.",
            "I'll hold you to that. I'll bring a towel.",
          ),
        ],
      ),
    ],
  },
  {
    id: "u-mounted",
    about: "you",
    when: (s) => s.player.mounted && 6,
    open: [
      "You'll forgive me not looking up. Every time I look up at somebody on a horse, I end up agreeing with them.",
      "That's a nice animal. It looks like {who}'s. It looks exactly like {who}'s, now that it's turned round.",
      "Are you coming down, or shall I shout? I don't mind shouting. {who} is asleep, just there, but I don't mind.",
    ],
    thing: "that horse you were on",
    replies: [
      r(
        "I've only borrowed it.",
        [
          "Does it know? It's got a look about it.",
          "That's what they said about the {thing}. That was {many} years ago. It's still in the family.",
        ],
      ),
      r(
        "What's the news from down there?",
        [
          "Dung, chiefly. And {who} has got a new hat, but you'll have seen that. You'll have seen the top of it.",
          "It's much the same as up there, but with more knees.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "I'm in a hurry.",
        [
          "Then you've stopped in a funny place to do it.",
          "You are, and it isn't. Look at it. It's found some grass. You're here for the afternoon.",
        ],
      ),
    ],
  },
  {
    id: "u-sword",
    about: "you",
    when: (s, me) => (s.player.sword || s.player.bow) && !isGuard(me.kind) && 1.5,
    open: [
      "Is that thing sharp? {who} had one over the fireplace. It fell down, on {when}. They've had to get a new fireplace.",
      "You don't see many people about here with that on their back who aren't being paid to have it.",
      "I'm not going to ask what it's for. {kin} asked somebody once, and they told {kin.him}.",
    ],
    thing: "what you carry on your back",
    replies: [
      r(
        "It's only for show.",
        [
          "It's a very good show. I've moved {few} steps back already.",
          "You want to polish the bit that people see, then. It's the edge that's shiny.",
        ],
      ),
      r(
        "The roads aren't safe.",
        [
          "No, there's people on them with swords.",
          "That's true. {who} goes over the moor with only {food}. {who.He} says that nobody's ever come back twice.",
        ],
      ),
      r(
        "I hope I never need it.",
        [
          "That's the right answer. There was a fellow by {place} who hoped that he would. You could see it on him, like a smell.",
          "Do you? Then that's one of you. Stand by me a while. I'd like to be seen with you.",
        ],
        [
          r(
            "I have needed it, though.",
            "Yes. I'd worked that out. You put your back to the wall when you stopped. It's all right. I'm only a {trade.n}.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What happened to the fellow?",
            "He met another one.",
          ),
        ],
      ),
    ],
  },
  {
    id: "u-hero",
    about: "you",
    when: (s) => s.player.renown >= 20 && s.player.renown > s.player.infamy && 3,
    open: [
      "You're the one they talk about. I'd thought that you'd be louder. {who} does you, at {place}, with a broom.",
      "I've got a {kin.rel} who'll never believe that I met you. Stand there. No, there. Now if anyone asks, you said something wise.",
      "They say you want nothing for it. {who} says there's always something. I've had {sum} on you since {when}.",
    ],
    thing: "you being talked about",
    replies: [
      r(
        "People exaggerate.",
        [
          "They do. It was {few} of them, then {many}, and by the time that it got to {place} you'd had a horse. But there's always somebody at the bottom of it who just needed help, isn't there?",
          "That's just what you'd say, {who} says. {who.He} said you'd say it with that face, too.",
        ],
        [
          r(
            "How's the broom version?",
            "Taller. And it sings.",
          ),
          r(
            "I only did what anyone would.",
            "No. I was there, on {when}. I was anyone. I went indoors.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "'Look up more.' There, that's wise.",
        [
          "It is! I'm having that. 'They looked at me,' I'll say, 'and they looked at the sky.'",
          "Is that it? No, I like it. It's cheap, and I can start today.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Don't tell anyone I was here.",
        [
          "I've already told {who}. With my eyes. I'll tell {who.him} that it was a mistake.",
          "Not a soul. I'll burst. But not a soul.",
        ],
      ),
    ],
  },
  {
    id: "u-villain",
    about: "you",
    when: (s, me) =>
      !isGuard(me.kind) && s.player.infamy >= 20 && s.player.infamy >= s.player.renown && 4,
    open: [
      "I don't want any trouble. I've got {food}, and {sum}, and a {thing}, and you can have any one of them.",
      "You're that one. {who} has a list of what you've done, and it's {few} feet long, and {who.he} says that you're not even tall.",
      "Everyone's just gone indoors. Did you notice? I'd have gone too, but my knee's bad. So. Good day.",
    ],
    thing: "what they say you've done",
    replies: [
      r(
        "I'm not going to hurt you.",
        [
          "No. That's what it says on the list. 'Said that they wouldn't.' It's in a different ink.",
          "You've a nice voice. That's what's so upsetting.",
        ],
        [
          r(
            "I mean it.",
            "...Do you know, I think that you do. Well. I'll tell {who}. It won't help. But I'll tell {who.him}.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What else is on the list?",
            "Something about a purse. Something about a roof. And 'whistles'. I don't know if that's against the law, or it just upset {who.him}.",
          ),
        ],
      ),
      r(
        "Half of it isn't true.",
        [
          "Which half? No, don't. I'd have to go about knowing.",
          "That's still {many} things. Most of us have only got the one, and we lie awake with it.",
        ],
      ),
      r(
        "Good. Remember it.",
        [
          "I will. I'll remember it at about three in the morning. I always do.",
          "It's all right, I'd got as far as that by myself.",
        ],
        undefined,
        { mood: -2 },
      ),
    ],
  },
  {
    id: "u-both",
    about: "you",
    when: (s) => s.player.renown >= 25 && s.player.infamy >= 25 && 4,
    open: [
      "I can't make you out. {who} says you're a saint and {who2} counts the spoons. They were both talking about {day}.",
      "They've got two drawings of you by {place}. One's got a halo. It might be a hat.",
    ],
    thing: "whether you're good or bad",
    replies: [
      r(
        "Which do you believe?",
        [
          "Both. I've got a {kin.rel}. You learn to believe both.",
          "Whichever one I'm standing next to. Which is it?",
        ],
        [
          r(
            "It depends on the day.",
            "That's the first honest thing I've heard since {when}. I'll count the spoons, but I'll put the kettle on.",
            undefined,
            { mood: 1 },
          ),
          r(
            "The one with the hat.",
            "Ha. I thought so. Halos don't have a feather in.",
          ),
        ],
      ),
      r(
        "I do what needs doing.",
        [
          "So did the man who took down the wall. So did the man who put it up.",
          "They'll put that on your statue, and somebody else'll throw something at it.",
        ],
      ),
      r(
        "It's nobody's concern.",
        [
          "It's about {many} people's concern. But I'll pass it on.",
          "It's a bit late for that. There's a song.",
        ],
      ),
    ],
  },
  {
    id: "u-magic",
    about: "you",
    when: (s) => s.player.mist && 2,
    open: [
      "You smell of something. It's green. I don't know how a smell can be green, but {who} noticed it too, and {who.he}'s got no nose to speak of.",
      "Were you not over by that wall just now? You were there, and then you were here, and I didn't see the middle.",
      "You've been drinking at Mother Hesk's. No, it's all right. It's just that your edges are a bit soft.",
    ],
    thing: "your soft edges",
    replies: [
      r(
        "It's a trick of the light.",
        [
          "It's a trick, I'll give you that. There isn't any light.",
          "Then the light wants a word with itself. {who} walked into a door, looking at you.",
        ],
      ),
      r(
        "What do you know about Mother Hesk?",
        [
          "That she never cheats you, and that you always come away having paid. {who} went in for a cough. {who.He} still hasn't got it back.",
          "She was old when my grandmother was a girl. My grandmother said that she was old then too. She said it with respect.",
        ],
        [
          r(
            "Is she dangerous?",
            "Is the river? You'd not call it names, that's all.",
          ),
          r(
            "I like her.",
            "Good. Somebody ought to. I'd like her too, if I could do it from here.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Watch closely.",
        [
          "I'm watching. I'm... no, I blinked. Do it again. No. Don't. I've got to sleep tonight.",
          "I'll not. I watched {who} do a thing with a coin once, and I've never trusted my hands since.",
        ],
        undefined,
        { mood: 1 },
      ),
    ],
  },
  {
    id: "u-rich",
    about: "you",
    when: (s) => s.player.silver >= 200 && 1.6,
    open: [
      "You jingle. I'd put a rag in that, if I were you. {who} could hear you from {place}, and {who.he}'s deaf in the one ear.",
      "You've got money on you. It isn't the noise. It's how you're not looking at the prices.",
    ],
    thing: "you jingling",
    replies: [
      r(
        "It's keys.",
        [
          "That's worse. Whose?",
          "Then somebody's locked out of {many} houses.",
        ],
      ),
      r(
        "What should I spend it on?",
        [
          "{food}, and a room with a door. After that it's only things to carry.",
          "Give {sum} to whoever's sitting by {place}. Then see how the rest of it feels. It's lighter. I don't know why, I've checked.",
        ],
        [
          r(
            "I'll do that.",
            "Will you? Nobody ever does. I'll not follow you to see. I'll just happen to be there.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I'd sooner save it.",
            "For what? I'm only asking. {who} saved up for {many} years, and then bought a box to put it in.",
          ),
        ],
      ),
      r(
        "Hands off.",
        [
          "Me? I've got bad fingers. It's {who2} you want to stand on the other side of.",
          "I'd not know what to do with it. I'd have to hire somebody to worry about it for me.",
        ],
      ),
    ],
  },
  {
    id: "u-pets",
    about: "you",
    when: () => 0.9,
    open: [
      "Settle something. {who} says that you can tell all about a person by if they like cats or dogs. Which is it?",
      "Cats, or dogs? Quickly. {who}'s listening. No, {who.he}'s pretending not to.",
    ],
    thing: "cats and dogs",
    replies: [
      r(
        "Cats.",
        [
          "I knew it! You came along that wall just like one. That's {sum} off {who}.",
          "Then you'll be happy here. They run the place. You'll have noticed the way that they look at the guards.",
        ],
        undefined,
        { tell: ["pets", "cats"] },
      ),
      r(
        "Dogs.",
        [
          "Do you? Oh, you're all right, then. {kin} has got one like a hearthrug. It'd go home with anyone. I dare say you'd better not meet it.",
          "That's me too. You come home, and somebody's thrilled. Where else do you get that? {who} looks at me as if I'd come about the drains.",
        ],
        undefined,
        { tell: ["pets", "dogs"], mood: 1 },
      ),
      r(
        "Horses.",
        [
          "That wasn't one of the choices. {who} is going to have to go and lie down.",
          "That's only a dog for people who are in a hurry.",
        ],
        undefined,
        { tell: ["pets", "horses"] },
      ),
    ],
  },
  {
    id: "u-advice-wanted",
    about: "self",
    when: () => 1,
    with: {
      dither: [
        "whether to tell {who} that everyone can hear {who.him} singing",
        "whether to buy a {thing} or have {food} every day until {season}",
        "whether to go to {kin}'s, where I'll be shouted at, or not go, and be shouted at later",
        "whether you can give somebody back a {beast}",
        "whether to grow a beard. It'd be my third",
        "whether to paint the door {colour}. {kin} says that it's how it starts",
        "whether to say sorry to {who}, when I'm not, and it was {many} years ago, and {who.he} started it",
      ],
    },
    open: [
      "You're a stranger, so you'll be fair. I can't decide {dither}.",
      "I've been standing by {here} for an hour, trying to decide {dither}. What d'you think?",
    ],
    thing: "what you couldn't decide",
    replies: [
      r(
        "Do it. You'll only wonder.",
        [
          "I will, won't I? I've been wondering since {when}, and I'm no good at it. Right. I'm going. In a minute.",
          "That's what my feet say. It's the rest of me. {who2} said wait. But {who2.he}'d say that if the house was on fire.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Don't. Let it lie.",
        [
          "Oh, thank goodness. I'd have had to do it properly, and I've not got the shoes for it.",
          "You're the {few}th person to say so. I keep asking. I think that I must be waiting for somebody to say the other.",
        ],
        [
          r(
            "Then you know what you want.",
            "...Well, that's very annoying.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Trust me.",
            "You've a hood and a sword, and I met you just now. All right.",
          ),
        ],
      ),
      r(
        "Toss a coin.",
        [
          "I did. It said yes, and I thought, 'best of three'. So that's told me something.",
          "Have you got one? ...That's a very nice coin. It's got two heads. Whose side are you on?",
        ],
      ),
    ],
  },
  {
    id: "u-first",
    about: "you",
    when: (s) => s.player.found.length <= 2 && 2,
    open: [
      "New here? You've got the look. You're reading the signs. Nobody who lives here has read one since they were put up, and {who} still thinks the bakery's a chapel.",
      "You'll be lost, then. Everyone is, the first week. After that you're just as lost, but you know the names of things.",
    ],
    thing: "you being new here",
    replies: [
      r(
        "Where should I start?",
        [
          "Go up. I don't mean to say that you'd climb on things. But if you did, you'd see how it all fits. It's got a middle. You'd never know that from down here.",
          "{place}. Then ask anybody the way to {place2}, and don't go. Just listen to how they tell you. It's the best show in the town.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "What should I look out for?",
        [
          "Guards, geese, and {who}. The guards you can hear. The geese you can't reason with. {who.He}'ll want to show you a {thing}.",
          "The step outside {who}'s. It's half an inch taller than you think. It's had the whole town, one after another.",
        ],
        [
          r(
            "And who can I trust?",
            "Whoever tells you something they'd sooner not. That isn't me, I'd tell anybody anything.",
          ),
          r(
            "Thanks for the welcome.",
            "Was it one? I suppose that it was. We don't do them, as a rule. You must have caught me on a good leg.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "I know my way about.",
        [
          "Do you? Then which way's {place}? ...No, that's the pump.",
          "You're ahead of me. I've been here {many2} years, and I only know my way from.",
        ],
      ),
    ],
  },
];
