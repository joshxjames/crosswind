import type { Person, Pool, Scene } from "../scene";

// Stories that go on. Somebody has something on their mind, asks what the
// player thinks, and the next time they meet it has moved on, one way or
// the other according to what was said. Each is one person's own: nobody
// else will tell it to this player again.
export type Choice = { say: string; answer: string[]; mood?: number };
export type Chapter = { open: string[]; choices: Choice[] };
export type Arc = {
  id: string;
  when?: (s: Scene, me: Person) => boolean;
  with?: { [slot: string]: Pool };
  thing: string;
  // How it starts: which choice is made here is what `after` goes by.
  first: Chapter;
  // What came of each choice.
  after: Chapter[];
  // And how it ended.
  last: Chapter[];
};
const ch = (
  open: string[],
  ...choices: [string, string[], number?][]
): Chapter => ({
  open,
  choices: choices.map(([say, answer, mood]) => ({ say, answer, mood })),
});
export const arcs: Arc[] = [
  {
    id: "leaving",
    thing: "whether to pack up and leave",
    first: ch(
      [
        "I've a bag packed. It's been behind the door for {few} years. This morning I moved it to the front of the door. {othertown}. What do you think? You've left places.",
      ],
      [
        "Go. The bag knows.",
        [
          "It does, doesn't it? It's been looking at me. {day}, then. I'll go on {day}, before I've had time to have {food}.",
        ],
        1,
      ],
      [
        "Stay. You'd miss it.",
        [
          "I would. I'd miss {who}, and I can't stand {who.him}. All right. I'll put the bag back. But not all the way back.",
        ],
      ],
    ),
    after: [
      ch(
        [
          "I went! I got as far as the top of the rise. I looked at the one, and I looked at the other, and do you know what I'd forgotten? The bag.",
        ],
        [
          "So you'll go again?",
          [
            "I've unpacked it to see what I'd have missed. a {thing}, {few} stockings, and a cheese. I could walk out of here with my hands in my pockets.",
          ],
          1,
        ],
        [
          "Maybe that's your answer.",
          [
            "Maybe. But I tell you, for an hour up there I was from nowhere at all, and I was very good company.",
          ],
        ],
      ),
      ch(
        [
          "I unpacked the bag. It took {few} minutes, for {few} years of thinking. There was a note in it, from me. 'Well done,' it said. I'd been going to read it when I got there.",
        ],
        [
          "Well done anyway.",
          [
            "That's what I thought. I've put it on the shelf. I look at it when I've only been to {place} and back.",
          ],
          1,
        ],
        [
          "Do you regret it?",
          ["On {day}s. The rest of the week there's {who} to see to."],
        ],
      ),
    ],
    last: [
      ch(
        [
          "I'm off tomorrow, and it's properly this time. I've told {who}. {who.He} said, 'About time,' and then held on to my sleeve. If you're ever over there, I'll be the one looking pleased.",
        ],
        [
          "I'll look for you.",
          [
            "Do. Ask for {first}. No. Ask for whoever's making too much {food}.",
          ],
          1,
        ],
        ["Take the bag.", ["I've tied it to my foot."], 1],
      ),
      ch(
        [
          "I gave the bag to {who}'s youngest. She's going to see the sea with it. I told her to look at it for a good long time, and then come and tell me, and to leave nothing out.",
        ],
        [
          "That was a good thing to do.",
          [
            "It was only a bag. But I saw her go up the road with it. And do you know, I felt that I'd gone, too.",
          ],
          1,
        ],
        [
          "She may not come back.",
          ["No. Then I'll know that it was as good as I'd thought."],
        ],
      ),
    ],
  },
  {
    id: "letter",
    thing: "that letter you hadn't opened",
    first: ch(
      [
        "I've had a letter. I've not opened it. It's from {who}, and we've not spoken since {when}. It's either an apology or a bill. Do I open it?",
      ],
      [
        "Open it.",
        [
          "Now? With you there? ...No. Tonight. I'll have {drink}, and I'll open it, and I'll tell you.",
        ],
        1,
      ],
      [
        "Burn it.",
        [
          "Burn it! You're a hard one. I'd never have to know. ...I'll put it near the fire. I'll see what it does.",
        ],
      ],
    ),
    after: [
      ch(
        [
          "I opened it. It was {few} pages. There's nothing in it at all about what happened. It's all about {who.his} garden. The last line says, 'The gate's not locked.'",
        ],
        [
          "Go through the gate.",
          [
            "It's only by {place}. It's {few2} hundred steps. I counted them, last night, and I stopped at the last one.",
          ],
          1,
        ],
        [
          "Write back about your garden.",
          [
            "I haven't got a garden. ...I've got a pot. I could write about the pot. Oh, that's good. {who.He}'d laugh at that.",
          ],
          1,
        ],
      ),
      ch(
        [
          "I did it. I burnt it. And there was one bit that wouldn't go, just the corner. It says 'gate'. Only that. I've been thinking about it night and day. What gate?",
        ],
        [
          "Go and ask.",
          [
            "'I burnt your letter, what did it say?' I'd have to be a braver person. ...Or a sillier one. I could manage sillier.",
          ],
          1,
        ],
        ["Let it go.", ["I did that. It's the corner that won't."]],
      ),
    ],
    last: [
      ch(
        [
          "I went. I got to {who}'s gate, and {who.he} was painting it. {who.He} handed me a brush. We did the whole of it, and neither of us said a thing, and it's {colour}. It's terrible. I'm going back on {day}, there's a fence.",
        ],
        [
          "I'm glad.",
          [
            "So am I. I've got paint in my ear, and I'm so glad I could bite something.",
          ],
          1,
        ],
        [
          "Did you talk about it?",
          [
            "No. We talked about the colour. I think that was it, though. I think that's what we were talking about.",
          ],
        ],
      ),
      ch(
        [
          "I went and said it. 'I burnt your letter.' {who} said, 'Good. I'd been wishing that I hadn't sent it.' And then {who.he} told me what was in it, and it took {few} hours. It was all about a gate.",
        ],
        [
          "So it was an apology?",
          [
            "In a way. It was {who.first}'s way. You've got to know where to stand to see it.",
          ],
          1,
        ],
        [
          "You were lucky.",
          ["I was. I'd not try it again. I've bought a tin to put letters in."],
        ],
      ),
    ],
  },
  {
    id: "fiddle",
    thing: "learning the fiddle",
    first: ch(
      [
        "I've bought a fiddle. I'm {age}, I've got fingers like carrots, and I've bought a fiddle. {who} says that it's a waste of {sum}. Is it?",
      ],
      [
        "Learn one tune. Only one.",
        [
          "One. I could do one. Then I'd be somebody who can play a tune. That's quite different from what I am now. {song}, then. I'll start tonight.",
        ],
        1,
      ],
      [
        "Sell it to a fiddler.",
        [
          "That's sense. That's what it is. I'll take it round to one on {day}. I'll just have a hold of it first.",
        ],
      ],
    ),
    after: [
      ch(
        [
          "I can do the first {few} notes of {song}. If I do them fast, it's a different song. If I do them slowly, the {beast} next door joins in.",
        ],
        [
          "What comes after those?",
          [
            "A sort of cliff. I get to it, and I look over, and I go back to the beginning. But I'm very good at the beginning.",
          ],
          1,
        ],
        [
          "How are the neighbours?",
          [
            "{who} came round. I thought, here we go. And {who.he} said, 'It's a B.' And hummed it. {who.He}'d been lying there every night, waiting for me to get there.",
          ],
          1,
        ],
      ),
      ch(
        [
          "I took it to a fiddler, like you said, and he played it in front of me. My fiddle. I'd no idea that all that was in there. I took it home again. I said that I'd forgotten the case.",
        ],
        [
          "So you'll learn after all?",
          [
            "I've got to, haven't I? It's in there. I've heard it. I can't go leaving it in there.",
          ],
          1,
        ],
        [
          "You've lost your buyer.",
          [
            "I've lost {sum}, and {many} evenings, and all my friends. I've never been so happy.",
          ],
        ],
      ),
    ],
    last: [
      ch(
        [
          "I played it. {song}, the whole way through, on {when}, at {place}. {few} people stopped. One of them was {who}, and {who.he} cried. {who.He} said that it was the relief.",
        ],
        [
          "What's the next tune?",
          [
            "Next? ...I'd not thought that there'd be a next. Oh, no. Oh, there's hundreds.",
          ],
          1,
        ],
        [
          "I wish I'd heard it.",
          [
            "You have, near enough. It's yours. I'd have been on the wall by now, with a {thing}, if you'd said the other thing.",
          ],
          1,
        ],
      ),
      ch(
        [
          "The fiddler teaches me on {day}s. He says that I've got no gift at all. He says that it's a pleasure, because everything I can do, he can see me doing it. I've got {few} tunes.",
        ],
        [
          "That sounds like praise.",
          [
            "It does, if you turn it to the light. I've had it up to the window.",
          ],
          1,
        ],
        [
          "Play for coins.",
          [
            "I did. They paid me to go to {place}. Then somebody there paid me to come back.",
          ],
        ],
      ),
    ],
  },
  {
    id: "stray",
    thing: "that stray at your door",
    with: { pet: ["cat", "dog", "goose", "raven", "hen", "goat"] },
    first: ch(
      [
        "There's a {pet} on my step. It's been there {few} days. I've not fed it. I've told it I'm not going to. It's got a way of not minding. What would you do?",
      ],
      [
        "Feed it.",
        [
          "Just the once, then. A bit of {food}. I'll put it down, and I'll say, 'This isn't anything.' I'll be very clear.",
        ],
        1,
      ],
      [
        "Don't. It'll move on.",
        [
          "That's what I say. It's somebody's. It's got a home. It's only that it keeps looking at mine.",
        ],
      ],
    ),
    after: [
      ch(
        [
          "I fed the {pet}. I told it that it wasn't anything. It's now asleep on my side of the bed, and I'm on the floor, and I've been told to keep my feet in.",
        ],
        [
          "What's it called?",
          [
            "Nothing. I'm not naming it. If you name them, you've had it. ...{who.last}. It just came out. It looked round when I said it.",
          ],
          1,
        ],
        [
          "You've been conquered.",
          [
            "I have. There wasn't even a fight. I'd have liked there to be a fight. For the look of it.",
          ],
        ],
      ),
      ch(
        [
          "It went. The {pet}. On {when}. I opened the door, and there was just the step. I'd told it to go, and it went, and I've never been so angry with anybody.",
        ],
        [
          "It might come back.",
          [
            "I'm not waiting. I've only moved my chair so that I can see the step. The light's better.",
          ],
          1,
        ],
        [
          "You could go and look.",
          [
            "What would I call? I never gave it a name. I'd be going up and down the street, shouting 'I didn't mean it'.",
          ],
          1,
        ],
      ),
    ],
    last: [
      ch(
        [
          "There's {few2} of them now. The {pet} had {few}. In my good hat. I've had to get a bigger bed, and I'm still not in it.",
        ],
        [
          "You look well on it.",
          [
            "I do, don't I? I've not slept, I smell of {food}, and I've got somebody to be home for.",
          ],
          1,
        ],
        [
          "Give one to {who.first}.",
          [
            "{who.He}'s had one. And {who2} has. They come round to compare. I've got a social life, all of a sudden. It's exhausting.",
          ],
        ],
      ),
      ch(
        [
          "It came back. {many} days. It walked in, looked at the chair by the door, and it looked at me, and sat down. It never said a word about it. I've had grown people take that worse.",
        ],
        [
          "Did you feed it?",
          [
            "I'd had {food} on the step every night. It'd gone cold every night. I'd got into the way of it.",
          ],
          1,
        ],
        [
          "What did you call it?",
          [
            "'There You Are.' It's not a name, but it's what I said. And it answers to it.",
          ],
          1,
        ],
      ),
    ],
  },
  {
    id: "contest-entry",
    thing: "going in for that contest",
    with: {
      dish: ["pie", "pickle", "cheese", "seed cake", "chutney", "sausage"],
    },
    first: ch(
      [
        "They're holding a contest at {place}, for the best {dish}. {who} wins it every year. I could do better. I've never said that out loud. Should I go in for it?",
      ],
      [
        "Enter. Win it.",
        [
          "You think so? I'd have to show people. They'd put it in their mouths, and look at me. ...All right. All right! I need lard.",
        ],
        1,
      ],
      [
        "Tell {who.first} you're better.",
        [
          "To {who.his} face? I'd sooner be eaten myself. ...I could leave one on {who.his} step. With no name. Just so that {who.he} knew.",
        ],
      ],
    ),
    after: [
      ch(
        [
          "I'm in. It's on {day}. I've made {many} of them. {dish}, {dish}, {dish}. {kin} has asked if we can have something else. I said, not till I've won.",
        ],
        [
          "What makes yours special?",
          [
            "I put in what {who.first} leaves out. ...Salt. It's only salt. {who.He}'s been winning for {few} years, and nobody's ever dared to say it.",
          ],
          1,
        ],
        [
          "You look terrified.",
          [
            "I've been sick {few2} times. It wasn't the {dish}. I want that understood.",
          ],
        ],
      ),
      ch(
        [
          "I left a {dish} on {who}'s step. No name. Next morning there was the plate, washed, on mine. And a {dish}. With a note. It said, 'Your move.'",
        ],
        [
          "How was it?",
          ["...Better. A bit. Only a bit. I've been up since then."],
          1,
        ],
        [
          "It's a declaration of war.",
          ["It's the nicest thing that anybody's done for me since {when}."],
          1,
        ],
      ),
    ],
    last: [
      ch(
        [
          "I came second. {who} won. {who.He} came over, with the prize in {who.his} hand, and {who.he} said, 'It was the salt, wasn't it?' And then very quietly, {who.he} asked how much.",
        ],
        [
          "Then you won.",
          [
            "That's what {kin} said. I'd have liked the {thing}. But I keep hearing it. 'It was the salt.' I think that I'll hear that when I'm ninety.",
          ],
          1,
        ],
        [
          "Did you tell {who.him}?",
          [
            "I told {who.him} half as much as it is. I'm generous. I'm not a fool.",
          ],
        ],
      ),
      ch(
        [
          "We've stopped the contest. {who} and me. We've gone in together. '{last} and {who.last}, {dish}.' We've got a stall. We fight all day, and there's a queue.",
        ],
        [
          "Whose name goes first?",
          [
            "We tossed for it. Then we tossed for it again. We've got two signs. We turn them round at noon.",
          ],
          1,
        ],
        [
          "I'll come and buy one.",
          [
            "You'll have one on the house. You'll have two, or the other one'll want to know why.",
          ],
          1,
        ],
      ),
    ],
  },
  {
    id: "roof-leak",
    thing: "the leak in your roof",
    first: ch(
      [
        "It drips. Right on the pillow. I've moved the bed {few} times, and it follows me. The landlord says it's the weather's fault. Do I pay him this quarter, or not?",
      ],
      [
        "Don't pay till it's fixed.",
        [
          "Don't pay. ...Say that again? I've just never heard it said in a normal voice. Don't pay. All right.",
        ],
        1,
      ],
      [
        "Fix it yourself.",
        [
          "Up there? Me? ...{who} has a ladder. And you make it look as if there's nothing to it. All right. If I'm not about on {day}, look in the gutter.",
        ],
      ],
    ),
    after: [
      ch(
        [
          "I told him. 'Not till it's mended.' He went the colour of {food}. And {who}, upstairs, heard me, and leaned out, and said, 'Nor me.' And then there was another window.",
        ],
        [
          "How many windows?",
          [
            "{few}. The whole row. All leaning out. I only wanted a dry pillow.",
          ],
          1,
        ],
        [
          "What did he say?",
          [
            "He said he'd see about it. He's never seen about anything. He had to ask his man what it involved.",
          ],
        ],
      ),
      ch(
        [
          "I've been up on my roof. I found the hole. It's the size of a hand. And I looked through it, and there was my own bed. It's the oddest thing. I felt quite sorry for whoever it was.",
        ],
        [
          "Did you mend it?",
          [
            "With a slate, a {thing}, and a bad word. It holds. I lie there when it rains and I listen to it not coming in.",
          ],
          1,
        ],
        [
          "What did you think of it up there?",
          [
            "I didn't want to come down. Is it always like that? Nobody ever said. You might have said.",
          ],
          1,
        ],
      ),
    ],
    last: [
      ch(
        [
          "They've done the roof. The whole row! {few} men and a cart of slate. It's so dry that I can't sleep. I'd got used to counting.",
        ],
        [
          "What do you count now?",
          [
            "The others. I lie there and go along the row. All of them, dry. It works very well.",
          ],
          1,
        ],
        [
          "What about the landlord?",
          ["He came round to be thanked. {who} gave him a bucket."],
        ],
      ),
      ch(
        [
          "I do roofs now. On {day}s. It's only little holes. {who}'s, and the one by {place}. I've got my own ladder, and {few} people have asked me for a price.",
        ],
        [
          "So you've a new trade.",
          [
            "I'm still a {trade.n} from the neck down. But up there I'm somebody else, and I don't think that he's ever been rained on.",
          ],
          1,
        ],
        [
          "Mind the edges.",
          [
            "You mind them. I saw you go over {place2}. I thought, 'That's bad for the slates,' and then I thought, listen to me.",
          ],
          1,
        ],
      ),
    ],
  },
  {
    id: "night-noise",
    thing: "that knocking in your wall",
    first: ch(
      [
        "There's a knocking in my wall. Every night, about the last bell. {few} knocks, and then it stops. I live at the end. There's nothing on the other side. Would you knock back?",
      ],
      [
        "Knock back.",
        [
          "You'd knock back. Of course you would. ...{few}? Or one more? I'll do one more. So that it knows there's somebody.",
        ],
        1,
      ],
      [
        "Look for a loose shutter.",
        [
          "A shutter. Yes. It'll be a shutter. Thank you. I'd got as far as my dead uncle.",
        ],
      ],
    ),
    after: [
      ch(
        [
          "I knocked back. One more than it did. And there was a long quiet. And then it did one more than me. We got up to {many}. I've not had such a good night in years.",
        ],
        [
          "Weren't you frightened?",
          [
            "I was till I heard it lose count. You can't be frightened of something that's lost count.",
          ],
          1,
        ],
        [
          "What is it?",
          ["I don't know. I haven't asked. It hasn't asked what I am."],
        ],
      ),
      ch(
        [
          "I nailed up every shutter in the house. That night it knocked just the same. But it was a bit quieter. As if I'd hurt its feelings.",
        ],
        [
          "Say sorry to it.",
          [
            "Through a wall? To a noise? ...I did, as a matter of fact. I felt better. I had {food}, and went to bed.",
          ],
          1,
        ],
        [
          "Take the wall down.",
          [
            "And then what? If it's nothing, I've got no wall. If it's something, I've got no wall.",
          ],
        ],
      ),
    ],
    last: [
      ch(
        [
          "I've found out what it is. The old drain runs along there. And at the other end of it, {many} doors down, there's {who}, who can't sleep either. {who.He} thought I was the ghost.",
        ],
        [
          "So you've met?",
          [
            "We've had {drink}. But it's a funny thing. We still knock. It'd be rude to stop.",
          ],
          1,
        ],
        [
          "That's a disappointment.",
          [
            "Is it? I went looking for a dead person, and got a live one. I've seldom come out so far ahead.",
          ],
          1,
        ],
      ),
      ch(
        [
          "It was {who}, you know. The knocking. Down the old drain. {who.He} hits the pipe to keep the rats off. I've told {who.him}, and {who.he} said, 'So who's been saying sorry to me?'",
        ],
        [
          "What did you say?",
          [
            "I said, 'Rats.' ...{who.He} looked at me for a long time. We're having {food} on {day}.",
          ],
          1,
        ],
        [
          "Now you can sleep.",
          [
            "You'd think so. It's very quiet. I hit the pipe myself, last night, just to be friendly.",
          ],
        ],
      ),
    ],
  },
  {
    id: "watch-doubt",
    when: (_, me) => me.kind === "watch" || me.kind === "guard",
    thing: "that order you'd been given",
    first: ch(
      [
        "I'll ask you something, since you're nobody I know. If you were told to go and turn {who} out of {who.his} house, for {sum}, and it was your job. Would you?",
      ],
      [
        "No.",
        [
          "No. You didn't even stop to think. ...I've been stopping to think since {when}. Move along. I've not said anything.",
        ],
        1,
      ],
      [
        "Orders are orders.",
        [
          "That's what I said. I've said it {many} times. I thought it might sound better with somebody else doing it.",
        ],
      ],
    ),
    after: [
      ch(
        [
          "You. I went round to {who}'s, about that business. And I couldn't find the house. I looked for {few} hours. It's between {place} and the pump. I wrote, 'Not found.'",
        ],
        [
          "Easily missed, that house.",
          [
            "That's what I put. The sergeant's going to look on {day}. He's got very bad eyes, all of a sudden.",
          ],
          1,
        ],
        [
          "They'll send someone else.",
          [
            "I know. But they'll have to look at me first. I've never made anyone do that before.",
          ],
          1,
        ],
      ),
      ch(
        [
          "I did it. What we spoke of. {who}. {who.He} didn't shout. {who.He} asked me if I'd like {drink}. There were boxes all round, and {who.he} looked for a clean cup.",
        ],
        [
          "It isn't too late to put it right.",
          [
            "Isn't it? I've got {sum} put by. It was for a coat. ...What's a coat?",
          ],
          1,
        ],
        ["You did your job.", ["Yes. I keep saying so. I said it to the cup."]],
      ),
    ],
    last: [
      ch(
        [
          "They've lost the paper. About {who}. The whole file. Nobody knows how. There's {few} of us who don't know how. We don't talk about it. We just don't all go quiet at once any more.",
        ],
        [
          "I'm proud of you.",
          ["Don't say that. I'm on duty. ...Say it quietly."],
          1,
        ],
        [
          "Careful with that fire.",
          ["What fire? It was a cold night. We burned what there was."],
          1,
        ],
      ),
      ch(
        [
          "{who} is back in. Somebody paid it. {sum}. Nobody knows who. {who.He} waved to me this morning, and I walked into a door.",
        ],
        [
          "How's the coat?",
          [
            "What coat? It's a mild {season}. ...You're freezing me out with that look. Go on, get along.",
          ],
          1,
        ],
        [
          "That was well done.",
          [
            "I don't know what you mean. But I've slept. I don't mind telling you that. I've slept like a dog.",
          ],
          1,
        ],
      ),
    ],
  },
  {
    id: "warden-poem",
    when: (_, me) => me.kind === "warden" || me.kind === "lookout",
    thing: "those verses of yours",
    first: ch(
      [
        "This isn't an official conversation. I write verses. On watch, in my head. 'The slate is wet. The gate is shut.' That's the start of one. Is that anything?",
      ],
      [
        "Write them down.",
        [
          "They'd find it. There's inspections. ...I could do it very small. On the back of the regulations. Nobody's ever turned those over.",
        ],
        1,
      ],
      [
        "Stick to the gate.",
        [
          "Yes. Quite right. The gate. ...'And I have stuck to it, but.' That's the next line. Blast. You've done that.",
        ],
      ],
    ),
    after: [
      ch(
        [
          "I wrote them on the back of the regulations. And the captain's read them. All {many}. He's pinned one up in the guardroom. He thinks that it's a regulation. They're obeying it.",
        ],
        [
          "What does it say?",
          [
            "'Let the late ones in, and do not ask.' It's been {few} days. Nobody's asked. I daren't say a word.",
          ],
          1,
        ],
        [
          "You'd better own up.",
          [
            "And have them stop? There was an old woman came through last night with no pass. She said that she'd never been so civilly treated.",
          ],
          1,
        ],
      ),
      ch(
        [
          "I've stuck to the gate, as you said. And the gate's got {many} verses to it now. I hope that you're satisfied. I've got as far as the hinge.",
        ],
        [
          "Let's have the hinge.",
          [
            "'It says the one thing all day long, and it is right.' ...That's as far as it goes. I'm on duty.",
          ],
          1,
        ],
        [
          "Does it rhyme?",
          ["It did. I took it out. It was making me say things."],
        ],
      ),
    ],
    last: [
      ch(
        [
          "They found out that it wasn't a regulation. There was a meeting. {few} hours. And at the end of it the captain said that since nobody had complained, it had better be one. It's got a number.",
        ],
        [
          "You've written a law.",
          [
            "Twelve words. It took me a winter. Most of them take an afternoon, and look at them.",
          ],
          1,
        ],
        [
          "What's next?",
          [
            "There's one about smiling. I'm not hopeful. But I've left it on the back of the duty list.",
          ],
          1,
        ],
      ),
      ch(
        [
          "I finished it. The gate one. I said it out loud last night, when there was nobody there, and from up on the roof the lookout said, 'Again.' So I did it again.",
        ],
        [
          "How does it end?",
          [
            "'And someone will be cold tonight, and someone come.' ...You'd have to hear the hinge. It goes with the hinge.",
          ],
          1,
        ],
        [
          "You'll be famous.",
          [
            "To one person. On a roof. In the dark. I've been a Warden for {many} years, and I'd not swap it.",
          ],
          1,
        ],
      ),
    ],
  },
  {
    id: "road-returning",
    when: (_, me) => me.kind === "walker",
    thing: "what you'd say when you got there",
    first: ch(
      [
        "I've somebody to see at the end of this road, and I've not worked out what I'll say. We fell out over a {thing}. I've got till the gate. What would you say?",
      ],
      [
        "Say you're sorry.",
        [
          "Just that? ...It's shorter than what I'd got. What I'd got had {few} parts, and a bit where I sat down.",
        ],
        1,
      ],
      [
        "Bring {food} and say nothing.",
        [
          "Ha. And if the door's shut? ...Then I've got {food}. There's no bad end to that. I'll do it.",
        ],
        1,
      ],
    ),
    after: [
      ch(
        [
          "It's you! I said it. 'I'm sorry.' And there was this terrible long quiet. And then, 'What for?' It'd been forgotten. {few} years, I'd been carrying that about.",
        ],
        [
          "How did that feel?",
          [
            "Like going up a stair that isn't there. ...Then we laughed till a neighbour banged on the wall.",
          ],
          1,
        ],
        [
          "And the {thing}?",
          [
            "It'd been given away. To {who}. {who.He}'s got no idea. I'm going to go and look at it. I'll just nod at it.",
          ],
        ],
      ),
      ch(
        [
          "I did what you said. I held out the {food}. It was looked at. I was looked at. And I was told, 'You've let it go cold.' And that was it. I was in.",
        ],
        [
          "Did you ever talk about it?",
          [
            "We talked about whether it wanted salt. It's the same thing, if you listen.",
          ],
          1,
        ],
        [
          "I'm good at this.",
          [
            "You are. You ought to have a booth. 'Quarrels mended, bring your own {food}.'",
          ],
          1,
        ],
      ),
    ],
    last: [
      ch(
        [
          "I do this walk every week now. There and back. I used to think that it was {many} miles. It's not. It's only about {few}. I think somebody must've moved it.",
        ],
        [
          "It gets shorter with company.",
          [
            "It does. Even the going home. Which is which, though? I'll have to think about that. I've got as far as the gate.",
          ],
          1,
        ],
        [
          "Your boots look worn.",
          [
            "They're lovely, aren't they? Look at that. That's from going to see somebody.",
          ],
          1,
        ],
      ),
      ch(
        [
          "We're putting on a supper. On {day}, there at the end of the road. {many} people. All of them have fallen out with somebody. You bring {food}, and you're not allowed to say why.",
        ],
        [
          "Can I come?",
          [
            "Who've you fallen out with? ...No. You're not allowed to say. Yes. Sit by me.",
          ],
          1,
        ],
        [
          "That could go very wrong.",
          [
            "It could! I've borrowed a lot of plates. I'm rather looking forward to it.",
          ],
        ],
      ),
    ],
  },
  {
    id: "carter-box",
    when: (_, me) => me.kind === "carter",
    thing: "that passenger of yours",
    first: ch(
      [
        "I had a passenger, a way back. Very quiet. Paid in old coins. I looked round by {wayside}, and there was nobody there. The coins are real. Do I spend them?",
      ],
      [
        "Spend them.",
        [
          "On what, though? You'd not want to buy {food} with that. ...An axle. An axle would be all right. He'd got the good of the last one.",
        ],
        1,
      ],
      [
        "Give them back to the road.",
        [
          "Throw them out? By where he went? It's {sum}. ...It's {sum}. Oh, you're right. I knew you were going to say it. I'd been hoping to meet somebody worse.",
        ],
        1,
      ],
    ),
    after: [
      ch(
        [
          "I bought an axle with those coins. It's never squeaked. Not once. {many} miles. I hadn't known how loud it was. I've had to start talking to myself.",
        ],
        [
          "And no more passengers?",
          [
            "Nobody I can see. But she pulls as if there's two of us, on the rise. And I've begun to leave a bit of room.",
          ],
          1,
        ],
        [
          "It's just a good axle.",
          [
            "That's it. That's what it is. It's a very good axle, and it hums {song}.",
          ],
        ],
      ),
      ch(
        [
          "I did it. I put the coins down by {wayside}. All in a row. And when I came back the next day they were gone, and there was a turnip.",
        ],
        [
          "A fair price.",
          [
            "I ate it. It'd have been rude not to. It was a very old-fashioned sort of turnip.",
          ],
          1,
        ],
        [
          "Somebody robbed you.",
          ["With a turnip? I've been robbed. They don't leave change."],
        ],
      ),
    ],
    last: [
      ch(
        [
          "I met his granddaughter. My passenger's. She's got his picture. It was his cart that went off the road by {wayside}, {many} years ago. The axle went. She asked me what he'd wanted. I said, 'Only to get home.'",
        ],
        [
          "And did he?",
          [
            "I've dropped him at the gate every night since. I say, 'Mind the step.' She's asked me to go on doing it.",
          ],
          1,
        ],
        [
          "I'm sorry I teased you.",
          [
            "Don't be. I'd have teased me. Get on, now. We've both got a road to do.",
          ],
          1,
        ],
      ),
      ch(
        [
          "There's a turnip there every week now. By {wayside}. So I leave something. {food}, or a candle. Last time there was a note. It said, 'Too much salt.'",
        ],
        [
          "What did you write back?",
          [
            "'Bring your own, then.' And the next week it was {food}. And it was better than mine.",
          ],
          1,
        ],
        [
          "That's somebody lonely.",
          [
            "It's two of us, then. I look forward to it all week. I've started combing my hair.",
          ],
          1,
        ],
      ),
    ],
  },
  {
    id: "tooth",
    thing: "that bad tooth",
    first: ch(
      [
        "I've got a tooth. I've had it all my life, but it's only just introduced itself. {who} says pull it. {who2} says cloves. You've been hit in the face. What do you say?",
      ],
      [
        "Pull it. Quickly.",
        [
          "I knew that you'd say so. ...With a string, and a door? {who.first} has got a door. All right. Say something nice about me at {place}.",
        ],
        1,
      ],
      [
        "Cloves, and hope.",
        [
          "That's two of you. Cloves it is. I'll smell like a ham. But I'll be all there.",
        ],
      ],
    ),
    after: [
      ch(
        [
          "It's out! The string, the door, and {who} coming in without knocking. {who.He}'s got it in a box. {who.He} says that {who.he} did half the work.",
        ],
        [
          "How do you feel?",
          [
            "Lighter. There's a gap. I keep visiting it. It's like when somebody's moved out next door.",
          ],
          1,
        ],
        [
          "Let me see.",
          ["There. ...You went quite pale. And you, with a sword."],
          1,
        ],
      ),
      ch(
        [
          "I've had {many} cloves. My whole face is asleep. I bit my tongue this morning and I thought it was {food}.",
        ],
        [
          "And the tooth?",
          ["It's gone quiet. It's thinking. I don't like it when they think."],
        ],
        [
          "It has to come out.",
          [
            "I know. We both know. The tooth knows. We're all just having one more nice day.",
          ],
          1,
        ],
      ),
    ],
    last: [
      ch(
        [
          "I planted that tooth. {who} dared me to. By {place}. And there's something coming up. It's only little. It's white.",
        ],
        [
          "It's a mushroom.",
          ["That's what everyone says. They all say it from quite far off."],
          1,
        ],
        ["Water it.", ["I have been. Just in case it's one of mine."], 1],
      ),
      ch(
        [
          "It fell out by itself. In the {food}. After all that! {many} cloves, and {few} sleepless nights, and it just got up and left, like a guest.",
        ],
        [
          "You must be relieved.",
          ["I'm a bit hurt, if anything. I'd got used to being brave."],
          1,
        ],
        [
          "What did you do with it?",
          [
            "{who2} has it on a string round {who2.his} neck. It's done wonders for {who2.his} cloves business.",
          ],
        ],
      ),
    ],
  },
];
