import { r, type Topic } from "../scene";

// What has been happening to other people. Whoever is named is one of the
// town's own, and can be found and asked about it (`gist`).
const town = (s: { road: boolean }) => !s.road;
export const news: Topic[] = [
  {
    id: "goose-loose",
    about: "news",
    with: {
      lost: [
        ["goose", "honking"],
        ["goat", "bleating"],
        ["pig", "squealing"],
        ["donkey", "braying"],
        ["cockerel", "crowing"],
        ["ram", "stamping"],
      ],
      ruin: [
        "ate a wedding cake",
        "sat down in a font",
        "went up a flight of stairs and couldn't come down",
        "got its head stuck in a drum",
        "walked into a barber's and was served",
        "ate {few} yards of bunting",
        "got into the {who2.trade}'s bed",
        "drank a basin of blue dye",
      ],
    },
    open: [
      "Did you hear the noise by {place}? {who}'s {lost} got out, and it {ruin}.",
      "{who} is going about with a face like {day}. The {lost} got loose at {place} and {ruin}.",
      "If you hear {lost.1}, don't laugh. {who}'s {lost} {ruin}, and {who.he} is very raw about it.",
    ],
    thing: "{who.first}'s {lost}",
    gist: "your {lost} got loose by {place}",
    replies: [
      r(
        "Did {who.he} get it back?",
        [
          "It got {who.him} back, more like. {who.He} was leading, and it was choosing where.",
          "{who2} caught it with {food}. It isn't {who.first}'s any more, if you ask the {lost}.",
        ],
        [
          r(
            "Who left the gate open?",
            "{who.first} says {who2}, {who2} says the wind. The wind isn't saying anything, and I respect that.",
          ),
          r(
            "Good for the {lost}.",
            "That's what the children said. They've made it a little crown out of {colour} paper.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Who's paying for the damage?",
        [
          "They're arguing it at {place2}. {who.first} offered {sum}. They want {sum2} and an apology from the {lost}.",
          "{office} was called to decide. He's stepped in something, and now he's taking it personally.",
        ],
      ),
      r(
        "I've better things to worry about.",
        [
          "Have you? I haven't, and I've looked. You'd miss {lost.1} if this town went quiet.",
          "Then go and worry, and I'll stand here enjoying {who.first}'s {lost} on my own.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "wall-feud",
    about: "news",
    when: town,
    with: {
      over: [
        ["a wall", "It's a foot too far over, or it isn't, depending on whose foot."],
        ["a plum tree", "It grows on one side and drops on the other."],
        ["a gutter", "It drips on whoever's just stopped talking about it."],
        ["a shared chimney", "One lights a fire and the other gets the smoke."],
        ["a bench", "It's been moved in the night so often that it's nearly walked home."],
        ["a gate", "One wants it shut, one wants it open, and it squeaks either way."],
      ],
    },
    open: [
      "{who} and {who2} haven't spoken for {few} years, and it's all over {over}. {over.1}",
      "Don't stand between {who} and {who2} at {place}. It's about {over}. {over.1}",
    ],
    thing: "{who.first} and {who2.first} and {over}",
    gist: "you've quarrelled with {who2} over {over}",
    replies: [
      r(
        "Whose side are you on?",
        [
          "I'm on the side that isn't in the room. It's kept me {few2} good friends.",
          "{who.first}'s, on {day}. On other days I'm {who2.first}'s. It'd be cruel to leave either one alone with it.",
        ],
      ),
      r(
        "Somebody should sit them down.",
        [
          "Somebody did. {few2} hours. They agreed on everything but {over}, and then they agreed to blame the somebody.",
          "{kin} tried it with {food} and {drink}. They ate the lot, thanked {kin.him}, and left by different doors.",
        ],
        [
          r(
            "Would you help me try?",
            "You'd want them both at {place} by accident, in the rain, with one dry doorway. That's all I'll say.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Then let them enjoy it.",
            "I do believe that's it. Take it away and they'd have to talk to their families.",
          ),
        ],
      ),
      r(
        "How did it start?",
        [
          "With their grandfathers and a {thing}. The {thing}'s gone, the grandfathers are gone, and here we are.",
          "One of them said 'good morning' in a certain way. That's all I ever got out of anyone.",
        ],
      ),
    ],
  },
  {
    id: "wedding",
    about: "news",
    with: {
      snag: [
        "The bride's mother has asked for a room with no windows, and won't say why",
        "He's {age} and says he's thirty, and all his cousins are coming",
        "They've each invited the same {few} people they can't stand, to please the other",
        "The ring's been swallowed by a {beast}, and everyone is waiting",
        "Nobody's told the first husband, and he's making the {food}",
        "They've lost the {thing} it's all supposed to be sworn on",
      ],
    },
    open: [
      "There's a wedding coming, {who} and somebody from {place}. {snag}.",
      "{who} is to be married by {day}. {snag}.",
    ],
    thing: "{who.first}'s wedding",
    gist: "you're to be married",
    replies: [
      r(
        "Are you going?",
        [
          "I'm bringing the {food}. Nobody's asked me to, but nobody's ever stopped me either.",
          "I've been told to stand at the back and not mention {place2}. So now I've got to know what happened at {place2}.",
        ],
      ),
      r(
        "Are they happy, though?",
        [
          "You should see {who.him} carrying water. {who.He} spills half of it, smiling. I'd forgotten people did that.",
          "They hold hands under the table and think it's a secret. The table's got a glass top, if you follow me.",
        ],
        [
          r(
            "It gives you hope.",
            "It gives me an itch. But I expect it's the same thing.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Give it a year.",
            "I'll give it {few} and a cradle. {sum}, if you're a betting sort.",
          ),
        ],
      ),
      r(
        "It'll end in tears.",
        [
          "They all do, that's half the fun. Last one, {who2} cried so hard {who2.he} had to be put in the pantry.",
          "Then they'll be good loud ones, and there'll be {food} after.",
        ],
      ),
    ],
  },
  {
    id: "wager",
    about: "news",
    with: {
      bet: [
        "eat {many} pickled eggs before the noon bell",
        "keep quiet from {day} to {day2}",
        "walk to {place} and back with a {thing} on {who.his} head",
        "make {office} laugh",
        "live a week without complaining about {nuisance}",
        "teach a {beast} to climb stairs",
        "stand on one leg through a whole sermon",
        "go {few} days without saying the word 'I'",
      ],
    },
    open: [
      "{who} has bet {who2} {sum} that {who.he} can {bet}. Half of {place} has money on it.",
      "There's a wager on. {who}, {who.he} says {who.he} can {bet}. {who2} says {sum} to nothing {who.he} can't.",
    ],
    thing: "{who.first}'s wager",
    gist: "you've a wager on with {who2}",
    replies: [
      r(
        "Where's your money?",
        [
          "On {who.first}. Not because {who.he}'ll do it. Because {who.he} doesn't know {who.he} can't.",
          "On {who2.first}. I've known {who.first} {many} years, and {who.he}'s never finished a sentence.",
        ],
      ),
      r(
        "How's it going so far?",
        [
          "Badly, and with style. There was a crowd by the end. Somebody sold {food}.",
          "They've stopped twice to argue over the rules. {office} is holding the stakes, so that's that money gone.",
        ],
        [
          r(
            "I'd have done it.",
            "Everyone says so, from about here. It's a different matter when they've started the drum.",
          ),
          r(
            "What if it's a draw?",
            "Then they do it together, tied at the ankle. It's in writing.",
          ),
        ],
      ),
      r(
        "Gambling's a fool's game.",
        [
          "It is. But a fool with a crowd is a feast day, and we've only the {few2}.",
          "So {who.first}'s wife says. She's got {sum2} on {who2.first}.",
        ],
      ),
    ],
  },
  {
    id: "found-thing",
    about: "news",
    with: {
      odd: [
        ["a {thing} with teeth marks in it", "Whose teeth, is what we'd all like to know."],
        ["{few} left boots, all new", "Somewhere there's {few} right ones, and a very strange cobbler."],
        ["a door, standing up by itself", "It was locked. From the other side."],
        ["a chest full of buttons", "{many} hundred. And not two the same."],
        ["a portrait of themselves", "In oils. Looking a bit older."],
        ["a bell with no clapper", "They say you can feel it when you hit it, but not in your ears."],
        ["a jar of teeth, labelled", "Labelled by name. {who2}'s in there, and says {who2.he} has all of {who2.his} own."],
      ],
    },
    open: [
      "{who} was digging behind {place} and came up with {odd}. {odd.1}",
      "Strange thing. {who} knocked through a wall near {place} and there was {odd}. {odd.1}",
    ],
    thing: "what {who.first} dug up",
    gist: "you dug up {odd}",
    replies: [
      r(
        "Where is it now?",
        [
          "{who.first}'s got it under the bed. {who.He} says it's quieter there. I didn't care for the word 'quieter'.",
          "They took it to {place2} to be looked at. It's been looked at by {many} people, and nobody's any wiser.",
        ],
        [
          r(
            "I'd like a look at it.",
            "Say you're a scholar. {who.first} charges everyone else a farthing.",
          ),
          r(
            "I'd bury it again.",
            "That's what {who2} said, and quickly too, for somebody who'd never seen it before.",
          ),
        ],
      ),
      r(
        "Somebody must know.",
        [
          "Somebody does. When it came out, {who2} went the colour of candle wax and remembered a kettle.",
          "The old people do. I asked, and they all wanted to talk about {food}.",
        ],
      ),
      r(
        "People will believe anything.",
        [
          "I was there. I believed it with my own two hands.",
          "Maybe so. But I went home by the long way, and I'm not a nervous person.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "new-hat",
    about: "news",
    with: {
      vanity: [
        ["a hat", "It's got a bird on it. I think the bird was a surprise to everyone."],
        ["a moustache", "It arrived overnight, all at once. Nobody likes to ask."],
        ["shoes with heels", "{who.He}'s seeing over things {who.he}'s never seen over before, and it's changed {who.him}."],
        ["a walking cane", "There's nothing wrong with {who.his} leg. There will be, if {who.he} catches mine with it again."],
        ["a cape", "It's been shut in {few} doors already."],
        ["spectacles", "There's no glass in them. I put my finger through."],
      ],
    },
    open: [
      "Have you seen {who}? {who.He}'s got {vanity}. {vanity.1}",
      "If you pass {who}, say something about {vanity}. {vanity.1}",
    ],
    thing: "{who.first} and {vanity}",
    gist: "you've got yourself {vanity}",
    replies: [
      r(
        "Is it for somebody?",
        [
          "I'd say it's for {who2}. {who.He} walked past {who2.his} door {few} times yesterday, and there's nothing down there but the door.",
          "It's for {who.himself}, I think. {who.He}'s had a thin sort of year. Let {who.him} have it.",
        ],
        [
          r(
            "Has {who2.first} noticed?",
            "{who2.first} asked me if {who.first} was lost.",
          ),
          r(
            "Then I'll say it's splendid.",
            "Do. You'll see {who.him} grow an inch. It costs nothing and it's lovely to watch.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Does it suit {who.him}?",
        [
          "It suits somebody. I keep thinking they'll come and ask for it back.",
          "From the back, in poor light, going away, yes.",
        ],
      ),
      r(
        "It's nobody's business.",
        [
          "Nothing is. If we all stuck to our business there'd be no conversation at all from here to {place}.",
          "Quite right. I'll stop at once. Have you heard what {who.he} paid for it, though? {sum}.",
        ],
      ),
    ],
  },
  {
    id: "recipe-theft",
    about: "news",
    open: [
      "{who} has accused {who2} of stealing a recipe. For {food}. In front of everyone, at {place}.",
      "There were words at {place}. {who} says {who2}'s {food} is {who.his} own mother's, down to the pinch of salt.",
    ],
    thing: "the stolen {food}",
    gist: "you say {who2} stole your {food}",
    replies: [
      r(
        "Which one's better?",
        [
          "I've had {few} helpings of each, in the name of fairness, and I need to go round again.",
          "{who2.first}'s. But if you repeat that, I'll say you said it.",
        ],
        [
          r(
            "Hold a contest.",
            "They're doing it on {day}. {office} is to judge, and he's stopped eating already, to be ready.",
            undefined,
            { mood: 1 },
          ),
          r(
            "How did {who2.he} get it?",
            "{who.first} talks in {who.his} sleep. And there's only a thin wall.",
          ),
        ],
      ),
      r(
        "It's only {food}.",
        [
          "Only! There's families been split over less. Mine, over {food2}.",
          "You'll never say that in {who.first}'s hearing twice. The first person who did is still picking it out of {who2.his} collar.",
        ],
        undefined,
        { mood: -1 },
      ),
      r(
        "What's the secret?",
        [
          "Mustard. Everyone knows it's mustard. We're all being very kind about it.",
          "A thing you'd never think of, and shouldn't. I've seen the jar.",
        ],
      ),
    ],
  },
  {
    id: "sleepwalker",
    about: "news",
    when: town,
    with: {
      act: [
        "sweeping the steps at {place}",
        "selling invisible {food} to nobody",
        "measuring {who2}'s front door",
        "giving a speech to the pump",
        "knocking at every house and asking for {who.himself}",
        "painting somebody else's gate {colour}",
      ],
    },
    open: [
      "{who} walks in {who.his} sleep. They found {who.him} last night, {act}.",
      "You might meet {who} after dark, {act}. Don't wake {who.him}. {who.He}'s asleep.",
    ],
    thing: "{who.first}'s sleepwalking",
    gist: "you were out in your sleep, {act}",
    replies: [
      r(
        "What if you do wake {who.him}?",
        [
          "{who.He} thanks you, very politely, goes home, and hates you for a month.",
          "{who2} did it once. {who.first} asked what year it was and wouldn't believe the answer.",
        ],
      ),
      r(
        "Does {who.he} know?",
        [
          "{who.He} says it's lies. Then {who.he} looks at {who.his} feet, and you can see {who.him} wondering about the mud.",
          "We've agreed not to tell {who.him}. The steps have never been so clean.",
        ],
        [
          r(
            "Somebody ought to keep watch.",
            "We take turns. I'm {day}. You just walk behind with a coat.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Tie the door shut.",
            "They did. {who.He} went by the window, and folded the curtain on the way.",
          ),
        ],
      ),
      r(
        "I'd pay to see that.",
        [
          "You can have it free, most nights, a while after the last bell. Bring something warm.",
          "There's a stool. People bring {drink}. I don't say it's right.",
        ],
      ),
    ],
  },
  {
    id: "inheritance",
    about: "news",
    with: {
      left: [
        ["{few} geese and a debt", "The debt's older than the geese"],
        ["a house with no stairs", "There's a very nice upstairs, by all accounts"],
        ["a boat", "It's in a cellar. It was built in there"],
        ["{many} hats", "All the same hat"],
        ["one glove and a map", "The map's of this street"],
        ["a parrot", "It knows everything the old man ever said about them"],
        ["a chest and no key", "It's been shaken so much that it's surely broken by now"],
      ],
    },
    open: [
      "{who}'s uncle died and left {who.him} {left}. {left.1}.",
      "There was a will read at {place}. {who} had been counting on it for years, and got {left}. {left.1}.",
    ],
    thing: "{who.first}'s inheritance",
    gist: "you've come into {left}",
    replies: [
      r(
        "Poor {who.first}.",
        [
          "Don't be too sorry. {who.He}'s been out of {who.his} own door more this week than in {few} years.",
          "That's what I said, and {who.he} said it was the first thing anybody ever gave {who.him} on purpose.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Who got the money?",
        [
          "{who2}, who isn't even family. {who2.He} once lent the old man an umbrella.",
          "There wasn't any. There was a note saying 'ha', in the box where it should have been.",
        ],
        [
          r(
            "That's a fine revenge.",
            "It took planning. You have to admire it, once you've stopped shouting.",
          ),
          r(
            "Will {who.he} fight it?",
            "{who.He}'s been to {office}. He was told it's not illegal to be disappointing.",
          ),
        ],
      ),
      r(
        "What'll {who.he} do with it?",
        [
          "Sell it, {who.he} says. Then {who.he} goes and stands looking at it. I give it a week before it's got a name.",
          "{who.He} offered it to me for {sum}. I'm ashamed to say how long I thought about it.",
        ],
      ),
    ],
  },
  {
    id: "ghost-story",
    about: "news",
    when: (s) => (s.hour > 18 || s.hour < 7 ? 3 : 1),
    with: {
      sound: [
        "somebody counting",
        "a cradle rocking",
        "a spoon going round in a cup",
        "footsteps that stop when you do",
        "someone humming {song}",
        "a door closing where there's no door",
        "a very quiet argument",
      ],
    },
    open: [
      "Nobody'll sleep in the back room at {who}'s. You lie there, they say, and you hear {sound}.",
      "They've got a haunting near {place}, at {who}'s. No sheet, no chains. Only {sound}.",
    ],
    thing: "the haunting at {who.first}'s",
    gist: "there's {sound} in your back room of a night",
    replies: [
      r(
        "Have you heard it?",
        [
          "I sat up with {who.him}. {few} hours, nothing. Then as I reached for my coat, there it was, and it sounded sorry I was going.",
          "I've heard {who.first} tell it, which is worse. {who.He} does the noise.",
        ],
        [
          r(
            "Who do they think it is?",
            "An old {who2.trade} who had the house before. Never paid the rent. Perhaps it's working it off.",
          ),
          r(
            "What does it want?",
            "Company, I should think. It's what the rest of us want in the middle of the night.",
          ),
        ],
      ),
      r(
        "It'll be rats.",
        [
          "That's what the ratcatcher said. He came out backwards and didn't send a bill.",
          "Then they're rats with regrets.",
        ],
      ),
      r(
        "I'll sleep there, for a price.",
        [
          "{who.first}'d pay {sum}. The last one who tried it took the money, and left a {thing} behind and hasn't come back for it.",
          "Would you? I'll tell {who.him}. Take a candle. Take two, the first one goes out.",
        ],
      ),
    ],
  },
  {
    id: "good-deed",
    about: "news",
    with: {
      kind: [
        "leaving {food} on doorsteps",
        "paying off people's slates at the tavern",
        "mending gates in the night",
        "putting coal in the bins of anyone poorly",
        "darning stockings that were only hung out to dry",
        "sweeping the snow, and there isn't even any snow. Leaves, then",
      ],
    },
    open: [
      "Somebody's been {kind}, all round {place}. Nobody knows who.",
      "There's a mystery on by {place}. Somebody has taken to {kind}.",
    ],
    thing: "whoever's been doing the good deeds",
    replies: [
      r(
        "Who do you suspect?",
        [
          "{who}. {who.He} got ever so cross when I said thank you. Nobody's that cross who hasn't been caught at something.",
          "I'd have said {who}, but it happened to {who.him} as well. Then again, that's just what I'd do.",
        ],
        [
          r(
            "Will you say anything?",
            "Not a word. The moment you're thanked for it, it's a job.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Perhaps it's you.",
            "Me? I've never... who's been saying that? Keep your voice down.",
          ),
        ],
      ),
      r(
        "There's a catch, surely.",
        [
          "That's what {who2} said, and {who2.he} sat up all night to find out. {who2.He} woke with a blanket on.",
          "There's always one of you. I've stopped looking for it. It was making the {food} taste of nothing.",
        ],
      ),
      r(
        "I wish they'd come to me.",
        [
          "You've got to have a door first. That's where it falls down, for a traveller.",
          "Leave a boot out. I can't promise anything. But leave a boot out.",
        ],
      ),
    ],
  },
  {
    id: "duel-of-songs",
    about: "news",
    open: [
      "{who} and {who2} sang at each other for {few} hours at {place}. Neither would stop first. It began with {song}.",
      "You missed a thing at {place}. {who} was singing {song}, {who2} told {who.him} it was the wrong tune, and they had it out, verse by verse, till the lamps were lit.",
    ],
    thing: "the singing at {place}",
    gist: "you and {who2} sang each other to a standstill",
    replies: [
      r(
        "Who won?",
        [
          "Whoever was nearest the door. I got out at the {few2}th verse.",
          "{who.first} had the tune, {who2.first} had the lungs. {office} had a headache, and fined them both.",
        ],
      ),
      r(
        "How does it go, that song?",
        [
          "Up, mostly. Then there's a bit about a {beast}, and then everyone looks at their shoes.",
          "I can't, not in the street. It starts politely and it doesn't finish that way.",
        ],
        [
          r(
            "Just the first line.",
            "'Oh, where have you been with my {thing}?' And that's the respectable part.",
          ),
          r(
            "You're blushing.",
            "It's the weather.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Sounds dreadful.",
        [
          "It was. I'd go again tomorrow. I've brought a cushion.",
          "Worst night I've had since {when}. {many} people have asked me to tell them about it.",
        ],
      ),
    ],
  },
  {
    id: "rent-day",
    about: "news",
    with: {
      dodge: [
        "answering the door as {who.his} own twin",
        "pretending to be out, by shouting it",
        "paying in turnips",
        "moving house one chair at a time",
        "coming down with something, every quarter, on the day",
        "hiding in the clock",
      ],
    },
    open: [
      "The rents have gone up round {place} again. {who} has been {dodge}.",
      "Rent day. You can always tell, {who} has started {dodge}.",
    ],
    thing: "the rents",
    gist: "you've been {dodge} on rent day",
    replies: [
      r(
        "Who owns the houses?",
        [
          "It's a man who owns a man who owns them. I've met the first man. He owes money to {who2}.",
          "Ask {office} and he'll look at his nails. That's how you know it's him.",
        ],
      ),
      r(
        "How do you manage?",
        [
          "I pay late and smile early. It buys me {few} days, every time.",
          "{kin} and I go halves, and we go without {food}. You'd be surprised what you can miss without dying of it.",
        ],
        [
          r(
            "It isn't right.",
            "No. But you said it out loud in the street, and I'll sleep the better for it.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Has nobody refused?",
            "There was a time, over at {place2}, the whole row did. They got the windows mended out of it. People forget that. I don't.",
          ),
        ],
      ),
      r(
        "Rent's rent.",
        [
          "It is. And a damp wall's a damp wall, and only one of them ever gets collected.",
          "Said like somebody who sleeps on roofs.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "wrong-delivery",
    about: "news",
    with: {
      sent: [
        ["{many} pairs of spectacles", "a crate of eels"],
        ["a tombstone", "a birthday cake"],
        ["a cartload of manure", "a harpsichord"],
        ["{few} live lobsters", "a christening gown"],
        ["a barrel of vinegar", "a barrel of wine, for a wedding"],
        ["a stuffed bear", "a nursemaid"],
      ],
    },
    open: [
      "The carter's mixed up two loads. {who} was sent {sent}, and somewhere there's {who2} looking at {sent.1}.",
      "{who} ordered {sent.1} and got {sent}. {who2} got the other one, and hasn't complained, which I think is telling.",
    ],
    thing: "the mixed-up deliveries",
    gist: "the carter left you with {sent}",
    replies: [
      r(
        "Couldn't they just swap?",
        [
          "They could, but they'd have to agree who's to carry it. That was {few} days ago.",
          "{who.first}'s got used to it. {who.He} says it brightens the hall.",
        ],
      ),
      r(
        "What did the carter say?",
        [
          "He said he can't read, and he'd told us so when we hired him, in writing.",
          "He asked for a tip.",
        ],
        [
          r(
            "Honest, at least.",
            "Oh, he's honest. It's the horse that does the addresses.",
          ),
          r(
            "I'd have wrung his neck.",
            "{who} offered. Then he admired {who.his} {thing}, and they're firm friends.",
          ),
        ],
      ),
      r(
        "I'd keep the better one.",
        [
          "That's the trouble. They both think they did.",
          "So would I. And I'd have the curtains drawn, same as {who2} has.",
        ],
      ),
    ],
  },
  {
    id: "learned-dog",
    about: "news",
    with: {
      trick: [
        "add up to {few}",
        "tell a good coin from a bad one",
        "find lost gloves",
        "sit when anybody lies",
        "bark the hours",
        "choose the winning card",
      ],
      pet: ["dog", "pig", "raven", "pony", "goose", "hen", "cat"],
    },
    open: [
      "{who}'s got a {pet} that can {trick}. There's a crowd every evening at {place}.",
      "I paid a farthing at {place} to see {who}'s {pet} {trick}.",
    ],
    thing: "{who.first}'s clever {pet}",
    gist: "you've a {pet} that can {trick}",
    replies: [
      r(
        "It's a trick.",
        [
          "It's {who.first}'s left eyebrow. I sat at the side. But the {pet} works hard for it, I don't grudge a farthing.",
          "Of course it's a trick. I just can't tell which of them is doing it.",
        ],
      ),
      r(
        "Could it really?",
        [
          "It did it {few2} times running. Then it did it to {who2}, and {who2.he} went home early.",
          "It looked straight at me and got it right. I've not felt easy round a {pet} since.",
        ],
        [
          r(
            "I should ask it something.",
            "Ask it what {who.first} makes in a week. I did. The show ended rather suddenly.",
          ),
          r(
            "Poor creature.",
            "It eats {food} off a plate. I've met {who.first}'s children, and I know which I'd be.",
          ),
        ],
      ),
      r(
        "What's it called?",
        [
          "Professor. It wears a little collar, in {colour}. That's the part I'd pay for.",
          "{surname}. After {who.his} old schoolmaster. There's a likeness.",
        ],
      ),
    ],
  },
  {
    id: "moving-away",
    about: "news",
    when: (s) => !s.road,
    open: [
      "{who} is talking of leaving for {othertown}. {who.He} has been talking of it for {few} years, but this time {who.he}'s sold {who.his} {thing}.",
      "They say {who} is off to {othertown} for good. {who.His} {thing}'s up for sale at {place}, and people don't sell that for nothing.",
    ],
    thing: "{who.first} leaving",
    gist: "you're leaving for {othertown}",
    replies: [
      r(
        "What's {who.he} hoping to find?",
        [
          "Somebody who doesn't remember {when}. You can't start again in a street that saw you fall in the trough.",
          "Work, {who.he} says. But {who.he} looks at the road the way you'd look at a person.",
        ],
        [
          r(
            "I understand that.",
            "I thought that you might. You've got the look of somebody who's sold a {thing} or two.",
            undefined,
            { mood: 1 },
          ),
          r(
            "It'll be the same there.",
            "I told {who.him}. {who.He} said, 'Yes, but it'll be the same somewhere else.' I had no answer.",
          ),
        ],
      ),
      r(
        "Will you miss {who.him}?",
        [
          "We've not agreed on a single thing since {when}. I'll be lost.",
          "I've told {who.him} good riddance {few2} times. Every time, I've had to go and stand behind something.",
        ],
      ),
      r(
        "What's {who.he} asking for the {thing}?",
        [
          "{sum}. It's worth half that. Pay it. That's the fare.",
          "{sum}. It squeaks, but it squeaks in a homely way.",
        ],
      ),
    ],
  },
  {
    id: "public-reading",
    about: "news",
    when: town,
    with: {
      rule: [
        "no singing after the second bell",
        "all geese to wear a ribbon",
        "a farthing's tax on hats",
        "no more than {few} people to stand on a corner at once",
        "washing to be hung in order of size",
        "nobody to be called Kit without a permit",
        "dogs to keep to the left",
        "no ladders after dark",
      ],
    },
    open: [
      "They've nailed up a new rule at {place}. {rule}. I read it twice to be sure.",
      "Have you seen the notice by {place}? {rule}, it says. Signed and sealed.",
    ],
    thing: "the new rule",
    replies: [
      r(
        "Who comes up with these?",
        [
          "{office}, on wet afternoons. You can date them by the rain.",
          "Somebody whose neighbour does it. They're all like that. Every law's got a neighbour in it somewhere.",
        ],
      ),
      r(
        "Will anyone obey it?",
        [
          "{who} will. {who.He} obeyed the last one so hard they had to repeal it.",
          "For {few2} days. Then the notice blows down, and we'll all forget at the same speed.",
        ],
        [
          r(
            "I could make it blow down sooner.",
            "I didn't hear that. It's only {few} tacks, though. The top ones are loose.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Rules are there for a reason.",
            "So they are, and one day I'd like to be told one of them.",
          ),
        ],
      ),
      r(
        "There's sense in it, maybe.",
        [
          "I looked for it. I turned the paper over.",
          "You've not met {who}. If you had, you'd know exactly who it was aimed at, and why it'll miss.",
        ],
      ),
    ],
  },
  {
    id: "fallen-out-window",
    about: "news",
    when: town,
    with: {
      land: [
        "a cart of cabbages",
        "{who2}",
        "the awning, which threw {who.him} back",
        "a very surprised {beast}",
        "{who.his} own washing",
        "a barrow of wet clay, and it's kept the shape",
      ],
    },
    open: [
      "{who} fell out of a window at {place} and landed on {land}. Not a scratch.",
      "You'll not believe {who}. Out of an upstairs window, leaning over to see {nuisance}, straight onto {land}.",
    ],
    thing: "{who.first}'s fall",
    gist: "you fell out of a window onto {land}",
    replies: [
      r(
        "Is {who.he} all right?",
        [
          "Better than all right. {who.He}'s been bought {drink} by {many} people. I'm thinking of a window myself.",
          "{who.He} got up, bowed, and went back in by the door. Then {who.he} had to lie down till {day}.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "What was {who.he} doing up there?",
        [
          "Listening. It's always listening. Nobody falls out of a window from minding their own business.",
          "{who.He} says cleaning. The window's never been cleaned in its life, before or since.",
        ],
        [
          r(
            "Listening to what?",
            "To {who2} and somebody, below. And now none of us will ever know, because {who.he} landed on the end of it.",
          ),
          r(
            "I fall off things all the time.",
            "You look as if you do it for a living. {who.first}'s only a beginner.",
          ),
        ],
      ),
      r(
        "I hope somebody laughed.",
        [
          "We all did, once {who.he} had. You've got to wait for them to go first.",
          "{office} laughed so much that he sat in the clay. It was a very full morning.",
        ],
      ),
    ],
  },
  {
    id: "strange-buyer",
    about: "news",
    with: {
      buys: [
        "every {colour} candle in {town}",
        "nothing but {food}, {many} portions of it",
        "broken clocks",
        "keys, with no locks",
        "all the bells {who.he} can find",
        "{many} yards of rope and one cushion",
        "maps of places that aren't there any more",
        "old shoes, one at a time",
      ],
    },
    open: [
      "There's a stranger going about buying {buys}. Pays in good silver. Asked for {who} by name.",
      "Somebody's been to {who}, and to {who2}, and to half of {place}, buying {buys}.",
    ],
    thing: "the stranger who buys things",
    gist: "somebody came to you about {buys}",
    replies: [
      r(
        "What do they look like?",
        [
          "Nobody agrees. {who.first} says tall, {who2.first} says short. They both say the coat was {colour2}, and there was {feature}.",
          "Ordinary. That's what's so worrying. I've never seen anybody work so hard at it.",
        ],
      ),
      r(
        "What could it be for?",
        [
          "I've thought and thought, and the only answers I've got are a surprise party or the end of the world.",
          "{kin} thinks it's for a play. {kin} thinks everything's for a play.",
        ],
        [
          r(
            "I'll ask around.",
            "Do, and come and tell me. I've not had a decent night's sleep since I heard.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Did you sell them anything?",
            "I sold them what I had, for {sum}. Then I went home and counted my things.",
          ),
        ],
      ),
      r(
        "Silver's silver.",
        [
          "It is, and I'm not sending it back. I'm only saying, it was cold. The silver. In the hand.",
          "That's what I said. I said it several times, on the way home.",
        ],
      ),
    ],
  },
  {
    id: "school",
    about: "news",
    when: town,
    with: {
      wrote: [
        "'the magistrate is a cabbage'",
        "{who.his} own name, all along the wall at {place}",
        "a complaint",
        "a love letter to the wrong {who2.trade}",
        "a shopping list, and framed it",
        "'I can write'",
      ],
    },
    open: [
      "{who} has learned to read and write, at {who.his} age. The first thing {who.he} wrote was {wrote}.",
      "Somebody's been teaching letters of an evening near {place}. {who} went, and the first thing {who.he} did was write {wrote}.",
    ],
    thing: "{who.first} learning to write",
    gist: "you've learned your letters",
    replies: [
      r(
        "Good for {who.him}.",
        [
          "I thought so too. I walked past slowly, so {who.he} could read me the sign. It says 'Mind the step'. {many} years I've been minding it on trust.",
          "{who.He} cried, you know. {who.He} said it was like finding out there'd been people talking in the next room all along.",
        ],
        [
          r(
            "Can you read?",
            "I can read faces and weather. I've been thinking about {day}s, though. That's when they hold it.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Who does the teaching?",
            "{who2}, for nothing, with a slate and {food}. I think people come for the {food}, and then it gets into them by accident.",
          ),
        ],
      ),
      r(
        "What use is it?",
        [
          "Ask {who.him}. {who.He} read the bottom of {who.his} lease. {office} has gone away for his health.",
          "None that I ever noticed. But then I wouldn't have, would I?",
        ],
      ),
      r(
        "What did people say?",
        [
          "They laughed, till {who.he} read out what was written on {who2}'s back.",
          "Some said it was too late. {who.He} wrote them down.",
        ],
      ),
    ],
  },
  {
    id: "best-pie",
    about: "news",
    open: [
      "If you eat one thing in {town}, eat {who}'s {food}. {who.He} only makes it on {day}, and there's a queue to {place}.",
      "I dreamt about {who}'s {food} again. {who.He} does it on {day}, over by {place}, and I've to be held back.",
    ],
    thing: "{who.first}'s {food}",
    gist: "your {food} is the best in town",
    replies: [
      r(
        "What's so good about it?",
        [
          "{who.He} puts something in it. I asked {who.him} and {who.he} said 'patience', and then laughed until {who.he} had to sit down.",
          "It tastes like someone's pleased you came. I can't put it any better.",
        ],
      ),
      r(
        "I'll look for {who.him}.",
        [
          "Say I sent you. You won't get more, but {who.he}'ll tell you about my {few} helpings and we'll all have a laugh.",
          "Go early. And take whatever {who.he} gives you. Don't ask for the end piece, there's a list.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "I've had better.",
        [
          "You have not. Where? You have not.",
          "Then you should have stayed there and married it.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
  {
    id: "stopped-clock",
    about: "news",
    when: town,
    open: [
      "The clock at {who}'s stopped, and {who.he} won't have it mended. {who.He} says it's right twice a day and restful for the remainder.",
      "{who} has stopped {who.his} clock on purpose. {who.He} says {who.he}'ll start it again when there's something worth being on time for.",
    ],
    thing: "{who.first}'s stopped clock",
    gist: "you've stopped your clock",
    replies: [
      r(
        "Is something wrong?",
        [
          "It stopped the day {who2} went off to {othertown}. {who.He} hasn't said so. We've all just noticed, separately, and gone quiet.",
          "I took {who.him} {food}, and we didn't talk about it for {few} hours. {who.He} said it was the best talk {who.he}'d had all {season}.",
        ],
        [
          r(
            "You're a good neighbour.",
            "I'm a nosy one. From outside it looks the same.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Time doesn't care.",
            "No. That's why {who.he} wanted to give it a day off.",
          ),
        ],
      ),
      r(
        "How does {who.he} know when to eat?",
        [
          "When {who.he} can smell mine.",
          "{who.He} leans out and asks whoever's going by. It's {who.his} way of having visitors.",
        ],
      ),
      r(
        "I could do with that.",
        [
          "Couldn't we all? I tried it for a morning. I was late for {few} things, and only one of them minded.",
          "You'd need a clock first. You look like someone who goes by the light.",
        ],
      ),
    ],
  },
  {
    id: "tavern-argument",
    about: "news",
    with: {
      claim: [
        "a hen can't walk backwards",
        "the moon's further off in winter",
        "there's no such place as the south",
        "fish sleep",
        "you can't fold a sheet more than {few} times",
        "{who2} is taller than {who2.his} own father was",
        "soup is a drink",
        "a left-handed man can't be drowned",
      ],
    },
    open: [
      "They came to blows last night over whether {claim}. {who} started it. {who.He}'s got a {thing} to prove it.",
      "Settle something. {who} says {claim}. It's gone on for {few2} nights and nobody's had a proper drink.",
    ],
    thing: "whether {claim}",
    gist: "you'll fight anybody who says it isn't so that {claim}",
    replies: [
      r(
        "{who.first}'s right.",
        [
          "Oh, don't tell {who.him} that. {who.He}'ll be unbearable, and I'll owe {who2} {sum}.",
          "You as well? That makes {many} of you. I'm starting to doubt what I've seen.",
        ],
      ),
      r(
        "{who.first}'s wrong.",
        [
          "Thank you! Would you come and say so? You needn't stay. Just put your head round the door and run.",
          "You sound sure. So did {who2}, just before the stool.",
        ],
        [
          r(
            "It's plain good sense.",
            "That's what's missing. I'll take it back to them. It won't survive the night.",
            undefined,
            { mood: 1 },
          ),
          r(
            "How did the stool come into it?",
            "From the left.",
          ),
        ],
      ),
      r(
        "Does it matter?",
        [
          "Not a bit. That's why it's safe to fight about. You should see us when something matters. You could hear a pin.",
          "It keeps us off the rent.",
        ],
      ),
    ],
  },
  {
    id: "return",
    about: "news",
    with: {
      gone: [
        "a loaf",
        "a {thing}",
        "a breath of air",
        "the doctor",
        "a bucket of water",
        "a quick word with {who2}",
      ],
      back: [
        "a wooden leg and a cheerful expression",
        "{few} children and somebody else's hat",
        "a parrot",
        "no explanation at all",
        "money, and nobody likes to ask",
        "an accent",
      ],
    },
    open: [
      "{who} is back. Went out for {gone} {many} years ago, and walked in last night with {back}.",
      "You'll have missed it, being new. {who} went out for {gone}, {many} years back, and came home on {when} with {back}.",
    ],
    thing: "{who.first} coming back",
    gist: "you went out for {gone} and were {many} years about it",
    replies: [
      r(
        "What did the family say?",
        [
          "'You took your time.' Then they moved up. The chair'd been kept. I had to go outside.",
          "They said, 'Did you get it?' And {who.he} had. It was in {who.his} pocket the whole time.",
        ],
        [
          r(
            "I hope someone keeps mine.",
            "Is there someone who might? Then what are you doing standing here talking to me?",
            undefined,
            { mood: 1 },
          ),
          r(
            "I'd have locked the door.",
            "{who2} would have. {who2.He} said so, wiping {who2.his} eyes.",
          ),
        ],
      ),
      r(
        "Where had {who.he} been?",
        [
          "The sea, then the south, then some trouble over a {beast}. After that {who.he} says it's a blur till {place}.",
          "{othertown}, the whole time. One day's walk. We'd all pictured something grander.",
        ],
      ),
      r(
        "Nobody forgets a loaf that long.",
        [
          "I've known people forget longer. I've known people forget on purpose, every day, and never leave the house.",
          "No. But somebody might have been glad of a reason that sounded like a loaf.",
        ],
      ),
    ],
  },
  {
    id: "contest",
    about: "news",
    when: town,
    with: {
      event: [
        "longest beard",
        "loudest sneeze",
        "best-dressed {beast}",
        "straightest carrot",
        "slowest walk",
        "worst singing",
        "biggest onion",
        "most convincing apology",
      ],
    },
    open: [
      "There's a prize going at {place} for the {event}. {who} has won it {few} years running, and there's talk.",
      "You should come to {place} on {day}. They're judging the {event}, and {who} has been in training.",
    ],
    thing: "the prize for the {event}",
    gist: "you've won the {event} {few} years running",
    replies: [
      r(
        "What sort of talk?",
        [
          "That {who.he} cheats. I don't know how you'd cheat at the {event}. {who2} has a diagram.",
          "That {office} is {who.his} cousin. He says that has nothing to do with it. He said it before anybody'd asked.",
        ],
      ),
      r(
        "What's the prize?",
        [
          "A {thing}. The same one, every year. {who.first} gives it back so there's something to win.",
          "{sum} and your name up. {who.first}'s has been up so long that people think it's the name of the building.",
        ],
        [
          r(
            "I might enter.",
            "You? Turn round. Hmm. You've a chance. Don't tell {who.first} I said so.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Let somebody else win.",
            "They tried that. Nobody else wanted it.",
          ),
        ],
      ),
      r(
        "It takes all sorts.",
        [
          "It does, and on {day} they'll all be there, in one place, with {drink}.",
          "You should see the ones who come second.",
        ],
      ),
    ],
  },
  {
    id: "secret-hobby",
    about: "news",
    when: (_, me) => (me.temper === "sly" ? 3 : 1),
    open: [
      "I'm not one to talk. But I went by {who}'s late, and there {who.he} was, {secretly}.",
      "You didn't get this from me. {who}. {secretly}. I saw it through the shutter, plain as {food}.",
    ],
    thing: "what I saw {who.first} doing",
    gist: "you were seen {secretly}",
    replies: [
      r(
        "How long did you watch?",
        [
          "Not long. An hour. I'd lost something. I found it, after about an hour.",
          "Only till my foot went to sleep. The second time.",
        ],
      ),
      r(
        "That's rather sweet.",
        [
          "I thought so. That's why I've only told {few} people.",
          "It is, isn't it? I went home and was nice to {kin}. {kin.He} asked if I was ill.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "You should keep that to yourself.",
        [
          "I was. I was keeping it to myself, and then you came along and looked like somebody who wouldn't mind.",
          "You're right. You're right. It's just that it's a big thing, for one person to hold.",
        ],
        [
          r(
            "Tell me one about yourself, then.",
            "Me? I cry at {song}. Every time. Now we're both carrying something.",
            undefined,
            { mood: 1 },
          ),
          r(
            "I'll say nothing.",
            "No, you don't look as if you would. That's a pity, in a way.",
          ),
        ],
      ),
    ],
  },
  {
    id: "illness-tale",
    about: "news",
    with: {
      cure: [
        "standing in the river to the knees",
        "a hot {food} poultice",
        "sleeping with an onion in each sock",
        "being shouted at",
        "a {beast} in the bed",
        "{few} days without talking",
        "wearing {who.his} hat back to front",
      ],
    },
    open: [
      "{who} had hiccups from {when} until this morning. What cured it was {cure}.",
      "{who} is up and about. {few2} doctors gave {who.him} up, and in the end it was {cure} that did it.",
    ],
    thing: "{who.first}'s cure",
    gist: "you were cured by {cure}",
    replies: [
      r(
        "That can't have been it.",
        [
          "That's what the doctors say. They're very put out. They've asked {who.him} to have it again.",
          "Maybe it wore off by itself. But you'll notice that I've bought an onion.",
        ],
      ),
      r(
        "Who thought of it?",
        [
          "{who2}, who can't stand {who.him}. I think it was meant unkindly. It's a funny old world.",
          "{who.His} grandmother, in a dream, holding a {thing}. You don't argue with that.",
        ],
        [
          r(
            "I'll remember it.",
            "Do. Though it only works if you believe it, or if you've tried everything else. I forget which.",
          ),
          r(
            "I'm glad {who.he}'s better.",
            "So's the whole street. You could hear {who.him} through {few} walls.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Is it catching?",
        [
          "I stood upwind. And I've had {cure}, twice, in case.",
          "Only the cure is. There's {many} of them at it now, round by {place}.",
        ],
      ),
    ],
  },
  {
    id: "apprentice-news",
    about: "news",
    with: {
      did: [
        "sewed {who.himself} to {who.his} own work",
        "sold the shop sign",
        "locked the master in and went to lunch",
        "gave a customer the right change, and the customer fainted",
        "invented something, and it's still going round",
        "painted everything in the place {colour}, for luck",
      ],
    },
    open: [
      "{who}'s taken on as a {who2.trade}'s apprentice, and in the first week {who.he} {did}.",
      "Over by {place}, the {who2.trade} has got a new hand. {who}. So far {who.he}'s {did}.",
    ],
    thing: "{who.first}'s first week",
    gist: "you {did} in your first week",
    replies: [
      r(
        "Will they keep {who.him}?",
        [
          "They daren't let {who.him} go. Nobody else understands what {who.he}'s done.",
          "The master says {who.he} reminds him of somebody. He says it with his head in his hands.",
        ],
      ),
      r(
        "We all start somewhere.",
        [
          "That's true. I started on a roof, at the wrong house. I'd thatched half of it.",
          "I broke {few} things my first day, and two of them were people's hearts. Don't look like that. I was a good-looking child.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "I'd have boxed {who.his} ears.",
        [
          "They tried. {who.He}'s got a helmet now. {who.He} made it. It's the first good thing {who.he}'s made.",
          "Then you'd be a {who2.trade} short, and we've only the one.",
        ],
      ),
    ],
  },
  {
    id: "vanished-item",
    about: "news",
    with: {
      gone: [
        "the clapper of the bell",
        "{who}'s {thing}",
        "one shoe from every pair at {who}'s",
        "the weathervane off {who}'s roof",
        "all the spoons, at {who}'s",
        "{who}'s front step",
        "the 'O' off {who}'s sign",
      ],
    },
    open: [
      "Somebody's taken {gone}. In broad daylight, near {place}. I ask you.",
      "Have you heard? {gone}, gone. And nothing else touched.",
    ],
    thing: "the missing things at {who.first}'s",
    gist: "somebody's been thieving from you",
    replies: [
      r(
        "Who'd want that?",
        [
          "That's what's so frightening. A thief who wants money, you know where you are.",
          "{who2} has been smiling. That's not evidence. But {who2.he} never smiled before {when}.",
        ],
      ),
      r(
        "Don't look at me.",
        [
          "I wasn't. But I am now.",
          "I looked at your hands already, when you came up. You'd have done it more neatly.",
        ],
        [
          r(
            "I'm hurt.",
            "You're flattered. I can tell the difference.",
          ),
          r(
            "What if I found it?",
            "Then there's {sum} in it from {who.first}, and I'd stop checking my own every hour.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "What do the guards say?",
        [
          "They asked for a drawing of it. {who.first} did one. It's up at {place2}, and it looks like nothing on earth.",
          "They've taken a description. Of {who.first}. I don't think they followed.",
        ],
      ),
    ],
  },
  {
    id: "baby",
    about: "news",
    with: {
      named: [
        "after both grandfathers, who couldn't stand each other",
        "{surname}, after the {who2.trade}, and nobody's saying why",
        "after a {beast}. It was a very good one",
        "after the day it came, so it's called Wet",
        "after nobody at all, and it's caused a rift",
      ],
    },
    open: [
      "There's a new baby at {who}'s. {few} bells it took, and a voice like a gate. They've named it {named}.",
      "{who} has become a parent, on {when}, on the way to {place}. The baby's named {named}.",
    ],
    thing: "{who.first}'s baby",
    gist: "you've a new baby at home",
    replies: [
      r(
        "That's good news.",
        [
          "It is. I went in to look for a minute, and it took hold of my finger. I was there till the candles were lit.",
          "It's the best there is. Even {who2} smiled, and it hurt {who2.him}, you could see.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "Who does it look like?",
        [
          "{office}. They all do, to begin with. It's the outrage.",
          "Like {who.first}, but with a plan.",
        ],
        [
          r(
            "What do you give a baby?",
            "{who2} gave it a {thing}. The rest of us gave {food}, and told {who.him} to go to bed.",
          ),
          r(
            "How are they sleeping?",
            "In turns, sitting up, and once in the middle of a sentence. I heard it.",
          ),
        ],
      ),
      r(
        "Another mouth to feed.",
        [
          "Another pair of hands, in {few2} years. You've got to take the long view of babies. Up close they leak.",
          "You were one once. I expect somebody said that over you.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
  },
];
