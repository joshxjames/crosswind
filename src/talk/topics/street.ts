import {
  isGuard,
  onRoad,
  r,
  type Person,
  type Scene,
  type Topic,
} from "../scene";

// More of what goes on: in the street, in the guardroom, on the road, and
// in people's heads.
const town = (s: Scene) => !s.road;
const local = (s: Scene, me: Person) =>
  !s.road && !isGuard(me.kind) && !onRoad(me.kind);
const guard = (weight: number) => (_: Scene, me: Person) =>
  isGuard(me.kind) && weight;
const out = (weight: number) => (_: Scene, me: Person) =>
  onRoad(me.kind) && weight;
export const street: Topic[] = [
  // ---- In the street ----
  {
    id: "st-pump",
    about: "news",
    when: town,
    open: [
      "The pump by {place} has started to sing. Only one note. {who} says it's a B, and {who2} says it's a leak.",
      "Have you heard the pump? It moans. {who} went out to comfort it, on {when}, before anybody told {who.him} what it was.",
    ],
    thing: "the pump that sings",
    gist: "you've been listening to the pump",
    replies: [
      r(
        "Can't somebody mend it?",
        [
          "{office} came and looked down it. Now there's two of them moaning.",
          "We had a man. He took it to bits, and he put it together again, and he had {few} bits over, and now it does harmony.",
        ],
        [
          r(
            "What did you do with the bits?",
            "They're on {who}'s mantelpiece. {who.He} says that they're listening.",
          ),
          r(
            "Leave it be.",
            "That's what {who.first} said. Half the street's in tune with it by now. The {beast}'s taken it up.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("I'd quite like that.", [
        "You'd like it once. Come back at {few} in the morning and tell me that you like it.",
        "Then you can have it. I'll help you to carry it. {who} has got a rope.",
      ]),
      r("Which is it, then?", [
        "It's a B. But don't tell {who.first}, {who.he}'s hard enough to live next to.",
        "I say it's grief. It's stood there {many} years, giving, and nobody's ever once asked how it was.",
      ]),
    ],
  },
  {
    id: "st-statue",
    about: "news",
    when: town,
    with: {
      odd: [
        "a hat. A good one. Nobody'll own to it",
        "{food}, on a plate, every {day}. It's gone by morning",
        "a moustache",
        "a letter, addressed to it. Nobody dares to open it",
        "a second head. It's a turnip. It's an improvement",
        "one boot, freshly blacked",
      ],
    },
    open: [
      "You know the statue near {place}? Somebody's given it {odd}.",
      "There's a crowd round the statue by {place}. {who} came by this morning, and it had {odd}.",
    ],
    thing: "the statue by {place}",
    replies: [
      r(
        "Whose statue is it?",
        [
          "It says on the bottom. {surname} the something. The something's worn off. {who} thinks 'Brave', and {who2} thinks 'Late'.",
          "Nobody's sure. He's pointing at {place2}. We looked there, and there's nothing, just another statue, pointing back.",
        ],
        [
          r(
            "Maybe they were friends.",
            "I'd never thought of that. All this time. I'm going to have to go and look at them both again.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Who has the time to do that?",
            "Somebody who can't sleep. That's {few} hundred of us, at a guess.",
          ),
        ],
      ),
      r("That's disrespectful.", [
        "Is it? It's the most attention that he's had in {many} years. I thought he looked pleased.",
        "That's what {office} said. He went to take it off, and people booed. He's never been booed before. He's quite shaken.",
      ]),
      r("I had nothing to do with it.", [
        "Nobody said you did. ...Now I'm wondering, though.",
        "No, you'd have done it higher up.",
      ]),
    ],
  },
  {
    id: "st-twins",
    about: "news",
    when: town,
    open: [
      "Did you know that there's two of {who}? I didn't. I've been talking to them for {few} years, and thinking {who.he} was moody.",
      "{who} turns out to be twins. It came out over {food}. They'd both reached for it.",
    ],
    thing: "{who.first} being twins",
    gist: "there are two of you",
    replies: [
      r(
        "How did nobody notice?",
        [
          "We thought that {who.he} was quick. You'd see {who.him} at {place}, and then you'd get to {place2}, and there {who.he} was.",
          "{who2} did notice. {who2.He} told us in {season}, and we made {who2.him} lie down.",
        ],
        [
          r(
            "Which one do you like better?",
            "The one who owes me {sum}. I've got to know that one really well.",
          ),
          r(
            "So who's the other one?",
            "They won't say. They looked at each other. I don't think that they've settled it.",
          ),
        ],
      ),
      r("That can't be true.", [
        "Ask {who.him}. And then ask {who.him} again.",
        "It's as true as I'm stood here. And there's only the one of me. I've checked.",
      ]),
      r(
        "It'd be useful, being two.",
        [
          "It would! One to go to work, and one to be asked how it went.",
          "I couldn't. I'd want the same bit of the {food}.",
        ],
        undefined,
        { mood: 1 },
      ),
    ],
  },
  {
    id: "st-school",
    about: "news",
    when: local,
    with: {
      lesson: [
        "that the world's a sort of cheese",
        "how to say 'I didn't do it' in {few} languages",
        "to count, but only up to {many}. She says that after that it's showing off",
        "that kings are made at {place}",
        "how to fall over without crying",
        "one word a week. This week it's 'however'",
      ],
    },
    open: [
      "They've got a new schoolmistress by {place}. {who}'s children came home and said they'd been taught {lesson}.",
      "I went past the school. She was teaching them {lesson}. I stopped to listen. I got told to sit up.",
    ],
    thing: "the new schoolmistress",
    replies: [
      r(
        "Is that wrong?",
        [
          "I don't know. That's what bothers me. I left at {few}, to hold a {beast}.",
          "{who} went to complain, and came out with a star on {who.his} coat. {who.He}'s still got it on.",
        ],
        [
          r(
            "You could go back.",
            "To school? At {age}? ...Do they still have the little chairs?",
            undefined,
            { mood: 1 },
          ),
          r(
            "What did they teach you?",
            "To hold a {beast}. I've never needed anything else.",
          ),
        ],
      ),
      r("She sounds good.", [
        "The children love her. They come home and correct us. {who} has had to stop saying 'ain't' in {who.his} own kitchen.",
        "She frightened the beadle. He'd only gone in to count the windows, and he had to stay till he'd finished his sum.",
      ]),
      r("I never went.", [
        "It doesn't show. Well. It shows in a good way, you ask things.",
        "What did you do instead? No, I can see. You did stairs.",
      ]),
    ],
  },
  {
    id: "st-auction",
    about: "news",
    when: local,
    open: [
      "They sold off {who}'s things, at {place}. {many} lots. I went for the {thing}. I came home with a {beast}, and I don't know how.",
      "Never scratch your nose at an auction. {who} did, on {when}. {who.He} owns a windmill.",
    ],
    thing: "that auction",
    replies: [
      r("Can you give it back?", [
        "I tried. They said, 'Going once.' I said, 'I'm going now.' It didn't help.",
        "You can sell it on. That's how they get you. {who2} went to sell a windmill, and came home with two.",
      ]),
      r(
        "What did it cost?",
        [
          "{sum}. And my {kin.rel}'s good opinion. I'd not had that long.",
          "I daren't add it up. It's on a bit of paper, folded small. It's inside another bit of paper.",
        ],
        [
          r("Was it worth it?", "Ask me when it's stopped looking at me."),
          r(
            "I'd have stayed at home.",
            "I'll do that. I'll stay at home and scratch my nose. I've got {few} days' worth saved up.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("Is anything left?", [
        "One {thing}, and a box marked 'Not to be opened by {who2}'. There's going to be blood over the box.",
        "The nails. They sold those as well, at the end. {who2} got them. {who2.He} says it's an investment.",
      ]),
    ],
  },
  {
    id: "st-rescue",
    about: "news",
    when: town,
    with: {
      stuck: [
        "a child on the roof of {place}",
        "a {beast} in a chimney",
        "{who} in a barrel",
        "the bishop's hat in the weathervane",
        "a bride in a window",
        "a {thing} on {office}'s head",
      ],
    },
    open: [
      "They had {stuck}, all morning. {many} people came to help. That was the trouble.",
      "You'll have missed it. They'd got {stuck}, and everybody had an idea, and they tried all of them at once.",
    ],
    thing: "that business with everybody helping",
    replies: [
      r(
        "How did it end?",
        [
          "It came loose by itself. It was embarrassing, really. We all stood there with our ropes.",
          "{who2} said 'please'. That's all. None of us had thought of it.",
        ],
        [
          r(
            "All's well, then.",
            "It is. But there's {few} people who'd taken their coats off for it, and never got to do anything. You can feel it, in the street.",
          ),
          r(
            "They should've sent for me.",
            "We don't know where you live. Nobody does. {who2} said to try looking up.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("What was your idea?", [
        "Butter. It's always my idea. One day it'll be the right one.",
        "I said to leave it till it got hungry. {who2} said that it wasn't that sort of problem.",
      ]),
      r("I'd have charged to watch.", [
        "{who2} did! {sum} for the front, and nothing at the back, only you had to say what you thought was happening.",
        "They did the food, anyway. There was {food} coming round by noon. I'm sorry that it's over.",
      ]),
    ],
  },
  {
    id: "st-list",
    about: "news",
    when: local,
    open: [
      "Somebody dropped a list by {place}. It says, 'Rope, {food}, {few} candles, say nothing to {who}.' It's all over the town by now.",
      "Did you lose a list? It was in the gutter near {place}. The last thing on it's '{who}, if there's time'.",
    ],
    thing: "that list in the gutter",
    gist: "you were on somebody's list",
    replies: [
      r(
        "Whose writing is it?",
        [
          "It's good writing. So it's not anybody from this street.",
          "{who2} says it's {who2.his} own, and {who2.he} can't remember writing it. {who2.He}'s sat down with it, to think.",
        ],
        [
          r(
            "Let me see it.",
            "I've not got it. {office} has got it. He's following it. He's as far as the {food}.",
          ),
          r(
            "It's a murder, or a party.",
            "That's what we thought! {who} has bought a new shirt. {who.He} says it'll do for either.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("Has {who.first} been told?", [
        "Only by {many} people. {who.He}'s gone in and moved the wardrobe.",
        "No. It says not to. We're all being very careful. We go quiet when {who.he} comes in, and {who.he}'s started to cry.",
      ]),
      r("It isn't mine.", [
        "That's what everybody says. But you said it fast.",
        "No? Only there was rope on it. I just thought. You've got the shoulders of somebody who buys rope.",
      ]),
    ],
  },
  {
    id: "st-swap",
    about: "news",
    when: local,
    open: [
      "{who} and {who2} have swapped houses. For a week, to see. That was in {season}. Neither of them'll go first.",
      "Have you seen {who}? {who.He}'s not at home. {who2} is. They swapped, and they're both pretending they like it.",
    ],
    thing: "that house swap",
    gist: "you swapped houses with {who2}, and want yours back",
    replies: [
      r(
        "Why did they do it?",
        [
          "Each of them said that the other had it easy. You could hear it through the wall, for {few} years. In the end it was the wall that gave up.",
          "It was over the view. {who.first} wanted to look at {place}. It turns out that what {who.he} liked looking at was {who.his} own front door.",
        ],
        [
          r(
            "Somebody should tell them both.",
            "I've thought of it. But then who'd I listen to of an evening?",
          ),
          r(
            "They'll sort it out.",
            "I expect so. They were each seen carrying a chair, on {day}, very late, in the direction you'd hope.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("Who got the better house?", [
        "Whoever's talking to you. They both say it. They say it with their teeth shut.",
        "{who.first} got the oven, and {who2.first} got the roof. So one's warm and one's dry.",
      ]),
      r("I haven't got a house.", [
        "Then you're the only one who's come out of this well.",
        "You could have {who2.first}'s. Nobody's sure whose it is, and there's {food} in.",
      ]),
    ],
  },
  {
    id: "st-portrait",
    about: "news",
    when: local,
    open: [
      "There's a painter come to {town}. He did {who}. It's very like. {who.He}'s asked if it could be less.",
      "{who} had {who.his} portrait done. {sum}, it cost. {who.He}'s hung it facing the wall, and now the wall looks worried.",
    ],
    thing: "{who.first}'s portrait",
    gist: "you've had your portrait done",
    replies: [
      r(
        "What's wrong with it?",
        [
          "Nothing. That's what's wrong. You look at it, and you think, 'Oh, {who.he} knows.'",
          "It's the eyes. They follow you round the room. The left one gets there first.",
        ],
        [
          r(
            "Would you have yours done?",
            "I'd want it from the back. That's my good side. I've been told so by {few} people, and none of them had been asked.",
          ),
          r(
            "Good painters are like that.",
            "Then I'd like a bad one. With a kind heart, and only the one brush.",
          ),
        ],
      ),
      r("Is he any good?", [
        "He did a {beast}, and the real one was jealous.",
        "He's quick. He did {who2} while {who2.he} was still saying no.",
      ]),
      r(
        "He'd never catch me.",
        [
          "He's got you. You're in the one of {place}. You're only little. You're on the roof.",
          "That's what {who2} said. {who2.He} ran the whole way round it, and it's called 'Study of {who2.first} running'.",
        ],
        undefined,
        { mood: 1 },
      ),
    ],
  },
  {
    id: "st-choir",
    about: "news",
    when: town,
    open: [
      "They want more voices for the choir, on {day}s. {who} went. {who.He} was asked to stand further off. Then to stand at {place}. {who.He}'s still in it, they say.",
      "The choir's doing {song}. All {many} verses. {who} has got a bit on {who.his} own, and {who.he}'s been practising it at the {beast}.",
    ],
    thing: "the choir",
    replies: [
      r(
        "Are they any good?",
        [
          "They're loud. If they all stop at the same time, we clap.",
          "They were, till they learned the words. Before that it was just like angels.",
        ],
        [
          r(
            "I might come and listen.",
            "Do. Sit near the back. Sit near the door. Sit near {othertown}.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Do you sing?",
            "I open and shut my mouth. I've been doing it for {few} years. I got a solo for it, once.",
          ),
        ],
      ),
      r("I only sing in the bath.", [
        "So does {who2}. It's that the bath is the pump. People mind.",
        "Then that's where to do it. I'm told there's a waiting list for the bath.",
      ]),
      r("I'd rather have quiet.", [
        "There's {few} minutes of it, after they've finished. It's lovely. You can hear people being grateful.",
        "Go up the Beacon, or a hill, or something. You're the climbing sort. It only gets as far as the second floor.",
      ]),
    ],
  },
  // ---- In the guardroom ----
  {
    id: "st-g-helmet",
    about: "work",
    when: guard(1.3),
    open: [
      "You can't hear a thing in these. I've been saying 'yes' to {who} since {when}, and I think that we might be engaged.",
      "I sneezed in it. Just before you came. I'll be living with that till {few} o'clock.",
    ],
    thing: "that helmet of yours",
    replies: [
      r(
        "Take it off, then.",
        [
          "It's {sum}, if I'm seen without it. And there's my hair. It's worse for morale than the enemy.",
          "It comes off on {day}. There's a bucket, and {few} men with a grip.",
        ],
        [
          r(
            "Does it at least keep you safe?",
            "From above. Everyone I've ever arrested was lower down than me. Until lately.",
          ),
          r(
            "I didn't quite catch that.",
            "Oh, very good. Say it again, and I'll pretend that I missed it.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "It suits you.",
        [
          "...Does it? Nobody's ever. It's only the issue one. I did polish it, though.",
          "Now I'm hot in here for another reason. Go on. Be off. Say it again, and then be off.",
        ],
        undefined,
        { mood: 1 },
      ),
      r("What do you do about an itch?", [
        "You think about something sadder. I think about {food}, gone cold.",
        "There's a wall by {place} with a rough bit. You'll see us, one at a time, walking past it very slowly.",
      ]),
    ],
  },
  {
    id: "st-g-dog",
    about: "law",
    when: guard(1.2),
    open: [
      "They want to give us dogs. {who} has had the one they're trying out for {few} days. It's arrested {who.him} twice.",
      "We'd a guard dog. {surname}, he was called. He was so good at it that he wouldn't let us in, either.",
    ],
    thing: "that guard dog",
    replies: [
      r("What happened to it?", [
        "He was promoted. He's got a cushion now, up at the hall. We salute.",
        "He made a friend. She's a {beast}. He lets her through without papers, and I haven't the heart.",
      ]),
      r(
        "I'm good with dogs.",
        [
          "Are you? What do you say to them? ...No, I'll need that in writing. We've been going at it with a {thing}.",
          "I'll bet you are. I'll bet that you've got something in your pocket for them, too. I didn't ask. I'm just looking at your pocket.",
        ],
        [
          r(
            "It's only {food}.",
            "Oh. ...Is there much? I'm not on till {few}, and I've not had any.",
          ),
          r(
            "I just like them.",
            "So do I. It's the best thing about them. It goes both ways, and nobody has to sign.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("You'd be better off with geese.", [
        "Don't joke. There's {few} geese at {place}, and I've never seen a thief go near. I've never been near myself.",
        "I put that in a report. It came back with a drawing of me on it, as a goose.",
      ]),
    ],
  },
  {
    id: "st-g-spot",
    about: "work",
    when: guard(1.3),
    open: [
      "This is my spot. This stone. I've worn it. {who} has got the one by {place}, and says that it's got a better lean, but it's got no view.",
      "I've stood here for {few} years. They moved me to {place}, once, for a week. I kept looking at it from there.",
    ],
    thing: "that spot you stand on",
    replies: [
      r("Do you never want to sit?", [
        "I dream about it. Not a chair. Just the bending.",
        "There's a trick. You lock the knees, and you lean on the spear, and you think of a cushion. Don't tell the thieves.",
      ]),
      r(
        "What do you see from here?",
        [
          "Feet. You'd be surprised. I could tell you who's in love, and who's in debt, and it's mostly the same boots.",
          "The same {many} people, going one way, and then the other. {who} goes past {few2} times a day. I don't think {who.he}'s got anywhere to go. I nod.",
        ],
        [
          r(
            "And what do my feet say?",
            "That you put them down as if they cost something. And that you've been somewhere there wasn't a street.",
          ),
          r(
            "It's good that you nod.",
            "It's not in the orders. It's not against them, either. I looked.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("Can I try it?", [
        "The spot? ...Quickly, then. There. You see? It sort of holds you. Now get off, I'm getting jealous.",
        "No. I'd only stand there wondering if it had liked you better.",
      ]),
    ],
  },
  {
    id: "st-g-suspect",
    about: "law",
    when: guard(1.3),
    with: {
      wanted: [
        "of medium height, unless crouching",
        "wearing a hood, or hair",
        "last seen 'above'",
        "answering to {surname}, or not answering",
        "with {few} arms, which I think is a slip of the pen",
        "who 'looked innocent'",
      ],
    },
    open: [
      "We're looking for a person {wanted}. That's all that it says. I've got {many} of them so far, and one's my {kin.rel}.",
      "Have you seen anybody {wanted}? No, nor me. It was {who} who did the description. {who.He} was under a table at the time.",
    ],
    thing: "whoever you were looking for",
    replies: [
      r("What did they do?", [
        "It doesn't say. It says, 'Again.' So we know that they've done it before.",
        "Took a {thing}. Left it somewhere else. Somebody had to climb up and get it, and that's the bit that's got people cross.",
      ]),
      r(
        "That could be anyone.",
        [
          "It's what I said. The sergeant said, 'Then start with anyone.' So. Good {part}. Where were you?",
          "I know. I looked in the mirror this morning, and I very nearly took myself in.",
        ],
        [
          r(
            "I was here, talking to you.",
            "That's good. That's very good. You'd be surprised how many people can't say that.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Asleep.",
            "Can anyone swear to it? ...No. Nobody ever can. We ought to do something about that.",
          ),
        ],
      ),
      r("They went that way.", [
        "Did they? That's {who}'s side. Oh, that's a weight off. I'll write, 'Went that way.'",
        "You pointed very quickly. I'm not saying anything. I'm just saying that you've got a quick arm.",
      ]),
    ],
  },
  {
    id: "st-g-pay",
    about: "self",
    when: guard(1.2),
    open: [
      "They pay us on {day}. That's what it says. It doesn't say which one.",
      "{sum} a week, less the boots, less the helmet, less the {thing}. I worked it out. I owe them.",
    ],
    thing: "your pay",
    replies: [
      r(
        "Then why do it?",
        [
          "My {kin.rel} did it, and got a pension. It was a {beast}. It's still going.",
          "I like it when somebody asks me the way. I stand up straight, and I tell them, and they go there. It works every time.",
        ],
        [
          r(
            "Which way to {place}?",
            "...You go down there, and it's on your left. You didn't need to ask that. You did that for me. Well. It's on your left.",
            undefined,
            { mood: 1 },
          ),
          r(
            "There are easier jobs.",
            "There are. {who} has got one. {who.He} counts eggs, and {who.he} looks terrible.",
          ),
        ],
      ),
      r("Some guards take bribes.", [
        "Do they? How much? I'm asking so that I can be shocked by the right amount.",
        "I was offered one, on {when}. {food}, in a cloth. I said no. I've not had a good night since.",
      ]),
      r("I could find you better work.", [
        "Doing what? ...No. No, don't say it. I've got a face that goes red.",
        "With you? I've seen you go up a wall. I get dizzy in these boots.",
      ]),
    ],
  },
  {
    id: "st-g-night",
    about: "self",
    when: (s, me) => isGuard(me.kind) && (s.hour > 19 || s.hour < 7) && 2.5,
    open: [
      "You start to see things, about now. I told a coat to move along. It was {few} minutes before I saw there was nobody in it.",
      "It's the long bit. Between the last drunk and the first baker. {who} and I play at guessing what the dark is.",
    ],
    thing: "that long night of yours",
    replies: [
      r("What's been the best guess?", [
        "I said, 'It's only the day with its eyes shut.' {who} didn't speak to me till dawn. {who.He} said that {who.he}'d been about to say it.",
        "{who} said, 'It's what's behind the scenery.' I've not enjoyed it so much, since.",
      ]),
      r(
        "Do you ever get scared?",
        [
          "Of you lot? No. Of the {beast}s at {place}? They come out, and they sit in a row, and they look.",
          "Only when it's quiet. And when it's not. There's a bit in between, that's all right.",
        ],
        [
          r(
            "I'll keep you company a minute.",
            "Will you? ...That's good of you. You needn't talk. It's just nice to have two shadows.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What was that noise?",
            "What noise? What noise? ...That's not kind. I'll be thinking about that noise till {few} o'clock.",
            undefined,
            { mood: -1 },
          ),
        ],
      ),
      r("I like the night.", [
        "I thought you might. You've got the boots for it.",
        "It likes you, too. I didn't see you till you were there. I'm paid to see you. Don't tell them.",
      ]),
    ],
  },
  // ---- On the road ----
  {
    id: "st-r-companion",
    about: "road",
    when: out(1.8),
    with: {
      with: [
        "a man who was carrying a door",
        "a woman who counted out loud, and wouldn't say what",
        "{few} nuns, singing {song}",
        "a boy who was looking for {othertown}. He'd come from there",
        "somebody dressed as a {beast}. We didn't speak of it",
        "a judge. He asked me what I thought, and wrote it down",
      ],
    },
    open: [
      "I walked with {with}, as far as {wayside}. Then I looked round, and I was on my own.",
      "You'll have passed them. {with}. We kept company for {few2} miles. I've got a good many questions now.",
    ],
    thing: "that company you had on the road",
    replies: [
      r("I didn't pass anyone.", [
        "Nobody? But there's only the one road. ...I'll walk a bit quicker, I think, for a while.",
        "No? Then they've gone off across the moor. In those shoes.",
      ]),
      r(
        "What did you talk about?",
        [
          "Whether you can walk off a bad mood, or if it just gets fitter.",
          "Nothing. It was the best conversation that I've had since {season}.",
        ],
        [
          r(
            "Did you get an answer?",
            "We got to {wayside}, and neither of us was cross. But that could have been the {food}.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I like walking alone.",
            "So do I. It's just that it's better if there's somebody to do it with.",
          ),
        ],
      ),
      r("You meet all sorts out here.", [
        "You do. I've met {many} sorts. I'd thought that there were about four.",
        "And you're one of them. I'll be telling the next one about you. 'Just stood there,' I'll say. 'With all that on.'",
      ]),
    ],
  },
  {
    id: "st-r-boots",
    about: "road",
    when: out(1.4),
    open: [
      "Don't look at my feet. The left one's all right. It's the right one that's been to {othertown} and back {few} times.",
      "You need {few} things for the road. Boots, {food}, and one good grudge. It's the grudge that gets you up the hill.",
    ],
    thing: "what you take on the road",
    replies: [
      r("What's your grudge?", [
        "{who}. {who.He} said I'd never make it past {wayside}. That was {many} years ago. I wave, every time, in case {who.he}'s looking.",
        "I've forgotten. It still works, though. I just get to the bottom of the hill, and I'm furious.",
      ]),
      r(
        "I'd take a map.",
        [
          "There's one road. If you need a map for it, you don't want a map, you want an aunt.",
          "I had a map. It had a sea monster on it, just by {wayside}. I went round, to be safe. It's a long way round.",
        ],
        [
          r(
            "Was it a good monster?",
            "Lovely. He'd got a little hat. I've got it up on the wall.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I go by the stars.",
            "Do you? It's only that they move. {who} went by the stars, and we had a letter from {who.him}. It was in another language.",
          ),
        ],
      ),
      r("A sword's more use.", [
        "You can't eat a sword. You can't sleep under it. I'll grant you that it's good for toast.",
        "It's heavy. {who} carried one, {few2} years, and the only thing it ever cut was {who.him}.",
      ]),
    ],
  },
  {
    id: "st-r-news",
    about: "news",
    when: out(1.6),
    open: [
      "They'll ask me for the news when I get to {to}. I haven't got any. Have you? I'll take anything. I'll take a rumour.",
      "What's happening back there? I've been out here so long I've started following the sheep.",
    ],
    thing: "news to take with you",
    replies: [
      r(
        "The guards are jumpy.",
        [
          "That's not news. That's {day}. But I'll say it as if it's just started.",
          "Good. That'll do me for the gate, and a bowl of {food}. I'll put a fire in it, to give it a middle.",
        ],
        [
          r(
            "Don't make things up.",
            "I won't. I'll just let them ask me if there was a fire, and look at my boots.",
          ),
          r(
            "Put a {beast} in it.",
            "Oh, you're good. A {beast} that wouldn't leave its master. They'll be crying before I've got my hat off.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("I make the news.", [
        "Do you? Then you're worth {sum} to me, at least. What are you doing on {day}?",
        "Ah. I thought that I knew the outline. I've told people about you. I made you taller. I hope you don't mind.",
      ]),
      r("Nothing ever happens.", [
        "'Nothing's happened.' No. No, that's strong. 'Nothing's happened, and they won't say why.' They'll love that.",
        "That's what they said there, about here. I'm carrying nothing in both directions, and I still can't get my breath.",
      ]),
    ],
  },
  {
    id: "st-r-home",
    about: "self",
    when: out(1.3),
    open: [
      "The best bit's when you can see it, and you're not there yet. {who} says it's the worst bit. {who.He} has got sore feet, and no poetry.",
      "I've got two houses. One in each. So I'm always {few} miles from home, whichever way I'm facing.",
    ],
    thing: "being nearly home",
    replies: [
      r(
        "Which one's home?",
        [
          "Whichever I've just left. It's been a trouble to me.",
          "Where the {beast} is. And I've got to say that I've lost track of the {beast}.",
        ],
        [
          r(
            "I've got the same trouble.",
            "Have you? What do you do? ...Keep moving. Yes. That's what I came up with, too.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Sell one.",
            "I'd only miss it. I'd have to buy it back, and then there's the money I'd need to earn for that, and I'd have to be on the road.",
          ),
        ],
      ),
      r("You're about halfway.", [
        "Don't tell me that. I'd got it down to a third. I'd got it down to a third, and a biscuit.",
        "Halfway's all right. It's the only place on the road where it's no worse to go on.",
      ]),
      r("Somebody waiting for you?", [
        "{kin}. {kin.He} won't be waiting. {kin.He}'ll be standing by the door, for no reason, in {kin.his} good apron.",
        "I hope so. I said {day}. I don't think that I said it loud enough.",
      ]),
    ],
  },
  // ---- In their heads ----
  {
    id: "st-forgot",
    about: "self",
    when: () => 1,
    open: [
      "I came out here for something. I had it when I left the house. {who} says to go back to where I first thought of it, but that was {othertown}.",
      "What was I doing? No, don't tell me. I'd got a {thing}. I haven't got it now. So I'm either on my way back, or I've been robbed.",
    ],
    thing: "whatever it was you'd forgotten",
    replies: [
      r("Was it {food}?", [
        "It's always partly {food}. But there was something under the {food}.",
        "No. But now it is. Well, that's that settled.",
      ]),
      r(
        "It'll come back to you.",
        [
          "It will. In the middle of the night, very loud, and then I'll have to go and do it.",
          "That's what I said to {who2}, about the {beast}. It did. It'd brought friends.",
        ],
        [
          r(
            "You could write things down.",
            "I do. I've got {few} notes in this pocket. Every one of them says, 'Look in the other pocket.'",
          ),
          r(
            "I forget things too.",
            "What do you forget? ...No? Gone? There. We should walk about together. We'd be no use, but we'd be company.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "You were going to buy me a drink.",
        [
          "Was I? That doesn't sound like me. But then, nor does forgetting.",
          "Ha! No. I'd have remembered that. I'd have been sad about it all morning.",
        ],
        undefined,
        { mood: 1 },
      ),
    ],
  },
  {
    id: "st-heaven",
    about: "tale",
    when: () => 0.9,
    with: {
      idea: [
        "it's this, only the stairs go down both ways",
        "it's one long {day}, and nobody's asked you for anything",
        "you get back every {thing} that you ever lost, in a big pile, and somebody helps you to look",
        "you're told how everything ended",
        "it's warm, and there's a dog, and you know its name",
        "you get to hear what people said after you'd left the room, and it's nice",
      ],
    },
    open: [
      "What do you think happens after? {who} thinks that {idea}. I said, 'That'd do me.'",
      "I had a thought, last night, about the hereafter. I think that {idea}. I'd like that to be written down somewhere.",
    ],
    thing: "what comes after",
    replies: [
      r(
        "I like that.",
        [
          "Do you? I've got others. In one of them it's all {food}, but {who2} says that's just hunger.",
          "It's yours. You can have it as well. That's the nice thing. There's no {sum} on it.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Nothing happens after.",
        [
          "Nothing. ...Well, that'd be a rest. I'd want a chair for it.",
          "{who2} says that, too, and {who2.he}'s the cheerfullest person I know. So there may be something in it.",
        ],
        [
          r(
            "That's why you do it now.",
            "Do what now? ...Oh. Oh, all of it. Yes. I've got the washing in. But after that.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I hope I'm wrong.",
            "So do I. I hope that you're ever so wrong, and I get to come up and say so.",
          ),
        ],
      ),
      r("I try not to think of it.", [
        "You can't have picked the best line of work for that, then. If it's what I think it is.",
        "Quite right. There's {food} to think of. I just get it when I'm stirring.",
      ]),
    ],
  },
  {
    id: "st-smell",
    about: "tale",
    when: () => 0.9,
    with: {
      two: [
        ["{food}", "being {few} years old, under a table"],
        ["wet dog", "my {kin.rel}, coming in from the rain"],
        ["new rope", "leaving"],
        ["snow, just before it comes", "being let off school"],
        ["hot iron", "the day that I met {who}"],
        ["old books", "a house I've never been in. I can't explain it"],
      ],
    },
    open: [
      "What's your favourite smell? Mine's {two}. It makes me think of {two.1}.",
      "I just had a smell of {two}, from somewhere. And I'm not here at all. I'm back at {two.1}. It'll wear off.",
    ],
    thing: "that smell you like",
    replies: [
      r(
        "Rain on a hot roof.",
        [
          "Oh, that's a good one. You'd have to be up there for it, mind. Nobody's ever told me that they'd been up there for it.",
          "Stone, or slate? It matters. {who2} says that slate smells of pennies.",
        ],
        [
          r(
            "Slate.",
            "I thought so. You've got a slate look. That's a compliment.",
          ),
          r(
            "You should come up some time.",
            "With this hip? ...Is there a stair? Would you go behind me?",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("Bread.", [
        "Everybody says bread. It's the only thing that this whole town agrees about, and we never vote on it.",
        "There you are, then. If {who} and the captain and you all like bread, I don't know what all the shouting's for.",
      ]),
      r("I don't notice smells.", [
        "In this street? In {season}? Then you've been blessed, and I'd keep quiet about it.",
        "Try. Shut your eyes. ...No, not that one, that's the {beast}. Behind that.",
      ]),
    ],
  },
  {
    id: "st-brave",
    about: "you",
    when: () => 0.9,
    open: [
      "Can I ask you something? Are you ever frightened? Only you don't look it, and I'd like to know how it's done.",
      "What's the bravest thing you've ever done? Mine was telling {who} about the {food}.",
    ],
    thing: "being brave",
    replies: [
      r(
        "I'm frightened all the time.",
        [
          "Are you? ...Oh, that's cheered me up no end. I thought it was only me.",
          "Then what's the face for? Is that just how it goes? I'm going to try it. How's this?",
        ],
        [
          r(
            "Stick your chin out more.",
            "Like that? {kin} is going to think that I've had a fall.",
            undefined,
            { mood: 1 },
          ),
          r(
            "You go anyway. That's all.",
            "You go anyway. I'll put that by the door. I'll look at it on {day}s, that's when I need it.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r("I jumped off something high.", [
        "On purpose? And did you know there'd be hay? ...You didn't know there'd be hay.",
        "I've done that. It was a step. But I'd not seen it.",
      ]),
      r(
        "Talking to strangers.",
        [
          "Go on! You? You do it very well. I'd never have known. You came straight up.",
          "It's harder than it looks, isn't it? They might say anything. I nearly said something myself.",
        ],
        undefined,
        { mood: 1 },
      ),
    ],
  },
  {
    id: "st-stranger-look",
    about: "you",
    when: () => 0.9,
    with: {
      like: [
        "somebody who's about to be somewhere else",
        "a person who's read the last page first",
        "my {kin.rel}, if {kin.he}'d been left out in the weather",
        "the one who did it, in a play",
        "a good dog that's been told something",
        "a locked door, with a light under it",
      ],
    },
    open: [
      "Do you know what you look like? You look like {like}. I don't mean anything by it.",
      "I said to {who}, when I saw you, 'There goes {like}.' {who.He} said, 'Don't stare.' So I've come round the front.",
    ],
    thing: "what you look like",
    replies: [
      r("Is that good?", [
        "It's better than what I said about {who2}. {who2.He} looks like a {thing}, and I told {who2.him}, and I'm glad I did.",
        "I should think so. I'd want to be looked at like that. I only get, 'Oh, it's you.'",
      ]),
      r(
        "And you look like trouble.",
        [
          "Me? ...Do I really? Would you say that again, when {kin} is here?",
          "That's this hat. It was my {kin.rel}'s, and {kin.he} was.",
        ],
        [
          r(
            "It's a good hat.",
            "It's {many} years old, and it's been in the river {few} times. It knows more than I do.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I meant it.",
            "I know. I'm having the best {part} I've had since {when}.",
          ),
        ],
      ),
      r("I hear that a lot.", [
        "Do you? In those words? Then it's true. Or we've all been to the same play.",
        "You can't. I only just thought of it. I was pleased with that.",
      ]),
    ],
  },
  {
    id: "st-gift",
    about: "tale",
    when: () => 0.9,
    open: [
      "What do you get somebody who's got everything? It's {who}'s birthday on {day}. Last year I gave {who.him} a {thing}, and {who.he} said, 'Oh. Another.'",
      "I've got to find a present by {day}. For my {kin.rel}. {kin.He} says that {kin.he} doesn't want anything. That's the worst thing they can say.",
    ],
    thing: "that present you had to find",
    replies: [
      r(
        "Something to eat.",
        [
          "{food}! Then it's gone by the evening, and there's nothing for {kin.him} to be polite about. You've done this before.",
          "I thought of that. But I'd have to carry it home, and I know what I'm like. It'd be a present of a cloth.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Your time.",
        [
          "My time? ...What would anybody do with it? I've never known, and it's mine.",
          "That's lovely. That's what I'll do. I'll go round, and I'll sit there. All day. I won't leave till it's dark.",
        ],
        [
          r(
            "Perhaps not all day.",
            "No. You're right. I'll go round, and I'll sit there till just before they'd like me to go. That's the real present.",
            undefined,
            { mood: 1 },
          ),
          r(
            "And bring {food}.",
            "It's {food} with you, isn't it, at the bottom of everything? I'm the same.",
          ),
        ],
      ),
      r("Nothing, if they said nothing.", [
        "You've never been married. You can always tell.",
        "I did that, the year before last. I got {drink} on my birthday. It was the one from the year before. It'd still got my label on it.",
      ]),
    ],
  },
  {
    id: "st-argue",
    about: "tale",
    when: () => 0.9,
    with: {
      over: [
        [
          "whether a hole's got a colour",
          "it's the colour of whatever you've lost in it",
        ],
        [
          "which came first, the stool or the table",
          "somebody had to stand up to find out",
        ],
        [
          "if a boat's still the same boat when you've mended all of it",
          "it depends who's got the bill",
        ],
        [
          "whether fish know that they're wet",
          "ask an eel. It'll avoid the question",
        ],
        ["how many is 'a few'", "it's {few}. Everyone knows that it's {few}"],
        [
          "if you can be homesick for somewhere you've never been",
          "you can. I had it on {when}, badly",
        ],
      ],
    },
    open: [
      "{who} and I have been at it since {when}, over {over}. I say, {over.1}. What do you say?",
      "Settle something. It's about {over}. I say that {over.1}, and {who} threw a {thing}.",
    ],
    thing: "that argument about nothing",
    replies: [
      r(
        "I think you're right.",
        [
          "Ha! Would you say that to {who}? Slowly? I'd like to watch {who.his} ears.",
          "Do you? That's {few} for me now, and {few2} against. I'm not counting the {beast}.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "I think {who.first}'s right.",
        [
          "You haven't even heard what {who.he} says. ...No, that's fair. Nor have I.",
          "Then you're in with a bad lot. There's {who2} on that side. {who2.He} thinks that the moon's a lid.",
        ],
        [
          r(
            "Isn't it?",
            "Don't. Don't you start. I had an hour of that. What does {who2.he} think's in it?",
            undefined,
            { mood: 1 },
          ),
          r(
            "I just don't like shouting.",
            "Oh, nobody's shouting. That's just how we get heard over each other.",
          ),
        ],
      ),
      r("Does it matter?", [
        "Not a bit. That's why it's so good. If it mattered, we'd have to be careful.",
        "It keeps us off {trade.bane}. If it wasn't for this, we'd have to talk about {trade.bane}.",
      ]),
    ],
  },
];
