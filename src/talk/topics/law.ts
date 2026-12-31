import { r, isGuard, type Topic } from "../scene";

// The watch and the Wardens: what the town thinks of them, and what they
// think of it, and of being up a roof in the wind.
export const law: Topic[] = [
  {
    id: "w-bully",
    about: "law",
    when: (s, me) => s.town === "crosswind" && !isGuard(me.kind) && !s.road && 1,
    open: [
      "Keep your purse in your boot round {place}. Not for the thieves. For the watch. They had {sum} off {who} for walking crooked.",
      "The watch pushed {who} over yesterday, by {place}. For a toll. There's no toll there. There is now.",
      "You step off the path when the watch come by. That's all the advice I've got, and I got it from {who}, who didn't.",
    ],
    thing: "the watch and {who.first}",
    gist: "the watch had been leaning on you",
    replies: [
      r(
        "Does nobody stand up to them?",
        [
          "One at a time, yes. They like it one at a time.",
          "{who2} did. {who2.He}'s all right. {who2.He} just doesn't say much now, and {who2.he} was a great talker.",
        ],
        [
          r(
            "And if it were everyone at once?",
            "Say that in Bell Court. Not here. There, it echoes.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Sorry I asked.",
            "Don't be. I'd forgotten that it was a question.",
          ),
        ],
      ),
      r(
        "How's {who.first} now?",
        [
          "Sore, and cross, and making {food} for {many} people so {who.he} doesn't have to sit still.",
          "{who.He} laughed. That's how I knew that it was bad.",
        ],
      ),
      r(
        "Some of them must be decent.",
        [
          "Some are. There's one who looks at the ground when the others are at it. I can't decide if that's better.",
          "Oh, by themselves, off duty, holding a baby. It's the helmet. You put it on and it makes the decisions.",
        ],
      ),
    ],
  },
  {
    id: "w-warden",
    about: "law",
    when: (s, me) => s.town === "leeward" && !isGuard(me.kind) && !s.road && 1,
    open: [
      "Don't run in front of a Warden. Don't hurry, even. {who} hurried, on {when}, and had to fill in {few} forms about where to.",
      "They've drilled the Wardens so well that when one of them sneezes, {who} says the whole line says 'bless you'.",
    ],
    thing: "the Wardens",
    replies: [
      r(
        "Do they ever smile?",
        [
          "Who'd know? There's the visor. {who} swears that one hummed.",
          "My {kin.rel}'s one. {kin.He} smiled at my wedding. We've a drawing of it.",
        ],
      ),
      r(
        "Do you feel safe?",
        [
          "Yes. That's the trouble. I feel so safe that I've started looking over my shoulder to see who's doing it.",
          "Safer than in Crosswind. But I could sing in Crosswind.",
        ],
        [
          r(
            "Sing now.",
            "Here? No. Well. 'Oh, where have you been...' There. That's {few} notes. I'll be thinking about that all day.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Safe's worth something.",
            "It's worth twenty silver. It says so on the gate.",
          ),
        ],
      ),
      r(
        "What do they do with thieves?",
        [
          "Write to their mothers. It's worse than the cells. {who}'s came. From {othertown}. On foot.",
          "They ask you to explain it. Slowly. In front of everyone, by the pump, with a chair for you and none for them.",
        ],
      ),
    ],
  },
  // ---- What the guards themselves say ----
  {
    id: "g-feet",
    about: "self",
    when: (_, me) => isGuard(me.kind) && 1.5,
    open: [
      "You want to know what it's like, the job? Feet. That's it. {many} years of feet.",
      "I've walked round {place} {many} times this week, and it's always the same way round. One of my legs is getting shorter.",
      "Don't mind me leaning. If I'm leaning, I'm thinking. If I'm thinking, it's about sitting.",
    ],
    thing: "your feet",
    replies: [
      r(
        "Try the other way round.",
        [
          "Against the clock? They'd send a doctor. {who} did it in {season}, and met everybody face to face. Nobody was ready for that.",
          "I put it in for approval. It went to the captain. The captain's walking round it.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Why did you join?",
        [
          "They asked who was brave. I was looking for somewhere to sit, and I'd put my hand on the back of a chair.",
          "The boots. They showed you the boots first. By the time you'd found out that they only came in the one size, you'd signed.",
        ],
        [
          r(
            "Do you regret it?",
            "In the rain. Then it stops, and there's {joy}, and some old soul says good morning and means it. I'll do another year. I always say that.",
          ),
          r(
            "Where would you rather be?",
            "I'd like a stall. {food}. I'd have a stool. You'd be welcome, it'd have an awning.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "My heart bleeds.",
        [
          "Not on the cobbles, please. I'd have to write it up.",
          "I should hope so. Mine's got a hole in the left one.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "g-looking",
    about: "law",
    when: (_, me) => isGuard(me.kind) && 1.5,
    with: {
      wanted: [
        "a man with one eyebrow",
        "somebody who's been stealing doorsteps",
        "a woman in a {colour} hood, or possibly a curtain",
        "{few} brothers who look exactly alike, and one who doesn't",
        "whoever's been painting moustaches on the notices",
        "a tall man, or a short man on something",
        "a {beast}, answering to 'Captain'",
        "a person of ordinary height, in ordinary clothes, behaving normally",
      ],
    },
    open: [
      "You haven't seen {wanted}? No. Nobody has. I ask {many} people a day.",
      "I'm meant to be looking for {wanted}. I'll be honest with you, I've not been looking hard.",
    ],
    thing: "whoever you're after",
    replies: [
      r(
        "What did they do?",
        [
          "It's sealed. I'm not allowed to know. If I find them, I'm to say, 'You know what you did,' and see.",
          "Made {office} look foolish. There's a law against it. He was well on the way by himself.",
        ],
        [
          r(
            "Sounds like they deserve a medal.",
            "I'll add that to the description.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Is there a reward?",
            "{sum}. It was more, but the notice got wet.",
          ),
        ],
      ),
      r(
        "They went that way.",
        [
          "Did they? Then I'll go this way. No offence. It's nearly dinner time.",
          "Which way? You didn't point. You're the {few}th person today who's said that without pointing.",
        ],
      ),
      r(
        "Could it be me?",
        [
          "It could. It could be me. I've looked at that drawing until it's started to look like {kin}.",
          "Turn to the side. No. You've a chin. It says nothing about a chin.",
        ],
      ),
    ],
  },
  {
    id: "g-night",
    about: "self",
    when: (s, me) => isGuard(me.kind) && (s.hour > 20 || s.hour < 6) && 3,
    open: [
      "Nights are the best of it. By now everyone who's going to shout has shouted. It's you, and the lamps, and somebody's baby.",
      "You're up late. So's {who}, there's a light. {who.He}'ll put it out in a moment. I always wait for it. There.",
      "This hour, I say the names of the streets to keep awake. I get to {place} and I forget one, and have to go back.",
    ],
    thing: "the night watch",
    replies: [
      r(
        "What do you think about?",
        [
          "{food}. Then my mother. Then {food} again. I've been round that loop for {many} years.",
          "Whether I locked my own door. Isn't that a thing? I've checked {many} others.",
        ],
        [
          r(
            "Did you?",
            "Yes. I think so. Now you've done it. I've got {few} hours to go.",
          ),
          r(
            "I'd miss my bed.",
            "You get so that you miss the night, when you're in it. The bed, I mean. You lie there and hear them doing your round wrong.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Is it dangerous?",
        [
          "There's a cat at {place}. We've an arrangement now. It was dangerous, before the arrangement.",
          "It's the ones who say good evening too nicely. You said it about right.",
        ],
      ),
      r(
        "I should be getting on.",
        [
          "Mind how you go. Walk in the light, and hum. We don't stop people who hum. It's not a rule. It's just never the hummers.",
          "They all should, at this hour. Nobody's ever told me where.",
        ],
      ),
    ],
  },
  {
    id: "g-captain",
    about: "law",
    when: (s, me) => isGuard(me.kind) && s.town === "crosswind" && 1.2,
    open: [
      "The captain wants everything written down now. I wrote down '{few} pigeons'. He wrote back, 'What were they doing?'",
      "We've been told to be friendlier. There was a talk. {who.first}, one of ours, smiled at a woman by {place} and she gave {who.him} her purse.",
      "They've changed the password again. I'm not to tell you. I couldn't, I've been saying '{food}' since {day}, and they keep letting me in.",
    ],
    thing: "the captain's orders",
    replies: [
      r(
        "What's Captain Voss like to work for?",
        [
          "He knows all our names. That's not as nice as it sounds.",
          "Tidy. He'll straighten your collar while he's telling you that you're finished. You find yourself saying thank you.",
        ],
        [
          r(
            "I've heard he keeps a ledger.",
            "Everyone keeps a ledger. His has a lock, and the clerk who carries it walks as if it were hot. I've said nothing. I've a pension.",
          ),
          r(
            "Would you follow him anywhere?",
            "I'd follow him to see where he goes. That's a different thing.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "You could just do it badly.",
        [
          "I do. It's harder than it looks. You've got to do it badly in a way that takes up the whole shift.",
          "That's what {who} did. They made {who.him} a sergeant.",
        ],
      ),
      r(
        "Rather you than me.",
        [
          "That's what my {kin.rel} said. {kin.He}'s got a boat.",
          "It generally is me. I've noticed that.",
        ],
      ),
    ],
  },
  {
    id: "g-warden-gate",
    about: "law",
    when: (s, me) =>
      (me.kind === "warden" || me.kind === "lookout") && !s.player.leave && 6,
    open: [
      "You've no leave to be here. That's {few} paces further than you should have come. The counter is by the gate. Twenty silver.",
      "Stop there. Leave to enter? No. I thought not. We both know where the Toll Gate is, and only one of us is meant to be this side of it.",
      "You walk like Crosswind. Leave is had at the Toll Gate, with a writ or with silver. I'm saying it nicely. I've a scale, and this is the top of it.",
    ],
    thing: "your leave",
    replies: [
      r(
        "I was just going to pay.",
        [
          "Then you were going the wrong way. It happens. It happens {many} times a day.",
          "Good. I'll watch you do it. It isn't that I don't trust you. No. It is that.",
        ],
      ),
      r(
        "What if I've no silver?",
        [
          "Then a sealed writ, from Crosswind's gatehouse. Or go home, and be from here some other day.",
          "They'll find work for you over the hill. {who} carried post for it. {who.He} came back with {sum} and a limp.",
        ],
        [
          r(
            "Is there no other way?",
            "There's the register. It has to be stamped. By us. I don't know why I mention it. It's been a long watch.",
          ),
          r(
            "It's a harsh rule.",
            "It is. I didn't make it. I just stand where it stops.",
          ),
        ],
      ),
      r(
        "You can't keep me out.",
        [
          "I've heard that sentence {many} times. I've never once heard the end of it.",
          "I don't need to. I only need to raise my voice. And I'd sooner not. It's early.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "g-warden",
    about: "law",
    when: (s, me) =>
      (me.kind === "warden" || me.kind === "lookout") && !!s.player.leave && 2,
    open: [
      "Your leave's in order. {ok}",
      "You're in the book. {ok}",
      "Papers. No, I remember you. {ok}",
    ],
    with: {
      ok: [
        "I looked it up twice. I like things to be in order, I'd been hoping it wouldn't be. No, that's not right either",
        "Keep to the light, keep your blade put up, and keep off {who}'s step, {who.he}'s just scrubbed it",
        "That's {many} strangers today, and you're the first who's stood still to be counted",
        "It says 'purpose of visit', and somebody's written 'soup'. Was that you?",
        "I've been told to say 'enjoy your stay'. There. That's been said",
        "Most of them don't stop to talk. {who} says it's my face, and I've got a visor on",
      ],
    },
    thing: "your papers",
    replies: [
      r(
        "Is it always this strict?",
        [
          "This is festival rules. You should see us on a {day}.",
          "It's strict so that it can be short. In Crosswind they argue for an hour and hit somebody. Here it's a stamp.",
        ],
      ),
      r(
        "What's the oddest thing you've stopped?",
        [
          "A {beast}, with correct papers. {who.first} had filled them in for it. We'd no grounds.",
          "A coffin. Knocking. It turned out to be {many} pounds of salt, and a man who'd changed his mind.",
        ],
        [
          r(
            "Did you let it through?",
            "We stamped it. If it's stamped, it's allowed. If it's allowed, it's normal. That's how you sleep at night.",
          ),
          r(
            "You did smile. I saw the visor move.",
            "That was wind.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Do you ever get a day off?",
        [
          "Every {few}th. I stand in the kitchen. {kin} asks me to stop looking at the door.",
          "I had one in {season}. I walked round the outside.",
        ],
      ),
    ],
  },
  {
    id: "g-roof",
    about: "place",
    when: (s, me) =>
      (me.kind === "sentry" || me.kind === "lookout") && s.player.roof && 6,
    open: [
      "You shouldn't be up here. Nobody should. I've been saying so for {many} months, and nobody's sent the ladder.",
      "How did you get up here? No, don't tell me, I'd have to block it, and it's the only company I've had since {when}.",
      "That's {few} of you this week. It's a roof. It isn't a street. There's a street, look, it's just there. It's very popular.",
    ],
    thing: "meeting on the roof",
    replies: [
      r(
        "The view's better up here.",
        [
          "It is, isn't it? You see that smoke, by {place}? That's {who}'s dinner. {who.He} burns it at the same time every day. I set my watch by it.",
          "You get used to it. No. You don't. I had to stop myself telling people, I sounded in love.",
        ],
        [
          r(
            "I won't tell if you don't.",
            "You've till I've counted the chimneys. There's {many}. I'm not a quick counter.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What do you watch for?",
            "You. I've been watching for you for {few} years. I thought that you'd be taller.",
          ),
        ],
      ),
      r(
        "I dropped something.",
        [
          "Up? You dropped something up?",
          "They all did. I've got a list. a {thing}, a hat, 'my balance'. It's quite a good list.",
        ],
      ),
      r(
        "I'm just leaving.",
        [
          "Good. By the ridge, not the edge. That gutter's got one nail in it, and I've been meaning to report it.",
          "Take your time. No, that's not what I'm supposed to say. Get down. There.",
        ],
      ),
    ],
  },
  {
    id: "g-roof-job",
    about: "work",
    when: (_, me) => (me.kind === "sentry" || me.kind === "lookout") && 2,
    open: [
      "The wind's in my left ear. When it moves to the right one it'll be dinner.",
      "I named all the chimneys. It started as a joke. That one's {who2.first}. {who2.He}'s not well.",
      "They say never look down. Down's the job. It's up you don't want to look, you start thinking.",
    ],
    thing: "the chimneys",
    replies: [
      r(
        "Thinking about what?",
        [
          "How many people there are who've never looked up. {many} went by this morning. I waved to one. He walked into a post.",
          "About what I'd say, if anyone came up. And here you are, and it's gone clean out of my head.",
        ],
        [
          r(
            "Say it now.",
            "It was something about {joy}. It was very good. I'd been working on it since {season}.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I'd go mad.",
            "It's not mad. It's just a very small town, with only me in it.",
          ),
        ],
      ),
      r(
        "Have you ever shot anyone?",
        [
          "I've shot a {thing}. It was in a window, and it moved. We don't bring it up.",
          "I've loosed {few} arrows in {many} months. Two of them at a wasp.",
        ],
      ),
      r(
        "Don't fall asleep.",
        [
          "I tie my belt to the chimney. {who2.first} doesn't mind.",
          "I did once. I woke up with a pigeon on me. It'd been standing my watch. It did it better.",
        ],
      ),
    ],
  },
  {
    id: "g-suspicious",
    about: "you",
    when: (s, me) =>
      isGuard(me.kind) && s.player.infamy >= 25 && !s.player.hood && 5,
    open: [
      "I know your face from somewhere. Don't help me. It's been a slow week, and I'm enjoying it.",
      "There's a drawing of somebody in the guardroom. The nose is wrong. If I were you, I'd be very grateful for whoever drew that nose.",
      "You've some nerve, walking up to one of us. {who} had {sum} on you being {few} streets away by now.",
    ],
    thing: "the drawing in the guardroom",
    replies: [
      r(
        "I've one of those faces.",
        [
          "You have. And {few} of us have seen it going the other way, quite fast.",
          "You'd be surprised how many people have 'one of those faces' and also my sergeant's keys.",
        ],
      ),
      r(
        "What does the drawing say?",
        [
          "'Dangerous.' And under that, somebody's put 'polite'. That's what stuck in my mind.",
          "It says {sum}. I'd be insulted, personally.",
        ],
        [
          r(
            "Are you going to arrest me?",
            "With these feet? I'm going to look at that wall over there for a bit. When I look back, I'd like it to be a nicer day.",
            undefined,
            { mood: 1 },
          ),
          r(
            "The price ought to be higher.",
            "Work on it. No. Don't. I live here.",
          ),
        ],
      ),
      r(
        "You're mistaken.",
        [
          "I often am. It's what's kept me so long at this rank.",
          "Then you'll not mind if I remember you. For next time I'm mistaken.",
        ],
      ),
    ],
  },
  {
    id: "g-alarm",
    about: "law",
    when: (s) => s.alarm && !s.road && 5,
    open: [
      "You heard the whistles? They're running all over by {place}. It'll be somebody on a roof. It's always somebody on a roof.",
      "There's been an alarm. {few} of them went past me, clanking. By the time you hear that, whoever it was has had {drink} and gone to bed.",
      "Something's up. I counted {many} boots go by. Odd number. I've been worrying about it since.",
    ],
    thing: "the alarm",
    replies: [
      r(
        "What happened?",
        [
          "Depends who you ask. {who} says thieves. {who2} says a bear. I've been in a crowd before, I'd say it was a hat.",
          "Nobody knows. That's why they're running. If they knew, they'd walk.",
        ],
      ),
      r(
        "I saw nothing.",
        [
          "No. You've a bit of roof moss on your shoulder. There. It's gone. Neither did I.",
          "Nobody ever does. We're the least observant town for {many} miles. It's a matter of pride.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "I hope they catch them.",
        [
          "Do you? I always hope that it's a near thing. Close enough to be worth telling, and then a window.",
          "They'll catch someone. They generally do. It's not generally the same one.",
        ],
      ),
    ],
  },
  {
    id: "g-dream",
    about: "self",
    when: (_, me) => isGuard(me.kind) && 1,
    with: {
      dream: [
        "a barge, painted {colour}",
        "an orchard, with a ladder in it and nobody up the ladder",
        "a shop that sells one thing. {food}, say",
        "to see the sea and be asked nothing about it",
        "to play {song} right through, once, for people who didn't have to stay",
        "a chair with my name on it",
        "{few} hens and a door that I don't have to guard",
      ],
    },
    open: [
      "{few} more years, and then do you know what I want? {dream}.",
      "I'll tell you something, since you've stopped. {dream}. That's what gets me round {place}. Every night.",
    ],
    thing: "what you'll do when you're done with guarding",
    replies: [
      r(
        "Why wait?",
        [
          "You sound like {who}. {who.He} didn't wait. {who.He} sends me a letter each {season}, and I can smell the bread on it.",
          "Because I'm owed {sum}. And because if I went, and it wasn't as good as I've made it, then what'd I think about at {place}?",
        ],
        [
          r(
            "It'll be good.",
            "You think so? Nobody's ever said that. They say 'must be nice'. Thank you.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Then it's the dream you want.",
            "Don't. I've got {few} hours still to do, and you've gone and said that.",
          ),
        ],
      ),
      r(
        "I hope you get it.",
        [
          "Well. That's decent. I'll put you down as somebody who's never been any trouble. Is that right? Never mind.",
          "When I do, look for me. I'll be the one sitting down.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Guards don't retire.",
        [
          "They don't, do they? I've noticed that. {few} have gone in {many} years. We had a whip-round and bought the same clock.",
          "No. We're like the lamps. One day you just notice somebody else has got the pole.",
        ],
      ),
    ],
  },
  {
    id: "g-petty",
    about: "law",
    when: (s, me) => isGuard(me.kind) && !s.road && 1.3,
    with: {
      case: [
        "Two people are claiming the same shadow. They've got a bench in it",
        "Somebody's reported a smell as stolen. From a bakery",
        "{who}'s {beast} has bitten {who2}, and {who2} has bitten it back",
        "A man wants his neighbour arrested for looking happy",
        "There's a dispute about whose turn it is to be offended",
        "{who} wants to report {who.his} own reflection. For staring",
        "Someone's sold {place}. The whole of it. To {who}. We've got the receipt",
      ],
    },
    open: [
      "You want to know what I've got on today? {case}.",
      "{case}. That's this morning's. I've not been to sleep yet, and there's an afternoon to come.",
    ],
    thing: "that case of yours",
    replies: [
      r(
        "What does the law say?",
        [
          "I looked. There's nothing between 'sheep' and 'sorcery'. So I've told everyone to go home, and I've written 'resolved'.",
          "It says {sum}. It always says {sum}. I think whoever wrote it had a bill to pay.",
        ],
      ),
      r(
        "How will you settle it?",
        [
          "The way I settle them all. I listen until they're bored. It takes about {few} hours, and they leave together, complaining about me.",
          "I've told each of them that the other one's sorry. I give it till {day}.",
        ],
        [
          r(
            "You'd make a good judge.",
            "They'd never let me. I might finish something.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I'd lock them all up.",
            "In together? Now that's cruel. I like that. I'll save it.",
          ),
        ],
      ),
      r(
        "And real crime?",
        [
          "Oh, that. That's upstairs. That's people with desks.",
          "I'd not know it if I saw it. It'd have better clothes than I've been told to look for.",
        ],
      ),
    ],
  },
];
