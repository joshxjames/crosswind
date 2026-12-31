import { r, isGuard, partOf, type Part, type Topic } from "../scene";

// The hour and the weather.
const during =
  (...parts: Part[]) =>
  (s: { hour: number }) =>
    parts.includes(partOf(s.hour)) && 2.2;
export const time: Topic[] = [
  {
    id: "t-dawn",
    about: "time",
    when: during("dawn"),
    open: [
      "You're up early, or you're up late. You've got a bit of both about you. {who} is the same, you can hear {who.him} yawning from {place}.",
      "This is the only hour that belongs to anybody. In a minute there'll be {who}, with {who.his} shutters, and then it's everyone's.",
      "I like to see it come up. It comes up behind {place}, and for about as long as it takes to say so, the whole town's gold, and nobody's asking {sum} for it.",
    ],
    thing: "that early morning",
    replies: [
      r(
        "Couldn't sleep?",
        [
          "I could. But I woke up in the middle of a thought, and I had to come out here and finish it. It was about {food}.",
          "I've not slept through since {when}. I don't mind now. You get {few} extra hours, and there's nobody in them.",
        ],
        [
          r(
            "What was the thought?",
            "That somebody must have been the first to look at {food} and think, 'I'll put that in my mouth.' And I've got to be at work in an hour.",
          ),
          r(
            "I'm the same.",
            "I thought so. We should have a wave. Those of us who are up. {few2} fingers, like that.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "It's a fine morning.",
        [
          "It is so far. I always say so quickly, before it can hear me.",
          "It is. {who} will be along to spoil it. {who.He} sings.",
        ],
      ),
      r(
        "I haven't been to bed.",
        [
          "I can see that. You've somebody's roof on your knees.",
          "Then have some {food}, and call it supper or breakfast. Nobody'll check.",
        ],
      ),
    ],
  },
  {
    id: "t-morning",
    about: "time",
    when: during("morning"),
    open: [
      "It's going to be one of those days. I've already been wished good morning by {who}, and I had to sit down.",
      "I've {many} things to do before noon, and I've done one. It was {food}. So I'm ahead, if anything.",
      "Mornings I'm no good till I've had words with somebody. {who}'s out. You'll do.",
    ],
    thing: "your morning",
    replies: [
      r(
        "What's first?",
        [
          "Finding out what's second. If it's worse, I'll do that one slowly.",
          "{who}. I've to tell {who.him} something, and I've been round {place} {few} times, thinking of a nice way.",
        ],
        [
          r(
            "Just say it quickly.",
            "'{who.first}, your {food} tastes of candle.' Just like that? You're right. No. You do it.",
          ),
          r(
            "It can wait.",
            "It's been waiting since {when}. It's got its feet up. It's asked for a pillow.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Say what you like, I can take it.",
        [
          "Your boots are a disgrace, that hood does you no favours, and you've a nice honest way of standing. There. I feel lovely.",
          "Would you? '{nuisance}!' There. That's all it was. It'd been stuck there since I woke.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "I'll leave you to it.",
        [
          "They all do. That's how I come to have {many} of them.",
          "If you see my {thing}, tell it I'm looking.",
        ],
      ),
    ],
  },
  {
    id: "t-noon",
    about: "time",
    when: during("noon"),
    open: [
      "Is that the noon bell, or my stomach? {who} says that they're in the same key.",
      "If you want {food}, go now. There's a moment, just about noon, when {who} looks away from the end pieces.",
      "Nobody ever did anything wicked at noon. There's nowhere to stand.",
    ],
    thing: "that noon by {here}",
    replies: [
      r(
        "What are you having?",
        [
          "{food}. Same as yesterday. In fact I think it's the same {food}.",
          "Whatever {who} doesn't finish. I sit close, and look brave.",
        ],
      ),
      r(
        "I could eat.",
        [
          "Marta, at the Wind and Lantern, if you're in funds. If you're not, stand by {place} and look at the sky. Somebody'll ask you if you're all right, and there you are.",
          "Here. No, take it, it's half. {kin} makes too much, and if I bring any home there's questions.",
        ],
        [
          r(
            "That's kind of you.",
            "It's {food}. You've not tasted it yet. Say that again after.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What's in it?",
            "Love, {kin.first} says. I'd say turnip.",
          ),
        ],
      ),
      r(
        "I do some of my best work at noon.",
        [
          "I'll bear that in mind, when I'm next asked where I was looking.",
          "Do you? Everybody's at table. You could walk off with {place}. You'd have to put it somewhere, though.",
        ],
      ),
    ],
  },
  {
    id: "t-afternoon",
    about: "time",
    when: during("afternoon"),
    open: [
      "The afternoon's too long. They should give some of it to the evening. I said so to {office}, and he asked for it in writing.",
      "This is when {who} falls asleep on {who.his} feet. You can set a clock by it. Wait. Wait. There, you see the head go?",
      "I've got to that time of day when I can't remember if I've had {food} or only thought about it.",
    ],
    thing: "that long afternoon",
    replies: [
      r(
        "What would you do with a longer evening?",
        [
          "Sit. Then I'd get up, look at the street, and sit again. I'd do it properly, though. I've never had the time to do it properly.",
          "{song}, on the step, with {who} telling me that it's flat. That's all I want out of life, and it only lasts till the lamps.",
        ],
        [
          r(
            "That doesn't sound like much.",
            "It isn't. That's how I know I'd get it, if they'd only move the afternoon.",
          ),
          r(
            "I hope you get it.",
            "Come by. Bring a stool. You can be the one who says it's flat.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Have a nap.",
        [
          "I did. I dreamt that I was at work. I got a lot done, and none of it's here.",
          "I daren't. The last time, somebody put a {thing} on my head and I went about in it till supper.",
        ],
      ),
      r(
        "It's gone quickly for me.",
        [
          "It would. You're up and down things. If you ran up a wall every time you were bored, it'd fly by.",
          "Then you've had some of mine. Give it back.",
        ],
      ),
    ],
  },
  {
    id: "t-evening",
    about: "time",
    when: during("evening"),
    open: [
      "That's the light I like. {who} says it's only dust. I said, so are you, {who.first}, so are you.",
      "Everyone's going home. You can smell who's having what. {food}, at {who}'s. They'll be happy. {food2} next door. They won't.",
      "I always walk back by {place} about now. You see people through their windows, laying the table. It's like being told a story and not having to be in it.",
    ],
    thing: "that evening",
    replies: [
      r(
        "Who's waiting for you?",
        [
          "{kin}, a cat, and a door that sticks. I complain about all three. I'd break into a run if I thought that nobody'd see.",
          "Nobody. I make a noise coming in, so that the house isn't startled.",
        ],
        [
          r(
            "Run. I'll look away.",
            "Will you? It's only to the corner. Look at the roof. You like a roof.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I've nobody either.",
            "Then you know about the noise. Have {food} somewhere with people in it tonight. That's an order. From a {trade.n}, but still.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "The night's when I start.",
        [
          "I thought as much. Then good morning. Mind {who}'s cat, it's on the late shift too.",
          "I'd not have your job. Whatever it is. No, don't tell me, I've {food} waiting.",
        ],
      ),
      r(
        "You're a watcher.",
        [
          "I'm a dawdler. It's watching, but with worse shoes.",
          "Aren't you? We both noticed that window. You noticed the latch.",
        ],
      ),
    ],
  },
  {
    id: "t-night",
    about: "time",
    when: (s, me) => !isGuard(me.kind) && partOf(s.hour) === "night" && 3,
    open: [
      "You gave me a turn. I thought I was the only one out. {who} was here a while back, but {who.he}'s got an excuse. I've only got a {beast}.",
      "Nobody's on the street at this hour for a good reason. So. What's yours, and then I'll make something up.",
      "I can't sleep in {season}. I come out and count the lit windows. {few}. It was {few2} a minute ago. Somebody's worked it out, whatever it was.",
    ],
    thing: "that night in the street",
    replies: [
      r(
        "I'm just walking.",
        [
          "So am I. Isn't it funny how we've both ended up by {place}, just walking, looking at nothing?",
          "Good. It's what the street's for. It gets so tired of people going somewhere.",
        ],
        [
          r(
            "Walk with me a bit?",
            "As far as the lamp. Then I turn round. I've never been past the lamp. It isn't fear, it's just that it wouldn't be my walk.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I didn't say what I was looking at.",
            "No. That's how I knew.",
          ),
        ],
      ),
      r(
        "You go first.",
        [
          "I'm meeting someone. No. I was meeting someone, {few} years ago, just here, and they were late. I like to give them a chance.",
          "{kin} snores. You can hear it from {place}. That's not a lie. I only wish that it was. Listen.",
        ],
      ),
      r(
        "It's not safe out here.",
        [
          "It's all right, there's you. Unless it's you. Is it you?",
          "I've lived here {many2} years. It's never been safe, and I've never been in bed.",
        ],
      ),
    ],
  },
  {
    id: "t-rain",
    about: "time",
    when: (s) => s.rain > 0.2 && 8,
    open: [
      "Come in under here. There's no 'here', it's just a way of standing. {who} taught me. You think about being dry.",
      "It's only wet. That's what {who} says. {who.He} says it from indoors.",
      "They'll be out with buckets by {place}. That roof's been going to be mended for {many} years.",
    ],
    thing: "that rain",
    replies: [
      r(
        "I like the rain.",
        [
          "You're the {few}th who's said so, and every one of you had good boots.",
          "Do you? It suits you. You look like somebody who's hoping it'll wash off.",
        ],
        [
          r(
            "It keeps the guards in.",
            "Ah. Now that I'd never thought of. I'll look at it quite differently.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What would wash off?",
            "I don't know, do I? I only said what you look like.",
          ),
        ],
      ),
      r(
        "It'll stop soon.",
        [
          "It said that yesterday.",
          "They told {who} that, and {who.he} built a boat. It's in the kitchen. It's very well made.",
        ],
      ),
      r(
        "You're soaked.",
        [
          "I'm past soaked. There's a bit after soaked where you're part of it, and it stops being any of your business.",
          "I am. If I stand still enough they'll take me for a gutter, and I'll be mended.",
        ],
      ),
    ],
  },
  {
    id: "t-wind",
    about: "time",
    when: (s) => s.rain < 0.2 && 0.9,
    with: {
      blew: [
        "{who}'s washing into {who2}'s garden, and they've had to be introduced",
        "the hat off {office}. It went right over {place} and nobody ran very fast",
        "{who}'s notes out of {who.his} hand, just as {who.he} said 'and finally'",
        "a {thing} down the chimney at {who}'s",
        "the sign off the baker's, and it says something quite different backwards",
      ],
    },
    open: [
      "That wind got up on {when}. It took {blew}.",
      "Hold on to your hood. It's a thieving wind, this. Yesterday it had {blew}.",
    ],
    thing: "the wind",
    replies: [
      r(
        "Which way does it come from?",
        [
          "Everywhere. That's what the name's for. {who2} has got a weathercock, and it's had a breakdown.",
          "Off the moor, mostly. When it comes off the river it's polite, it tells you what's for dinner.",
        ],
      ),
      r(
        "Did they get it back?",
        [
          "It came back by itself on {day}. It'd been somewhere. It had sand in it.",
          "Everything comes back in the end. It gets as far as the hills, and thinks better of it.",
        ],
        [
          r(
            "Not everything.",
            "No. Well. You leave the door on the latch, though. Don't you?",
            undefined,
            { mood: 1 },
          ),
          r(
            "I'd charge it rent.",
            "{office}'s looked into that. They couldn't work out where to nail the notice.",
          ),
        ],
      ),
      r(
        "It's only a breeze.",
        [
          "You wait till you're up on something. It's a breeze down here. Up there it knows your name.",
          "That's what {who} said, in {season}. We still find bits of the shed.",
        ],
      ),
    ],
  },
  {
    id: "t-season",
    about: "time",
    when: () => 0.7,
    with: {
      sign: [
        "the swallows are low",
        "{who}'s knee has gone quiet",
        "the cats are all facing {place}",
        "the bread's rising too fast",
        "{who}'s got {who.his} good hat out",
        "the ants are moving house",
        "my {thing} has started to creak",
      ],
      means: [
        "a hard {season}",
        "a wedding, or a funeral, and either way there'll be {food}",
        "visitors",
        "that it'll all be cheaper by {day}",
        "snow, whatever {who2} says",
        "nothing at all. But you've got to say something",
      ],
    },
    open: [
      "Have you noticed {sign}? That means {means}.",
      "Mark my words. {sign}. My grandmother would've said that's {means}.",
    ],
    thing: "that sign you told me of",
    replies: [
      r(
        "Is it ever wrong?",
        [
          "{few} times. But {many} times it's been right, and I've only had to change what I said a little.",
          "It's never wrong. It's sometimes early. It was once {few} years early, and I said so at the time.",
        ],
      ),
      r(
        "How do you know these things?",
        [
          "You sit still and complain. After {many} years it adds up to something.",
          "{who2} taught me. {who2.He} told the weather by looking out of the window. It's a lost art.",
        ],
        [
          r(
            "Read me, then.",
            "Give me your hand. Rope. More rope. A window sill. You're going on a journey. You're not going to use the stairs.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I make my own luck.",
            "You make it out of something, though. That's what I'd like to know. What do you make it out of?",
          ),
        ],
      ),
      r(
        "That's nonsense.",
        [
          "Quite possibly. But when it comes, I'll be sitting there with {food} ready, and you'll be surprised.",
          "Most things are. You find one that you like and keep it warm.",
        ],
      ),
    ],
  },
];
