import type { Kind, Reply, Town } from "./scene";
import { r } from "./scene";

// What people do for a living, and what each can say about it that nobody
// else could. The phrases fit into the topics of src/talk/topics; the tale is
// that trade's own.
export type Trade = {
  n: string;
  // Where it is followed, and what somebody at it might be carrying.
  town?: Town;
  carry?: string;
  stall?: boolean;
  // Things made or sold, all plural; tools, all single; what they are busy
  // doing; what spoils the work; and who buys it, plural.
  wares: readonly string[];
  tools: readonly string[];
  doing: readonly string[];
  bane: readonly string[];
  buyers: string;
  // Something about it that others do not know, as a whole sentence.
  secret: readonly string[];
  tale: { open: string; replies: Reply[]; thing: string };
};
const T = (
  n: string,
  wares: string,
  tools: string,
  doing: string,
  bane: string,
  buyers: string,
  secret: string[],
  thing: string,
  open: string,
  replies: Reply[],
  more: Partial<Trade> = {},
): Trade => ({
  n,
  wares: wares.split(", "),
  tools: tools.split(", "),
  doing: doing.split(", "),
  bane: bane.split(", "),
  buyers,
  secret,
  tale: { open, replies, thing },
  ...more,
});

export const trades: Trade[] = [
  T(
    "cooper",
    "barrels, casks, buckets, butter churns",
    "drawknife, croze, mallet",
    "hooping barrels, shaving staves, chasing leaks",
    "damp oak, a warped stave",
    "the brewers",
    [
      "A barrel holds because every stave wants to spring apart. It's quarrelling that keeps the ale in.",
      "If you want to know a cask is sound, don't look at it. Knock, and listen for the lazy one.",
    ],
    "the man in the barrel",
    "I once sold a barrel with a man in it. He'd climbed in to hide from his wife's brothers, and I'd nailed the lid before he thought to mention it.",
    [
      r(
        "How far did he get?",
        "As far as {place}. The carter said the barrel kept apologising.",
        [
          r(
            "Did you charge him for the barrel?",
            "Half. He'd had half the use of it. We drink together on feast days now, and he always checks the cask first.",
          ),
          r(
            "And the wife's brothers?",
            "They helped roll him home. Laughed so hard they forgot what they'd come to hit him for.",
          ),
        ],
      ),
      r(
        "You didn't notice the weight?",
        "I noticed. I thought, that's a good dense barrel, that is. I was proud of it.",
      ),
      r(
        "That never happened.",
        "Ask anyone who drinks at the Wind and Lantern. They'll tell you it was two men.",
        undefined,
        { mood: -1 },
      ),
    ],
    { carry: "bucket" },
  ),
  T(
    "baker",
    "loaves, seed buns, honey rolls, barley cakes",
    "peel, dough trough, oven rake",
    "proving dough, raking the oven, carrying bread about",
    "damp flour, a cold oven",
    "the early risers",
    [
      "Yesterday's bread is better for you. I say that every day, and it sells yesterday's bread.",
      "You feed the leaven before you feed yourself. Mine's older than my marriage and better tempered.",
    ],
    "the leaven with a name",
    "My leaven's called Old Margery. She was my grandmother's, and she's outlived two ovens and a flood.",
    [
      r(
        "The leaven, or your grandmother?",
        "Both, for a while. They'd the same name. Grandmother said if she couldn't live forever, something in the kitchen ought to.",
        [
          r(
            "What happens if Old Margery dies?",
            "My cousin keeps a jar of her in {town}'s coolest cellar, in secret. A family should always have a spare.",
          ),
          r(
            "Could I have a spoonful?",
            "You'd need to feed her every day, talk to her when it's cold, and never, ever use rye. Come back when you've a kitchen.",
          ),
        ],
      ),
      r(
        "What does she eat?",
        "Flour, water, and once, by accident, a thimble. It's still in there somewhere. Good luck to whoever bites it.",
      ),
      r(
        "You talk to dough?",
        "Dough listens. Name me one customer who does.",
      ),
    ],
  ),
  T(
    "chandler",
    "candles, rushlights, tapers",
    "dipping frame, wick knife, tallow pot",
    "dipping candles, straining tallow, trimming wicks",
    "a hot afternoon, cheap tallow",
    "anyone who reads late",
    [
      "Good wax smells of nothing. If a candle smells sweet, somebody's hiding a sheep in it.",
      "A candle burns slower if you stand it in cold water first. I tell people that after they've bought the second one.",
    ],
    "the candles that whistled",
    "I made a batch of candles that whistled. Something in the wick. Very faint, like a kettle two houses off.",
    [
      r(
        "What did you do with them?",
        "Sold the lot to {who}. {who.He} says the house has never felt less lonely.",
        [
          r(
            "Can you make more?",
            "I've tried for {few} years. I think it was the string, and the man who made the string has gone off to sea.",
          ),
          r(
            "I'd have been terrified.",
            "My apprentice was. Slept in the yard till they were gone, and it was a frost.",
          ),
        ],
      ),
      r(
        "What tune?",
        "No tune. One note, going up. As if it were about to ask you something.",
      ),
      r(
        "Sounds like a fault.",
        "Everything's a fault till somebody wants it.",
      ),
    ],
    { stall: true },
  ),
  T(
    "weaver",
    "blankets, shawls, linen sheets",
    "shuttle, loom comb, warping board",
    "warping the loom, throwing the shuttle, picking out mistakes",
    "a snapped thread, moths",
    "the tailors",
    [
      "There's one mistake in every cloth I make. The first was an accident. The rest are so nobody can say which.",
      "Hold cloth up to the light before you pay. The holes are honest, even when the seller isn't.",
    ],
    "the cloth with a face in it",
    "There's a blanket of mine that has a face in it. I never wove a face. You only see it when the bed's unmade.",
    [
      r(
        "Whose face?",
        "The buyer says it's her uncle. I've met the uncle, and I'm sorry to say she's right.",
        [
          r(
            "Did she bring it back?",
            "She did not. She says he's better company folded.",
          ),
          r(
            "Did you ever see it?",
            "Once, out of the corner of my eye. I straightened the bed and we've not spoken of it since.",
          ),
        ],
      ),
      r(
        "It's a trick of the threads.",
        "That's what I said. Then it was there again after washing, looking cleaner.",
      ),
      r(
        "I'd pay double for that.",
        "You'd be the third to say so. It's the plain ones I can't shift.",
      ),
    ],
  ),
  T(
    "dyer's hand",
    "bolts of blue, red shawls, dyed ribbons",
    "vat paddle, drying line, mordant jar",
    "stirring vats, wringing cloth, rinsing out the reds",
    "hard water, a dirty vat",
    "the drapers",
    [
      "Look at the elbows, not the hands. Anyone can wash their hands.",
      "Blue isn't blue in the vat. It comes out green, and turns while you watch it. I've done it {many} years and I still stop to look.",
    ],
    "the blue cat",
    "You'll have seen the blue cat, if you've been about {place}. That was my fault, and I've stopped apologising.",
    [
      r(
        "How do you dye a cat?",
        "You don't. You leave the lid off the woad and the cat does the rest. Very thorough animal.",
        [
          r(
            "Will it wear off?",
            "It's been {few} months. I think it's fond of it now. It sits where the light's good.",
          ),
          r(
            "Whose cat is it?",
            "{who} says it isn't {who.his}. {who.He} said it was, before.",
          ),
        ],
      ),
      r(
        "I haven't seen it.",
        "Then you will, and you'll think you're ill. You aren't. It's the cat.",
      ),
      r(
        "Is the cat all right?",
        "Fatter than ever. People feed a blue cat. Nobody ever fed it when it was grey.",
        undefined,
        { mood: 1 },
      ),
    ],
    { carry: "bucket" },
  ),
  T(
    "fishmonger",
    "eels, trout, herrings, crabs",
    "gutting knife, brine tub, scaling brush",
    "gutting eels, packing fish in salt, shouting prices",
    "a warm morning, gulls",
    "the cooks",
    [
      "Look a fish in the eye. If it looks back, buy it. If it looks through you, walk on.",
      "Nobody smells it but strangers. My own family think everyone else smells odd.",
    ],
    "the eel that came back",
    "I've sold the same eel three times. It gets out, goes down the gutter to the river, and there it is in the trap again by {day}.",
    [
      r(
        "How do you know it's the same one?",
        "Notch in the tail. And the expression. Most eels don't have an opinion of you.",
        [
          r(
            "Perhaps you should let it be.",
            "I've started leaving the trap open on its side of the pier. Don't tell {who}, {who.he} thinks I'm hard.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Sell it a fourth time.",
            "It's in the tub now. If you hear a splash behind me, just keep talking.",
          ),
        ],
      ),
      r(
        "Three customers must be angry.",
        "Two. The third one said it was the best night out {who.he} ever had, chasing it down the stairs.",
      ),
      r(
        "What do you call it?",
        "Profit.",
      ),
    ],
    { carry: "crate", stall: true, town: "crosswind" },
  ),
  T(
    "costermonger",
    "onions, winter apples, turnips, pears, cabbages",
    "barrow, hand scale, sorting knife",
    "turning the good side out, sorting apples, minding the barrow",
    "frost, small boys",
    "the whole street",
    [
      "The apple on top was picked for its looks. Ask for the second one down. Same tree, less vanity.",
      "I weigh with my hand. The scale's for people who don't trust hands.",
    ],
    "the prize turnip",
    "I grew a turnip the size of a stool. {who} sat on it. For a whole evening, before anyone said.",
    [
      r(
        "What did you do with it after?",
        "Couldn't sell it, could I? Who wants a sat-on turnip? We've got it by the hearth. It's the best seat in the house.",
        [
          r("It'll rot.", "So will the stool. The turnip's just honest about it."),
          r(
            "How do you grow one that big?",
            "Neglect. I'd forgotten I'd planted it. There's a lesson there and I don't care for it.",
          ),
        ],
      ),
      r(
        "Didn't {who.first} notice?",
        "{who.He} said it was firmer than {who.he} was used to. That's all.",
      ),
      r(
        "I've seen bigger.",
        "Everybody's seen bigger. Nobody ever seems to have it with them.",
        undefined,
        { mood: -1 },
      ),
    ],
    { carry: "crate", stall: true },
  ),
  T(
    "spice carrier",
    "bags of pepper, boxes of cloves, jars of mustard",
    "sieve, brass scoop, seal press",
    "sieving pepper, weighing cloves, sneezing",
    "damp, a split sack",
    "the big kitchens",
    [
      "Drop your pepper in water. Pepper floats. Whatever sinks is mouse, or gravel.",
      "A peppercorn's worth more than its weight in most people's promises.",
    ],
    "the great sneeze",
    "I burst a sack of pepper in the Exchange Hall during the oath-taking. {many} aldermen. All at once, like a wall coming down.",
    [
      r(
        "What happened to the oath?",
        "Never finished. So for {few} years now, if you read it strictly, nobody's been alderman of anything.",
        [
          r(
            "Does anyone know?",
            "You, me and the clerk. The clerk's had his supper paid for ever since. I don't ask who by.",
          ),
          r(
            "Has anything got worse?",
            "Not that I've noticed. That's the bit that worries them.",
          ),
        ],
      ),
      r(
        "Were you punished?",
        "They couldn't get the words out. By the time their eyes cleared I'd found some work elsewhere.",
      ),
      r(
        "What a waste of pepper.",
        "That's what my master said. Not a word about the aldermen.",
      ),
    ],
    { carry: "sack", town: "crosswind" },
  ),
  T(
    "miller's hand",
    "sacks of flour, sacks of barley meal, sacks of bran",
    "sack hook, mill bill, sieve",
    "hauling sacks, dressing the stones, sweeping up",
    "weevils, a slack river",
    "the bakers",
    [
      "You can hear when a millstone wants dressing. It starts to sound like a man making excuses.",
      "There's always a pinch missing from the sack. It's in my eyebrows.",
    ],
    "the mill that ran at night",
    "The mill ran by itself one night. Stones turning, no grain, sluice shut. I stood there in my nightshirt with a sack hook, asking it to stop.",
    [
      r(
        "Did it?",
        "It did. That was worse, somehow. It meant it had been listening.",
        [
          r(
            "What was it, truly?",
            "An otter in the sluice gate. That's what we agreed on. I've never seen an otter that heavy.",
          ),
          r(
            "Has it happened since?",
            "Every {day}, if you believe the boy. I sleep on the town side now, with wool in my ears.",
          ),
        ],
      ),
      r(
        "What was it grinding?",
        "Nothing. That's what I can't get past. You could hear it was hungry.",
      ),
      r(
        "You'd been drinking.",
        "I had, after.",
      ),
    ],
    { carry: "sack" },
  ),
  T(
    "charcoal burner",
    "sacks of charcoal, bundles of kindling, pots of tar",
    "turf spade, long rake, sack needle",
    "bagging charcoal, watching the clamp, brushing off soot",
    "rain, wind getting into the clamp",
    "the smiths",
    [
      "You build the fire so that it can't burn. That's the whole trade. Most of my relations could say the same.",
      "White smoke's water, yellow smoke's tar, blue smoke's done. No smoke means you've lost it all.",
    ],
    "the week without sleep",
    "You can't leave a clamp alone, day or night. Longest I've sat awake is {few} days. By the end a badger was giving me advice.",
    [
      r(
        "What did it say?",
        "It said the wind was going round. And it was. I've never been sure what to do about that.",
        [
          r(
            "Did you thank it?",
            "Left it my crusts. You should always pay for advice. It's how you know you're not just hearing things.",
          ),
          r(
            "You need more sleep.",
            "I need a one-legged stool. That's what the old burners sit on. Nod off and it tips you on your face.",
          ),
        ],
      ),
      r(
        "Couldn't somebody take a turn?",
        "{kin} did, once. We don't speak of that clamp. You can still see the place it stood.",
      ),
      r(
        "Is it worth it?",
        "Ask me when the frost comes and everyone's forgotten who warms them.",
      ),
    ],
    { carry: "sack" },
  ),
  T(
    "washerwoman",
    "clean shirts, folded sheets, starched collars",
    "washboard, dolly peg, soap crock",
    "beating shirts, wringing sheets, watching the sky for rain",
    "soot on the wind, a shower",
    "everybody, twice a month",
    [
      "I know who's courting and who's quarrelled, and I never ask. It's all in the pillowcases.",
      "Cold water for blood, hot for grease, and for ink, a new shirt.",
    ],
    "the shirt nobody owns",
    "There's a shirt that comes in every week with everyone's washing, and nobody will own to it. Fine linen. Somebody's initials.",
    [
      r(
        "Whose initials?",
        "That's just it. I asked at {place} and three people went pink and one left town.",
        [
          r(
            "What do you do with it?",
            "Wash it, press it, put it back in a different bundle each week. I want to see who shouts.",
          ),
          r(
            "Keep it, I would.",
            "I tried it on, once. It fitted. I took it straight off again. That's how it starts.",
          ),
        ],
      ),
      r(
        "Perhaps it's a ghost's.",
        "Then the ghost spills gravy.",
      ),
      r(
        "You could ask the watch.",
        "I do the watch's washing. Believe me, I know better.",
      ),
    ],
    { carry: "bucket" },
  ),
  T(
    "water carrier",
    "buckets of water, full jugs, brimming pails",
    "yoke, bucket, rope",
    "carrying water, waiting at the well, spilling as little as I can",
    "ice, a dog underfoot",
    "whoever lives upstairs",
    [
      "Float a bit of wood in the bucket and it won't slop. That's the trade, the whole of it. Took me a year to be told.",
      "The top floors pay a penny more and tip in gossip.",
    ],
    "the count of the stairs",
    "I've counted every stair in {town} that's got a kitchen at the top of it. {stairs}. I see them when I shut my eyes.",
    [
      r(
        "Which are the worst?",
        "The ones by {place}. Every step's a different height. I think the builder was paid by the insult.",
        [
          r(
            "Why not put the kitchens downstairs?",
            "I've said it for years. But then what would I be? A person standing about with a bucket.",
          ),
          r(
            "And the best?",
            "{who.first}'s. Seven steps, a rail, and {who.he} has a cup of something ready when you get there.",
          ),
        ],
      ),
      r(
        "I could carry one up for you.",
        "You're kind. But then they'd want you tomorrow, and I'd have to explain.",
        undefined,
        { mood: 1 },
      ),
      r(
        "You counted?",
        "What else have you got to think about, with a yoke across your neck?",
      ),
    ],
    { carry: "bucket" },
  ),
  T(
    "tinker",
    "mended pans, kettles, tin cups, new handles",
    "soldering iron, snips, rivet hammer",
    "mending kettles, tapping out dents, blowing on coals",
    "a hole beside the last hole, cheap tin",
    "people who won't buy a new one",
    [
      "A mended pan's stronger at the mend. It's the bit beside it you want to watch.",
      "I scratch a little fish under every handle I fit. Turn your pots over sometime.",
    ],
    "the kettle that sings flat",
    "A woman paid me to mend a kettle and then wept, because I'd stopped it singing flat. Her husband used to sing along.",
    [
      r(
        "What did you do?",
        "Bent the spout back, a hair at a time, with her listening. Took all afternoon. We got it nearly wrong enough.",
        [
          r(
            "That was good of you.",
            "I didn't charge for the second half. How would you write it down?",
            undefined,
            { mood: 1 },
          ),
          r(
            "Nearly?",
            "She says it's a touch sharp of how flat he was. She says it's as if he's got better at it.",
          ),
        ],
      ),
      r(
        "Some people are never happy.",
        "Some people are, though. That's how they know when it's gone.",
      ),
      r(
        "You could hear the difference?",
        "In this trade you hear pans in your sleep. Half my work's knowing what a thing used to sound like.",
      ),
    ],
  ),
  T(
    "potter",
    "jugs, bowls, crocks, oil lamps",
    "wheel, wire, rib",
    "throwing jugs, wedging clay, stacking the kiln",
    "a bubble in the clay, thumbs",
    "every kitchen",
    [
      "The clay's from the river bend. In a way you're all drinking out of the river twice.",
      "Tap a bowl with your knuckle. A sound one answers. A cracked one just agrees with you.",
    ],
    "the thumbprint",
    "They dug up a bowl by {place}, hundreds of years old, and there was a thumbprint in the foot of it. I put my own thumb in. It fitted.",
    [
      r(
        "A relation, maybe.",
        "That's what I thought. Some old {last} with cold hands, late for supper, same as me.",
        [
          r(
            "Do you leave prints in yours?",
            "I do now. One thumb, on the foot, where nobody looks. For whoever's digging.",
          ),
          r(
            "Where's the bowl now?",
            "In the Exchange Hall, in a case, with a card that says 'unknown'. I know, though.",
          ),
        ],
      ),
      r(
        "Thumbs are all much alike.",
        "So they are. That's the bit I liked.",
      ),
      r(
        "Did they let you touch it?",
        "They were looking the other way. I'd dropped a jug.",
      ),
    ],
    { carry: "crate" },
  ),
  T(
    "cobbler",
    "boots, clogs, slippers, new soles",
    "awl, last, waxed thread",
    "stitching soles, cutting leather, looking at feet",
    "wet boots left by the fire, a proud customer with small feet",
    "anyone who walks",
    [
      "Everybody's one foot is bigger. They all think it's only them, and they tell me in a whisper.",
      "I can tell you what a person does from the heel. Guards wear the outside. Liars wear both.",
    ],
    "the boots that walked home",
    "I made boots for a man who died before he'd paid. I sold them on. The new owner says they take him to the old one's house if he isn't thinking.",
    [
      r(
        "What does the widow say?",
        "She's got used to him on the step, looking puzzled. She gives him soup. I believe there's to be a wedding.",
        [
          r(
            "Then you made a match.",
            "I made a pair of boots. The rest's leather. But I did put 'matchmaker' on the sign, small.",
          ),
          r(
            "Did you get paid in the end?",
            "Twice. First time that's ever happened. I'm keeping the second one as evidence.",
          ),
        ],
      ),
      r(
        "Boots don't remember.",
        "They remember everything. Look at yours. You go up walls in those, don't you? Don't tell me. I can see it in the toes.",
      ),
      r(
        "I need boots like that.",
        "With the life you lead, I'd want ones that take you somewhere quiet.",
      ),
    ],
  ),
  T(
    "tanner",
    "hides, belts, bellows skins",
    "scraping beam, lime pit, fleshing knife",
    "scraping hides, turning the pits, standing downwind of people",
    "a hot week, flies",
    "the saddlers",
    [
      "Oak bark, water and a year. There's no quicker way. Everything quicker cracks.",
      "The smell's how you know I'm honest. Nobody'd put up with it for a lie.",
    ],
    "the empty bench",
    "I've a bench to myself anywhere in {town}. Theatre, tavern, temple. Crowded as you like, and there I sit with room for my elbows.",
    [
      r(
        "You could wash.",
        "I do wash. This is me washed.",
        [
          r(
            "I've smelled worse.",
            "That's the nicest thing anyone's said since {season}. Where? No, don't. Let me enjoy it.",
            undefined,
            { mood: 1 },
          ),
          r(
            "Doesn't it bother you?",
            "It bothers everyone else. I got over it in the first week. That's the terrible thing about people, we'll get used to anything.",
          ),
        ],
      ),
      r(
        "It must be lonely.",
        "It sorts them out. Whoever sits beside me anyway, that's a friend. I've {few}. How many have you got that you're sure of?",
      ),
      r(
        "I'd noticed. I was being polite.",
        "You were standing very still and breathing very little. I know polite when I see it.",
      ),
    ],
  ),
  T(
    "carpenter",
    "stools, door frames, cradles, coffins",
    "plane, spokeshave, bow saw",
    "planing boards, cutting joints, looking for my pencil",
    "green timber, a nail where there shouldn't be one",
    "new neighbours",
    [
      "Measure the wall, not the room. No room in {town} is square, and most of the people in them aren't either.",
      "I make cradles and coffins with the same plane. I sharpen it between.",
    ],
    "the door to nowhere",
    "I hung a door for {who} that opens onto a wall. {who.He} was very clear about it. Paid extra for the lock.",
    [
      r(
        "Why?",
        "I asked. {who.He} said everybody ought to have one door that's nobody's business.",
        [
          r(
            "I rather like that.",
            "So did I, on the way home. I've measured up for one myself.",
          ),
          r(
            "And what's behind the wall?",
            "The neighbour's pantry. The neighbour says that some nights there's a knock.",
          ),
        ],
      ),
      r(
        "You should have talked {who.him} out of it.",
        "I've talked people out of worse. Never out of money, though. It's a bad habit to get into.",
      ),
      r(
        "Is it a good door?",
        "Best I ever hung. It's never once been slammed.",
      ),
    ],
  ),
  T(
    "mason",
    "lintels, steps, quoins, gravestones",
    "mallet, claw chisel, plumb line",
    "dressing stone, setting steps, breathing dust",
    "a hidden flaw, frost in the mortar",
    "people who mean to stay",
    [
      "Every stone's got a way it was lying when it was made. Set it the same way up and it'll last. Set it otherwise and it sulks, then splits.",
      "There's a face on the north side of {place} that's my old master. He never found it. He's looked.",
    ],
    "the wrong name",
    "I once cut the wrong name on a gravestone. The fellow it did belong to was very decent about it. He comes and looks at it sometimes.",
    [
      r(
        "He's still alive?",
        "Very. He says it's a weight off his mind, knowing it's done and seeing it's well spelled.",
        [
          r(
            "What about the one who was dead?",
            "He got a bigger one, free, and an apology carved on the back in small letters.",
          ),
          r(
            "Did you leave the date blank?",
            "I left room. He's asked me to make the space a bit longer.",
          ),
        ],
      ),
      r(
        "How do you make a mistake like that?",
        "Two cousins, one name, bad handwriting and a cold morning. You'd be amazed what gets carved on a cold morning.",
      ),
      r(
        "Remind me to spell mine for you.",
        "Write it down, date it, and don't be in any hurry to bring it.",
      ),
    ],
  ),
  T(
    "thatcher",
    "bundles of reed, straw ridges, hazel spars",
    "shearing hook, leggett, long needle",
    "cutting reed, pegging ridges, climbing up and down",
    "a gale, birds",
    "anybody who's been rained on",
    [
      "You start at the eaves and work up. Start at the top and you've made a very tidy way for the rain to get in.",
      "Somebody's been running over my ridges at night. Light on the feet, I'll give them that.",
    ],
    "the roof with a view",
    "You see everything from a roof and nobody ever looks up. I've been up there {many} years. I could ruin half the street.",
    [
      r(
        "Why don't you?",
        "They'd stop talking under the eaves. And anyway most of it's sad, not wicked. You'd be surprised.",
        [
          r(
            "What's the best thing you've seen?",
            "{who}, dancing in {who.his} kitchen, with nobody there. I stopped work till {who.he}'d done. It seemed rude to hammer.",
          ),
          r(
            "Does nobody ever look up?",
            "Children do. And lately there's someone else who's up there when I am. We nod.",
          ),
        ],
      ),
      r(
        "I'm fond of a roof myself.",
        "I thought I knew the walk. Keep to the ridge when it's wet, and mind the new work at {place}, it's not pegged.",
        undefined,
        { mood: 1 },
      ),
      r(
        "That's spying.",
        "It's thatching. The spying's free.",
      ),
    ],
  ),
  T(
    "glazier",
    "window panes, lantern glasses, bottles",
    "blowpipe, glass cutter, lead knife",
    "cutting panes, leading windows, sweeping up",
    "children with stones, a sudden chill",
    "the Glass Gardens",
    [
      "Glass wants to break. You just have to talk it into breaking where you'd like.",
      "The green ones are the old ones. When it's all clear as air, we'll be rich and there'll be nothing to look at but outside.",
    ],
    "the window that lies",
    "There's a pane at {place} that makes everyone who looks through it seem taller. It's the only bad pane I ever made, and people queue for it.",
    [
      r(
        "Could you make another?",
        "I've been trying. All I get is good glass. You can't be bad on purpose, not well.",
        [
          r(
            "Which pane is it?",
            "Third along, second up. If you hear someone sigh and stand straighter, you're close.",
          ),
          r(
            "Charge a penny a look.",
            "I thought of it. Then I saw {who} stood there after a bad day, and I thought, no. Leave it be.",
          ),
        ],
      ),
      r(
        "People are vain.",
        "People are short. It isn't the same thing.",
      ),
      r(
        "What about one that makes you thinner?",
        "Don't. {who} has already asked, and brought drawings.",
      ),
    ],
    { carry: "crate", town: "crosswind" },
  ),
  T(
    "beekeeper",
    "honeycombs, jars of honey, cakes of wax",
    "smoker, skep, long feather",
    "smoking hives, straining honey, staying calm",
    "wasps, a wet {season}",
    "sweet-toothed people and chandlers",
    [
      "You tell the bees everything. Births, deaths, who's moved. If you don't, they hear it elsewhere and leave.",
      "A sting's nothing. It's the disappointment in you that hurts.",
    ],
    "what the bees were told",
    "I had to tell the bees I was getting married. You must, or they go. I practised on them before I'd asked anyone.",
    [
      r(
        "Did they approve?",
        "Went quiet. Then one came out and sat on my thumb, looking at me, the way my mother used to.",
        [
          r(
            "And the person you hadn't asked?",
            "Said yes. Was standing behind the hives the whole time, as it turned out. Saved me doing it twice.",
          ),
          r(
            "What if they'd said no?",
            "I'd have moved the hives, and asked somewhere they couldn't hear.",
          ),
        ],
      ),
      r(
        "They're insects.",
        "Don't say that near them.",
        undefined,
        { mood: -1 },
      ),
      r(
        "What else do they know?",
        "Who's got money buried by {place}. But they won't say, and I only get the humming.",
      ),
    ],
  ),
  T(
    "gardener",
    "seedlings, cut lilies, orange trees in tubs",
    "trowel, watering pot, grafting knife",
    "potting up, watering, arguing with slugs",
    "slugs, a door left open in frost",
    "the big houses",
    [
      "Plant on a rising moon, water before the sun, and lie to people about both.",
      "Everything in the glasshouses is trying to get out. Every plant leans on the door.",
    ],
    "the plant that wouldn't die",
    "I've been trying to kill one plant for {few} years. I've dug it up, burnt it, salted it. This {season} it flowered.",
    [
      r(
        "What are the flowers like?",
        "Lovely. That's what's so annoying. Purple, with a gold throat. They smell of victory.",
        [
          r(
            "Then why kill it?",
            "Principle, by now. I couldn't tell you how it started.",
          ),
          r(
            "Sell it as hardy.",
            "Do you know, in {few} years nobody's thought of that? {few} years. I need to sit down.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "Perhaps you've lost.",
        "I have. I water it now. When nobody's looking.",
      ),
      r(
        "What is it?",
        "Nobody knows. It came in on the wind, or somebody's boot. Lift your foot a moment. No, that's just mud.",
      ),
    ],
    { town: "crosswind" },
  ),
  T(
    "salt porter",
    "sacks of salt, salt blocks, bags of grey salt",
    "sack hook, tally stick, back strap",
    "shifting salt, stacking sacks, licking my lips",
    "rain, a hole in the sack",
    "the fishmongers",
    [
      "They tax it going in, they tax it coming out, and they tax it for sitting still. If you see salt move at night, that's why.",
      "Never get salt in your boots. You'll walk like a duke for a week.",
    ],
    "the salt that wasn't",
    "We unloaded {many} sacks last month, and one was sugar. White as the rest. Not a mark on it.",
    [
      r(
        "How did you find out?",
        "The way you'd think. Then I sat on that sack very quietly till the foreman had gone home.",
        [
          r(
            "Where is it now?",
            "Mostly in {kin}. And in a fish pie I'll never forget.",
          ),
          r(
            "Somebody must have missed it.",
            "Somebody in some fine house put a spoonful of salt in their tea. I think about their face when I'm tired.",
          ),
        ],
      ),
      r(
        "You should have reported it.",
        "I did. I reported it was delicious.",
      ),
      r(
        "Do you taste every sack?",
        "I do now.",
      ),
    ],
    { carry: "sack", town: "crosswind" },
  ),
  T(
    "rag-and-bone picker",
    "rags, bent nails, odd shoes",
    "hooked stick, sack, sorting tray",
    "picking over heaps, sorting rags, minding my own business",
    "rain on the rags, a tidy household",
    "the paper makers",
    [
      "You know a street by what it throws out. The richest one in {town} throws out bread. The poorest throws out nothing.",
      "Single shoes. That's the mystery of my life. Where's everybody hopping to?",
    ],
    "the letter in the coat",
    "I found a love letter sewn into a coat lining. {many} years old, never opened. I can't read. I've been carrying it about.",
    [
      r(
        "I could read it to you.",
        "You could. No. No, I've thought about it, and I like it better as it is. It might only be about a coat.",
        [
          r(
            "Then how do you know it's a love letter?",
            "It was sewn over the heart. Nobody does that with a bill.",
          ),
          r(
            "Somebody may be looking for it.",
            "I walk it past {place} once a week, slowly, in case. So far only a dog's taken an interest.",
          ),
        ],
      ),
      r(
        "What will you do with it?",
        "Sew it into something else. It seems to be what it's for.",
      ),
      r(
        "It could be worth money.",
        "Everything's worth money. That's what I tell people. Hardly any of it's worth keeping.",
      ),
    ],
    { carry: "sack" },
  ),
  T(
    "laundry starcher",
    "ruffs, stiff collars, pressed cuffs",
    "goffering iron, starch pan, sleeve board",
    "goffering ruffs, boiling starch, pressing pleats",
    "a damp day, gravy",
    "aldermen",
    [
      "The bigger the ruff, the smaller the reason for it.",
      "I starched one collar so stiff the man couldn't nod. They thought him very wise, for about a week.",
    ],
    "the alderman's ruff",
    "An alderman's ruff caught fire at supper. Mine. My work, I mean. Forty hours of pleating, and he put it in the candle, bowing to a pudding.",
    [
      r(
        "Was he hurt?",
        "Only in his feelings. {who} put him out with the soup. There's now a rule about bowing.",
        [
          r(
            "Did they blame you?",
            "They ordered two more. In case. That fire's fed my family since {season}.",
          ),
          r(
            "And the pudding?",
            "Untouched. It came out of it with more dignity than anyone.",
          ),
        ],
      ),
      r(
        "Why wear such a thing?",
        "So everyone can see you don't have to carry anything, or look down.",
      ),
      r(
        "Serves him right.",
        "I'll pretend I didn't hear that, and I'll remember it all afternoon.",
        undefined,
        { mood: 1 },
      ),
    ],
    { town: "crosswind" },
  ),
  T(
    "ropemaker",
    "cables, clothes lines, bell ropes, halters",
    "rope walk hook, top cart, fid",
    "walking backwards, twisting strands, tarring ends",
    "a knot in the strand, mice",
    "the bargemen",
    [
      "I walk backwards for a living. About {few} miles a day. I've seen where I've been more than anyone in {town}.",
      "A rope tells you before it goes. It hums. If it hums, don't be brave.",
    ],
    "the bell rope",
    "I made the bell rope for Bell Court. Every time it rings I think, that's me, that is. I'm the bit nobody hears.",
    [
      r(
        "They'd miss you soon enough.",
        "That's kind. They'd have to climb up and shout the hours.",
        [
          r(
            "Has it ever broken?",
            "Never. {who} swung on it for a bet, at noon, and we had {few} noons that day.",
          ),
          r(
            "How long will it last?",
            "Longer than me, if they keep it dry. I've written that on the end. In tar. They'll find it when it frays.",
          ),
        ],
      ),
      r(
        "Is it good rope?",
        "You could hang off it from any roof in the city. Not that anybody would do such a thing.",
      ),
      r(
        "The bell's a nuisance.",
        "It is if you've nowhere to be. Lucky you.",
      ),
    ],
  ),
  T(
    "midwife",
    "swaddling bands, clean aprons, pots of raspberry tea",
    "lamp, clean apron, steady hand",
    "coming home from a birth, boiling linen, waiting for a knock",
    "husbands, a door I can't find in the dark",
    "everyone, once at least",
    [
      "Everybody in {town} under {many} has been slapped by me. It gives one a certain standing.",
      "They're all born cross. It's the ones who stay that way you have to watch.",
    ],
    "the {few} babies in one night",
    "{few} babies in one night, last {season}, at {few2} ends of the city. I ran. I'm not built for it. I'd have borrowed a horse if I'd known how to stop one.",
    [
      r(
        "Did you make it to all of them?",
        "All but one. That one, {who} did, with a lamp in {who.his} teeth and me shouting up the stairwell.",
        [
          r(
            "Is the child well?",
            "Loudest in the street. Comes of starting life being shouted at.",
          ),
          r(
            "What did {who.first} say?",
            "Nothing, for two days. Then {who.he} asked what I pay.",
          ),
        ],
      ),
      r(
        "What do you do about the fathers?",
        "Send them for hot water. I've never once needed that much hot water.",
      ),
      r(
        "You must know everyone.",
        "I know what they looked like before they'd thought of a face to put on.",
      ),
    ],
  ),
  T(
    "ratcatcher",
    "traps, empty cellars, ferret harnesses",
    "ferret, trap, long tongs",
    "setting traps, looking for the ferret, listening at floors",
    "a kind-hearted landlady, cheese thieves",
    "anyone with a cellar",
    [
      "I always leave two. It's not cruelty and it's not kindness. It's the winter's work.",
      "They're cleaner than you'd think, and they never gossip. I've had worse lodgers.",
    ],
    "the missing ferret",
    "You haven't seen a ferret? Cream coloured. Answers to Duchess. She's been inside the walls of {place} since {when}.",
    [
      r(
        "I'll keep an eye out.",
        "Don't chase her. Sit down, look as if you don't care, and hum. She can't abide being ignored.",
        [
          r(
            "What should I hum?",
            "Anything in three-time. She was brought up over a dancing school.",
            undefined,
            { mood: 1 },
          ),
          r(
            "What if she bites?",
            "Then you've found her. Hold still and shout for me.",
          ),
        ],
      ),
      r(
        "What does she live on in there?",
        "That's the thing. My work. She's doing the whole building without me and sending no bill.",
      ),
      r(
        "Perhaps she's happier.",
        "I've thought that. I've left her a note.",
      ),
    ],
  ),
  T(
    "scrivener",
    "letters, petitions, wills, apologies",
    "quill, sand pot, penknife",
    "writing other people's letters, cutting quills, spelling things",
    "blots, people who change their minds at the wax",
    "anybody with something to say and no way to say it",
    [
      "Threats cost more than love letters. Love takes longer, but the threats I have to leave town for.",
      "Half my trade is leaving out what they told me to put in.",
    ],
    "the letters to each other",
    "I write letters for two people who don't know I write for both. They're courting. It's going beautifully. I'm very good.",
    [
      r(
        "What happens when they meet?",
        "I dread it. Each of them's fallen in love with me, by post, and neither one can spell.",
        [
          r(
            "You should tell them.",
            "I've drafted something. It's the best thing I've ever written, and I can't send it.",
          ),
          r(
            "Do they suspect?",
            "He said to me, 'it's as if she knows my very words.' I dropped the ink.",
          ),
        ],
      ),
      r(
        "That's a wicked trick.",
        "Is it? I only ever wrote what they meant. They'd just never have got there.",
        undefined,
        { mood: -1 },
      ),
      r(
        "Charge them for the wedding.",
        "I've already done the vows. Both halves.",
      ),
    ],
  ),
  T(
    "fiddler",
    "jigs, laments, wedding tunes",
    "fiddle, bow, lump of rosin",
    "looking for a wedding, tuning up, keeping my fingers warm",
    "cold hands, requests",
    "brides",
    [
      "There are only {few} tunes. The rest is how fast you play them and who's crying.",
      "If they're dancing, slow down. If they've stopped, speed up. Never look at the soup.",
    ],
    "the tune they can't stop",
    "I made up a tune, for nothing, on a wet day. Now I hear it everywhere. The watch whistle it. They don't know whose it is.",
    [
      r(
        "Tell them it's yours.",
        "I did. A watchman said his grandfather used to sing it. He got quite angry with me.",
        [
          r(
            "Hum it for me?",
            "It goes... no. You've got it already, haven't you? You were doing it as you came up.",
          ),
          r(
            "Write another.",
            "I've written {many}. Better ones. Nobody's stolen a single one.",
          ),
        ],
      ),
      r(
        "That must feel strange.",
        "Like seeing your child across a square, doing well, and it doesn't wave.",
        undefined,
        { mood: 1 },
      ),
      r(
        "Does it have words?",
        "It does now. I shan't repeat them. There's a verse about a goat.",
      ),
    ],
  ),
  T(
    "lamplighter",
    "trimmed wicks, lit lamps, cans of oil",
    "ladder, long wick, oil can",
    "filling lamps, trimming wicks, going home when others get up",
    "wind, moths, people who like the dark",
    "the city, when it pays",
    [
      "I know which lamps get put out on purpose. I light them again, and I don't look round while I do it.",
      "You light them against the wind and put them out with it. The other way you lose your eyebrows. These are new.",
    ],
    "the lamp that lights itself",
    "There's a lamp by {place} that's always lit when I get to it. Never known who does it. It's been {few} years.",
    [
      r(
        "Haven't you waited to see?",
        "Once. All evening, behind a barrel. It didn't get lit, and I felt I'd done something unkind.",
        [
          r(
            "Someone's saving you the climb.",
            "That's what I decided. I leave a bun on the step now, and the bun goes.",
          ),
          r(
            "It could be a signal.",
            "Then somebody's been sent the same message {few} years running, and I hope they answer soon.",
          ),
        ],
      ),
      r(
        "One less for you to do.",
        "It's my favourite one. That's the trouble.",
      ),
      r(
        "Do you mind the dark?",
        "I've never seen it. It's always just in front of me, and I keep putting it out.",
      ),
    ],
  ),
  T(
    "cheesemaker",
    "hard cheeses, smoked cheeses, blue cheeses",
    "curd knife, press, cloth",
    "turning cheeses, washing rinds, keeping mice honest",
    "a warm cellar, mice",
    "anyone with bread",
    [
      "You turn them every day, in the dark, and you don't speak. It's not superstition. I just like it.",
      "The mould's the clever part. I only keep the door shut.",
    ],
    "the cheese that rolled",
    "A whole cheese got away from me at {place}. Round one. It went the length of the street on its edge and nobody would stop it. They cheered.",
    [
      r(
        "Where did it end up?",
        "In {who}'s front room. {who.He} says it knocked. I let {who.him} keep it, it had chosen.",
        [
          r(
            "They should make a race of it.",
            "They have. Every {season}. {few} broken ankles last time and somebody's proposal of marriage.",
          ),
          r(
            "Was it damaged?",
            "Improved. We roll them all a bit now.",
          ),
        ],
      ),
      r(
        "What did it cost you?",
        "Nothing, in the end. I've sold {many} since, to people who want to know if theirs will do it.",
      ),
      r(
        "You could have run faster.",
        "I'd another cheese under each arm. You have to know what you can save.",
      ),
    ],
    { carry: "crate" },
  ),
  T(
    "knife grinder",
    "sharp knives, shears, scythe blades",
    "treadle wheel, whetstone, strop",
    "grinding knives, treadling, ringing my bell",
    "a chipped edge, bone handles",
    "butchers and quiet men",
    [
      "A dull knife's the dangerous one. A sharp one goes where you tell it.",
      "I don't ask what's on the blade. I ask that they rinse it first.",
    ],
    "the knife with no owner",
    "A man left me a knife to grind, a beautiful thing, and never came back for it. That was {few} years ago. I still keep an edge on it.",
    [
      r(
        "Perhaps he can't come back.",
        "I know. But if he does, it'll be ready. I'd hate to be the thing that let him down.",
        [
          r(
            "What did he look like?",
            "In a hurry. That's all I remember. In a hurry, and he said thank you.",
          ),
          r(
            "Would you sell it?",
            "Would you buy one that somebody might be on his way back for?",
          ),
        ],
      ),
      r(
        "I've something wants an edge.",
        "I can see that you have. Bring it sheathed, and in daylight, with a story I can repeat.",
      ),
      r(
        "It's yours by now.",
        "That's what {who} says. Then {who.he} looks at it, and doesn't touch it either.",
      ),
    ],
  ),
  T(
    "apothecary's runner",
    "powders, pills, bottles of syrup",
    "satchel, stoppered bottle, list",
    "running bottles about, reading labels, not dropping things",
    "steps, bad handwriting",
    "the poorly and the worried",
    [
      "Half the bottles are honey and water. They're the ones people swear by.",
      "Never run with leeches. They get excited.",
    ],
    "the two bottles",
    "I once gave the wrong bottle to {who}. Hair tonic, instead of cough syrup. I ran all the way back and {who.he}'d drunk it.",
    [
      r(
        "What happened?",
        "The cough went. Next morning. And {who.he}'s got the shiniest cat in {town}, because the cat had the rest.",
        [
          r(
            "Did you own up?",
            "I told my master. He wrote it down as a discovery.",
          ),
          r(
            "So you're a healer now.",
            "I'm a person who reads the label twice now. It's nearly the same.",
          ),
        ],
      ),
      r(
        "You could have killed {who.him}.",
        "I know. I read every label out loud now. People stare, on the stairs. Let them.",
      ),
      r(
        "Does it work on hair?",
        "Not once. Not on anyone.",
      ),
    ],
  ),
  T(
    "goose herd",
    "geese, goose quills, eggs",
    "long crook, whistle, basket",
    "minding geese, counting geese, being bitten",
    "foxes, a gate left open",
    "the fletchers and the cooks",
    [
      "They can't count past four, but they know if one's missing. I'm the other way about.",
      "If one goose lies down they all do. If one goose runs, I'm late home.",
    ],
    "the goose on the council",
    "One of my geese got into the Exchange Hall while they were voting. It sat in an empty chair. They counted it.",
    [
      r(
        "How did it vote?",
        "With the majority. It's never been let out in public since, it got ideas.",
        [
          r(
            "What was the vote on?",
            "Whether to let geese through {place}. It carried by one.",
          ),
          r(
            "Did anybody object?",
            "{who} did. It bit {who.him}. They wrote that down as debate.",
          ),
        ],
      ),
      r(
        "It'd do no worse than the rest.",
        "It did better. It left when it had finished.",
      ),
      r(
        "Which goose?",
        "That one looking at you. Don't look back, it takes it as a yes.",
      ),
    ],
  ),
  T(
    "bookbinder",
    "ledgers, prayer books, account rolls, almanacs",
    "bone folder, sewing frame, glue pot",
    "sewing pages, pressing covers, waiting for glue",
    "damp, silverfish",
    "clerks",
    [
      "I read the last page first, while the glue's wet. Then I know who to be sorry for.",
      "A book falls open where it's been loved. Or where somebody's dropped soup. Same thing.",
    ],
    "the two ledgers",
    "People bring me ledgers in pairs. Same size, same cover. One to show and one to know. I always do the second one better, it's the one that'll be read.",
    [
      r(
        "Whose?",
        "You'd have to look at the stitching. I use red thread for the honest ones. I'm still on my first reel.",
        [
          r(
            "Somebody should tell the magistrate.",
            "The magistrate has two.",
          ),
          r(
            "Why tell me?",
            "You've a face like the back of a book. I always want to turn it over.",
          ),
        ],
      ),
      r(
        "And you keep quiet?",
        "I'm a binder. I hold things together. That's all I hold.",
      ),
      r(
        "What do they pay?",
        "For the first one, the going rate. For the second one, whatever I say, slowly.",
      ),
    ],
    { town: "crosswind" },
  ),
  T(
    "slate cutter",
    "roof slates, hearth stones, writing slates",
    "slate knife, wedge, trestle",
    "splitting slate, trimming edges, blowing off dust",
    "a blind seam, frost",
    "every roof in Leeward",
    [
      "You don't cut slate. You find out where it was going to split anyway and get there first.",
      "Good slate rings. Bad slate says 'tuck'. If you hear 'tuck' overhead, step sideways.",
    ],
    "the leaf in the slate",
    "I split a slate last {season}, and there was a leaf inside. Pressed flat, every vein of it, in stone. Nobody had seen that leaf before me. Not ever.",
    [
      r(
        "What did you do with it?",
        "It's on my own roof, face down. I like knowing which one it is.",
        [
          r(
            "Why face down?",
            "Rain. And it's had enough of being looked at, I should think, with only me doing it.",
          ),
          r(
            "I'd have sold it.",
            "{who} offered. {who.He} wanted to know what it was for.",
          ),
        ],
      ),
      r(
        "How does a leaf get into stone?",
        "Same way anything gets anywhere. It fell, and nobody moved it for a very long time.",
      ),
      r(
        "It's only a leaf.",
        "So's everything, to begin with.",
      ),
    ],
    { town: "leeward", carry: "crate" },
  ),
  T(
    "peat digger",
    "peats, stacks of turf, bog oak posts",
    "peat spade, barrow, foot board",
    "stacking peats, cutting turf, drying out",
    "a wet {season}, the barrow wheel",
    "every hearth in Leeward",
    [
      "Peat warms you {few} times. Cutting it, stacking it, carting it, stacking it again, and then you burn it and complain it's gone.",
      "The bog keeps what it's given. Butter, boots, my best hat. It'll all come up again one day, good as new.",
    ],
    "the butter in the bog",
    "I dug up a tub of butter in the bog. My grandfather says it was there when his grandfather was cutting. We tried it.",
    [
      r(
        "You ate it?",
        "On a scone. It tasted like the inside of a cupboard. We've put the rest back, somebody might want it.",
        [
          r(
            "Who buries butter?",
            "Somebody hiding it. Somebody saving it. Or somebody with a cow and no idea what day it is. We've all of us been there.",
          ),
          r(
            "Were you ill?",
            "I've never been better. {kin}, now, {kin.he}'s never quite been the same about scones.",
          ),
        ],
      ),
      r(
        "What else is down there?",
        "Trees, standing up. Whole trees, black, with the bark on. You put your spade down and knock on a forest.",
      ),
      r(
        "That's revolting.",
        "It's older than your town. Show it some respect.",
      ),
    ],
    { town: "leeward", carry: "sack" },
  ),
  T(
    "wool sorter",
    "fleeces, bales of wool, felt hats",
    "carding comb, wool shears, sorting table",
    "sorting fleeces, combing out burrs, carding",
    "burrs, a damp fleece",
    "the weavers",
    [
      "Feel that. No, behind the shoulder. That's the only bit of a sheep that's ever been comfortable.",
      "My hands are the softest in Leeward, and nobody'll hold them, on account of the smell.",
    ],
    "the sheep that came to town",
    "There's a sheep that follows its own fleece. We buy the wool, cart it here, and next morning there's the sheep at the door, bald, looking in.",
    [
      r(
        "Does it want it back?",
        "I think it wants to see it's being looked after. We let it in now. It goes round the shelves.",
        [
          r(
            "Whose sheep is it?",
            "{who}'s, by rights. {who.He} says to stop feeding it. We've not been feeding it. {who.He} should ask it.",
          ),
          r(
            "Knit it something.",
            "Out of its own wool? It'd be the first of us to get any wear out of it.",
          ),
        ],
      ),
      r(
        "How does it get past the Wardens?",
        "Walks. It's got more leave to be here than you have, I dare say.",
      ),
      r(
        "It's lost.",
        "It's the least lost creature I ever met.",
      ),
    ],
    { town: "leeward", carry: "sack" },
  ),
  T(
    "lantern maker",
    "lanterns, storm lamps, horn panes",
    "tin snips, horn scraper, punch",
    "punching tin, scraping horn, fitting panes",
    "wind, thin tin",
    "the carters",
    [
      "You hold a lantern low and behind you. Hold it up in front and all you light is your own face, for whoever's out there.",
      "Punch the holes small and you get stars on the wall. That's not for safety. That's for when you're home.",
    ],
    "the lantern on the moor",
    "One of my lanterns is out on the moor. I know, because I can see it, some nights. I sold it to a man who never got to Crosswind.",
    [
      r(
        "How long ago?",
        "{few} winters. And lamp oil lasts one night. I make a good lantern. I don't make them that good.",
        [
          r(
            "Has anyone followed it?",
            "{who} did, a little way. Came back and wouldn't say. {who.He} buys two lanterns now, whenever {who.he} buys one.",
          ),
          r(
            "Marsh light, that is.",
            "It swings. The way you'd carry it. Marsh light doesn't stop and wait for you.",
          ),
        ],
      ),
      r(
        "Doesn't that frighten you?",
        "No. I made it. I hope it's some use to him.",
      ),
      r(
        "I'll look out for it.",
        "Do. But if it turns off the road, you stay on it.",
        undefined,
        { mood: 1 },
      ),
    ],
    { town: "leeward", stall: true },
  ),
  T(
    "shrine keeper",
    "tapers, blessings, bowls of soup",
    "broom, bell, collecting bowl",
    "sweeping the steps, ladling soup, listening",
    "leaves, people who want an answer by {day}",
    "pilgrims",
    [
      "They come all this way to ask, and most of them know already. I just sweep till they've said it out loud.",
      "The bowl's always got a button in it. Same button. I put it back so whoever it is won't be embarrassed.",
    ],
    "the pilgrim who stayed",
    "A pilgrim came to sit for an hour, and that was {few} years ago. {who.He}'s still here. {who}. You'll have walked past {who.him}.",
    [
      r(
        "What was {who.he} looking for?",
        "I asked. {who.He} said {who.he}'d forgotten, but the soup was good. I think that may have been it.",
        [
          r(
            "I should try the soup.",
            "Come at noon. Bring a bowl. Don't bring a question, there's a queue.",
          ),
          r(
            "Does {who.he} pay?",
            "{who.He} mends the roof. I'd have a pilgrim up there every year, if I could choose what they were sorry for.",
          ),
        ],
      ),
      r(
        "Don't you want {who.him} to move on?",
        "I did at first. Then one morning {who.he} wasn't there, and I'd set out two cups.",
      ),
      r(
        "What do most of them ask?",
        "Whether they were right to leave. Wherever it was. I've never met one who asks whether they were right to stay.",
      ),
    ],
    { town: "leeward" },
  ),
  T(
    "crier",
    "notices, warnings, announcements",
    "bell, scroll, lozenge",
    "crying the hours, reading out notices, resting my voice",
    "a sore throat, long names",
    "the reeve",
    [
      "I read it all in the same voice. Births, hangings, lost gloves. It's not my place to have a favourite.",
      "They can't hear a word past the second row. I once read out a stew recipe. We got a complaint about the salt.",
    ],
    "the wrong day",
    "I cried the wrong day once. Told all of Leeward it was the day after. Half of them stayed ahead for a week, sooner than admit it.",
    [
      r(
        "Did nobody notice?",
        "Two people were married on a day that hadn't happened. The reeve says it counts, but they've got to be patient about anniversaries.",
        [
          r(
            "Did you correct it?",
            "I had to cry the day backwards. 'Oyez, it is still yesterday.' I've never been listened to so hard.",
          ),
          r(
            "Which half were you in?",
            "Ahead. It was nice. I'd got everything done.",
          ),
        ],
      ),
      r(
        "What day is it now?",
        "Who's asking? Do you owe somebody something?",
      ),
      r(
        "You must have been dismissed.",
        "They couldn't agree when to do it.",
      ),
    ],
    { town: "leeward" },
  ),
  T(
    "herb wife",
    "bundles of comfrey, bunches of mint, twists of feverfew",
    "sickle, drying rack, pestle",
    "tying herbs, grinding roots, saying no to people",
    "mildew, goats",
    "people who can't afford the apothecary",
    [
      "The one that cures and the one that kills grow side by side, and I've seen them on the same stalk. It's all in how much.",
      "Mint for the stomach, comfrey for the bone, and for a broken heart, chop some wood. Not a herb. Just chop it.",
    ],
    "the love potion",
    "A young man wants a love potion. Every week. Every week I sell him mint tea, and every week he's a bit cleaner when he comes.",
    [
      r(
        "Is it working?",
        "He's learned to ask how I am. He's started carrying things for his neighbours. At this rate he won't need the girl.",
        [
          r(
            "Who's the girl?",
            "{who}. {who.He}'d have had him in the first week, if he'd only stood still and washed. I'm not allowed to say.",
          ),
          r(
            "You're robbing him.",
            "A farthing a week. Show me a tutor who'd do it for that.",
          ),
        ],
      ),
      r(
        "Is there such a thing?",
        "There's soup. There's listening. In a bottle, no.",
      ),
      r(
        "I'll take one.",
        "For whom? No? Then have the mint and think about it.",
      ),
    ],
    { carry: "sack" },
  ),
];

// Work that goes with a post or a journey, not a shop.
const watch: Trade[] = [
  T(
    "watchman",
    "tolls, fines, warnings",
    "baton, lantern, whistle",
    "walking rounds, checking doors, standing about on purpose",
    "rain down the neck, a captain in a mood",
    "the captain",
    [
      "The rounds are the same every night, and we're not meant to say so. You didn't hear me say so.",
      "Your feet go first. Then your knees. Then your sense of humour, and that's when they make you a sergeant.",
    ],
    "the door that's always open",
    "There's a door by {place} I've found open every night for {few} months. I shut it. Next night, open. I've started saying goodnight to it.",
    [
      r(
        "Have you looked inside?",
        "Mops. It's a mop cupboard. I've questioned the mops.",
        [
          r("Put a guard on it.", "That's what they said. It's me. I'm the guard."),
          r(
            "Bad latch.",
            "I'll thank you not to solve it. It's the only interesting door on the round.",
          ),
        ],
      ),
      r(
        "Somebody's testing you.",
        "That's what I wrote in the book. The captain wrote 'who?' beside it. I've not stopped thinking about it since.",
      ),
      r(
        "Is that all you do at night?",
        "It's a peaceful city. That's what we're for. Being bored so that nobody else has to be frightened.",
      ),
    ],
    { town: "crosswind" },
  ),
  T(
    "watchman",
    "warnings, passes, fines",
    "sword, whetstone, spare bootlace",
    "looking stern, walking rounds, polishing a helmet that's never clean",
    "pigeons, early mornings",
    "the captain",
    [
      "The helmet's so you can't see who's under it. It works both ways. I've arrested my own brother-in-law.",
      "If you want a watchman to look the other way, tell him there's a sergeant coming. He'll look every way there is.",
    ],
    "the pigeon's warrant",
    "There's a pigeon with a warrant out. I'm serious. It took the magistrate's seal off the table, wax and all, and flew.",
    [
      r(
        "Have you caught it?",
        "I've arrested {few} pigeons. None of them would say a word.",
        [
          r(
            "Which one has the seal?",
            "It'd be the one on the Exchange Hall roof, with the letter from the law in its nest. Technically, any egg it lays is official.",
          ),
          r(
            "What's the sentence?",
            "Pie. But nobody wants to eat a public servant's seal.",
          ),
        ],
      ),
      r(
        "Is this what my taxes pay for?",
        "You've never paid a tax in your life. I can tell by how upright you stand.",
      ),
      r(
        "I may have seen it.",
        "Don't approach it. It's got the power to sign things.",
        undefined,
        { mood: 1 },
      ),
    ],
    { town: "crosswind" },
  ),
  T(
    "Warden",
    "passes, order, silence",
    "sword, visor, oilcloth",
    "keeping the gate, standing my post, watching hands",
    "fog, a badly folded pass",
    "the captain of Wardens",
    [
      "We don't shout. If a Warden's shouting, it's already gone wrong.",
      "You can tell an honest pass by the crease. Nobody forges the crease.",
    ],
    "the man at the gate",
    "There's a man who comes to the Toll Gate every {day}, pays his toll, walks to the market, turns round and goes home. Twenty silver. I asked him why.",
    [
      r(
        "What did he say?",
        "He said, 'Because one day you'll be the one who smiles.' I haven't. But I've started to look for him.",
        [
          r(
            "You should smile.",
            "I'm working up to it. There's a form.",
            undefined,
            { mood: 1 },
          ),
          r(
            "He must be rich.",
            "His boots are string. I'd let him through for nothing, and I think it'd ruin it.",
          ),
        ],
      ),
      r(
        "Suspicious.",
        "That's what I wrote. Then I wrote it again the next week. By now it reads like a diary.",
      ),
      r(
        "It's a stiff toll.",
        "It is. That's what makes it a wall. We couldn't afford stone.",
      ),
    ],
    { town: "leeward" },
  ),
  T(
    "Warden",
    "passes, notices, order",
    "sword, lantern, boot brush",
    "walking the bounds, checking papers, keeping my buttons straight",
    "sheep, wind under the visor",
    "the captain of Wardens",
    [
      "We're drilled to stand a whole watch without moving. The trick is to do sums.",
      "Crosswind's watch joke that we sleep standing up. It's a joke. It's mostly a joke.",
    ],
    "the snowman",
    "Last winter somebody built a snowman in front of Warden Hall in full uniform. Visor, sword, everything. It stood three watches before anyone relieved it.",
    [
      r(
        "Three watches?",
        "Best post it's ever had. Never late, never slouched. The captain commended it, by mistake, in writing.",
        [
          r(
            "Who built it?",
            "I've no idea. And I've no idea why my spare visor was damp.",
          ),
          r(
            "What became of it?",
            "It left the service in {season}. Very gradually.",
          ),
        ],
      ),
      r(
        "I didn't think Wardens told jokes.",
        "We're allowed one a year. You've had it.",
      ),
      r(
        "Did anybody laugh?",
        "Behind the visor, who'd know? That's what they're for.",
      ),
    ],
    { town: "leeward" },
  ),
];
const bow: Trade[] = [
  T(
    "roof sentry",
    "warnings, whistles",
    "bow, wind-rag, wax",
    "watching the street, keeping out of the wind, counting chimneys",
    "a cross wind, pigeons",
    "the captain",
    [
      "You learn everybody's bald spot. I couldn't pick out a face in this town, but I know {many} hats.",
      "Wind comes over the ridge and drops. Aim at the chimney if you want to hit the door.",
    ],
    "the washing line",
    "Somebody down there signals with their washing. Two shirts and a stocking, then next day, one shirt and two stockings. I've been writing it down.",
    [
      r(
        "What does it say?",
        "So far, 'two shirts and a stocking'. But I'm onto something. You'll see.",
        [
          r(
            "It's just washing.",
            "That's exactly what they'd want hung out.",
          ),
          r(
            "Hang something back.",
            "I did. My spare hose, from the parapet. Next day: a red petticoat. What does that mean? What have I agreed to?",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "You need to come down more often.",
        "I came down in {season}. Everyone was enormous.",
      ),
      r(
        "It's lonely work, then.",
        "There's a cat. We don't always agree.",
      ),
    ],
  ),
];
const keep: Trade[] = [
  T(
    "soldier of the watch",
    "arrests, guard duty, excuses",
    "sword, kettle helm, dice",
    "guard duty, oiling mail, waiting for dinner",
    "rust, drill at dawn",
    "Captain Voss",
    [
      "Mail weighs more in the morning. It's the same mail. Nobody can explain it.",
      "They teach you {few} ways to use a sword. In {many} years I've used one: hold it and look tired.",
    ],
    "the duel over soup",
    "I've fought one duel. Over soup. He said mine had more meat in it. By the time we'd found seconds, the soup was cold and neither of us wanted it.",
    [
      r(
        "Who won?",
        "The dog.",
        [
          r(
            "Are you friends now?",
            "He was best man at my wedding. He served the soup. He gave me hardly any meat, and he watched me see it.",
          ),
          r(
            "Did you really have more?",
            "Of course I did. That's why I had to fight.",
          ),
        ],
      ),
      r(
        "Men have died for less.",
        "They have. I think of it whenever someone gives a speech.",
      ),
      r(
        "What kind of soup?",
        "Do you know, you're the first person to ask the right question. Barley.",
        undefined,
        { mood: 1 },
      ),
    ],
  ),
];
const saddle: Trade[] = [
  T(
    "messenger",
    "letters, parcels, bad news",
    "saddlebag, spurs, rain cloak",
    "riding messages about, resting the horse, looking for the right door",
    "a loose shoe, dogs",
    "anyone in a hurry",
    [
      "Deliver the bad news standing by the horse. Deliver the good news standing by the kitchen.",
      "A horse knows the way home and nothing else. You'd be amazed how often that's enough.",
    ],
    "the letter that says 'no'",
    "I carried a letter {few} days, through sleet, and it had one word in it. 'No.' I had to wait while she read it. It took her a long time, for one word.",
    [
      r(
        "What was the question?",
        "I'd carried that too, the {season} before. I never knew. I'd have ridden slower.",
        [
          r(
            "Did she send an answer?",
            "She did. Sealed. Heavier than the first. He gave me a gold piece, and wouldn't open it while I was there.",
          ),
          r(
            "It isn't your fault.",
            "No. But it was my knock.",
            undefined,
            { mood: 1 },
          ),
        ],
      ),
      r(
        "You read it?",
        "I read her face. It's bigger writing.",
      ),
      r(
        "Easy money, one word.",
        "They pay by the mile. If they paid by what it weighed, I'd have a house.",
      ),
    ],
  ),
  T(
    "horse dealer",
    "geldings, cart horses, ponies, honest advice",
    "hoof pick, curry comb, halter",
    "trying out a horse, looking at teeth, naming a price",
    "a cough, a buyer who knows horses",
    "people with sore feet",
    [
      "Never look at the horse. Look at how the seller stands. If he's by its bad leg, there it is.",
      "Greys show the dirt, blacks show the sweat, and a dun shows nothing at all. Buy the dun.",
    ],
    "the horse I bought twice",
    "I sold a horse in Leeward, and bought him back in Crosswind a month later without noticing. He noticed. He looked away.",
    [
      r(
        "How did you not notice?",
        "They'd clipped him and called him {who.last}. He'd a new way of walking. He'd been putting on airs.",
        [
          r(
            "Did you lose money?",
            "{many} silver. But he's a better horse. Travel does that, or else it's the shame.",
          ),
          r(
            "Do you still have him?",
            "I couldn't sell him a third time. We know too much about each other.",
          ),
        ],
      ),
      r(
        "So much for honest advice.",
        "It is honest! I never said I'd taken it.",
      ),
      r(
        "Horses forgive.",
        "Horses keep a list.",
      ),
    ],
  ),
];
const load: Trade[] = [
  T(
    "carter",
    "barrels, sacks, other people's furniture, crates of something",
    "whip I never use, brake block, axle grease",
    "carting goods to {to}, listening to that axle, keeping the wheels in the ruts",
    "a dry axle, soft ground",
    "the merchants",
    [
      "Listen to the squeak. When it stops, that's when you've a problem.",
      "Pack the heavy things over the axle, the breakable things on top, and the thing you're not supposed to have under the seat. Joking.",
    ],
    "the box marked 'do not open'",
    "There's a box in the back marked 'do not open'. It's been to Leeward and back {few} times. Nobody ever comes for it, and nobody will let me leave it.",
    [
      r(
        "What do you think is in it?",
        "I used to think gold. Then I thought a snake. Now I think it's empty, and somebody's testing how long I'll go on being polite.",
        [
          r(
            "Open it.",
            "If I open it, I'm the man who opened it. If I don't, I'm the man who's got a mystery. It's a long road. I'd sooner have the mystery.",
          ),
          r(
            "Does it rattle?",
            "Only downhill.",
          ),
        ],
      ),
      r(
        "Who pays you for it?",
        "It's paid for in advance. Both ways. For years. That's the bit that keeps me awake.",
      ),
      r(
        "Drop it in the river.",
        "I thought of that. It started raining.",
      ),
    ],
  ),
  T(
    "wool carter",
    "fleeces, bales of wool, one passenger who won't pay",
    "bale hook, tarpaulin, nosebag",
    "hauling wool to {to}, watching for rain, singing to the horse",
    "a wet load, a hill",
    "the weavers",
    [
      "Dry wool weighs what they say it weighs. Wet wool weighs what the horse says.",
      "Sleep on the load if you must, but tie yourself on. I woke up in a ditch once under {few} hundredweight of comfort.",
    ],
    "the song for the horse",
    "She won't go up the rise unless I sing. Only one song. I've sung it {many} times this year, and I never liked it to begin with.",
    [
      r(
        "What's the song?",
        "It's about a horse who won't go up a hill. She thinks it's a comedy.",
        [
          r(
            "Have you tried another?",
            "I tried a hymn. She sat down.",
          ),
          r(
            "Sing it for me?",
            "On the flat? She'd set off for nothing. Walk with us as far as the rise, and you'll wish you hadn't asked.",
          ),
        ],
      ),
      r(
        "She's training you.",
        "I worked that out in the second year. By then I'd learned the harmonies.",
      ),
      r(
        "Use the whip.",
        "She'd stop talking to me. You've never had {few} hours of a horse not talking to you.",
        undefined,
        { mood: -1 },
      ),
    ],
  ),
];
// Which trades somebody of a kind may have.
export function tradesFor(
  kind: Kind,
  town: Town,
  carry: string,
  stall = false,
): Trade[] {
  if (kind === "watch") return watch.slice(0, 2);
  if (kind === "warden") return watch.slice(2);
  if (kind === "sentry" || kind === "lookout") return bow;
  if (kind === "guard") return keep;
  if (kind === "rider" || kind === "horseman") return saddle;
  if (kind === "carter") return load;
  const fits = trades.filter(
    (t) => (!t.town || t.town === town) && (!carry || t.carry === carry),
  );
  const sells = stall ? fits.filter((t) => t.stall) : [];
  return sells.length ? sells : fits;
}
export const everyTrade = [...trades, ...watch, ...bow, ...keep, ...saddle, ...load];
