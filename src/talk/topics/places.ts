import { r, type Scene, type Topic } from "../scene";

// The two towns, corner by corner: what each place is to the people who
// live round it. A place comes up far sooner when they are standing in it.
const at =
  (place: string, town: "crosswind" | "leeward" = "crosswind") =>
  (s: Scene) =>
    !s.road && s.here === place ? 4 : s.town === town && !s.road ? 0.5 : 0;
export const places: Topic[] = [
  {
    id: "p-spice",
    about: "place",
    when: at("the Spice Market"),
    open: [
      "You can find the Spice Market blindfold. Follow your nose, and when you sneeze {few} times, stop.",
      "They say the Spice Market used to be a graveyard. That's not why the cumin's good. But nobody's ever ruled it out.",
      "Never buy at the first stall in the Spice Market. Nor the last. {who} will tell you the middle's no better, but {who.he}'s got the middle.",
    ],
    thing: "the Spice Market",
    replies: [
      r(
        "What should I buy there?",
        [
          "Mustard. Everyone goes for the saffron and it's half marigold. Nobody's ever bothered to fake mustard.",
          "Nothing, the first time. Walk through with your hands in your pockets. They'll be pressing it on you by the {few}th stall.",
        ],
      ),
      r(
        "How do I get up to the Skywalk?",
        [
          "There's a stair by the stalls. From up there you can step across to the Exchange Hall roof, if you don't look down. I looked down.",
          "By the west stair, like everyone. Or the way you were thinking of, by the awnings. I can see you measuring them.",
        ],
        [
          r(
            "Who built it?",
            "Two merchants who hated the mud. They fell out halfway, so it's got a bend in it. You can feel the exact spot where they stopped talking.",
          ),
          r(
            "Do people fall?",
            "Pigeons, mostly. And {who}, on {when}. Landed in the ginger. {who.He} smelt lovely for a month.",
          ),
        ],
      ),
      r(
        "It's too loud for me.",
        [
          "Go at dawn. {who} does. {who.He} says that you can hear the pepper settle.",
          "It's quieter than it was. Before the watch started taking their tenth, they used to sing the prices.",
        ],
      ),
    ],
  },
  {
    id: "p-exchange",
    about: "place",
    when: at("the Exchange Hall"),
    open: [
      "In the Exchange Hall they'll swap you anything for anything. {who} went in with a {thing} and came out engaged.",
      "The floor of the Exchange Hall's worn in a path. It goes from the door to the money-changers and it doesn't come back.",
    ],
    thing: "the Exchange Hall",
    replies: [
      r(
        "Who runs it?",
        [
          "The one who's not shouting. There's always one, by a pillar. Don't catch his eye unless you've got something to lose.",
          "On paper, {office}. But the brazier's lit by whoever Corvin the lender says, and that's all the paper you need.",
        ],
        [
          r(
            "Do you owe him?",
            "Everybody round {place} does, a bit. He likes it to be a bit. A big debt might make a person brave.",
          ),
          r(
            "Somebody should burn his notes.",
            "In the brazier, say? Right there, where he warms his hands? I'm only thinking aloud. We're allowed to think.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "What's it like inside?",
        [
          "Echoes. You say 'two' at one end, and it's 'three' by the time that it reaches the other.",
          "High up there's a painting of Honesty. They hung a clock in front of it.",
        ],
      ),
      r(
        "I've nothing to trade.",
        [
          "That's what {who} thought. Then somebody admired {who.his} name. {who.He}'s been {surname} ever since.",
          "Good. Go in with nothing and it can't get worse. I went in with {sum}.",
        ],
      ),
    ],
  },
  {
    id: "p-bell",
    about: "place",
    when: at("Bell Court"),
    open: [
      "Bell Court's where people go to complain. It's the echo. You say it once and it sounds as if there's {many} of you.",
      "The bell in Bell Court rings a shade late. Everyone knows. {who} lives by it, and has been a shade late since birth.",
      "That bell's got a crack in it you could post a letter through. {who} does.",
    ],
    thing: "Bell Court",
    replies: [
      r(
        "Why don't they mend the bell?",
        [
          "They'd have to stop it to do it. And there's always somebody halfway through something.",
          "They did, once. It came out perfect, and nobody slept. They paid to have it cracked again.",
        ],
        [
          r(
            "Could I climb up to it?",
            "You could. The old stair's rotten, but there's the gutter, and a ledge. Not that I've looked at it and thought about it, most nights, for {many} years.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What does the letter say?",
            "{who.first} won't tell. It's addressed to 'Noon'.",
          ),
        ],
      ),
      r(
        "What do they complain about?",
        [
          "The watch, mostly. Sister Avel used to stand by the well and count the names. You'd be surprised how a thing grows, when someone's counting.",
          "Bread, tolls, {nuisance}. If you want to know what's coming to this town, come and hear what's being moaned about here.",
        ],
      ),
      r(
        "It's a pretty place.",
        [
          "It is, in the evening. The pigeons go pink. I ate my dinner here every day the summer I was courting.",
          "You should have seen it before the fire took the west eaves. No, after. It was after that it got so that you could see the sky.",
        ],
      ),
    ],
  },
  {
    id: "p-gate",
    about: "place",
    when: at("the North Gate"),
    open: [
      "There used to be a wall from the North Gate right round. They took it down, and the gate's still here, looking foolish, like a door in a field.",
      "Every time I go through the North Gate I want to knock. You can walk round it now. Nobody does.",
      "{who} still pays the toll at the North Gate. There's no toll. {who.He} leaves it on the step, and somebody takes it.",
    ],
    thing: "the North Gate",
    replies: [
      r(
        "Do you miss the wall?",
        [
          "I miss the shade. And knowing which side I was on.",
          "My hearth's made out of it. {who}'s got the bit with the murder hole, and keeps {food} in it. We didn't lose it, we just took it indoors.",
        ],
        [
          r(
            "What was it for?",
            "Keeping something out. By the time they'd built it, nobody could remember what. I always thought that it might be us.",
          ),
          r(
            "It's better open.",
            "You can see the hills. The first day, {who} just stood here till dark. {who.He} was {many2}, and {who.he}'d never known that it was hills.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Where does the road go?",
        [
          "Over the rise and down to Leeward. Half a morning's walk. You can see both towns from the top, and neither looks worth fighting about.",
          "Leeward. Cold hands, good slate. Bring your writ, or twenty silver.",
        ],
      ),
      r(
        "I came in that way.",
        [
          "I know. I saw you come. You looked at the gate, then at the gap beside it, and you went up over the top.",
          "Then you've got moor on your boots. That's lucky, in this town. {who} would buy it off you.",
        ],
      ),
    ],
  },
  {
    id: "p-yard",
    about: "place",
    when: at("the Yard"),
    open: [
      "The Yard's where they teach people to fall over properly. {who} went for a week and now {who.he} does it beautifully.",
      "If you see somebody run at a wall in the Yard and go up it, that's lessons. If they come down again quickly, that's also lessons.",
    ],
    thing: "the Yard",
    replies: [
      r(
        "Who trains there?",
        [
          "Couriers. Guards, before breakfast. And people like you, who say they're only passing.",
          "Anybody with a farthing and knees. {who} is {many2}, and goes over the bars like washing.",
        ],
      ),
      r(
        "Have you tried it?",
        [
          "I got as far as the beam. Then I got to know the beam very well. {few} of them had to help me down.",
          "Me? I do {trade.doing}. That's as much danger as I need.",
        ],
        [
          r(
            "Want to try again?",
            "Ask me when I've had {drink}. No. Ask me before.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Beams aren't for everyone.",
            "That's what the beam said.",
          ),
        ],
      ),
      r(
        "They could teach something useful.",
        [
          "Falling's useful. Everybody does it, and hardly anyone's had a lesson.",
          "They do sums on {day}s. Nobody comes.",
        ],
      ),
    ],
  },
  {
    id: "p-keep",
    about: "place",
    when: at("the Watch Keep"),
    open: [
      "Don't stand about by the Watch Keep. They'll either arrest you or give you a job, and {who} says the food's the same.",
      "There's {few} cells in the Watch Keep, and I've heard it said there's an eighth. {who} heard it. From inside.",
      "Count the windows on the Watch Keep. Then count them from the other side. There's one more. I don't go round there now.",
    ],
    thing: "the Watch Keep",
    replies: [
      r(
        "Who do they keep in there?",
        [
          "People who owe {sum}. If you owe {many} times that, they ask you to dinner.",
          "Ask Sister Avel. She signed for half of them, with her own name, so that there'd be a list somewhere that wasn't theirs.",
        ],
        [
          r(
            "Has anyone ever got out?",
            "They say by the south side, over the wash-house. I'm no expert. I just happen to live opposite, and I've got eyes, and I've never said a word till now.",
            undefined,
            { mood: 1 },
          ),
          r(
            "They must have done something.",
            "That's what I thought. Then they took {who2}. {who2.He} had shouted at a pigeon.",
          ),
        ],
      ),
      r(
        "What's the captain like?",
        [
          "Voss? Clean gloves. He's the only man I know who gets cleaner as the day goes on.",
          "He once gave {who} a coin for bread. {who.He} spent it so fast, you'd think that it was hot.",
        ],
      ),
      r(
        "It keeps the peace.",
        [
          "It does. It's got the peace locked up in there somewhere, I've always said so.",
          "So does a graveyard.",
        ],
      ),
    ],
  },
  {
    id: "p-cedar",
    about: "place",
    when: at("Cedar Park"),
    open: [
      "There's {many} cedars in Cedar Park, and they all lean the same way, as if they've heard something.",
      "I come to Cedar Park to be quiet. So does everyone. It's got so that you can't hear yourself for people being quiet.",
      "{who} says the oldest cedar's hollow, and that there's a chair inside. I've never fitted.",
    ],
    thing: "Cedar Park",
    replies: [
      r(
        "What grows here?",
        [
          "Feverfew, under the trees. Mother Rook gathers it, and she'll know if you've trodden on any. She won't say so. She'll just know.",
          "Mushrooms. {who} can tell the good ones. We always let {who.him} go first.",
        ],
      ),
      r(
        "It's a good place to hide.",
        [
          "Is it? I couldn't say. I've certainly never noticed that you can't be seen from the path, if you're low, by the third shrub.",
          "You'd not be the first. {who}'s been hiding from {who2} in there since {when}. {who2.He}'s taking {who.him} sandwiches.",
        ],
        [
          r(
            "Which third shrub?",
            "You go on and find it. That's half the pleasure.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Do the guards look there?",
            "They look at it. Then they look at their boots. Then they decide that it's empty.",
          ),
        ],
      ),
      r(
        "Who planted them?",
        [
          "Somebody who knew that they'd never sit in the shade of it. I think about that person a good deal, for someone I've never met.",
          "The first alderman, one for every child. There's {many}. His wife isn't mentioned on the stone. I've written her in.",
        ],
      ),
    ],
  },
  {
    id: "p-glass",
    about: "place",
    when: at("the Glass Gardens"),
    open: [
      "It's summer in the Glass Gardens. It's always summer in there. {who} goes in, in {season}, and comes out furious.",
      "There's a lily in the Glass Gardens that only opens at night, and smells of rain. Somebody's sat up with it for {few} years, writing down what it does.",
      "They grow lemons in there. In the Glass Gardens. {who} was given one, and {who.he}'s had it on the shelf so long that it's a family matter.",
    ],
    thing: "the Glass Gardens",
    replies: [
      r(
        "Can anyone go in?",
        [
          "By the door, if you're somebody. By the third pane on the north side, if you're nobody. It slides.",
          "On {day}, for a farthing. You're not to touch, breathe on, or sympathise with the plants.",
        ],
        [
          r(
            "Sympathise?",
            "It was {who}. {who.He} let one out.",
          ),
          r(
            "I'll wipe my feet.",
            "They'll love you. They've a man for feet, but he's getting on.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Who buys lilies at that price?",
        [
          "People with something to apologise for. {who} worked there. {who.He} could tell you what everyone's done, by the bunch.",
          "Nobody buys them. They're given. To somebody's wife, or by somebody's wife. There's silence either way.",
        ],
      ),
      r(
        "All that glass, and children about.",
        [
          "There's {few} panes gone since {when}. And {few2} children with very straight faces.",
          "They pay the children. Two farthings a week, not to. It's the best job in the town, there's a waiting list.",
        ],
      ),
    ],
  },
  {
    id: "p-works",
    about: "place",
    when: at("the South Works"),
    open: [
      "You can tell the wind by the South Works. If you can smell it, it's south. If you can taste it, go indoors.",
      "The hammers at the South Works go all day. {who} moved away from them and couldn't sleep. {who.He} pays a boy to hit a bucket.",
      "My father worked at the South Works, and his father. I got as far as the gate, and it was shut that day, and here I am.",
    ],
    thing: "the South Works",
    replies: [
      r(
        "What do they make?",
        [
          "Nails, dye, powder, and a noise. The powder's the bit you're not supposed to ask about, so now you've asked, I never heard you.",
          "Smoke, chiefly. The rest just falls out of the bottom.",
        ],
        [
          r(
            "Powder for the watch?",
            "Black, by the crate. It's kept dry, and it's kept counted, and if somebody dropped a bucket of water it'd be a tragedy. For somebody.",
          ),
          r(
            "Is it safe?",
            "There's {few} men there with eyebrows. That's your answer.",
          ),
        ],
      ),
      r(
        "What's that tall stack?",
        [
          "The foundry tower. The apprentices race up it on feast days. {who} holds the record going up. Nobody mentions coming down.",
          "The stack? It's the best view in the town, and it's wasted on soot.",
        ],
      ),
      r(
        "It must be hard work.",
        [
          "They come out grey. All of them. Then on {day} they wash, and you find out who you've been talking to.",
          "It is. But they sing. You wouldn't think you could hear it over the hammers. They sing in between.",
        ],
        undefined,
        { mood: 1 },
      ),
    ],
  },
  {
    id: "p-arcade",
    about: "place",
    when: at("the West Arcade"),
    open: [
      "The West Arcade's the only street in town where you can walk in the rain and stay dry. It costs you, though. There's a shop every {few} steps.",
      "You've been down the crooked lane off the West Arcade? Mother Hesk's is at the end. Mind the cat. Mind it looking at you, I mean.",
      "They say Shop Row floods with money and never with water. {who} says it's the other way about. {who.He} has a cellar there.",
    ],
    thing: "the West Arcade",
    replies: [
      r(
        "Which shops are honest?",
        [
          "Brannoc, because he can't be bothered not to be. Wynn, because she'd be found out by the first arrow. After that it's all greetings and light.",
          "All of them, before noon. It gets harder as the day goes on. It would for you.",
        ],
      ),
      r(
        "What's the tavern like?",
        [
          "The Wind and Lantern? Warm, dark, and Marta remembers what you owe and what you like. In that order.",
          "Sit by the wall. You hear both rooms. I shouldn't tell you that, it's my seat.",
        ],
        [
          r(
            "I'll keep it warm for you.",
            "You'll do no such thing. But you may have the one next to it, and I'll tell you who everybody is.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What's good there?",
            "The stew. Nobody asks what's in it, and in return it's never been the same twice.",
          ),
        ],
      ),
      r(
        "Tell me about the witch.",
        [
          "She isn't one. That's what everybody says, and then they lower their voices to say it.",
          "She cured {who}'s warts, by looking at them. {who.He} says that they left in a hurry.",
        ],
      ),
    ],
  },
  {
    id: "p-salt",
    about: "place",
    when: at("the Salt Tower"),
    open: [
      "The Salt Tower's lamp is for the barges. When it's out, they find the weir. You can hear them finding it from here.",
      "Lick the wall of the Salt Tower. Go on, everyone has. {who} does it on {day}, {who.he} says it settles {who.him}.",
      "There's more salt leaves the Salt Tower by night than by day. I sleep badly, that's all. I notice wheels.",
    ],
    thing: "the Salt Tower",
    replies: [
      r(
        "Who moves it at night?",
        [
          "Crows. Not the birds. If you hear a crow at midnight, you go back to bed and you've slept well, thank you.",
          "I never see faces. I see boots. They're better boots than mine, and that's as much as I've ever wanted to know.",
        ],
        [
          r(
            "Who leads the Crows?",
            "There's a woman called Lark who talks for them. Nobody asks who she's talking for. {who} asked. {who.He}'s very happy in {othertown}.",
          ),
          r(
            "I've done worse.",
            "I didn't hear that. But if I had, I'd say the tax is wicked, and so is {nuisance}, and I know which one I'd get up for.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "What does the wall taste of?",
        [
          "Salt. And a bit of everybody else.",
          "Like crying, {who} says. But {who.he}'s like that. I got a splinter.",
        ],
      ),
      r(
        "Can you climb it?",
        [
          "The lamp keeper goes by the inside. {few} floors, and no rail. The other way, I'm told there's handholds, if you've no sense.",
          "I'm told that from the top you can see the river go all the way to being the sky.",
        ],
      ),
    ],
  },
  {
    id: "p-river",
    about: "place",
    when: (s) => s.town === "crosswind" && !s.road && 1,
    open: [
      "The river's lower than it was. You can see the step where my {kin.rel} used to jump off. {kin.He} says that it was higher.",
      "There's a pike under the Gate Bridge as long as {who}. It's taken {few} ducklings and a glove.",
      "If you drop something off the south bridge, it comes up at the weir {few} days later. {who} posts parcels that way.",
    ],
    thing: "the river",
    replies: [
      r(
        "Is it safe to swim?",
        [
          "Above the weir. Below it, the river does the swimming, and you just go along.",
          "It's cold. Get in slowly and shout the whole time. That's how it's done here. You'll hear them at it on {day}.",
        ],
      ),
      r(
        "What else is down there?",
        [
          "A cart. A bell. The old mayor's statue, face up. {who} waves to it.",
          "{who}'s wedding ring, and I know who threw it, and I know who dived for it, and it wasn't the same person.",
        ],
        [
          r(
            "I might dive for that.",
            "By the third post, they say. If you find it, don't give it to {who.him}. Leave it somewhere {who.he}'ll trip on it.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Leave the dead things be.",
            "That's what I tell the children. Then I go and have a look myself.",
          ),
        ],
      ),
      r(
        "Rivers make me uneasy.",
        [
          "Then you've some sense. It's been past here {many} thousand days, and it's never once said where it's going.",
          "Me too. It's the way it doesn't stop to let you finish.",
        ],
      ),
    ],
  },
  {
    id: "p-oldtown",
    about: "place",
    when: (s) => s.town === "crosswind" && !s.road && 1,
    with: {
      why: [
        "it's where two winds met and neither would give way",
        "somebody asked a surveyor which way the wind blew, and he was drunk",
        "of a card game",
        "it was spelt wrong on the first map, and it was cheaper to change the town",
        "a sailor founded it, and he was only stopping for the night",
        "the first {who2.trade} who settled here was always cross and full of wind",
      ],
    },
    open: [
      "Do you know why it's called Crosswind? {why}. That's what {who} says, and {who.he}'s read a book.",
      "Crosswind. {who} says it's because {why}. {who2} says {who.he}'s making it up. I like it, so I tell people.",
    ],
    thing: "how the town got its name",
    replies: [
      r(
        "What do you think?",
        [
          "I think that somebody stood about here with a {thing}, and it blew away, and they said something, and that was that.",
          "I think if it had a better name it'd have worse people. They'd come for the name.",
        ],
      ),
      r(
        "And Leeward?",
        [
          "It's the side you shelter on. They think it means they're cleverer than us. It only means that we're standing in the way.",
          "Ask a Warden. Then stand back, there's a speech.",
        ],
        [
          r(
            "Do the towns get on?",
            "Like {few} cats in a sack. But when their beacon's out, it's our people who go up the hill and light a fire, so.",
          ),
          r(
            "I like it here better.",
            "You've only seen it dry.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "I've heard a different story.",
        [
          "Go on? No, don't. I've only room for one. If I had two, I'd start wondering.",
          "There's {many} of them. It's the only thing we've ever made too much of.",
        ],
      ),
    ],
  },
  // ---- Leeward ----
  {
    id: "l-gate",
    about: "place",
    when: at("the Toll Gate", "leeward"),
    open: [
      "Twenty silver at the Toll Gate. {who} was born {few} yards outside it. {who.His} mother had to pay to take {who.him} home.",
      "They count you in at the Toll Gate, and they count you out. One day the numbers won't match, and I'd like to be on holiday.",
    ],
    thing: "the Toll Gate",
    replies: [
      r(
        "Where does the money go?",
        [
          "To the walls. Have you seen any walls?",
          "Into a book. There's a second book. Isolde the weaver'll tell you about it, if you ask while the loom's going.",
        ],
        [
          r(
            "You're not afraid to say so?",
            "I'm {age}. They can have the bit that's left.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Perhaps it's for the poor.",
            "It's certainly from them.",
          ),
        ],
      ),
      r(
        "Is there another way in?",
        [
          "I couldn't say. There's a register by the guardroom, and a stamp that's sat beside it, unwatched, whenever there's soup. I couldn't say at all.",
          "Get born here. It's slow, but the view's good.",
        ],
      ),
      r(
        "It keeps the riffraff out.",
        [
          "It's twenty silver. It only keeps out the riffraff with no savings.",
          "I said that too, once, on this side of it. Then I forgot my pass.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "l-market",
    about: "place",
    when: at("the Cross Market", "leeward"),
    open: [
      "The Cross Market's called that for the shape. Everybody makes the joke. {who} made it in front of {office}, and he wrote it down.",
      "In the Cross Market you say your price once. If you haggle, they put it up. {who} got a hat up to {sum} before {who.he} understood.",
    ],
    thing: "the Cross Market",
    replies: [
      r(
        "Nobody haggles? At all?",
        [
          "We raise an eyebrow. If it's a big purchase, both.",
          "In Crosswind it's shouting. Here you just stand and look sad at a cabbage till somebody takes pity. It takes longer. But you leave with your dignity.",
        ],
      ),
      r(
        "What's good here?",
        [
          "Smoked cheese, wool, slate. And {food}, from {who}. Everything else is turnip, whatever it says on the label.",
          "Gloves. We know about cold. A Crosswind glove's a decoration.",
        ],
        [
          r(
            "I could use some gloves.",
            "Hold up your hand. No, you climb. You want them with the fingers off. {who} does them. Say 'for the slate'.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What's wrong with turnip?",
            "Nothing. We just wish it had more brothers and sisters.",
          ),
        ],
      ),
      r(
        "It's very quiet for a market.",
        [
          "It isn't quiet. You're from Crosswind. You've not got your ears back yet.",
          "We save it up. You should hear us on {day}.",
        ],
      ),
    ],
  },
  {
    id: "l-hall",
    about: "place",
    when: at("Warden Hall", "leeward"),
    open: [
      "There's a chair in Warden Hall that nobody's allowed to sit in. It's not special. It's broken. But nobody'll sign for it.",
      "Warden Hall's got {many} windows, and every one of them has got somebody in it, looking at who's looking.",
    ],
    thing: "Warden Hall",
    replies: [
      r(
        "Are the Wardens fair?",
        [
          "They're exact. It's not the same thing, but you know where you are.",
          "They fined {who} for a late lamp and then came round and mended it. I've never known what to think since.",
        ],
        [
          r(
            "Better than Crosswind's watch?",
            "The watch'll hit you and forget it. The Wardens'll never touch you, and they'll never forget it. You choose.",
          ),
          r(
            "And the captain?",
            "Keeps two ledgers. Only the one has a name on it. I clean there. I dust the one, and I'm told not to dust the other.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "What's behind it?",
        [
          "A court, a pump, and a lot of drill. {who} goes and watches them on {day}. {who.He} says that it's the turning. All at once. Like birds, but unhappy.",
          "The ledgers, and the good coal.",
        ],
      ),
      r(
        "I'd sit in the chair.",
        [
          "I believe you would. I'd like to be there. I'd bring {food}.",
          "{who} did. It's still being discussed.",
        ],
      ),
    ],
  },
  {
    id: "l-beacon",
    about: "place",
    when: at("the Beacon", "leeward"),
    open: [
      "When the Beacon's lit you can see it from the top of the rise. When it isn't, you can't see the rise from the top of the rise.",
      "Marl kept the Beacon {many} years. He says that fire's like a child, it's only quiet when it's up to something.",
      "{who} was born the night the Beacon blew out. {who.He}'s never been trusted with a candle.",
    ],
    thing: "the Beacon",
    replies: [
      r(
        "What does it burn?",
        [
          "Peat, tar, and the old gallows. We thought that was a good use for it.",
          "Whatever's sent. There's a rule that each house gives a log in {season}. {who} gave a drawer. With things in it.",
        ],
      ),
      r(
        "Who's it for?",
        [
          "Whoever's late. That's what it says on the stone, near enough. I've been late. I came down that hill crying like a gutter.",
          "Carters, by rights. But I've stood on the moor in the dark, and I can tell you, it's for you. It's always just for you.",
        ],
        [
          r(
            "I'll remember that.",
            "I hope you'll never need to.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What if somebody put it out?",
            "Then I'd want to know what they were bringing in. That's happened. Once.",
          ),
        ],
      ),
      r(
        "It looks easy to climb.",
        [
          "To you, maybe. {who} took {few} hours, and that was with the stairs.",
          "They all say so, from down here. It's the top bit. The stone's been licked smooth by the smoke.",
        ],
      ),
    ],
  },
  {
    id: "l-lantern",
    about: "place",
    when: at("Lantern Row", "leeward"),
    open: [
      "Lantern Row's prettiest at the hour when you shouldn't be on it.",
      "Everyone on Lantern Row's got a story about a lamp that went out. If they've all got the same one, that's because they've agreed on it.",
      "There's {few} lamps on Lantern Row that matter, and {who} knows which. I only know which people walk round.",
    ],
    thing: "Lantern Row",
    replies: [
      r(
        "What goes on there?",
        [
          "Lace, by day. By night, I hear wheels with cloth on them. You wrap cloth on a wheel for one reason only, and it isn't the wheel's comfort.",
          "Nothing whatever. It's the busiest nothing in {town}.",
        ],
        [
          r(
            "Have you ever looked out?",
            "Once. Somebody lifted his hat to me. I've never been so frightened of a hat.",
          ),
          r(
            "What do they bring in?",
            "Salt, with no stamp on it. My soup's got a clear conscience, but only because I don't ask it.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Who lights them?",
        [
          "{who}'s lot. And if one's dark in the morning, {who.he}'ll say it was the wind. It's a very careful wind.",
          "The town. And the town pays {who} {sum} a month, and somebody else pays {who.him} more.",
        ],
      ),
      r(
        "I like a dark street.",
        [
          "I'd taken you for that sort. There's a doorway, {few2} along, that nobody ever seems to see into.",
          "Then you'll find you've plenty of company, and none of it will say good evening.",
        ],
      ),
    ],
  },
  {
    id: "l-slate",
    about: "place",
    when: at("the Slate Yard", "leeward"),
    open: [
      "You can hear if it's going to rain, from the Slate Yard. The stacks tick.",
      "Half the roofs you've ever stood on came out of the Slate Yard. You do stand on them. I can tell by how you look at the edges.",
      "{who} stacked slate for {many} years, and never dropped one. The day {who.he} stopped, {who.he} dropped a cup, and sat down on the floor and laughed.",
    ],
    thing: "the Slate Yard",
    replies: [
      r(
        "Who runs it?",
        [
          "Garrow, the mason. He's got a voice like the stone, and he's soft as peat. Don't tell him.",
          "It ran itself till somebody hired blades for it. I ask you. Swords, over roofing.",
        ],
        [
          r(
            "What did the Wardens do?",
            "Said it wasn't their business. They said so {few} times. I think they wanted somebody to argue.",
          ),
          r(
            "Good stone's worth guarding.",
            "Good stone sits still. It's people you've got to guard.",
          ),
        ],
      ),
      r(
        "How old is the stone?",
        [
          "Older than anything that's got a name. {who} found a fish in one. In the middle. On a hill. Explain that.",
          "Old enough to be patient. You should try it.",
        ],
      ),
      r(
        "Is it slippery up there?",
        [
          "In the wet it's soap. Go where the moss is, it grips. Did I say go? I meant that a person might.",
          "{who} says never run on slate. {who.He} says it lying down.",
        ],
        undefined,
        { mood: 1 },
      ),
    ],
  },
  {
    id: "l-rest",
    about: "place",
    when: at("Pilgrims' Rest", "leeward"),
    open: [
      "Pilgrims' Rest's the only place in {town} where nobody'll ask what you want. {who} went to get out of the rain in {season}, and still goes.",
      "They leave their boots at Pilgrims' Rest, when they've got where they were going. There's {many} pairs. All worn through on the same side.",
    ],
    thing: "Pilgrims' Rest",
    replies: [
      r(
        "What do they come for?",
        [
          "It used to be a saint's finger. Then somebody noticed that it was a carrot. And people came all the same. So it wasn't ever the finger.",
          "To put something down. You see them walk in with their shoulders up here, and then they go out with them down here. That's all I know.",
        ],
        [
          r(
            "I've something I could put down.",
            "Most have. It's always open. The hinge squeaks, but nobody looks up.",
            undefined,
            { mood: 1 },
          ),
          r(
            "A carrot?",
            "A very old one. It'd done {few} miracles by then. You can't take that away from it.",
          ),
        ],
      ),
      r(
        "Do you go?",
        [
          "Never. I sit outside on the wall, every {day}, for about an hour. That isn't going.",
          "When {kin} was ill, I did. I didn't say anything. I swept. They let you sweep.",
        ],
      ),
      r(
        "It's a lot of walking for a bench.",
        [
          "It is. But try telling that to your feet, the day after you've not gone.",
          "It's a very good bench.",
        ],
      ),
    ],
  },
  {
    id: "l-cold",
    about: "place",
    when: (s) => s.town === "leeward" && !s.road && 1,
    open: [
      "You're from over the hill. I can tell, you've got your collar open. Nobody in Leeward's seen another person's neck since {season}.",
      "It isn't cold, this. {who} hung out washing yesterday, and {who.he} only had to snap one shirt.",
      "Crosswind has weather. Leeward has {few} kinds of cold, and we've a word for each. I can only say two of them to a stranger.",
    ],
    thing: "the cold",
    replies: [
      r(
        "How do you stand it?",
        [
          "Peat, wool, and disapproving of people who can't.",
          "You don't stand it. You sit, close to {who}. {who.He}'s like a stove. We take it in turns.",
        ],
      ),
      r(
        "What's the worst of it?",
        [
          "The kind that comes up through the floor. We call that 'the aunt'. It stays a week and it finds fault.",
          "It's not the cold, it's the quiet after. You lie there, and hear the slates talking.",
        ],
        [
          r(
            "And the best?",
            "First frost. The whole town goes silver, and for about an hour nobody owes anybody anything.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Move to Crosswind.",
            "With all that shouting? I'd sooner be cold.",
          ),
        ],
      ),
      r(
        "I've known colder.",
        [
          "I'll tell {who}. {who.He} collects people who say that. {who.He} stands them by the north door.",
          "I'm sure you have. Your lips are blue out of pride.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "p-stairs",
    about: "place",
    when: (s) => !s.road && 1,
    open: [
      "There's a shortcut from {place} to {place2}. {who} found it {many} years ago, and won't tell anyone. We've all seen {who.him} arrive.",
      "You'd not think that it's quicker to go round by {place} to get to {place2}. It isn't. {who} swears by it, and is always late.",
    ],
    thing: "{who.first}'s shortcut",
    gist: "you've a shortcut to {place2} that you won't tell anyone about",
    replies: [
      r(
        "Over the roofs, probably.",
        [
          "At {who.his} age? Then again, {who.he} does have very clean boots, and moss on {who.his} hat.",
          "That's what I said! And {who2} said nobody goes over roofs. Then you came along.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "I'll follow {who.him}.",
        [
          "It's been tried. {few} of us. {who.He} led us round and round {place} for an hour and took us home for {food}.",
          "Go on {day}. {who.He}'s got a bad knee on {day}, {who.he} can't shake people off.",
        ],
        [
          r(
            "What if there isn't one?",
            "Then {who.he}'s the best runner in {town}, at {age}, in clogs. I think that I'd be more upset.",
          ),
          r(
            "I'll let you know what I find.",
            "I'd be obliged. I'd like to be early once, before I die. Just to see who's there.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "What's the hurry?",
        [
          "There's none. That's what's so maddening. {who.He} gets there and then sits down.",
          "A fair question. I've never been in one. I've just always felt somebody else was.",
        ],
      ),
    ],
  },
];
