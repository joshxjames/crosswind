import { r, type Topic } from "../scene";

// On the river and beside it: people with a line in the water and people
// with a paddle, who have both got time.
const fishing = (_: unknown, me: { kind: string }) =>
  me.kind === "angler" && 4;
const paddling = (_: unknown, me: { kind: string }) =>
  me.kind === "paddler" && 4;
export const river: Topic[] = [
  {
    id: "f-quiet",
    about: "work",
    when: fishing,
    open: [
      "Sh. Not for the fish. For me. I tell {kin} that it's for the fish.",
      "You can talk. The fish don't mind. They've heard {who}, {who.he} sings to them.",
      "I've been here since {when}. Not all the time. It just feels like I've never left, and I'm not sorry.",
    ],
    thing: "the quiet by the river",
    replies: [
      r(
        "Caught anything?",
        [
          "{few} perch, a cold and a boot. I put the perch back. I'm waiting for the other boot.",
          "Not on purpose.",
        ],
        [
          r(
            "Then why do it?",
            "If I sat here without the rod, somebody'd ask what was the matter.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What size boot?",
            "Mine, since you ask. I'd gone home without it on {when}. It's a very fair river.",
          ),
        ],
      ),
      r(
        "What are you hoping for?",
        [
          "Nothing much. A tug. It's nice to think there's somebody on the other end.",
          "There's a trout by that post. We've been looking at each other for {few} years. If I caught it, I don't know what either of us would do.",
        ],
      ),
      r(
        "It looks dull.",
        [
          "It is. You've no idea what I'd pay for it, and here it is, free.",
          "Sit down and be bored with me, then. It takes about an hour. After that it turns into something else.",
        ],
      ),
    ],
  },
  {
    id: "f-big-one",
    about: "tale",
    when: fishing,
    with: {
      size: [
        "as long as {who}",
        "so big that the river went down when it left",
        "the size of a door, and as flat, and it knocked",
        "with a beard",
        "with {few} other hooks in its lip, like medals",
        "big enough to be somebody's fault",
      ],
    },
    open: [
      "I had one on, on {when}. {size}. I saw its eye. It wasn't angry. It was disappointed.",
      "You see that swirl? That's it. {size}. {who} had it nearly on the bank, and it said something, and {who.he} let go.",
    ],
    thing: "the one that got away",
    replies: [
      r(
        "How did it get away?",
        [
          "I sneezed. {many} years of my life, up to that sneeze.",
          "It didn't. I let it. No, I didn't. But I've started saying so, and it sounds better every time.",
        ],
        [
          r(
            "You did the right thing.",
            "Do you think so? I'd have had to eat it. I'd have been at it since {season}.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What did it say?",
            "{who} won't tell us. {who.He}'s been very nice to everyone since.",
          ),
        ],
      ),
      r(
        "They're always that big.",
        [
          "They are when they're leaving. So are people.",
          "It's the water. It makes everything bigger and further off. I've an aunt like that.",
        ],
      ),
      r(
        "I could dive for it.",
        [
          "It'd be you that was on the wall, then, in somebody's front room.",
          "You leave it be. If you brought it up, I'd have to get a job.",
        ],
      ),
    ],
  },
  {
    id: "f-bait",
    about: "work",
    when: fishing,
    with: {
      bait: [
        "a bit of {food}",
        "a worm, and the worm's called {surname}",
        "nothing. I like to give them the choice",
        "bread soaked in {drink}. They come up singing",
        "a red thread and a kind word",
        "{who}'s cheese. It's too good for people",
      ],
    },
    open: [
      "D'you want to know what I use? {bait}. {who2} uses maggots, and look at {who2.him}. Miserable.",
      "It's all in the bait. {bait}. I've told {few} people that, and it's never worked for any of them.",
    ],
    thing: "what you use for bait",
    replies: [
      r(
        "Does it work?",
        [
          "It works on me. I've been here all day.",
          "{few2}, last {day}. That's more than {who2}, and I'd a better time losing the rest.",
        ],
      ),
      r(
        "Can I try a cast?",
        [
          "You? You'd be up that post, trying to get a better angle. All right, hold it like you'd hold a bird. No. Like a bird that you like.",
          "Not today. It knows my hands. But here, feel the line. That's the river, that hum. That's all it ever says.",
        ],
        [
          r(
            "It's lovely.",
            "Isn't it? Now you've done it. You'll walk past here at some terrible hour, and your feet'll stop.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I felt a tug!",
            "That was me. I was seeing if you were listening.",
          ),
        ],
      ),
      r(
        "I'd use a net.",
        [
          "You'd get fish, with a net. You wouldn't get anything else.",
          "That's what the watch said. They had to be pulled out.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "f-river-knows",
    about: "place",
    when: (_, me) => (me.kind === "angler" || me.kind === "paddler") && 2,
    with: {
      floats: [
        "a hat, then a wig, then a very wet man walking along the bank after them",
        "{few} letters, all the same handwriting, all to {who}",
        "a door. Shut",
        "a birthday cake, with the candles in",
        "a wooden duck, and a real duck that was in love with it",
        "somebody's front garden",
        "a chair, with a cat in it. It looked as if it knew where it was going",
      ],
    },
    open: [
      "Everything comes past here in the end. Yesterday it was {floats}.",
      "You learn a town by its river. This morning, {floats}. I've not told anyone. I'd like to see who asks.",
    ],
    thing: "what came down the river",
    replies: [
      r(
        "Did you pull it out?",
        [
          "I raised my hat. It seemed to be that sort of occasion.",
          "It's not mine to stop. It's somebody's, further down. That's how I look at it.",
        ],
        [
          r(
            "I'd have been in there.",
            "You would. I'd have written it down. 'Yesterday it was a stranger, and they seemed pleased.'",
            undefined,
            { mood: 1 },
          ),
          r(
            "Where does it all end up?",
            "The weir, then the sea, then somebody's mantelpiece.",
          ),
        ],
      ),
      r(
        "What's the best thing you've seen go by?",
        [
          "Snow. Just the one time, with the sun out. It went in, and it didn't make a sound, and it was gone, and the river was exactly the same.",
          "{who}, on a barrel, in {season}, playing the fiddle. Badly. I've never been so proud of this town.",
        ],
      ),
      r(
        "People should take their rubbish home.",
        [
          "They would, but it's mostly home that they're trying to get rid of.",
          "I'll put up a sign. It'll be past here by {day}.",
        ],
      ),
    ],
  },
  {
    id: "c-canoe",
    about: "work",
    when: paddling,
    open: [
      "Mind the side! There. It's very friendly, this boat. It'll roll over for anybody.",
      "If you're coming aboard, step in the middle. If you're not, wave, or it looks as if we've fallen out.",
      "Up to the bend and back, up to the bend and back. {who} asked me where I was going. I'd never thought of it like that.",
    ],
    thing: "your canoe",
    replies: [
      r(
        "What are you carrying?",
        [
          "Myself. And {food}. By the bend it's usually only the one of us.",
          "Nothing that you'd find in a ledger. That's a joke. Is that a joke? Who's asking?",
        ],
      ),
      r(
        "Does it ever tip?",
        [
          "Only when somebody asks. ...There. You felt that. It heard you.",
          "{few} times. {who}'s been in for {few2} of them. We've stopped taking {who.him}.",
        ],
        [
          r(
            "I can swim.",
            "Good, you can teach the boat.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I'll stand very still.",
            "Not too still. It thinks that you're cargo, and it gets ideas.",
          ),
        ],
      ),
      r(
        "It looks peaceful.",
        [
          "It is, from there. From here it's like holding a very long argument with a pond.",
          "It's the only place in {town} where nobody can sell you a {thing}.",
        ],
        undefined,
        { mood: 1 },
      ),
    ],
  },
  {
    id: "c-bridge",
    about: "tale",
    when: paddling,
    with: {
      dropped: [
        "a coin, for luck. It got me on the ear",
        "a very sincere poem",
        "their dinner",
        "a wedding ring, and then a shout, and then {who}",
        "a {thing}, with my name on it. I've never got to the bottom of that",
        "a cat. It landed on its feet, on mine",
      ],
    },
    open: [
      "People throw things off that bridge, you know. This week it's been {dropped}.",
      "You always look up, going under a bridge. {who} didn't. {dropped}.",
    ],
    thing: "what they threw off the bridge",
    replies: [
      r(
        "I've dropped off a bridge myself.",
        [
          "That was you! You came down like a sack of slates. I'd just said to {who}, 'Quiet today.'",
          "It's a way to travel. You get there. I'll say that for it.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "What do you do about it?",
        [
          "I shout 'Thank you!' It worries them. {few} times now somebody's come down to see what they'd given me.",
          "I keep the good ones. My whole kitchen came off that bridge.",
        ],
        [
          r(
            "Anything valuable?",
            "A bell, last {season}. I ring it when I go under. They think there's a monastery.",
          ),
          r(
            "People are thoughtless.",
            "They are. But they've got good aim.",
          ),
        ],
      ),
      r(
        "Stay out from under it, then.",
        [
          "It's a river. There's the one way, and there's the bridge on it.",
          "I've thought of going over. I'd need a longer paddle.",
        ],
      ),
    ],
  },
];
