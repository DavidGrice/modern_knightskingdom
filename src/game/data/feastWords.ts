// What is said at a feast: by the guests, each something of their own, and by the minstrel, who sings. A feast may be at nine in
// the morning, in a yard without a table and without bread: none of it says otherwise.
import { saying, type Saying } from './villageTalk';

/** what each of the guests has to say to whoever sits down with them */
export const GUESTS_SAY: readonly Saying[] = [
  saying('I smelled the food from the other side of the hill, and my feet did the rest.', 'I am glad that they did.', 'So are they. They say that they will stay until the last crumb.', 'bread'),
  saying('When I hear a horn I hide in a hedge. Then somebody told me that this one was for a feast.', 'It is a very friendly horn.', 'It is. I have told the hedge about it.', 'horn'),
  saying('I only came to look. But they say that there is a cup for everybody, and one must not leave a cup alone.', 'Stay as long as you like.', 'That is what I will tell the cup.', 'hand'),
  saying('Where I live we have a feast once a year, and we talk about it for the other eleven months.', 'And in the twelfth?', 'In the twelfth we wash the spoons.', 'bread'),
  saying('I have asked about this place on my way here, and I know everything now. Ask me about the roof.', 'What about the roof?', 'It is over the house. The rest I promised not to tell.', 'keep'),
  saying('I have brought you a present, but I ate it on the way. It was a very good pie.', 'It is the thought that counts.', 'I am glad that you say so. I thought of you with every bite.', 'hand'),
];
/** ...and the minstrel, between two songs */
export const MINSTREL_SAYS: readonly Saying[] = [
  saying('Songs are free today. I sing for my food, and I have never been paid better.', 'Do you know a sad one?', 'I know one about an empty table. I do not sing it here.', 'star'),
];

/** what the guests call when everybody has a cup, and what one of them says as they go home; `name` is the player's */
export const TOASTS: readonly ((name: string) => string)[] = [
  (name) => `To ${name}! And to whoever did the cooking!`,
  (name) => `A cup for ${name}, and one for me!`,
  (name) => `Long may this fire burn! And long live ${name}!`,
];
export const FAREWELLS: readonly string[] = [
  'I could not eat another crumb. Well, perhaps one, for the road.',
  'Good luck to all of you! And blow that horn again!',
  'My belt says that it is time to go home.',
];

/** the songs, one of them at each feast, a line at a time */
export const SONGS: readonly (readonly string[])[] = [
  ['Oh, the miller has a daughter, and the daughter has a hen,', 'and the hen has laid a breakfast for a hundred hungry men!', 'So it is not for the miller that they come from near and far,', 'they all want to marry breakfast, and they tell him that they are!'],
  ['There was a knight who would not dance, he said his boots were tight,', 'so they took away his boots, and then he danced for half the night!', 'And if you ask him now why he goes barefoot in the snow,', 'he says the boots were not to blame, but now he does not know!'],
  ['Pass the bread and pass the butter, pass the fish and pass the pie,', 'pass the cup to me, good neighbor, for my throat is very dry!', 'Pass the bench a little closer, pass the night a little slow,', 'and whatever else is passing, let it pass, and let it go!'],
];
