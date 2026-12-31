import type { Pool } from "./scene";

// Things to put into what people say, each list of a kind that will go
// wherever its name does. {beast} in a template is one of these, the same
// one all through a topic; {beast2} is another.
const list = (text: string): Pool =>
  text
    .split("\n")
    .join(" ")
    .split(/\s*;\s*/);
export const pools: { [name: string]: Pool } = {
  // Somebody's animal, that can get out, be lost or be won.
  beast: list(
    "goat; goose; cockerel; donkey; piglet; old dog; nanny goat; tomcat; pony; ram; hen; gander; terrier; mule; heifer; duck",
  ),
  // A thing of no great worth out of a house.
  thing: list(
    "copper kettle; damask tablecloth; left boot; wooden spoon; church candlestick; feather bolster; pewter jug; walking stick; sieve; rolling pin; straw hat; milking stool; clock; fiddle; warming pan; iron skillet; umbrella; birdcage; pair of bellows; mousetrap; butter dish; patchwork quilt; door knocker; three-legged stool; washtub; ladder; wheelbarrow; brass bell; spinning wheel; mirror; soup ladle; nutcracker; hearthrug; coal scuttle; set of wooden teeth",
  ),
  food: list(
    "eel pie; barley broth; onion tart; seed cake; mutton stew; pease pudding; cold bacon; smoked trout; toasted cheese; rabbit pie; gingerbread; bread and dripping; leek soup; black pudding; plum duff; potted hare; honey cake; nettle soup; mushroom pie; apple pudding; bean stew; fish soup; mutton pie; pickled cabbage; chestnut soup; treacle tart; barley bread; roast parsnip; oatmeal; damson jam",
  ),
  drink: list(
    "small beer; dark ale; cider; elderflower wine; mulled wine; mead; perry; blackberry cordial; warm milk; sloe gin",
  ),
  season: list("spring; summer; autumn; winter"),
  // How old somebody is who is old enough to mention it.
  age: list(
    "forty-one; forty-four; forty-eight; fifty; fifty-one; fifty-three; fifty-six; fifty-nine; sixty; sixty-one; sixty-three; sixty-six; sixty-eight; seventy; seventy-two; seventy-seven",
  ),
  // When something was, not long ago; and a day coming round.
  when: list(
    "the last market day; the night before last; the day of the hail; the last washday; the feast of lanterns; the night of the full moon; the day of the big wind; the longest day; the morning of the frost; the night of the fog; the day of the spring fair; the day the bell cracked; the last pay day; the first of the month; the day the river froze; the night the brewery burned; the day of the eclipse; the eve of the feast",
  ),
  day: list(
    "market day; washday; pay day; baking day; feast day; fish day; rest day; bath day",
  ),
  few: list("three; four; five; six; seven; eight; nine"),
  many: list(
    "eleven; twelve; thirteen; fourteen; fifteen; sixteen; seventeen; eighteen; nineteen; twenty; twenty-two; twenty-six; thirty; thirty-one; thirty-four; thirty-eight; forty; forty-three; forty-seven; fifty; sixty",
  ),
  stairs: list(
    "two thousand and eleven; one thousand nine hundred and six; two thousand four hundred and forty; one thousand seven hundred and three; three thousand and nineteen; two thousand two hundred and eight",
  ),
  sum: list(
    "four silver; six silver; nine silver; eleven silver; fifteen silver; eighteen silver; two silver; half a silver; thirty silver; seven silver; twelve silver; twenty-five silver",
  ),
  song: list(
    "'The Miller's Third Wife'; 'Down by the Weir'; 'The Bold Lamplighter'; 'Seven Geese'; 'My Boots Are at the Bottom'; 'The Salt Barge'; 'Over the Moor Without You'; 'The Bishop's Trousers'; 'Two Loaves and a Lie'; 'The Watchman's Lament'; 'Wake the Baker'; 'The Eel That Got Away'",
  ),
  // What a person might be seen or heard doing that they would rather not.
  secretly: list(
    "practising bowing in front of the mirror; feeding the pigeons and calling them by name; dancing in the wood store; talking to the weathervane; writing poetry about soup; learning the fiddle under a blanket; trying on other people's hats; rehearsing an apology to a cat; walking round and round the pump at midnight; singing in the empty cistern",
  ),
  feature: list(
    "enormous ears; a laugh like a gate; one blue eye and one brown; a limp that changes legs; hands like shovels; a moustache you could sweep with; a nose that arrives first; the loudest whisper in town; eyebrows with a life of their own; a voice like warm gravel",
  ),
  // Something small and good.
  joy: list(
    "clean sheets; the smell of rain on hot stone; the first fire of autumn; bread before anyone else is up; a dog that's pleased to see you; boots off at the end of the day; a letter with good news in it; the last hour before dark; someone else doing the cooking; a warm wall to lean on; an empty street in the early morning; new rope",
  ),
  // Something small and bad.
  nuisance: list(
    "wet stockings; a stone in the boot; people who whistle; soup that's nearly hot; a door that won't quite shut; other people's cockerels; stairs; being woken; splinters; anyone who asks to be trusted; a queue; gravel in the lentils; cold porridge; pigeons",
  ),
  // Somebody with a post in the town, of no name.
  office: list(
    "the tax collector; the magistrate's clerk; an alderman; the gate sergeant; the beadle; the bridge warden; a justice of the peace; the weighmaster; the town surveyor; the ale taster",
  ),
  colour: list(
    "green; red; blue; yellow; grey; brown; black; white; orange; violet",
  ),
  saint: list(
    "Saint Orlo; Saint Wenn; Saint Bridda; Saint Cuddy of the Weir; Saint Hob; Saint Perpetua's cat; Saint Tolliver; Saint Agrith",
  ),
};
// Places on the way between the two towns.
export const wayside: Pool = list(
  "the top of the rise; the bend by the birches; the standing stone; the old gallows post; the wheat field; the ford that isn't there any more; the milestone with the wrong number; the sheepfold; the dip where the fog sits; the lone thorn",
);
