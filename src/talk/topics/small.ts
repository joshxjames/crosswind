import {
  isGuard,
  onRoad,
  r,
  type Person,
  type Scene,
  type Topic,
} from "../scene";

// More of the everyday: the road as it looks to those who stay at home, the
// law as it looks from underneath, and people on the subject of themselves.
const local = (weight: number) => (s: Scene, me: Person) =>
  !s.road && !isGuard(me.kind) && !onRoad(me.kind) && weight;
export const small: Topic[] = [
  // ---- The road, from the doorstep ----
  {
    id: "s-carts",
    about: "road",
    when: local(0.9),
    open: [
      "The carts from {othertown} are late. {who} says that it's the ford, and {who2} says it's the inn. It's always the inn.",
      "You can tell a {othertown} cart by the sound. The wheels argue. {who} can pick one out from {few} streets away.",
    ],
    thing: "the {othertown} carts",
    replies: [
      r(
        "What do they bring?",
        [
          "{many} sacks of what we asked for, and one of something we didn't. Last time it was {food}. Nobody's ever owned up to it.",
          "Salt, slate, and gossip. The gossip gets here first. It rides on the front.",
        ],
        [
          r(
            "And what goes back?",
            "Pepper, cloth, and {who}'s {kin.rel}, who only came for {few} days. That was in {season}.",
          ),
          r(
            "I might have passed one.",
            "Was the carter singing? If the carter's singing, that's ours, and there's {drink} gone out of a barrel.",
          ),
        ],
      ),
      r(
        "Why not go and fetch it yourselves?",
        [
          "We did, one year. {who} led it. They came back with {few2} fewer hats, and a tent.",
          "That's what {office} said. We gave him a cart. He's still thinking about which end to stand at.",
        ],
      ),
      r(
        "I like the quiet out there.",
        [
          "Do you? I tried it. I could hear my own ears. I came home and stood next to {who} for an hour.",
          "Then you haven't met the wind. It's got one story, and it tells it to you all the way to {wayside}.",
        ],
      ),
    ],
  },
  {
    id: "s-robbers",
    about: "road",
    when: local(0.8),
    open: [
      "They say there's a robber out by {wayside}. {who} ran into him. The robber only said good {part}, but {who} gave him {sum} out of nerves.",
      "Is there anybody bad on the road, this week? {who} is going over on {day}, and I said that I'd ask someone with a sword.",
    ],
    thing: "the robber on the road",
    replies: [
      r(
        "I've not met one.",
        [
          "No, well, you wouldn't. They'd see you coming, and decide to be shepherds.",
          "Then either there isn't one, or it's you. You'd say, wouldn't you? {who} would like to know what to wear.",
        ],
      ),
      r(
        "Tell {who.him} to take company.",
        [
          "{who.He}'s taking a {beast}. It's better than people. It doesn't run off, and it doesn't say, 'Did you hear that?'",
          "I said so. {who.He} said, 'Who?' and looked at me, and I found that I had to be at {place}.",
        ],
        [
          r(
            "You could go.",
            "I could. I've got the boots. It's only my knees that vote against it, and there's two of them.",
          ),
          r(
            "A {beast}'s a good choice.",
            "It is. It bit {who2} on {when}, and nobody'd even asked it to.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "There's worse in town.",
        [
          "There is. But I know where they all live. I've had {food} with most of them.",
          "Don't I know it. The ones out there want your purse. Here they want {few} copies of a form first.",
        ],
      ),
    ],
  },
  {
    id: "s-inn",
    about: "road",
    when: local(0.7),
    with: {
      inn: [
        "The Crooked Mile",
        "The Half a Horse",
        "The Traveller's Regret",
        "The Other Inn",
        "The Dry Boot",
        "The Last Pie",
      ],
    },
    open: [
      "If you're on the road, there used to be an inn by {wayside}. {inn}, it was called. {who} was born in it, between the soup and the pudding.",
      "They ought to build {inn} up again, out by {wayside}. {who} still walks out there of a {day}, and stands where the bar was.",
    ],
    thing: "{inn}",
    replies: [
      r(
        "What happened to it?",
        [
          "It got too popular. Nobody would go on to the other end. They found {many} people in there who'd been due in {othertown} since {season}.",
          "The landlord lost it at cards, to a man who lost it to a {beast}. After that nobody could get served.",
        ],
        [
          r(
            "What was the ale like?",
            "Thin. But by then you'd walked {few} miles for it, so it was the best that you'd ever had.",
          ),
          r(
            "Somebody should open it again.",
            "{who} has got the sign. It's in {who.his} bedroom. {who.He} says it's to keep the draught out.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "I could do with an inn out there.",
        [
          "Everyone could. {who} says you can still smell {food}, if the wind's right. It isn't there. But you walk faster.",
          "Take {food}, and sit on the step. The step's still there. You'll find you nod to people.",
        ],
      ),
      r(
        "I don't stop on the road.",
        [
          "No. You've got that look. It's a pity. All the best things I ever saw, I saw because of a stone in my boot.",
          "Then you've never been properly rained on. {who} met {who.his} whole family like that.",
        ],
      ),
    ],
  },
  {
    id: "s-horizon",
    about: "road",
    when: local(0.8),
    open: [
      "From the top of my stairs you can see the road go over the moor. I look at it every {part}. {who} asked me what I was waiting for, and I'd never thought of it like that.",
      "How far have you been? Really been? I've been to {wayside}. I touched it, and came home for {food}.",
    ],
    thing: "how far you'd like to go",
    replies: [
      r(
        "Further than I meant to.",
        [
          "That's how it gets you, {who} says. One hill, and then you want to see what's upset the next one.",
          "And were there people? At the far end? Were they like us? ...I hoped they'd be a bit taller.",
        ],
        [
          r(
            "They ask me that about here.",
            "Do they? What do you tell them? Did you mention {place}? Did you mention me?",
            undefined,
            { mood: 1 },
          ),
          r(
            "They're the same as here.",
            "All of them? Even the {trade.n}? There's another one of me out there, then. I hope they're getting more sleep.",
          ),
        ],
      ),
      r(
        "You should go one day.",
        [
          "I've got a stick for it. I bought it {few2} years ago. It's a very good stick. It's holding up the beans.",
          "One day. I like that one. It's got no number on it. {who} keeps trying to put one on it for me.",
        ],
      ),
      r(
        "It's better from up there.",
        [
          "From the stairs? You're not wrong. From there it's got no mud in it.",
          "Is that where you go? Up? I've seen somebody against the sky, by {place}. I waved. I don't think that it was a chimney.",
        ],
      ),
    ],
  },
  // ---- The law, from underneath ----
  {
    id: "s-notice",
    about: "law",
    when: local(1),
    with: {
      ban: [
        "whistling after dark",
        "more than {few} people on any one step",
        "geese in hats",
        "leaning",
        "selling {food} from a window",
        "looking up without a reason",
        "ladders on {day}",
        "running, except from fires",
      ],
    },
    open: [
      "Have you read the new notice at {place}? No {ban}. {who} did it twice before {who.he} could finish reading.",
      "They've made a law against {ban}. It was {office}'s idea. {who} says that you can guess what happened to him.",
    ],
    thing: "that new law",
    replies: [
      r(
        "Will anybody keep to it?",
        [
          "Everybody will, till {day}. Then somebody'll forget, and then it'll be a thing that we used to have.",
          "{who} is keeping to it loudly. {who.He} goes up to guards, and doesn't do it at them.",
        ],
        [
          r(
            "What's the fine?",
            "{sum}, or {few2} hours of helping them to put up notices. That's how they get them all up.",
          ),
          r(
            "That's the way to do it.",
            "It is. There were {many} of them not doing it outside the clerk's window by nightfall. You could've heard it from {place2}.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "There must be a reason.",
        [
          "There always is. It's called {who}, and {who.he} lives by {whohome}.",
          "They wrote it at the bottom, very small. I had to get right up to it. It said, 'Because.'",
        ],
      ),
      r(
        "I never read notices.",
        [
          "Nor did I, till I was one. '{first} {surnamed}, {trade.n}, to move that {thing}.' It was up for {few} weeks. I got quite fond of it.",
          "Wise. {who} read them all, in order, and now {who.he} only goes out with a {beast} and a witness.",
        ],
      ),
    ],
  },
  {
    id: "s-cell",
    about: "law",
    when: local(0.9),
    open: [
      "I spent a night in the cells, on {when}. They'd mixed me up with {who}. I didn't say anything. I wanted to see what {who.he}'d done.",
      "{who} got let out this morning. {few} days, for {trade.bane}. That's what it said on the sheet. I said, 'You can't be locked up for that.' {who.He} said, 'That's what I said.'",
    ],
    thing: "that night in the cells",
    replies: [
      r(
        "What's it like in there?",
        [
          "Dry. That surprised me. There's a list on the wall of everyone who's been in, and somebody's gone down it correcting the spelling.",
          "You can hear the guards playing cards. They're terrible. {who} was shouting advice through the bars, and got an extra day.",
        ],
        [
          r(
            "Any way out?",
            "There's a drain, and there's {who}'s cousin. The drain's more reliable. You didn't hear that from anyone with my nose.",
          ),
          r(
            "How was the food?",
            "It was {food}. It was better than at home. I've had to be very careful who I say that to.",
          ),
        ],
      ),
      r(
        "That isn't justice.",
        [
          "No. It's only its {kin.rel}. It's got the same coat on.",
          "It's what's left when justice has gone home for {food}. {who} says that we should follow it, and see where it lives.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Serves you all right.",
        [
          "That's what {office} said, only he'd got a hat for it.",
          "Well, there's {who}'s mother's opinion. I'd not thought to hear it from somebody with your boots.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "s-tax",
    about: "law",
    when: local(0.9),
    with: {
      on: [
        "doorsteps",
        "second helpings",
        "windows that open",
        "beards",
        "anything with {few} legs",
        "echoes",
        "names longer than {few} letters",
        "chimneys that smoke",
      ],
    },
    open: [
      "There's a tax coming in on {on}. {who} has started hiding {who.his} under a sheet.",
      "They were round this morning, counting {on}. It'll be a tax by {day}. It's never just that they like counting.",
    ],
    thing: "the tax on {on}",
    replies: [
      r(
        "How much?",
        [
          "{sum}, and {sum2} if you ask how much.",
          "They haven't said. That's how you know. If it was a little they'd have had a man with a trumpet.",
        ],
      ),
      r(
        "What do they spend it on?",
        [
          "The man who does the counting. He's got {few} children, and they all count.",
          "Boots. For the guards. It's so that they can come round and collect it.",
        ],
        [
          r(
            "Somebody should say something.",
            "{who2} did. They taxed that, too. It was by the word, and {who2.he} was {many} words in before anyone told {who2.him}.",
          ),
          r(
            "I know where they keep the money.",
            "Do you? ...I'm looking over there. I'm looking at that {beast}. If you were to go on talking, I couldn't stop you.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "I don't pay tax.",
        [
          "Don't you? How do you... No. Don't tell me. I've got one of those faces that tells people things.",
          "I thought that there was something. You stand very straight, for a person from round here.",
        ],
      ),
    ],
  },
  {
    id: "s-captain",
    about: "law",
    when: local(0.8),
    open: [
      "Do you know who really runs this place? It isn't the captain. It isn't {office}, either. It's {who}. Nothing moves till {who.he}'s had {who.his} {food}.",
      "I've worked out who's in charge here. I drew it all on a {thing}, with arrows. They all go to {place}, and then they stop.",
    ],
    thing: "who's really in charge",
    replies: [
      r(
        "Go on.",
        [
          "Think about it. Who do the guards ask, when they're lost? Who's got the only key to {place}? Who was here before the clock? {who.first}. It's always been {who.first}.",
          "It goes like this. The guards do what the captain says, and the captain does what his boots say, and {who} mends the boots.",
        ],
        [
          r(
            "Does {who.he} know?",
            "{who.He} hasn't the faintest idea. That's why it works. For heaven's sake don't tell {who.him}.",
          ),
          r(
            "And who tells {who.first}?",
            "...I hadn't got to that. I'll need a bigger {thing}.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Nobody's in charge.",
        [
          "That's what {who2} thinks. {who2.He} says that if you took everyone out it'd go on doing just the same, only quieter.",
          "Hush! If that gets about, they'll all want a turn.",
        ],
      ),
      r(
        "Whoever has the money.",
        [
          "That's {who2}, then, this week. It was {who} last week. It's the same {sum}, it just goes round.",
          "You'd think so. But I've seen a man with a hundred silver wait outside {who}'s in the rain, because {who.he} was asleep.",
        ],
      ),
    ],
  },
  // ---- Themselves ----
  {
    id: "s-young",
    about: "self",
    when: () => 0.9,
    open: [
      "When I was small I wanted to be a {who.trade}. Then I met {who}, who is one, and {who.he} said, 'I wanted to be a {trade.n}.' We stood there a good while.",
      "I had it all planned, once. By {age} I'd have a house by {place}, and a {beast}. I've got the {beast}.",
    ],
    thing: "what you wanted to be when you were small",
    replies: [
      r(
        "It's not too late.",
        [
          "That's what's worrying. If it was too late I could sit down.",
          "{kin} says that. {kin.He} took up the drum at {age}. So there's something to be said for too late.",
        ],
      ),
      r(
        "Are you happy with it?",
        [
          "I'm happy at about {few} in the afternoon. It comes over the roof and it stays for {few2} minutes. I try to be standing in it.",
          "Nobody's asked me that since {who}, on {when}, and {who.he} was only trying to get past.",
        ],
        [
          r(
            "And the rest of the time?",
            "The rest of the time I'm looking forward to it, or I've just had it. When you add it up, it's most of a day.",
            undefined,
            { mood: 1 },
          ),
          r(
            "That isn't an answer.",
            "No. But it's a nice one, isn't it? I've been keeping it for somebody.",
          ),
        ],
      ),
      r(
        "I never had a plan.",
        [
          "It shows. No, I mean it kindly. You look like somebody who's never been late.",
          "Then nothing's ever gone wrong for you. I envy that. Mine goes wrong every {day}, and I've got to write it all out again.",
        ],
      ),
    ],
  },
  {
    id: "s-good-at",
    about: "self",
    when: () => 0.9,
    with: {
      skill: [
        ["whistle through my ears", "It isn't loud. But it's in tune"],
        ["tell what somebody had for supper, by their walk", "You had {food}"],
        ["fall off anything, and land the right way up", "I've done {place}. Twice"],
        ["guess how many beans there are in a jar", "They've stopped letting me near the jar"],
        ["sleep standing up", "I'm not doing it now. I'd tell you"],
        ["get any {beast} to look guilty", "It's in the eyebrows"],
        ["remember every {day} that there's ever been", "It was raining, on most of them"],
        ["fold a tablecloth in the dark", "It's never once come up"],
      ],
    },
    open: [
      "Everybody's good at one thing. {who} can hold {who.his} breath. I can {skill}. {skill.1}.",
      "Do you know what I can do? I can {skill}. {skill.1}. Nobody ever asks.",
    ],
    thing: "what you're good at",
    replies: [
      r(
        "Show me.",
        [
          "What, here? In front of {place}? I'd want {drink} first, and somebody to hold the {thing}.",
          "Now? ...There. Did you see it? No? That's how good I am.",
        ],
        [
          r(
            "Do it again.",
            "You can't do it twice. It's like {food}. The second one's only to be polite.",
          ),
          r(
            "I'm impressed.",
            "You are, aren't you? Oh, that's worth {sum}. I'm going to be unbearable about it at home.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "What's the use of it?",
        [
          "That's what {kin} says. And I say, what's the use of a sunset? And {kin.he} says that you can dry washing in one.",
          "None at all. That's what I like about it. Everything else that I've got, somebody wants to borrow.",
        ],
      ),
      r(
        "I can climb.",
        [
          "Up? Or do you do down as well? It's the ones who can do both that I admire.",
          "Can you! That's a proper one. That's going to be more use than mine, on the day.",
        ],
      ),
    ],
  },
  {
    id: "s-worry",
    about: "self",
    when: () => 0.9,
    with: {
      worry: [
        "I left the door open, on {when}, and I've never found out what came in",
        "{who} smiled at me this morning, and {who.he} doesn't",
        "I've had the same {thing} for {many} years, and I don't know whose it is",
        "I said 'you too' to {office}, and he'd only told me his name",
        "I'm the only one at {place} who doesn't know what we were all laughing at",
        "I've started to sound like my {kin.rel}",
        "my {beast} knows something",
      ],
    },
    open: [
      "I'll tell you what keeps me up at night. {worry}.",
      "It's nothing. It's only that {worry}. Apart from that I'm very well.",
    ],
    thing: "what was keeping you up at night",
    replies: [
      r(
        "It's probably nothing.",
        [
          "It's always probably nothing. It was probably nothing with {who2}, and now look at {who2.his} fence.",
          "That's kind. I'll say that to myself, tonight, at about {few}, in your voice.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "That would worry me too.",
        [
          "Oh, good. No. That's worse. I'd been hoping it was only me.",
          "Would it? You, with a sword? Well, then I'm not mad. I'm going to go straight home and tell {kin}.",
        ],
        [
          r(
            "What will you do?",
            "What I always do. I'll make {food}, and look out of the window at it.",
          ),
          r(
            "Ask {who2}.",
            "{who2}? {who2.He}'s the one who told me to ask you. Not you. Somebody like you.",
          ),
        ],
      ),
      r(
        "You think too much.",
        [
          "I know. I've thought about that.",
          "{kin} says it's from standing still. {kin.He} never stops moving, and {kin.he}'s not had a thought since {season}.",
        ],
      ),
    ],
  },
  {
    id: "s-old-love",
    about: "self",
    when: () => 0.7,
    open: [
      "See that corner? By {place}. I once waited there for {few} hours, with {food}, for somebody who'd said {day}. They'd meant another one.",
      "I was nearly married. To {who}. We'd got as far as the {thing}. Then {who.he} heard me sing.",
    ],
    thing: "that person you nearly married",
    replies: [
      r(
        "Do you still think about it?",
        [
          "Only when I pass there. I pass there {few2} times a day. I've no need to. It's the long way round.",
          "On and off. It's like a {thing} in a room. You stop walking into it, after a while, but you still go round.",
        ],
        [
          r(
            "Go and tell them.",
            "After {many} years? What would I say? 'Hello'? ...It would be a start, I suppose. Hello. Hello. No, you've got me doing it now.",
            undefined,
            { mood: 1 },
          ),
          r(
            "It's behind you.",
            "It's behind me. That's right. It's just that I'd only have to turn round.",
          ),
        ],
      ),
      r(
        "What became of them?",
        [
          "Happy as you like, over in {othertown}. With a {who2.trade}. I've got nothing against {who2.trade}s. I'd not have one in the house.",
          "They got fat, and so did I. We nod. It's a very good nod. There's a lot in it.",
        ],
      ),
      r(
        "You're better off.",
        [
          "That's what everyone said. They all said it so quickly.",
          "I dare say. I've got the {food} to myself, and all of the blanket. It's a very big blanket, though.",
        ],
      ),
    ],
  },
  // ---- The hour, whatever it is ----
  {
    id: "s-wind",
    about: "time",
    when: (s) => (s.rain > 0.1 ? 0 : 1),
    open: [
      "Smell that? That's {place}, that is. When you get {place} from here, the wind's gone round, and there'll be {food} for sale by {day}.",
      "There's no weather today. I looked. {who} says there's always some, and I said, 'Go on, then, show me.'",
      "It's a {who.trade}'s sky, this. {who} told me. I asked what that meant, and {who.he} said, 'Extra.'",
    ],
    thing: "the weather",
    replies: [
      r(
        "It's a good drying day.",
        [
          "It is. You should see {place}. There's more shirts than people. You could get right across town, behind the sheets, and nobody'd know. I should think.",
          "That's what I thought, and I hung everything out, and I'm stood here in {kin}'s {day} trousers.",
        ],
      ),
      r(
        "It'll change.",
        [
          "Everything does. I had that carved on a {thing}. It's worn off.",
          "Don't. I've only just got used to this one.",
        ],
        [
          r(
            "Into what?",
            "Rain. Then that thing that isn't rain, but you're wet. Then {season}.",
          ),
          r(
            "You worry about the sky a lot.",
            "It's the biggest thing there is, and it's right over my house, and nobody's holding it up. You don't worry enough.",
          ),
        ],
      ),
      r(
        "I hadn't noticed.",
        [
          "No? Look up. ...Not at the roofs. Past the roofs.",
          "That's youth. I notice it with this knee, and then this knee, and then {who} comes round and tells me.",
        ],
      ),
    ],
  },
  {
    id: "s-busy",
    about: "time",
    when: (s) => s.hour > 7 && s.hour < 20 && 1,
    open: [
      "It's been one of those days. {few} people have told me to smile, and one of them was a {beast}.",
      "Is it still only {day}? I've done a whole week since I got up. I did {who}'s as well.",
      "I'd a list this morning. I've lost the list. I've been doing the things that I can see.",
    ],
    thing: "that day you were having",
    replies: [
      r(
        "What's gone wrong?",
        [
          "I burned the {food}, I sat on the {thing}, and I called {office} 'Mother'. That was before the first bell.",
          "Nothing. It's all gone right. That's never happened to me before, and I'm frightened to touch anything.",
        ],
        [
          r(
            "It can't get worse.",
            "Now you've said it out loud. Right in front of {place}. I'm going to go indoors and hold on to something.",
          ),
          r(
            "Sit down for a minute.",
            "Do you know, I will. ...There. That's nice. Is this what they do in {othertown}?",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Mine too.",
        [
          "I can tell. You've got brick dust on you. I won't ask if you won't ask about the {food}.",
          "Then we're two. If we find {who}, that's three, and we can have a club.",
        ],
      ),
      r(
        "There's plenty of day left.",
        [
          "That's not as comforting as you think it is.",
          "Is there? Where? I'd like some of it round here, by {trade.ware}.",
        ],
      ),
    ],
  },
  {
    id: "s-small-hours",
    about: "time",
    when: (s) => (s.hour > 21 || s.hour < 5) && 2.4,
    open: [
      "I like a town with its shoes off. Listen. That's {who} snoring. You can set a clock by {who.him}.",
      "Somebody's up, at {place}. There's one light. I always wonder. I hope that it's {food}, and not a letter.",
    ],
    thing: "that light in the window",
    replies: [
      r(
        "It's a good hour for thinking.",
        [
          "It's a good hour for thinking one thing. I've had the same one since {when}.",
          "It is. I thought of a way to mend {who}'s {thing}, and a rude answer to something that {who2} said in {season}.",
        ],
      ),
      r(
        "Aren't you afraid, out here?",
        [
          "Of what? Everyone who'd do me any harm has got work in the morning.",
          "I was, till you came. Then I thought, that's what I was afraid of, and it's only a person, and it says hello.",
        ],
        [
          r(
            "You should still be careful.",
            "I will. I've got a {thing} up my sleeve. I'd not say so to just anyone.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What do I look like in the dark?",
            "Like a bit of the wall that's changed its mind.",
          ),
        ],
      ),
      r(
        "Go home to bed.",
        [
          "There's {kin} in it, sideways, and a {beast}. I've got about this much. I'm better off with the moon.",
          "I will. I say good night to {place} first. It'd only fret.",
        ],
      ),
    ],
  },
  // ---- Any trade, any day ----
  {
    id: "s-customer",
    about: "work",
    when: local(1),
    with: {
      wanted: [
        "wanted {few} of them, but smaller, and all the same one",
        "asked if I'd got it in {colour}. It only comes in {colour2}",
        "paid in {food}, and asked for change",
        "brought it back after {many} years and said it had 'started'",
        "bought it, and stood there and cried, and wouldn't say why",
        "said, 'Is this the best you can do?' and I said, 'It is,' and we both looked at it",
      ],
    },
    open: [
      "I had {who} in this morning, about {trade.ware}. {who.He} {wanted}.",
      "You think that you've met difficult people. {who} {wanted}. And there was a queue.",
    ],
    thing: "that customer of yours",
    gist: "you're a difficult customer",
    replies: [
      r(
        "What did you do?",
        [
          "What do you do? I smiled till {who.he} went away. My face still hurts. It's this bit.",
          "I gave {who.him} what {who.he} wanted. That's the trade. {trade.doing} is only what you do while you wait for them.",
        ],
        [
          r(
            "Did {who.he} come back?",
            "{who.He} did, with {who2}. So I must have done something right. Or there's a bet on.",
          ),
          r(
            "I'd have thrown {who.him} out.",
            "So would I, but {who.he} was holding the door up at the time.",
          ),
        ],
      ),
      r(
        "The customer's always right.",
        [
          "Who said that? It was a customer.",
          "Not mine. Mine's {who}. {who.He} was right once, in {season}, and it upset {who.him}.",
        ],
      ),
      r(
        "Sell me something.",
        [
          "Now? I'm not open. I'm only standing. You can't buy {trade.ware} from someone who's standing.",
          "You? You'd want {trade.ware} that you could run in. I'll have to think about it. I'll do you a drawing.",
        ],
      ),
    ],
  },
  {
    id: "s-rival",
    about: "work",
    when: local(1),
    open: [
      "There's another {trade.n}, over by {place}. {who} says that they're cheaper. I say, look at their {trade.ware}. Then come back and look at mine.",
      "Somebody's been going about saying that my {trade.ware} are no good. It's {who}. I know, because {who.he} said it to me.",
    ],
    thing: "that rival of yours",
    replies: [
      r(
        "Are they any good?",
        [
          "They're... all right. They're very good. Don't tell anyone that I went to look. I wore a hat.",
          "They've got the {trade.tool} for it. But they've got no feeling. You pick it up and it doesn't say anything.",
        ],
        [
          r(
            "What does yours say?",
            "'Careful.' Mostly. That's about {trade.bane}.",
            undefined,
            { mood: 1 },
          ),
          r(
            "You could work together.",
            "We did, for {few} weeks. We made one between us. It's in two halves, and they don't speak.",
          ),
        ],
      ),
      r(
        "There's room for two.",
        [
          "There isn't. I've measured. There's room for one and a quarter.",
          "That's what my {kin.rel} says, and look at {kin.him}, there's {few} of {kin.him} on one street.",
        ],
      ),
      r(
        "Want me to pay them a visit?",
        [
          "What sort of visit? ...No. No! I'm a {trade.n}. We do it with notices.",
          "No. But if you were to walk past, just slowly, with that sword on, and buy nothing, I'd take that very kindly.",
        ],
      ),
    ],
  },
];
