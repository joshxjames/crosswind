import { r, isGuard, type Reply, type Topic } from "../scene";

// What the player has done, as it is told in the street: a line or two for
// each of the city's challenges once it is finished (src/challenges.ts).
// Nobody is sure who it was, unless the player tells them.
type Told = { good?: string[]; bad?: string[]; plain?: string[] };
const told: { [id: string]: Told } = {
  "c-ledger": {
    good: [
      "Maren's got her ledger back. Somebody ran the thief down through the stalls, and handed it over the counter. {who} saw it, and has been running on the spot ever since, showing people.",
    ],
  },
  "c-petition": {
    good: [
      "That was Sister Avel's bell you'd have heard. The whole ward turned out. {who} was in {who.his} nightshirt. I've never seen the watch look so outnumbered.",
    ],
  },
  "c-keys": {
    good: [
      "The cells at the Keep are empty. Both of them. Unlocked, not broken. And the turnkey says that he had his keys on him all night. {who} got home for {food}. {who.He}'s hardly put it down.",
    ],
  },
  "c-captain": {
    good: [
      "They read out Captain Voss's accounts in front of the magistrate. Every farthing. {who} says that the captain straightened his gloves the whole time. You could've heard a purse drop.",
    ],
    bad: [
      "Somebody's sold Captain Voss's ledger to the Crows. So now he's still captain, but he does as he's told. {who} says it's the same as before. It's only that somebody else has got the string.",
    ],
  },
  "c-writ": {
    plain: [
      "There's a writ been sealed that never went through the clerk. Tomas has counted the blanks {few} times. {who} says Sergeant Brask's stamp was still warm.",
    ],
  },
  "c-courier": {
    good: [
      "A letter got to Bell Court before noon by way of the rooftops. {who} was hanging out washing, and somebody went by and said 'excuse me'.",
    ],
  },
  "c-pepper": {
    bad: [
      "There's a sack of long pepper gone from the east stall. It was the back sack. {who} has to count them all now, and {who.he} can only do it sneezing.",
    ],
  },
  "c-stall": {
    good: [
      "Two bruisers tried to pull down the east stalls, and somebody put them on their backs in the fruit. Fen's selling the squashed ones at double. {who} bought {few}.",
    ],
  },
  "c-purse": {
    bad: [
      "The money-changer's stopped jingling. He got the whole way to {place} before he noticed. {who} says he just stood there and shook himself, like a dog.",
    ],
  },
  "c-debts": {
    good: [
      "Somebody burned Corvin's notes! In his own brazier. Half the street's out of debt. {who} went to pay him, out of habit, and he'd nothing to look it up in.",
    ],
    bad: [
      "Pell's paid up. Somebody went round with a blade and helped him to remember. He's sold his bed. {who} took him a blanket. Nobody's saying anything about it, and they're saying it quite loudly.",
    ],
  },
  "c-cobbler": {
    good: [
      "A watchman was at the cobbler with a stick, and somebody stopped it. The cobbler's hands are all right. {who} went and got {who.his} boots done that same day, and they didn't even need it.",
    ],
  },
  "c-frame": {
    bad: [
      "They've taken Hob the baker. Found a stolen purse in his apron. {who} doesn't believe it. {who.He} says that Hob couldn't steal a yawn. But it was in there. And his rolls are gone, and Gilda's aren't as good.",
    ],
  },
  "c-bellfire": {
    good: [
      "You can still smell the smoke in Bell Court. Somebody had all three fires out with one bucket before {who} had got done shouting 'Fire'.",
    ],
  },
  "c-sabotage": {
    bad: [
      "The gate guards went to ring their alarm the other night, and the rope came off in their hands. And the powder was soup. {who} heard wheels. {who} always hears wheels.",
    ],
  },
  "c-banner": {
    good: [
      "Did you see it? The people's banner, right up on the North Gate tower. The watch can't get up there to take it down. {who} brings a chair, of an evening, and just looks at it.",
    ],
  },
  "c-letter": {
    good: [
      "Ilse's husband got a letter in the Keep. Nobody carried it. It just came in through the grate. {who} heard him reading it out, down there, over and over. It wasn't very long.",
    ],
  },
  "c-paychest": {
    bad: [
      "The watch haven't been paid. Somebody's had the whole chest. They're going round with holes in their gloves, and {who} got fined {few} times in one morning.",
    ],
  },
  "c-keeproofs": {
    plain: [
      "The urchins at the Keep have got a new record chalked up. Both roofs, and back in the lane. They won't say who. They've drawn a picture. {who} says that it's mostly legs.",
    ],
  },
  "c-wren": {
    good: [
      "Little Wren got lost in Cedar Park, and somebody walked her back to her mother. She says that they didn't say much, and that they went slowly. {who} cried. {who.He}'d never even met the child.",
    ],
  },
  "c-herbs": {
    good: [
      "Agna the weaver's sitting up. The fever broke. It was feverfew, brought in fresh, and {who} says there was still dew on it. She's asked for {food}.",
    ],
  },
  "c-odo": {
    good: [
      "Odo Varr's cleared out. Left in the night, with one bag. Somebody'd warned him. {who} says that he was paler than his own shirt. He was a thief, but I'm glad that it was on his feet.",
    ],
    bad: [
      "They found Odo Varr in Cedar Park. {who} did. {who.He} doesn't walk that way now. I know what he was. I know. But he used to buy his {food} from the same place I do.",
    ],
  },
  "c-gardener": {
    good: [
      "One of the gardeners had her whole month's pay snatched, and somebody chased it down and brought it back. {who} says that they didn't even wait to be thanked. She's called a rose after them. 'Whoever'.",
    ],
  },
  "c-bloom": {
    bad: [
      "Somebody's cut the night lily, at the glasshouse. {many} years it's been there. {who} had sat up with it every night. {who.He} still does. {who.He} says that it's for the stalk.",
    ],
  },
  "c-shakedown": {
    good: [
      "Those two guards who were bleeding the growers at the Glass Gardens? Flat on their backs in the lettuces. {who} says that the lettuces have never been better.",
    ],
  },
  "c-worksfire": {
    good: [
      "The dye-house at the South Works caught, and somebody had it out before the vats went. {who} works there. {who.He}'d been working out what else {who.he} was good at, and hadn't got very far.",
    ],
  },
  "c-powder": {
    bad: [
      "The watch let off a cannon for the alderman, and it said 'phut'. Somebody'd wetted the powder. {who} laughed so much that they took {who.his} name.",
    ],
  },
  "c-foundry": {
    plain: [
      "Somebody's been up the foundry stack inside two minutes. The apprentices are furious. {who} held the watch, and says {who.he}'d only just worked out which way up it went.",
    ],
  },
  "c-cloth": {
    good: [
      "Agna's got her cloth back. It was on the arcade roof the whole time. {who} walked under it for {few} days, and thought it was a nice bit of shade.",
    ],
  },
  "c-tinker": {
    good: [
      "That watchman who was leaning on the tinker leaned on the wrong day. {who} heard it. It went like a pan falling downstairs. The tinker's been whistling.",
    ],
  },
  "c-dues": {
    bad: [
      "The Crows have been round the arcade for their money. They sent somebody new. The glover paid. The potter paid. {who} says the potter's hands won't stop, and you can see it in the jugs.",
    ],
  },
  "c-saltlamp": {
    good: [
      "The Salt Tower's lit again. Somebody climbed it. {few} barges came in that night, one after another, and {who} stood on the quay and counted them, and then counted them again.",
    ],
  },
  "c-smuggle": {
    bad: [
      "Salt's cheap this week. I don't ask. {who} asked, and {who.he} was told that it was a good year for it.",
    ],
  },
  "c-informer": {
    good: [
      "There's {few} houses empty by the Salt Tower. They'd all been named. They all got out the night before. Somebody went round and knocked. {who} got the cat.",
    ],
    bad: [
      "Sly Teodor's dead. He sold people. I won't say that I'm sorry. But {who} said something funny, {who.he} said, 'So who does the deciding, now?'",
    ],
  },
  "h-pot": {
    good: [
      "Marta's got game on again. There were forty drovers in, and nobody talked for a quarter of an hour. {who} had {few} bowls, and is walking about very carefully.",
    ],
  },
  "h-pelt": {
    plain: [
      "Wynn's made a quiver out of one pelt, and there's not a hole in it. {who} looked all over for the mend. It's sat in the window now, and people go past it slowly.",
    ],
  },
  "h-boar": {
    good: [
      "Dunstan's sleeping on the ground again. That boar's gone from the wood, so he's come down out of his tree. {who} says that he waved to it, though. To the tree.",
    ],
  },
  "l-beacon": {
    good: [
      "The Beacon's lit! With Marl's leg how it is, nobody could think who'd done it. {who} came in off the moor that night, and said that {who.he}'d walked the last mile with {who.his} hat off.",
    ],
  },
  "l-post": {
    plain: [
      "The post went over the moor to the Spice Market in under five minutes. {who} got a letter that was still arguing with itself.",
    ],
  },
  "l-ledger": {
    good: [
      "The reeve's put the toll money right. Twelve silver was going in the book, and eight was going in a boot. {who} says that they're mending the pump with it.",
    ],
    bad: [
      "The crier's read out the Wardens' other ledger. The whole thing. Twice. {who} says that the captain stood there with his visor down, and you could see it steam.",
    ],
  },
  "l-pilgrim": {
    good: [
      "Aldith got back to the gate all right. She was frightened of the streets, and somebody just walked with her. {who} sat with her after. She said that it was like having a wall that came along.",
    ],
  },
  "l-lamps": {
    bad: [
      "There were three lamps out on Lantern Row. All at once. And in the morning {who} found wheel marks, and somebody had swept them.",
    ],
  },
  "l-yard": {
    good: [
      "They're cutting stone at the Slate Yard again. Three hired swords, and somebody went in there and came out, and they didn't. {who} took Garrow {food}, and found him just listening to the saws.",
    ],
  },
  "witch-draught": {
    plain: [
      "Somebody's been picking herbs off the rooftops. I ask you. {who} had a very nice bit of mallow up there, and never knew, and now {who.he}'s lost it, and {who.he}'s heartbroken.",
    ],
  },
};
const good: Reply[] = [
  r(
    "That was me.",
    [
      "You? ...You. Well. You're shorter than {who} said. Stand still. I want to be able to say what you looked like.",
      "Get away. No. It was, wasn't it? It's how you said it. You said it like you were owning up.",
      "Then you'll take {food} off me, and you'll not argue. {who} would never forgive me.",
      "I'd a feeling. I said to {kin}, 'It'll be somebody quiet, with awful boots.' No offence. They're lovely, now.",
      "Say that again. No. Don't, somebody'll hear. I'll just stand here knowing it.",
      "And you've been walking about? Like this? Just in the street, with people?",
    ],
    [
      r(
        "Don't make a fuss.",
        [
          "I'm not. This is just my face. It's got something in it. It's that wind.",
          "Too late. I'm making one. You can't see it from there, it's all on the inside.",
        ],
        undefined,
        { mood: 1 },
      ),
      r("It paid well.", [
        "Did it? Good. I never trusted the ones who did it for nothing.",
        "I'd hope so. I'd have paid you myself, if I'd had {sum}, or known that you were coming.",
      ]),
    ],
    { mood: 2 },
  ),
  r("Who do they think did it?", [
    "{who2} says it was {who2.him}. {who2.He} was at {place} the whole time, with me, asleep.",
    "Nobody knows. There's {few2} stories, and in one of them it's a horse.",
    "Somebody with good knees. That's as far as we've got. That rules out most of {place}.",
    "I've heard it was {few2} brothers. I've heard it was a nun. {who2} says that it was the nun's brothers.",
    "{office} says he's got a name. He won't say it. I think that he wants us to guess, and give him one.",
    "They've had a drawing made. It's a hood. It's a very good hood.",
    "The children say it's a ghost. I've stopped correcting them. The ghost's had more done in a week than the council.",
  ]),
  r(
    "It won't last.",
    [
      "No. But it was one good night, and I was there for it. How many d'you think that you get?",
      "That's what {who2} says. I said, neither will you, {who2.first}, and we still ask you round.",
      "Let me have it till {day}. I'll be sensible again by {day}.",
      "It doesn't have to. It's like a good dinner. You don't ask it to stay.",
    ],
    undefined,
    { mood: -1 },
  ),
];
const bad: Reply[] = [
  r(
    "That was me.",
    [
      "I'd not go about saying so. I'd not say it to me. ...I wish that you hadn't.",
      "Was it? You don't look it. That's the worst of it. You look like somebody I'd have asked to hold the ladder.",
      "Why tell me? What am I to do with it? I've got to have {food} tonight, with {who}, and look at {who.him}.",
      "I see. ...I'm going to go on standing here, because my legs have stopped. But I'd like you to know I'm walking away.",
      "Did you know them? No. You'd have to not know them, I suppose.",
    ],
    [
      r(
        "I'm not proud of it.",
        [
          "No. Well. That's something. It's not much. But I've seen people start from less.",
          "Then don't tell me. Tell whoever it was. It'll cost you more, and it'll be worth something.",
        ],
        undefined,
        { mood: 1 },
      ),
      r(
        "It paid well.",
        [
          "It always does. Have you noticed that? You'd think that it'd make people wonder.",
          "I dare say. It had to come out of somebody.",
        ],
        undefined,
        { mood: -1 },
      ),
    ],
    { mood: -2 },
  ),
  r("People have to eat.", [
    "They do. I've noticed that it's always the ones who've eaten who tell me.",
    "So did they, the ones it was done to.",
  ]),
  r(
    "Somebody ought to put it right.",
    [
      "They ought. I'd do it, only I'm {age}, and I've got a bad back, and I'm frightened. That's three things. I only ever tell people about the back.",
      "I keep hoping it'll be somebody by {place}. It's a big town. There must be somebody in it who isn't me.",
    ],
    undefined,
    { mood: 1 },
  ),
];
const plain: Reply[] = [
  r(
    "That was me.",
    [
      "You're never! Show me your boots. ...Well, I'll go to the foot of our stairs. {who} is going to be sick.",
      "I thought there was something about you. You've been standing there as if the ground was only one of the choices.",
    ],
    undefined,
    { mood: 1 },
  ),
  r("Is that allowed?", [
    "I looked it up. Well, I looked up. It's all the law I could find.",
    "Nobody's ever thought to say not. {office} is having a think about it, and he's asked for a chair.",
  ]),
  r("What a waste of time.", [
    "Most of the good things are. You should see what I do with mine.",
    "Whose, though? Nobody's asked for it back.",
  ]),
];
const topic = (id: string, side: keyof Told, open: string[]): Topic => ({
  id: "d-" + id + (side === "bad" ? "-bad" : ""),
  about: "deed",
  when: (s, me) =>
    s.player.deeds.includes(id) &&
    // The way it was settled, where there was a choice.
    (!told[id].good || !told[id].bad || s.player.choices[id] === side) &&
    !s.road &&
    (id.startsWith("l-") ? s.town === "leeward" : s.town === "crosswind") &&
    !isGuard(me.kind) &&
    2.5,
  open,
  thing: side === "bad" ? "that bad business" : "that good turn somebody did",
  replies: side === "good" ? good : side === "bad" ? bad : plain,
});
export const deeds: Topic[] = Object.entries(told).flatMap(([id, t]) =>
  (["good", "bad", "plain"] as const).flatMap((side) =>
    t[side] ? [topic(id, side, t[side])] : [],
  ),
);
