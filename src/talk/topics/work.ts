import { r, isGuard, onRoad, type Kind, type Topic } from "../scene";

// Work, whatever it is. The trade's own words fill these in
// (src/talk/trades.ts), so the same worry comes out as a cooper's or a
// weaver's; each trade has besides a tale nobody else can tell.
const works = (k: Kind) => !isGuard(k) && k !== "angler" && k !== "paddler";
const makes = (k: Kind) => works(k) && !onRoad(k) && k !== "horseman";
export const work: Topic[] = [
  {
    id: "k-secret",
    about: "work",
    when: (_, me) => makes(me.kind) && 1.5,
    open: [
      "I'll tell you something about being a {trade.n}. {trade.secret}",
      "Everybody thinks they know what a {trade.n} does. {trade.secret}",
      "{trade.secret} That's {many} years of being a {trade.n}, and you've had it for nothing.",
    ],
    thing: "that secret of the trade",
    replies: [
      r(
        "How did you come to it?",
        [
          "My mother was a {trade.n}, and her mother. I wanted to be a {who.trade}. I went for a day. They were very kind about it.",
          "I was sent to deliver {thing} to a {trade.n}, and it was raining, and he handed me a {trade.tool} to hold. That was {many2} years ago.",
        ],
        [
          r(
            "Would you do anything else?",
            "I'd like to have a go at being {office}. Just for a morning. I'd leave the {trade.tool} where I could see it.",
          ),
          r(
            "You're lucky to like it.",
            "I never said that I liked it. I said I know where everything is. But you're right, now that you say it. It's near enough.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "I never knew that.",
        [
          "No one does. I told {who} once, and {who.he} said, 'Is that right?' and looked at a bird.",
          "Well, now there's two of us. That's how it spreads.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Is that supposed to be a secret?",
        [
          "It was. Now it's a disappointment.",
          "Go and ask {who}. {who.He}'s been a {trade.n} longer than me, and gets it wrong every time.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "k-bane",
    about: "work",
    when: (_, me) => makes(me.kind) && 1.2,
    open: [
      "Don't ask me about my day. {trade.bane}. That's my day. There's {many} {trade.ware} to do by {day}, and {trade.bane}.",
      "If I look sour, it's {trade.bane}. {few} hours' work gone, and {who} standing there saying 'never mind'.",
      "You know what'll finish me? Not age. {trade.bane}.",
    ],
    thing: "the trouble you'd had with {trade.bane}",
    replies: [
      r(
        "Can it be mended?",
        [
          "Everything can be mended. It's whether you can stand to look at it after.",
          "With a {trade.tool}, a free afternoon and nobody talking to me. No, stay. I've not got the afternoon.",
        ],
      ),
      r(
        "What do you do when it goes wrong?",
        [
          "I shut the door and say one word. {kin} says that you can hear it at {place}.",
          "Walk round the block. Then go back in and pretend somebody else did it, and I've been called in to put it right. It's surprising how much nicer I am about it.",
        ],
        [
          r(
            "I'll try that.",
            "It's best if you give them a name. Mine's {surname}. Terrible worker. I don't know why I keep him on.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What's the word?",
            "It's not for the street. It rhymes with '{who.trade}', nearly.",
          ),
        ],
      ),
      r(
        "Never mind.",
        [
          "You too? You and {who} should set up together. You could go round doors.",
          "I do mind. It's what I'm for.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "k-customer",
    about: "work",
    when: (_, me) => makes(me.kind) && 1.2,
    with: {
      want: [
        "in {colour}, then {colour2}, then {colour} again",
        "ready yesterday",
        "exactly like the last ones, only different",
        "half the size, at a quarter of the price, by noon",
        "for a {beast}. I didn't ask",
        "made so that {who2} would be jealous, and that was the whole of the order",
        "blessed. I said, I'm a {trade.n}. {who.He} said, just say something over them",
      ],
    },
    open: [
      "I've had {who} in again. Wants {trade.ware}, {want}.",
      "{who} came by for {trade.ware}. {who.He} wants them {want}.",
    ],
    thing: "{who.first}'s order",
    gist: "you ordered {trade.ware}, {want}",
    replies: [
      r(
        "What did you say?",
        [
          "I said yes. Then I shut the door, and said what I should have said.",
          "I said {sum}. It's what I say when I mean 'no'. {who.He} paid it. Now I've got to do it.",
        ],
        [
          r(
            "Charge double next time.",
            "That was double. That's what frightens me about the rich, they don't even blink. It must dry their eyes out.",
          ),
          r(
            "At least it's work.",
            "It is. And between ourselves, {who.he}'s the only one who ever says thank you.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Does {who.he} pay?",
        [
          "In stories. I've had {many} stories off {who.him}, and I can't get {food} for any of them.",
          "On {day}. {who.He} always says on {day}. {who.He} has never said which one.",
        ],
      ),
      r(
        "The customer's always right.",
        [
          "Whoever said that was a customer.",
          "I'll carve that on something and drop it on {who.him}.",
        ],
      ),
    ],
  },
  {
    id: "k-price",
    about: "work",
    when: (_, me) => makes(me.kind) && 1,
    open: [
      "{trade.ware} have gone up. It isn't me. It's {place}, and before that it's {othertown}, and before that it's somebody I've never met.",
      "I used to sell {trade.ware} for half what I do now, and I was twice as well off. Work that out. {who} did, and had to lie down.",
    ],
    thing: "the price of {trade.ware}",
    replies: [
      r(
        "Who can afford it?",
        [
          "{trade.buyers}. And only just. They've started counting it out twice, in case it's come down while they were doing it.",
          "Nobody. That's what I can't fathom. Nobody can afford it, and I've sold {many} since {when}.",
        ],
      ),
      r(
        "It'll come down again.",
        [
          "It might. Ladders do, and I've been stood under one. It didn't help.",
          "You've a kind face, so I'll let you keep that.",
        ],
        [
          r(
            "I mean it.",
            "I know. It's nice. It's like being given {food} by a child. You don't say it's made of mud.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Better to steal it, then.",
            "I didn't hear that. But you'd want the back door. And you'd want to leave me one.",
          ),
        ],
      ),
      r(
        "You could charge less.",
        [
          "I tried. They thought that there was something wrong with them. I put it up again, and they said, 'Ah, that's more like it.'",
          "I could eat less, too. I've been practising. It's a skill like any other.",
        ],
      ),
    ],
  },
  {
    id: "k-pride",
    about: "work",
    when: (_, me) => makes(me.kind) && 1.2,
    with: {
      fate: [
        "somebody uses them every day, and has never once noticed, and that's just how it should be",
        "they're in {othertown} now, and I've been over twice to look at them",
        "{who} dropped one off a roof, and it's not even marked",
        "a magistrate has them, and I hope he looks at them and feels small",
        "I couldn't sell them. I told everyone they were promised to somebody",
        "they burned, in the fire by {place}. I like to think that they burned well",
      ],
    },
    open: [
      "The best {trade.ware} I ever made, I made in {season}, {many} years ago. {fate}.",
      "You get one good day. Mine was in {season}. I did {few} {trade.ware} and there wasn't a thing wrong with them. {fate}.",
    ],
    thing: "the best {trade.ware} you ever made",
    replies: [
      r(
        "What made them so good?",
        [
          "I'd stopped trying. I was thinking about {food}. My hands just got on with it, and I didn't like to interrupt.",
          "I was in love. It's terrible for your sums, but it's wonderful for {trade.ware}.",
        ],
        [
          r(
            "Who with?",
            "{who}. It came to nothing. {trade.ware} last longer, if you keep the damp out.",
          ),
          r(
            "Could you do it again?",
            "I start every morning thinking so. By noon I'm just doing {trade.doing}. But every morning.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "I'd like to see one.",
        [
          "Go round by {place2} and look for the thing that isn't trying to be looked at.",
          "You'd walk past it. That's how you'd know that it was mine.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "They're only {trade.ware}.",
        [
          "And you're only wet clay with boots on. It's what's been done with it.",
          "They are. I'm only a {trade.n}. That's how I know how hard it is to be only something, and be it properly.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "k-carry",
    about: "work",
    when: (s, me) => !!s.speaker.carry && !isGuard(me.kind) && 5,
    with: {
      dest: [
        "to {who}, at {place}, who'll say it's late",
        "up {few} flights by {place}, and then they'll say it's the wrong one",
        "to the far side of {place}, because somebody at the near side has got the same thing and won't share",
        "home. I've been meaning to go home with it since {when}",
      ],
    },
    open: [
      "Talk while I hold this. It's going {dest}.",
      "This {carry}'s heavier than it was at {place2}. They get heavier. It's going {dest}.",
      "If I put this {carry} down I'll never pick it up again, so let's be quick. It's going {dest}.",
    ],
    thing: "that {carry} you were carrying",
    replies: [
      r(
        "What's in it?",
        [
          "{trade.ware}. And a brick. Somebody puts a brick in. I've never caught them.",
          "{trade.ware}, it says here. It doesn't smell like {trade.ware}. I've stopped breathing in.",
        ],
        [
          r(
            "Why carry the brick?",
            "I thought it might be part of the order. By now I'm {few} streets in, and I've got to know it.",
          ),
          r(
            "I'll take the brick.",
            "Would you? No. No, I'd only wonder how it was getting on. But that's the kindest thing that's happened to me since {when}.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Let me take an end.",
        [
          "There's only the one end. But bless you. {few2} people have watched me do this today, and one of them was sitting down.",
          "It's the thought that weighs less. Go on. If you take it, I'll have to talk to people with my hands empty.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Get a barrow.",
        [
          "I had a barrow. {who} borrowed it. That's its own story, and I'd need both hands for it.",
          "A barrow. {many} years, and it takes a stranger. A barrow. What'd I do with my arms?",
        ],
      ),
    ],
  },
  {
    id: "k-stall",
    about: "work",
    when: (s, me) => s.speaker.stall && !s.speaker.carry && me.kind === "folk" && 3,
    open: [
      "I'm only looking. I've been only looking at this stall since {when}. {who} is getting anxious.",
      "They want {sum} for {food}. I've come here to be angry at it. I do it every {day}.",
      "See that {thing}, at the back? Don't look. I've been pretending that I don't want it for {few} days, and it's starting to come down.",
    ],
    thing: "what you had your eye on at the stall",
    replies: [
      r(
        "Just buy it.",
        [
          "And then what would I do on {day}?",
          "You've never shopped in your life, have you? You've to let it come to you. Like a cat.",
        ],
        [
          r(
            "I've never been good with cats.",
            "No. You've the look of somebody who walks straight up to them.",
          ),
          r(
            "I'll distract the seller.",
            "Would you? Ask about {nuisance}. That's good for an hour. I'll be over there, not wanting it.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "It isn't worth that.",
        [
          "Say it louder. Good. Now shake your head. Lovely. That's {few2} off, I saw them flinch.",
          "It's not. But I've been thinking about it at night, and what's that worth?",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "I'd take it when they're not looking.",
        [
          "I expect you would. But {who} knows my mother.",
          "Then you'd have it. But you'd not have had the wanting. That's most of it.",
        ],
      ),
    ],
  },
  {
    id: "k-idle",
    about: "self",
    when: (_, me) => me.kind === "folk" && 1,
    open: [
      "I'm meant to be {trade.doing}. As far as anybody knows, that's what I'm doing. If {who} comes, I'm a customer.",
      "It's my hour off. I've had {few} of them today. {trade.doing} will still be there.",
      "Look busy. {who} is watching from {place}. Point at something. Not that. That's {who.his} washing.",
    ],
    thing: "that hour off you were having",
    replies: [
      r(
        "What are you hiding from?",
        [
          "{many} {trade.ware}, and somebody I told they'd be ready.",
          "Nothing. I'm letting it miss me. {trade.doing}, I mean. It takes you for granted if you're always there.",
        ],
        [
          r(
            "I'll say I kept you.",
            "Say you wanted {trade.ware}. Say you wanted a lot, and then change your mind on {day}. I'd have a week.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Get back to work.",
            "You sound just like my {trade.tool}.",
            undefined,
            { mood: -1 },
          ),
        ],
      ),
      r(
        "It's a good day for it.",
        [
          "It is, isn't it? That's what I told {who}. {who.He} said, 'For what?' And I said, 'That's just it.'",
          "You can't save them up. That's what nobody tells you. I saved {few2} good days, once, and it rained on all of them.",
        ],
      ),
      r(
        "{who.first}'s coming.",
        [
          "Where? Oh, you're wicked. My heart. I've {few} fewer years now.",
          "Then I'm buying it. I'm buying whatever it is. How much? No, don't tell me, look at the sky. We're discussing the sky.",
        ],
      ),
    ],
  },
  {
    id: "k-apprentice",
    about: "work",
    when: (_, me) => makes(me.kind) && 1,
    with: {
      asked: [
        "whether we'll all be replaced by geese",
        "why there's {few} of everything",
        "if it hurts the {trade.ware}",
        "what I was like before",
        "who made the first {trade.tool}, and what with",
        "why grown people say they're fine",
      ],
    },
    open: [
      "I've an apprentice. {who}'s youngest. Asked me yesterday {asked}. I've not slept.",
      "They've sent me a boy to train up. All he does is ask questions. Today it was {asked}. I'm {many2}, and I'd never thought of it.",
    ],
    thing: "your apprentice's question",
    replies: [
      r(
        "What did you tell him?",
        [
          "I said, 'Hand me that {trade.tool}.' It's what my master said to me. I see now that he didn't know either.",
          "I told him to ask {who2}. {who2.He} came round after dinner, pale, to ask who'd sent him.",
        ],
        [
          r(
            "It's a good question.",
            "I know it is! That's what's wrong with it.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Is he any use?",
            "He made {few} {trade.ware} on {day}. They were bad. But they were bad in a new way, and I've been doing it long enough to know what that's worth.",
          ),
        ],
      ),
      r(
        "He'll grow out of it.",
        [
          "That's what worries me. I did.",
          "They do. You can see it go, about {few2} summers in. One day they ask what's for dinner, and that's that.",
        ],
      ),
      r(
        "Children should be quiet.",
        [
          "Then there'd be nothing to hear but us. And we've all said it.",
          "You try it. He's sitting on that step. Go and tell him why.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "k-keeper",
    about: "work",
    when: (_, me) => me.kind === "keeper" && 3,
    with: {
      sort: [
        "one who counts, one who sighs, and one who asks what it was like yesterday",
        "the ones who touch everything, and the ones who say 'may I?' and are never any trouble and never buy",
        "somebody who wants something, somebody who wants to want something, and rain",
        "{few} regulars, {many} strangers, and {who}, who I think lives behind the shelf",
      ],
    },
    open: [
      "It's quiet for a moment, so I'll lean. You get all sorts at a counter. {sort}.",
      "I've stood behind this for {many} years. {sort}. That's everyone there is.",
    ],
    thing: "the people who come to the counter",
    replies: [
      r(
        "Which am I?",
        [
          "You stand where you can see the door. I only get {few2} of those a year, and they always pay.",
          "You're the sort who asks. I'd put you between {who} and the weather.",
        ],
      ),
      r(
        "What's the strangest thing you've been asked for?",
        [
          "Yesterday's {food}. Not old {food}. He wanted it to be yesterday. I said that I'd see what we had.",
          "'Whatever that person had.' There wasn't anyone. There was just the chair, moving a bit.",
        ],
        [
          r(
            "What did you do?",
            "Charged {sum}. Whatever it was, it'd been sat in.",
          ),
          r(
            "I'll take the same.",
            "You'd be the third. I'm thinking of putting it on the board.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "You must be sick of people.",
        [
          "By supper, every day. And I'm at the door again by dawn, looking up the street to see if there's any coming. You explain it.",
          "Only in the plural.",
        ],
      ),
    ],
  },
];
