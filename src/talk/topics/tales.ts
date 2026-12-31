import { r, isGuard, type Topic } from "../scene";

// Riddles, tall stories, opinions and odd questions: the talk that is about
// nothing much, which is most of it.
const riddle = (
  id: string,
  ask: string[],
  answers: [say: string, right: boolean, answer: string[]][],
): Topic => ({
  id: "riddle-" + id,
  about: "tale",
  when: (_, me) => (me.temper === "merry" || me.temper === "sly" ? 1.6 : 0.8),
  open: ask,
  thing: "that riddle",
  replies: answers.map(([say, right, answer]) =>
    r(say, answer, undefined, right ? { mood: 1 } : {}),
  ),
});
export const tales: Topic[] = [
  riddle(
    "stairs",
    [
      "Here's one. I go up and I go down, and I never move. {who} got it in {few} days.",
      "Riddle for you. What goes from the cellar to the roof and hasn't taken a step? {who} is still walking about with it.",
    ],
    [
      [
        "The stairs.",
        true,
        [
          "Quick! {who} said 'a disappointed cat'. I liked that better, to be honest.",
          "The stairs. Of course you'd know, you never use them. That's {sum} I owe {kin}.",
        ],
      ],
      [
        "Smoke.",
        false,
        [
          "Smoke moves. It's all it does. No. It's the stairs. But I'll use smoke next time and be cleverer.",
          "Close. {who2} said that. It's stairs. You can both have half of nothing.",
        ],
      ],
      [
        "I give up.",
        false,
        [
          "After that long? The stairs! You're standing there with those boots, and you give up on stairs.",
          "Good. I like a person who knows when they're beaten. {who} went on for a week and got thin. It's stairs.",
        ],
      ],
    ],
  ),
  riddle(
    "name",
    [
      "What's yours, and I've got one, and other people wear it out? {who} says that there's no answer. There is.",
      "Tell me this. It belongs to you, and everyone uses it but you. I've had {many} people say 'my money'.",
    ],
    [
      [
        "My name.",
        true,
        [
          "Ha! And you've not told me yours, I notice. No, no. That's a riddle too. I'll have {who} work on it.",
          "Right. I've had mine {many2} years and I've barely touched it. {who} wears it out for me, up the stairs, at the top of {who.his} voice.",
        ],
      ],
      [
        "My coat.",
        false,
        [
          "Who's using your coat? You want to look into that. It's your name.",
          "Your name. But I saw {who} in somebody's coat by {place}. I'd go home and check.",
        ],
      ],
      [
        "My patience.",
        false,
        [
          "It's 'my name'. But I'm writing yours down.",
          "That's good. No, it's your name. But that's how {who} would've put it, and with that same face.",
        ],
      ],
    ],
  ),
  riddle(
    "hole",
    [
      "The more you take from it, the bigger it gets. Go on. {who} said 'my mother-in-law', and won't say why.",
      "What gets bigger when you take away from it? You've till that {beast} gets to the corner.",
    ],
    [
      [
        "A hole.",
        true,
        [
          "A hole! You've dug one. Everyone who gets that has dug one. {who} got it in a graveyard.",
          "Yes. I was going to say that you could keep the answer, but I don't know where you'd put it.",
        ],
      ],
      [
        "The tax.",
        false,
        [
          "Oh, that's better. That's much better. It's 'a hole', but I'm changing it.",
          "It's a hole. But I'll be telling that one at {place}, and I'll say it was {who} who said it, so that nobody comes looking for you.",
        ],
      ],
      [
        "Hunger.",
        false,
        [
          "No... well. No. It's a hole. You've made me sad with my own riddle. {who} never managed that.",
          "A hole, I was going to say. When did you last eat? {who} does {food}, by {place}. Go on.",
        ],
      ],
    ],
  ),
  riddle(
    "tomorrow",
    [
      "What's always coming and never gets here? And don't say {who}, everybody says {who}.",
      "I'll give you one that my grandfather gave me. It's always on its way, and nobody's ever met it.",
    ],
    [
      [
        "Tomorrow.",
        true,
        [
          "That's it. I asked {who}, and {who.he} said, 'I'll tell you tomorrow,' and I've never known if that was the answer or not.",
          "Tomorrow. I've {many} things I'm doing then. It's going to be a terrible shock if it ever turns up.",
        ],
      ],
      [
        "The rent I'm owed.",
        false,
        [
          "It's 'tomorrow'. But I can see that you've lived.",
          "Tomorrow. Though {who} would give you that. {who.He} once sent me a bill for the silence.",
        ],
      ],
      [
        "An honest guard.",
        false,
        [
          "Sh! It's 'tomorrow'. Say 'tomorrow', loudly. There's one just by {place}.",
          "That's very good, and we never said it. Tomorrow. 'Tomorrow!' There. Did he look round?",
        ],
      ],
    ],
  ),
  riddle(
    "shadow",
    [
      "What follows you about all day and runs off when it gets dark? {who} said 'my brother'.",
      "It's with you at noon, it's longer by supper, and at night it won't come out with you. What is it?",
    ],
    [
      [
        "My shadow.",
        true,
        [
          "It is. You've a good one, too. It's gone up that wall ahead of you, look, it knows the way.",
          "Yes. {who} thinks {who.his} has got thinner. I said, it's what it's standing on.",
        ],
      ],
      [
        "The watch.",
        false,
        [
          "Ha! No, a shadow. The watch don't get longer by supper. Wider.",
          "It's 'a shadow'. But if the watch follow you about all day, you'd best have {drink} and tell me why.",
        ],
      ],
      [
        "A dog.",
        false,
        [
          "A shadow. A dog'd come with you in the dark. That's the difference, isn't it? I've gone and made myself want a dog.",
          "Your shadow. {who} has a dog that's afraid of its own. They're a very sad thing to see on a sunny day.",
        ],
      ],
    ],
  ),
  riddle(
    "silence",
    [
      "Say its name and it's gone. {who} tried to tell me the answer, and spoiled it.",
      "What's so easily broken that you can do it just by saying what it is?",
    ],
    [
      [
        "Silence.",
        true,
        [
          "And there it goes. We'd a lovely one, by {place}, till {who} told us how nice it was.",
          "Right! Do you know, you're the first who's whispered it.",
        ],
      ],
      [
        "A promise.",
        false,
        [
          "It's silence. But a promise... no, you'd have to do something as well. Not much, though. {who} managed it lying down.",
          "Ooh. No. 'Silence.' Who promised you what? You needn't say. It's in the way that you said it.",
        ],
      ],
      [
        "...",
        true,
        [
          "Oh, that's clever. That's very clever. Nobody's ever done that. I'm going to go and do that to {who}.",
          "I see what you did. I see it. {many} years I've been asking that, and no one ever just answered.",
        ],
      ],
    ],
  ),
  {
    id: "y-grandfather",
    about: "tale",
    when: () => 1,
    with: {
      feat: [
        "ate a whole {beast} for a bet, and then the saddle, to be thorough",
        "talked his way out of the Watch Keep by boring them",
        "was struck by lightning {few} times and only ever complained about the noise",
        "crossed the river on {food}. Frozen. It was a bad winter",
        "won {who}'s grandmother in a game of dice, and lost her again, and she never noticed either",
        "invented the hat. Not all hats. But his one",
        "sat on a wasps' nest for a whole sermon, out of respect",
        "taught the old bell to say his name",
      ],
    },
    open: [
      "My grandfather {feat}. That's the family story. We've only got the one.",
      "You remind me of my grandfather. He {feat}. It's something about the chin.",
    ],
    thing: "your grandfather",
    replies: [
      r(
        "Did you know him?",
        [
          "I sat on his knee and he told me it. My grandmother was behind him shaking her head, very slowly, the whole time.",
          "A bit. He smelt of {food}. He'd say, 'Remember this,' and then he'd forget what it was, and we'd both try to remember that.",
        ],
        [
          r(
            "It's a good story.",
            "It's true, too. The bit about the chin.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What will they say about you?",
            "'{first} stood about by {place} talking to strangers.' I'd settle for that. I'd like there to be a {beast} in it.",
          ),
        ],
      ),
      r("Mine was duller.", [
        "They all are, to begin with. You've to help them along. Give him a {beast}. Nobody'll check.",
        "Then he was up to something. The dull ones always were.",
      ]),
      r(
        "I don't believe a word.",
        [
          "You're in good company. The magistrate didn't, either.",
          "Nor did my grandmother, and she was there.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "y-theory",
    about: "tale",
    when: (_, me) => (me.temper === "grand" ? 2 : 1),
    with: {
      idea: [
        [
          "pigeons are all the same pigeon, and it's very quick",
          "Have you ever seen it land in two places? Then you've not proved it isn't",
        ],
        [
          "stairs get steeper when nobody's on them",
          "They relax when you're stood on them. It's the weight. I've measured, but you see the difficulty",
        ],
        [
          "we're all a bit taller at night, and that's why beds feel short",
          "I marked the wall. I was up {few} hairs. {kin} says I was standing on the cat",
        ],
        [
          "everybody's born with {many} thousand words, and when you've used them, that's it",
          "I'm being careful. {who} must be nearly out",
        ],
        [
          "the moon's the lid of something",
          "And I'd not want to be here when it's done",
        ],
        [
          "cats own the houses and we pay them in fish",
          "Look who's asked to leave when there's company. It isn't the cat",
        ],
        [
          "there's only {few} faces, and they go round",
          "You've got the third one. It's a good one, it was {who}'s uncle's",
        ],
        [
          "left is heavier than right",
          "Pick up a {thing} in each hand. You see? You were already leaning",
        ],
      ],
    },
    open: [
      "I've got a theory. {idea}. I've told {many} people, and they all went quiet.",
      "Hear me out. {idea}. No, think about it.",
    ],
    thing: "your theory",
    replies: [
      r(
        "What's your proof?",
        [
          "{idea.1}.",
          "Nobody's ever asked for that. {idea.1}. There. I'd been saving it.",
        ],
        [
          r(
            "You've convinced me.",
            "Have I? Oh, no. Now there's two of us. I'd only just got used to it being me.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I need to sit down.",
            "So did {office}. He's still sitting. It was {day}.",
          ),
        ],
      ),
      r("Have you written it down?", [
        "{few2} copies. {who} has one, holding up a table. That's {few} more people than ever read the last one.",
        "I daren't. If it's written down, somebody'll build something out of it.",
      ]),
      r("Everybody knows that.", [
        "Do they? They might have said! I've been lying awake since {when}.",
        "Then why are we all just walking about?",
      ]),
    ],
  },
  {
    id: "y-rather",
    about: "tale",
    when: () => 1.1,
    with: {
      pair: [
        [
          "have {food} every day for ever",
          "never taste it again and always remember it",
        ],
        [
          "know what {who} says about you",
          "have {who} know what you say about {who.him}",
        ],
        [
          "fight one goose as big as a horse",
          "{many} horses as big as a goose",
        ],
        ["be {few} minutes late to everything", "{few} hours early"],
        ["sleep on a roof", "work in a cellar"],
        ["have a door you can't open", "a door you can't shut"],
        ["always say what you think", "never be asked"],
        ["lose your hat every day", "find somebody else's"],
      ],
    },
    open: [
      "Which would you rather, {pair}, or {pair.1}? It's caused {few2} arguments at {place} already.",
      "You look as if you'd give a straight answer. Would you sooner {pair}, or {pair.1}?",
    ],
    thing: "what you asked me, that 'would you rather'",
    replies: [
      r(
        "The first one.",
        [
          "Straight off! You didn't even blink. {who2} took {few2} days, and wanted to change it.",
          "That's what {kin} said, and I'll tell you what I told {kin.him}: you've not thought about winter.",
        ],
        [
          r(
            "What would you choose?",
            "Me? Oh, I only ask. I couldn't sleep if I'd chosen.",
          ),
          r(
            "I have. I still say the first.",
            "Then you know yourself. There's not many do. I'll put you down with the baker and the gravedigger.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("The second one.", [
        "Interesting. That's all the ones who've travelled. The ones who've stayed put say the other. I'm not saying that it means anything.",
        "Ah, no, wait, have you thought about the smell? Nobody ever thinks about the smell.",
      ]),
      r("Neither. That's a terrible question.", [
        "It is! And yet you'll be going up some wall tonight, and you'll think, 'The second. It'd be the second.'",
        "That makes {many} for 'neither'. It's winning. I'll have to add it.",
      ]),
    ],
  },
  {
    id: "y-small-joy",
    about: "self",
    when: (_, me) => (me.temper === "warm" ? 2 : 1),
    open: [
      "Do you know what's the best thing in the world? {joy}. I'll not be argued with.",
      "I was in a black mood till a while ago. Then there was {joy}, and now I can't find it anywhere.",
      "{who} says it's money. I say it's {joy}. We've been at it since {when}.",
    ],
    thing: "{joy}",
    replies: [
      r(
        "I'd say {joy2}.",
        [
          "Oh, that's good. That's very good. I'd forgotten that. Do you mind if I have both?",
          "Now you're only showing off. But yes.",
        ],
        [
          r(
            "Take them, they're free.",
            "They are, aren't they? Don't tell {office}.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I haven't had it for a while.",
            "No. You can tell, by how fast you said it. Well. It's still there. It isn't the sort of thing that moves.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("You're easily pleased.", [
        "I am. It took {many} years of practice. I used to need all sorts.",
        "I'm {age}. I've been hard to please, and it was no better, and I had to wear a ruff.",
      ]),
      r("I'm with {who.first}.", [
        "Then you'll both be very comfortable, and you won't know why you're looking out of the window.",
        "Have you got any? No, nor has {who.he}. That's always who says so.",
      ]),
    ],
  },
  {
    id: "y-nuisance",
    about: "self",
    when: (_, me) => (me.temper === "blunt" || me.temper === "gloomy" ? 2 : 1),
    open: [
      "There ought to be a law against {nuisance}. There's one against everything else.",
      "I can put up with a lot. I put up with {who}. But {nuisance}. I draw the line. I've drawn it, there, look, in chalk.",
      "That's {few} times today. {nuisance}. I'm not made of stone. I'm mostly {food}.",
    ],
    thing: "{nuisance}",
    replies: [
      r(
        "I can't stand it either.",
        [
          "I knew that I liked you. There's {few2} of us now. We should have a flag.",
          "Can't you? Then say so! Say it loudly! It's no good us all suffering in different streets.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "There are worse things.",
        [
          "Name one. No, a real one. {nuisance2}? ...All right. All right, that's worse. You've ruined my morning.",
          "There are, and they've all got {nuisance} in them somewhere, if you look.",
        ],
        [
          r(
            "Do you ever stop complaining?",
            "I had a day off in {season}. {who} came round to see if I was ill.",
          ),
          r(
            "I'll buy you {drink}.",
            "You will? Is it nearly warm, or properly warm? No. Listen to me. Thank you. Properly, thank you.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "I rather like it.",
        [
          "You don't. Nobody does. You're just saying that to have something to say. I do it myself.",
          "Then you're part of the trouble, and I'll ask you to stand over there.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "y-dream",
    about: "tale",
    when: () => 1,
    with: {
      dreamt: [
        "{who} was a {thing}, and nobody liked to mention it",
        "I was late for something, and when I got there it was me, and I'd left",
        "it was raining {food}, and I'd only a fork",
        "{place} had got up and gone, and there was a note",
        "I could fly, but only sideways",
        "my teeth were all somebody else's, and they wanted them back by {day}",
        "I was being chased by {office}, very slowly, and we'd stop now and then for {drink}",
      ],
    },
    open: [
      "I had a dream last night that {dreamt}. What d'you make of that?",
      "You were in my dream, I think. Somebody was. {dreamt}.",
    ],
    thing: "that dream of yours",
    replies: [
      r("It means change is coming.", [
        "That's what they always say. It's never 'you'll be fine, stay where you are'.",
        "Does it? I had some change coming. {who} owes me {sum}. That'll be it. That's a relief.",
      ]),
      r(
        "It means you ate too late.",
        [
          "{food}, just on the last bell. Is it as simple as that? I'd been going to apologise to people.",
          "You sound like {kin}. {kin.He}'s got no poetry in {kin.him}, but {kin.he} does sleep.",
        ],
        [
          r(
            "Eat something plainer.",
            "I tried that. I dreamt about bread. For {few} nights. It wasn't even doing anything.",
          ),
          r(
            "Finish the dream tonight.",
            "Can you do that? I'll have the {food} again, then, and take notes.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("I never dream.", [
        "You do. You just don't stay for the end. I can see that about you.",
        "That's sad. Or it's restful. I can't decide. What do you do in there all night?",
      ]),
    ],
  },
  {
    id: "y-lost-word",
    about: "tale",
    when: () => 0.8,
    with: {
      meaning: [
        "when you walk into a room and it's a different room from the one you meant",
        "the noise that a door makes when it's thinking about it",
        "the bit of {food} that you leave so as not to look greedy",
        "how you feel when somebody waves, and you wave, and it was for the person behind you",
        "the wrong side of a cold pillow",
        "being glad that somebody's come and also that they'll go",
        "the last stair, when it isn't there",
      ],
      term: [
        "'flobbert'",
        "'grindle'",
        "'an oswick'",
        "'to be thrummocked'",
        "'nethering'",
        "'a plumf'",
        "'quarrowing'",
        "'hobbledip'",
        "'snorrel'",
        "'wimbling'",
      ],
    },
    open: [
      "There should be a word for {meaning}. {who} and I have been trying since {when}.",
      "What d'you call it, {meaning}? There's a word. I had it at {place}, and I've put it down somewhere.",
    ],
    thing: "that word you were after",
    replies: [
      r(
        "How about {term}?",
        [
          "{term}. {term}! I'll take that to {who}. That's been in there all along, waiting for somebody to say it.",
          "Say it again? {term}. Yes. I had one of those only this morning, and now I can tell people.",
        ],
        [
          r(
            "I made it up.",
            "Somebody made them all up. It's just that it was a while ago, and they'd got a better hat.",
            undefined,
            { mood: 1 },
          ),
          r(
            "It's old Crosswind.",
            "Is it? You'd think I'd know. I'm quite old Crosswind myself.",
          ),
        ],
      ),
      r("There isn't one.", [
        "Then we've all been having it by ourselves, all this time, and thinking it was just us. That's a terrible thing.",
        "That's what {who} says. But {who.he} said it as if {who.he} knew what I meant. So there nearly is.",
      ]),
      r("'Life'.", [
        "Oh, very good. Sit down, have {drink}, you've clearly had a day.",
        "That's the word for most things, if you leave it long enough.",
      ]),
    ],
  },
  {
    id: "y-saint",
    about: "tale",
    when: (_, me) => !isGuard(me.kind) && 0.9,
    with: {
      did: [
        "stood in the weir for {many} days until it apologised",
        "gave away {few} coats, and none of them were hers",
        "was swallowed by a pike, and came out of it with a much better temper",
        "turned the bad bishop's wine into {food}. Hot. Down his front",
        "taught the bees to count, and that's why honey's in little rooms",
        "lifted the bell with one finger to look for her glove",
        "cured a {who.trade} of telling the truth",
        "forgave {many} people in one morning, and had to lie down",
      ],
    },
    open: [
      "It's {saint}'s day, near enough. {did}. We have {food} for it, and nobody knows why.",
      "By {saint}, you made me jump. You know the story? {did}.",
    ],
    thing: "the story of {saint}",
    replies: [
      r("What do people pray for?", [
        "Keys, if they've lost one. And patience, and they want that quickly.",
        "Rain, on the same day that the next one along is praying for none. {saint} has to live with that.",
      ]),
      r(
        "Did that really happen?",
        [
          "There's a window of it. You don't go putting a thing in glass if it's a lie. It's too expensive.",
          "It happened to somebody. They only pick the best one and give it all to them. It saves on statues.",
        ],
        [
          r(
            "I'd have liked to meet them.",
            "I don't know. I think that they'd be hard work at dinner.",
          ),
          r(
            "I'll light a candle.",
            "Will you? Put one up for {kin}. Say it's from {first}. Say that I'd have come, but I was talking.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("I don't hold with saints.", [
        "They'd not mind. They were none of them sure of it either, at the time.",
        "No? Well, don't stand under that one, then. It's only held on with a nail.",
      ]),
    ],
  },
  {
    id: "y-advice",
    about: "tale",
    when: (_, me) =>
      me.temper === "grand" || me.temper === "warm" ? 1.6 : 0.9,
    with: {
      wise: [
        [
          "never lend a {thing} to anyone called {who.first}",
          "I've had to buy {few}",
        ],
        [
          "if a door's open, knock. If it's shut, wait",
          "I don't know why. It's never once been wrong",
        ],
        ["eat the {food} first", "You never know who's coming"],
        [
          "always leave while they're still laughing",
          "I've been trying to for {many} years. I've never been able to get my coat on in time",
        ],
        [
          "don't trust a man who's kind to you and rude to the {who.trade}",
          "He's only being kind on purpose",
        ],
        ["say sorry before you know what for", "It saves about {few} hours"],
        [
          "pick up {nuisance} by the other end",
          "It doesn't work. But you've tried something, haven't you?",
        ],
        [
          "if you can't sleep, get up and be useful to somebody",
          "You'll be asleep before you've found your boots",
        ],
      ],
    },
    open: [
      "You're young enough to be told things. My advice is, {wise}.",
      "I've learned {few2} things in my life, and I've forgotten the others. {wise}.",
      "If {who} had listened to me, {who.he}'d not be where {who.he} is. I said to {who.him}, {wise}.",
    ],
    thing: "your advice",
    replies: [
      r(
        "Why's that?",
        ["{wise.1}.", "Ah. {wise.1}. I was hoping you'd ask."],
        [
          r(
            "I'll bear it in mind.",
            "They all say that. I can see it going past. But I've said it, so I can go home.",
          ),
          r(
            "What are the others?",
            "'Don't tell people the others.' That was one. That's how I lost them.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Here's mine. Look up more.",
        [
          "Up? What's up? Oh. Oh, isn't that... how long's that been there? {many2} years I've walked under that.",
          "That's good. That's short, too. I'll swap you.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "I didn't ask.",
        [
          "No. You never get the good ones by asking.",
          "Nobody does. That's what's wrong with everyone.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "y-invention",
    about: "tale",
    when: () => 0.9,
    with: {
      device: [
        [
          "a hat that wakes you",
          "It works. It's just that you've to be awake to put it on",
        ],
        ["a boat for stairs", "You go down once. It's a wonderful once"],
        [
          "a spoon with a hole in it, for soup you don't like",
          "I've sold {many}, and nobody will say whose cooking it's for",
        ],
        [
          "a chair that gets up when you do",
          "It followed {who} to {place}. {who.He}'d no idea till {who.he} stopped",
        ],
        [
          "a door that only opens for people you want",
          "It's shut now. I'm outside. That was hard to hear",
        ],
        [
          "shoes for walking on ceilings",
          "It's not the shoes that's the difficulty, it turns out",
        ],
        [
          "a clock that tells you what time you wish it was",
          "It says noon. It always says noon. I'd no idea",
        ],
        [
          "a lamp that sheds dark",
          "You'd be surprised who wants one. I was surprised by the hood",
        ],
      ],
    },
    open: [
      "I'm working on something. Don't tell anyone. {device}.",
      "You look as if you could keep quiet. I've invented {device}.",
    ],
    thing: "your invention",
    replies: [
      r(
        "Does it work?",
        ["{device.1}.", "Define 'work'. {device.1}."],
        [
          r(
            "I'd buy one.",
            "Would you? {sum}? No. No, I'd have to make another, and I've no idea how I did it.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Back to being a {trade.n}, then.",
            "That's what {kin} said, and in that voice. All right. But when they put up a statue, it'll be holding a {thing}.",
          ),
        ],
      ),
      r("Why?", [
        "Because nobody had. That's the only reason that there's anything.",
        "I asked myself that on {day}. By then I'd already bought the glue.",
      ]),
      r("What else have you made?", [
        "A mess, {kin} says. And {few} {trade.ware}. But they're only what I do when I can't think of anything.",
        "A machine for finding out if there's anyone behind you. It's a mirror. I was very put out when they told me.",
      ]),
    ],
  },
  {
    id: "y-collection",
    about: "self",
    when: () => 0.9,
    with: {
      set: [
        [
          "buttons that people have lost while running",
          "You can tell the ones who got away. They're cleaner",
        ],
        [
          "the last words of arguments",
          "'And another thing.' I've {many} of those. There never was another thing",
        ],
        [
          "{colour} stones. Only the ones that look back at you",
          "It's a small collection. I'm careful",
        ],
        ["corks", "Every one's a night I don't remember. It's a sort of diary"],
        [
          "bits of string too short to be any use",
          "I've a box for them. It's tied with string. That's a different string",
        ],
        [
          "names off old doors",
          "People leave, and the name stays. I say them, sometimes. So that they've been said",
        ],
        [
          "the lids of things",
          "I've no jars. {who} collects the jars. We've never got on",
        ],
      ],
    },
    open: [
      "Do you collect anything? I've got {set}. {many2}, last time I counted.",
      "Watch where you're putting your feet. I collect {set}, and there might be one.",
    ],
    thing: "your collection",
    replies: [
      r("What do you do with them?", [
        "Have them. That's the whole of it. {who} asked me that, and I asked what {who.he} did with {who.his} children.",
        "I get them out on {day}, and I put them in order. Then I look, and it's the wrong order. That's the evening gone. It's lovely.",
      ]),
      r(
        "Which is the best one?",
        [
          "{set.1}. But you can't have a favourite. They know.",
          "Come by {place} one evening. {set.1}. I can't describe it, you'd have to hold one.",
        ],
        [
          r(
            "I'll bring you one, if I find it.",
            "Would you? Nobody ever has. {many} years. I'd have to have a separate box.",
            undefined,
            { mood: 1 },
          ),
          r("I collect purses.", "Ha! ...You're not laughing."),
        ],
      ),
      r(
        "That's a bit sad.",
        [
          "Is it? You should see it with the lamp on.",
          "What have you got, then? No. Go on. What have you got at home, in a box? You see.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
];
