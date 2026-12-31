import { r, onRoad, type Kind, type Topic } from "../scene";

// The road over the moor, and who is on it.
const out = (k: Kind) => onRoad(k);
export const road: Topic[] = [
  {
    id: "r-errand",
    about: "road",
    when: (_, me) => me.kind === "walker" && 3,
    with: {
      why: [
        [
          "to give a {thing} back to somebody who's forgotten lending it",
          "I've rehearsed it {many} times. In some of them, they cry",
        ],
        [
          "for a funeral. I didn't know him. But there'll be {food}",
          "It's a long way to go for {food}. It's a good way to think about being alive",
        ],
        [
          "to see my {kin.rel}, who I've not spoken to for {few} years",
          "Neither of us can remember why. We've both written to say that we do",
        ],
        [
          "to have a tooth out. There's a man in {to} who's kind about it",
          "I could turn round at any time. I've turned round {few} times already",
        ],
        [
          "because I said I would, at a party",
          "You say a thing like that once, and somebody writes it down",
        ],
        [
          "to sell {few} {trade.ware} and buy one good coat",
          "Or to sell my coat and buy {few} {trade.ware}. We'll see how the wind is",
        ],
        [
          "to be a witness. I saw something. It was very small",
          "It's got bigger the nearer I've come",
        ],
        [
          "to ask {who} a question",
          "I'll know it when I see {who.him}. If I've still got to ask, that's the answer",
        ],
      ],
    },
    open: [
      "{to}, if my boots hold. I'm going {why}.",
      "You going my way? {to}, {why}.",
      "I'm bound for {to}, {why}. You'll laugh.",
    ],
    thing: "why you were going to {to}",
    replies: [
      r(
        "And how do you feel about it?",
        [
          "{why.1}.",
          "Ask me at {wayside}. That's where I generally decide. {why.1}.",
        ],
        [
          r(
            "Good luck to you.",
            "Thank you. I'd been hoping that somebody would say it. I'd have said it to myself, but it doesn't take.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I'd turn back.",
            "That's what {who2} said. And now I'll have to go on, out of spite. You've done me a favour.",
          ),
        ],
      ),
      r("It's a long walk.", [
        "It's the right length. Any shorter, and I'd get there still cross.",
        "It's not the length, it's the middle. There's about {few} hundred paces, by {wayside}, where you're not from anywhere.",
      ]),
      r("Rather you than me.", [
        "You're out here too, friend. Whatever we've got, you've caught it.",
        "I said that to a man once, on this very bit of road. And look.",
      ]),
    ],
  },
  {
    id: "r-moor",
    about: "road",
    when: (s, me) => out(me.kind) && (s.hour > 17 || s.hour < 8 ? 3 : 1.5),
    with: {
      saw: [
        "{few} people walking in a line, and none of them had a lamp",
        "a door, standing on the heather, with light round the edges",
        "a {beast} the size of a cart. It looked at me as if I owed it something",
        "my own footprints, coming the other way",
        "somebody sitting on {wayside}, and when I got there it was a post, and when I looked back it was somebody",
        "a table, laid for {few}. Hot. Nobody about",
        "a lantern, going up. Not up the hill. Up",
      ],
    },
    open: [
      "I'll walk by you a moment, if it's all the same. I saw something by {wayside}. {saw}.",
      "Don't leave the road past {wayside}. I did, on {when}. {saw}. I'm not joking.",
    ],
    thing: "what you saw out by {wayside}",
    replies: [
      r(
        "What did you do?",
        [
          "What you'd do. I said good evening, and walked at exactly the same speed as before for {few2} miles.",
          "I sang. {song}, all the verses. It's not that it helps. But it lets them know that you're somebody's.",
        ],
        [
          r("Did it answer?", "It knew the harmony."),
          r(
            "I'd have done the same.",
            "Would you? I've been thinking that I was a coward since {when}. That's a weight off.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("It was the fog.", [
        "I've met fog. Fog doesn't clear its throat.",
        "Very likely. You go and tell it that. It's just back there.",
      ]),
      r("I'd like to see that.", [
        "They all say so in the daylight. {who} said so. {who.He} takes the cart now, and sits in the middle.",
        "Then go slowly, by yourself, a bit before dark, and think about something you're sorry for. That's what I was doing.",
      ]),
    ],
  },
  {
    id: "r-compare",
    about: "road",
    when: (_, me) => out(me.kind) && 1.5,
    open: [
      "I've done this road {many} times. In Crosswind they tell me that I've gone cold, and in Leeward they tell me to stop shouting.",
      "You can tell what town you're nearer by who says good day. Nobody says it, you're near Leeward. Everybody says it and one of them's got your purse, that's Crosswind.",
      "Half my family's in one town and half's in the other, and the only time I get any peace is here, about by {wayside}.",
    ],
    thing: "the two towns",
    replies: [
      r(
        "Which do you like better?",
        [
          "Whichever I've just left. By {wayside} I've forgiven it, and by the time I'm there I'm homesick for the first one.",
          "Crosswind for {food}, Leeward for sleep. I've asked if they could be moved closer.",
        ],
        [
          r(
            "Perhaps you like the road.",
            "Well, now. {many} years, and it takes somebody at {wayside} to say so. Perhaps I do.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Pick one.",
            "I did. And then I picked the other. It's the picking that I'm good at.",
          ),
        ],
      ),
      r("How do I get into Leeward?", [
        "With a writ, or twenty silver, or a very good reason. I've tried all three, and they only like the first two.",
        "Stand up straight, have your money in your hand, and don't make the joke about the gate. They've heard it.",
      ]),
      r("I haven't decided yet.", [
        "Don't rush. Stand on the top of the rise and look at one, then the other. Everyone does. There's a flat bit there, worn by people not deciding.",
        "You will. One of them'll be rude to you in a way that suits you.",
      ]),
    ],
  },
  {
    id: "r-rider",
    about: "road",
    when: (_, me) => (me.kind === "rider" || me.kind === "horseman") && 3,
    with: {
      temper: [
        "She's afraid of puddles. Not water. Just puddles",
        "He only turns left without an argument, so I plan my life round it",
        "She bites people called {who.first}. I've no idea how she knows",
        "He sighs. All day. It's like riding my father",
        "She won't pass a {who.trade} without stopping. There's a story there, and she's not telling it",
        "He's {few} different horses, depending on who's watching",
        "She counts. If you say {few} miles and it's more, she stops where you said",
      ],
    },
    open: [
      "Whoa. You've stopped us at a good moment, the {coat} was about to have an opinion. {temper}.",
      "Mind the front end, and the back end. The middle's all right, that's me. {temper}.",
      "You like horses? Have this one. {temper}. No, I'd not part from this {coat} for {sum}. Well.",
    ],
    thing: "that {coat} horse of yours",
    replies: [
      r(
        "How long have you had it?",
        [
          "{many} years, on and off. Mostly off, to begin with.",
          "Since {when}. I was told that it was quiet. It was. It was planning.",
        ],
        [
          r(
            "What's its name?",
            "{surname}, after the man who sold it to me. I like to be able to shout at him.",
          ),
          r(
            "You love that animal.",
            "I do not. I just talk to it all day, and put my coat on it at night, and go without. That's only business.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("I prefer walking.", [
        "So does this one. It'd like us both to do it.",
        "You've never been rained on at a gallop. It's still rain. But it's got a bit of poetry in it.",
      ]),
      r(
        "Any advice for a new rider?",
        [
          "Look where you want to go, not at where you're going. It's not only for horses, that.",
          "Get down before you're asked to. And never let on that you're late. They can smell it on you, and they slow down.",
        ],
        undefined,
        { mood: 1 },
      ),
    ],
  },
  {
    id: "r-cart",
    about: "road",
    when: (_, me) => me.kind === "carter" && 3,
    with: {
      freight: [
        ["{many} chamber pots, nested", "They sing, on the hills"],
        [
          "a statue of somebody. Face down, for modesty",
          "His hand sticks out of the back. People shake it",
        ],
        [
          "{who}'s furniture, and {who.first} doesn't know yet",
          "I was told not to say. So I've not said it to {who.him}",
        ],
        [
          "onions. Just onions",
          "I've not cried since {season}. I've used it all up",
        ],
        [
          "a church organ, in {few} pieces and a bag of bits",
          "There's always bits left over. I've made a very small organ at home",
        ],
        [
          "{many} crates marked 'this way up', and they don't agree which way",
          "I've stopped looking. It only upsets me",
        ],
        [
          "one egg. It's a very important egg",
          "I'm paid {sum} if it gets there, and I've not breathed since {place}",
        ],
      ],
    },
    open: [
      "You'll have to walk alongside, she won't stand long. I've got {freight}.",
      "Ask me what's in the back. Go on, everybody does. {freight}.",
      "Steady, steady. There. If you hear a noise behind me, that's {freight}.",
    ],
    thing: "what you had in the cart",
    replies: [
      r("What's that like?", [
        "{freight.1}.",
        "You get used to it. {freight.1}. But you'd be surprised what you get used to, at this speed.",
      ]),
      r(
        "Is the road bad?",
        [
          "There's a hole by {wayside}, it's got a name. I've put {few} stones in it every week for years, and it's still hungry.",
          "It's better than it was. They sent a man to mend it. He's still there. He's part of it, now.",
        ],
        [
          r("What's the hole called?", "{who.first}. {who.He} knows why."),
          r(
            "I'll watch my feet.",
            "Watch the left side. If you hear it say '{few}', that's an echo. I hope it's an echo.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("Any room for one more?", [
        "There's always room. There's never springs. You'd be better off on foot by {wayside}, and so would I.",
        "Take one of the horses at the gate. They're there to be taken. I'd have you up here, but you'd talk, and she'd listen, and we'd be in a ditch.",
      ]),
    ],
  },
  {
    id: "r-robbers",
    about: "road",
    when: (_, me) => out(me.kind) && 1,
    with: {
      took: [
        "{who.his} shoes, and gave {who.him} theirs, which were better",
        "nothing, once they'd seen what there was. They gave {who.him} {sum}",
        "{who.his} {thing}, and wrote a receipt",
        "the horse, and the horse came back, and it had learned to bow",
        "{who.his} name. Just asked for it. {who.He}'s been uneasy ever since",
      ],
    },
    open: [
      "They stopped {who}, by {wayside}, {few} of them with scarves on. Took {took}.",
      "Keep your hands where I can see them. No offence. {who} was held up near {wayside}, and they took {took}.",
    ],
    thing: "the robbers by {wayside}",
    gist: "they held you up on the moor and took {took}",
    replies: [
      r(
        "Did anyone go after them?",
        [
          "The watch went as far as the edge of the town, and the Wardens went as far as the edge of theirs. There's a bit in the middle. That's where we live, you and me.",
          "{few2} men and a dog. They came back with {food}. I didn't ask.",
        ],
        [
          r(
            "I'll keep an eye out.",
            "I'd be glad of it. You look like someone a scarf would think twice about.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Perhaps I'm one of them.",
            "You've no scarf. It was the first thing I looked at. The second was your boots, and I'm still looking.",
          ),
        ],
      ),
      r("What do you carry that's worth taking?", [
        "My good name. They'd get about {sum} for it.",
        "{food}. And I'd fight for that. I want it known.",
      ]),
      r("It happens everywhere.", [
        "It does. In town they do it sitting down.",
        "That's true. Last time, it was a tax. They hadn't even the manners to jump out.",
      ]),
    ],
  },
  {
    id: "r-halfway",
    about: "road",
    when: (s, me) => out(me.kind) && s.way > 0.3 && s.way < 0.7 && 3,
    open: [
      "From just here you can see both. Crosswind's smoke goes up straight, and Leeward's goes sideways. {who} says that tells you everything.",
      "Every time I get to this bit, I stop and pretend to look at my boot. It's the view. I don't like the horses to know.",
      "This is the top of it. {many} years ago they fought a battle over this hill. There's nothing on it. That's how you can tell that it was a battle.",
    ],
    thing: "the view from the rise",
    replies: [
      r(
        "It makes you feel small.",
        [
          "Does it? It makes me feel the right size. It's in town I feel small.",
          "Good. I come up with something as big as a cart on my mind, and I get here and I couldn't find it if I tried.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Who won?",
        [
          "The sheep.",
          "They both put up a stone to say that they did. The stones have fallen over onto each other. It's quite touching.",
        ],
        [
          r("What was it about?", "Who had to look after the hill."),
          r(
            "Are there bones?",
            "Buttons. {who} found {few}. All the same. You couldn't tell which side they were from, and it upset {who.him} more than bones would.",
          ),
        ],
      ),
      r("I should keep moving.", [
        "You should. It's downhill either way from here. There's not many places that you can say that.",
        "They all say so. And then they stand here for a bit, like you're doing now.",
      ]),
    ],
  },
  {
    id: "r-song",
    about: "tale",
    when: (_, me) => out(me.kind) && 1,
    open: [
      "I've been singing {song} since {wayside}, and I've forgotten how it stops. I've been round it {many} times. Do you know the end?",
      "Do you know any songs? I've only {few}, and I've sung them all to that hill, and it's heard them.",
    ],
    thing: "your walking song",
    replies: [
      r(
        "It ends with a wedding.",
        [
          "Does it? I'd got {few2} people down a well. It'll take some doing, but I've a mile or two yet.",
          "Of course! They always do, or a drowning. I'll put in both. Thank you, I can go home now.",
        ],
        undefined,
        { mood: 1 },
      ),
      r("It ends when everybody leaves.", [
        "Ah. That's the tavern version.",
        "That's the truest thing I've heard since {place}. I'll have it carved on something.",
      ]),
      r("Try walking quietly.", [
        "I did. You can hear your own knees. They'd got a song too, and I liked it less.",
        "Out here? If you go quiet, it leans in.",
      ]),
    ],
  },
  {
    id: "r-town-road",
    about: "road",
    when: (_, me) => !out(me.kind) && 0.7,
    with: {
      heard: [
        "they salt their tea",
        "they count the stairs out loud",
        "nobody there has ever been told a joke all the way through",
        "you can be fined for a crooked hat",
        "they've got a word for every kind of door",
        "they bury people standing up, to save room",
        "they eat {food} for breakfast, and are proud of it",
      ],
    },
    open: [
      "Have you been over the moor to {othertown}? {who} says {heard}. {who.He}'s never been either.",
      "I nearly went to {othertown}, once. I got as far as {wayside}. {who} told me that {heard}, and I thought about that and turned round.",
    ],
    thing: "what they say about {othertown}",
    replies: [
      r(
        "It isn't true.",
        [
          "Isn't it? That's a shame. I'd been telling people.",
          "None of it? Not even about the {food}? You're taking away a good deal, you know, very quickly.",
        ],
        [
          r(
            "They say the same of you.",
            "Do they? What do they say? No. Is it the hats? It's the hats.",
          ),
          r(
            "Go and see for yourself.",
            "I might. I've {few} good years in these boots. I might just go as far as the rise, and look, and wave.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("It's worse than that.", [
        "I knew it! Wait till I tell {who}. What? What is it? Whisper.",
        "Don't. I've got a {kin.rel} there. Go on, though.",
      ]),
      r("I like it there.", [
        "Well, somebody has to. I suppose that's how they keep it going.",
        "Do you? What do you like? I'm asking. I've never met anyone who's gone past the rise and come back with something nice.",
      ]),
    ],
  },
  // The wild things of the hills (src/animals.ts) and what lies about there.
  {
    id: "r-deer",
    about: "road",
    when: (_, me) => (out(me.kind) ? 2 : 0.6),
    open: [
      "There's deer out past {wayside}. I counted {few}. Then one of them looked up, and I'd the feeling that it was counting me.",
      "Have you seen the deer? {who} walked right up to one, by {wayside}. It let {who.him} get as far as 'Hello'.",
    ],
    thing: "the deer by {wayside}",
    replies: [
      r("How close can you get?", [
        "Depends how you walk. Go bent low, and slowly, and don't want anything. It's the last bit that people can't do.",
        "Closer than you'd think, and never as close as you'd like. Leave the horse behind. They know what a horse means.",
      ]),
      r("They'd make a good stew.", [
        "That's what they say about you. They've got {few2} words, and one of them's for that.",
        "{who2} says so too. {who2} has been out after them for {many} years, and lives on {food}.",
      ]),
      r(
        "I like to watch them run.",
        [
          "All at once, and not a word said. I've never got {few2} people to leave a room like that.",
          "I do too. They go like something being poured. And then there's only the hill, and you, feeling like furniture.",
        ],
        undefined,
        { mood: 1 },
      ),
    ],
  },
  {
    id: "r-boar",
    about: "road",
    when: (_, me) => (out(me.kind) ? 2 : 0.6),
    open: [
      "Mind the woods by {wayside}. There's boar in there. {who} went in after mushrooms, and came out up a tree.",
      "I met a boar, on {when}, near {wayside}. We both stopped. We both thought about our lives.",
    ],
    thing: "the boar near {wayside}",
    replies: [
      r("What did you do?", [
        "I said that I was sorry. I don't know what for. It seemed to be what was wanted.",
        "Nothing. It's harder than it sounds. I did nothing for a good {few} minutes, and I've never been so tired.",
      ]),
      r("Pigs, that's all they are.", [
        "And {who2}'s a clerk, that's all. You'd still not want {who2.him} coming at you through the bracken.",
        "Go and tell them. I'll hold your things.",
      ]),
      r("I'll keep to the road.", [
        "Do. The boar think that it's ours. I'd not like to be there on the day that they ask to see something in writing.",
        "That's wise. It's dull, and it's wise. I find that they go about together.",
      ]),
    ],
  },
  {
    id: "r-fox",
    about: "road",
    when: (s, me) =>
      (out(me.kind) ? 1.6 : 0.7) * (s.hour > 17 || s.hour < 8 ? 2 : 1),
    open: [
      "A fox went by just now with somebody's glove. It'd got the look of a fox that already had the other one.",
      "There's a fox who sits by {wayside}, and watches who goes past. {who} nods to it. It's started nodding back.",
    ],
    thing: "that fox",
    replies: [
      r("Foxes are thieves.", [
        "They're honest ones. They've never once told me that it was for my own good.",
        "So's {who2}, and {who2.he} hasn't got the tail.",
      ]),
      r("What does it want?", [
        "Hens, mostly. After that, to be left alone. I've known people who wanted a good deal more, and were worse company.",
        "I asked it. It thought about it. Then it went off to see about something, and I felt that I'd been dismissed.",
      ]),
      r("I'd have followed it.", [
        "{who2} did, one time. Got shown {few} bramble bushes and a very cold stream, and was home by supper with no hat.",
        "You'd not have kept up. It isn't the speed. It's that they've somewhere to be.",
      ]),
    ],
  },
  // How to come up on them (src/hunt.ts), from people who have tried.
  {
    id: "r-hunt",
    about: "road",
    when: (_, me) => (out(me.kind) ? 2 : 0.8),
    open: [
      "{who} went out hunting, on {when}, by {wayside}. Came home with a cold and a very good description.",
      "You've the look of somebody who could use a bow. {who} has got one. The deer come out by {wayside} and watch {who.him} miss.",
    ],
    thing: "the hunting by {wayside}",
    replies: [
      r("What's the trick to it?", [
        "The wind. Keep it on your face. If it's on the back of your neck, then they've known about you since breakfast.",
        "Go low, and go slowly, and look at the ground. They write down everywhere that they've been. It's only that nobody reads it.",
        "Wait until it's side on to you, and put it in behind the shoulder. If you can't, then don't. That's {few2} years of {who2}'s advice, and I've saved you the stories.",
      ]),
      r("What's it worth?", [
        "Marta takes the meat, in the West Arcade. Wynn has the hides, and is particular about holes.",
        "A dinner, or a pair of antlers. {who2} sold {few2} of them and bought a hat. I'd have worn the antlers.",
      ]),
      r("I'd sooner leave them be.", [
        "So would they. You'd get on. There's plenty who go out there with a bow and come back having only sat down.",
        "Nobody'll think the less of you. The deer might even think a bit more.",
      ]),
      r("And the boar?", [
        "One arrow, and be sure of it. If you're not, then have somewhere to roll to.",
        "{who2} hurt one, and it took it personally. They'd both have been happier if {who2.he}'d stayed at home with {food}.",
      ]),
    ],
  },
  {
    id: "r-boulder",
    about: "road",
    when: (_, me) => (out(me.kind) ? 1.6 : 0.6),
    open: [
      "You see those great boulders, out on the hill? {who} says that giants threw them. I say, what at?",
      "I had my dinner on a boulder out by {wayside}. Warm as a loaf, on the sunny side. There were {few} rabbits waiting for me to finish.",
    ],
    thing: "the boulders on the hill",
    replies: [
      r("How did they get there?", [
        "Ice, says {who2}. Ice! I said that I'd seen ice, and it's never brought me anything.",
        "They came down off the mountain. Slowly, I hope. I walk under it {few2} times a week.",
      ]),
      r("There's a good view from the top.", [
        "You'd know. I go round things. It's a shorter life, going over them, but I can see that you'd have more to say.",
        "Is there? I got up on one, the summer that I was {few} and ten. The view was mostly of how I'd get down.",
      ]),
      r("A rock's a rock.", [
        "I used to think so. Then I sat on one for an afternoon with nothing to do. They're all different. It's people who start to look the same.",
        "Until it's in the dark, and it's got {who2} behind it, wanting to be a robber.",
      ]),
    ],
  },
];
