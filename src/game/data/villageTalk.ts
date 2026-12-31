// What one's own people talk about besides the news (data/happenings.ts has the words for that): what lies in ruins, the
// weather, their trade, where they sleep, a friend. Each topic looks at how somebody lives at this moment (`Life`,
// game/villageTalk.ts) and has something to say about it, or nothing. Only what is so may be said, whoever says it and whenever:
// nobody is where they may not be, or was somewhere that they never went. What the player can do something about is a `wish`.
import type { MarkName } from '@/lib/marks';
import type { Villager, VillagerJob } from '../types';

/** something somebody says, and what the player can say to it, with what they say to that */
export interface Saying {
  says: string;
  answer?: { words: string; mark: MarkName; back: string };
  /** the player can do something about it: this comes before all else that is no news */
  wish?: true;
}
export const saying = (says: string, words: string, back: string, mark: MarkName = 'hand'): Saying => ({ says, answer: { words, mark, back } });
const wish = (...it: Parameters<typeof saying>): Saying => ({ ...saying(...it), wish: true });

/** how somebody lives just now */
export interface Life {
  who: Villager;
  /** somebody of the same place they get on with best, if anybody else lives there */
  friend: Villager | null;
  /** a piece that lies in ruins there, with no work done on it yet, by the name people use for it */
  ruin: string | null;
  /** what they have slept in and will again tonight; 'none': there is no bed for them; null: it is another one from tonight on, or they
   *  are a guard */
  sleeps: 'hut' | 'bed' | 'none' | null;
  /** 'fed': by the supper from the player's stores, last night's or today's; 'wanting': there is a fire or a
   *  table, and nothing in the stores that is theirs to eat by it; null: neither, or they do not eat there */
  supper: 'fed' | 'wanting' | null;
  /** whether there is a seat for them at a long table, or they are on one */
  seat: boolean;
  /** whether such a piece stands there, and whether something waits to be built */
  has: (type: string) => boolean;
  toBuild: boolean;
  /** whether there is a tree, a rock, an herb or a fishing spot there for a trade that works at one */
  finds: boolean;
  /** 0 spring to 3 winter; how hard it rains (in winter: snows), and how thick the mist is */
  season: number;
  rain: number;
  mist: number;
  /** in a house just now */
  indoors: boolean;
  /** 'in': in the tavern just now; 'there': it is where they go in the evening; null: there is none, or they do not go to it */
  tavern: 'in' | 'there' | null;
  /** 'on': they are at one; 'missed': there could be one at their fire, and there has been none these last days; null: neither */
  feast: 'on' | 'missed' | null;
  hour: 'day' | 'evening' | 'night';
}

/** a trade that finds nothing to work at where they live, as in most of the settlements */
const nothingFor = (trade: string, nothing: string, mark: MarkName): Saying[] => [wish(
  `I am ${trade}, and there is no ${nothing}. Give me another trade in the roster, and I will be of more use.`,
  'I will think of something for you.', 'Thank you. Until then I will look busy. I have had a lot of practice.', mark,
)];

const THEIR_TRADE: Record<VillagerJob, (l: Life) => Saying[]> = {
  idle: () => [wish(
    'I have two good hands and no work here yet. Give me some in the roster, and you will see what they can do.',
    'I will think of something for you.', 'Do not think too long, please. I have begun to give names to the clouds.', 'scroll',
  )],
  lumberjack: ({ finds }) => (!finds ? nothingFor('a lumberjack', 'tree here worth cutting', 'axe') : [
    saying('A tree falls where it wants to. All I do is make suggestions.', 'You make them very well.', 'Thank you. The trees never say so.', 'axe'),
    saying('I count the rings of every tree that I cut. Most of them were older than my grandfather, and in better health.', 'Leave a few standing.', 'I always leave the ones that look at me.', 'axe'),
  ]),
  miner: ({ finds }) => (!finds ? nothingFor('a miner', 'rock here worth hitting', 'pick') : [
    saying('That stone was here long before us, and it lets me know it with every blow.', 'And who is winning?', 'My back says that the stone is. The stores say that I am.', 'pick'),
    saying('I hit a rock all day, and at night I dream that it hits back.', 'Take a rest now and then.', 'I do. I rest on the rock. We have an understanding.', 'pick'),
  ]),
  farmer: ({ has }) => (has('farmplot') ? [
    saying('Wheat is a good listener. It nods at everything I say.', 'What do you tell it?', 'That it is growing very well. It works with children too.', 'wheat'),
    saying('First the crows want the wheat, then the mice, then the baker. I am only the one who grows it.', 'We could not do without you.', 'Tell the crows that. They think that it is all their doing.', 'wheat'),
  ] : [wish(
    'I am a farmer without a field. Build me a Farm Plot, and you will see what I can do with it.',
    'You will have one.', 'Then I will go and practice looking at the sky with a worried face.', 'wheat',
  )]),
  herbalist: ({ finds }) => (!finds ? nothingFor('an herbalist', 'herb here worth picking', 'herb') : [
    saying('I can tell you what every leaf here is good for. Most of them are good for rabbits.', 'And the others?', 'Soup. Nearly everything is good for soup.', 'herb'),
    saying('People laugh at my herbs until they have a cold. Then they come to me one after the other, very politely.', 'What do you give them?', 'Hot water with a leaf in it. And I make a very serious face.', 'herb'),
  ]),
  fisherman: ({ finds }) => (!finds ? nothingFor('a fisherman', 'fish here worth waiting for', 'fish') : [
    saying('The fish here are clever. They are not more clever than I am, but it is close.', 'How big was the best one?', 'How far can you stretch your arms? No, farther than that.', 'fish'),
    saying('People think that a fisherman does nothing all day. They should see how hard I do it.', 'It looks like hard work to me.', 'Thank you. I will tell the fish that you said so.', 'fish'),
  ]),
  merchant: ({ has }) => (has('market_stall') ? [
    saying('I ask a fair price of everybody who comes to the stall. Fair to me, that is.', 'I did not hear that.', 'Then we understand each other. We should both be merchants.', 'coin'),
    saying('The first thing that I sell anybody is a good mood. The rest sells by itself.', 'And what does a good mood cost?', 'Nothing. I put it on the price of the cabbages.', 'coin'),
  ] : [wish(
    'A merchant without a stall is only somebody who stands around and talks of money. Build me a Market Stall, and I will earn you some.',
    'You will have one.', 'Then I will start practicing my smile.', 'coin',
  )]),
  builder: ({ toBuild }) => (toBuild ? [
    saying('There is something to build here, and I have a hammer. That is how I like my days.', 'Then I will not keep you.', 'Oh, keep me a little. The hammer needs its rest.', 'hammer'),
  ] : [wish(
    'I have no work just now. I have looked at every wall twice, to see if one of them wants to be a tower.',
    'I will find you some work.', 'Something tall, if I may ask. I like to see who is coming.', 'hammer',
  )]),
  defender: ({ who: { loadout } }) => (loadout ? [
    saying('Nobody comes by here without a good look from me. Not even the hedgehog, and he is always in a hurry.', 'I sleep better for knowing that.', 'So does the hedgehog.', 'shield'),
    saying('I look out over the land until the land looks away. It works nearly every time.', 'And when it does not?', 'Then I shout for the others. I can shout very loudly.', 'shield'),
  ] : [wish(
    'I guard this place with my bare fists. I would be glad of a weapon from your Armory, and so would the fists.',
    'I will see what there is.', 'Anything with a handle. I am not hard to please.', 'swords',
  )]),
};

/** All that can be talked of, by name. Which of it comes first today is told by a roll of their own (game/villageTalk.ts). */
export const TOPICS: Readonly<Record<string, (l: Life) => Saying[]>> = {
  trade: (l) => THEIR_TRADE[l.who.job](l),

  ruin: ({ ruin, who }) => (!ruin ? [] : who.job === 'builder' ? [
    saying(`I cannot look at ${ruin} without itching to build it up again. If the stores can pay for it, I will.`, 'Take what you need.', 'Good. My hammer has been looking at me in a certain way.', 'hammer'),
  ] : [
    wish(`Something ought to be done about ${ruin}. It lies there in pieces, and I stub my toe on it every time.`, 'It will stand again.', 'Then I will tell my toe to be patient.', 'hammer'),
    wish(`I go the long way around, so that I do not have to see ${ruin} lying there. It is a very long way.`, 'It will stand again.', 'My feet will be the first to thank you.', 'hammer'),
  ]),

  sleep: ({ sleeps }) => ({
    hut: [saying('I have a roof of my own now. Some days I go in and out only to use the door.', 'It suits you.', 'Thank you. I even have a crate for guests. So far only the mouse has sat on it.', 'keep')],
    bed: [wish('My bed is a good bed. But everybody who walks by wishes me a good night, and some of them say it twice.', 'A hut would keep them out.', 'I was not going to say it. But I did hope that you would.', 'moon')],
    none: [wish('I have no bed to sleep in. The ground is always free, but it never gets any softer.', 'I will build you one.', 'You are very kind. I will say goodbye to the ground.', 'moon')],
    unsaid: [],
  })[sleeps ?? 'unsaid'],

  supper: ({ supper }) => (supper === 'fed' ? [
    saying('Thank you for the supper. I said that I was full, and then I found some more room.', 'There will be more of it, I hope.', 'Then I will go and make some more room.', 'bread'),
  ] : supper === 'wanting' ? [
    wish('There is nothing in your stores for our supper. I have begun to look at the firewood in a certain way.', 'I will see to it.', 'Bread would be fine, or cooked fish. We never take the last three of anything, so make a few more.', 'bread'),
  ] : []),

  table: ({ supper, seat }) => (supper !== 'fed' ? [] : seat ? [
    saying('There is a seat for me at the long table now. I have sat on many stones in my life, and I can tell the difference.', 'What is the difference?', 'A bench does not roll away when somebody makes you laugh.', 'bread'),
  ] : [
    wish('Supper is good here. It would be better still with a seat at a table. My knees have begun to talk to me about it.', 'I will build you a long table.', 'With a bench on both sides, please. My knees have friends.', 'bread'),
  ]),

  weather: ({ rain, mist, season, indoors, hour, tavern }) => {
    if (rain > 0.4 && tavern === 'in' && hour !== 'day') return [saying('Let it rain. In here the only wet thing is what is in my cup.', 'And the way home?', 'I am not thinking of that yet. That is what the cup is for.', 'keep')];
    if (rain > 0.4 && indoors) return [saying('I will stay in here until it is over. I have nothing against the weather, but it has something against me.', 'Very wise.', 'Wise and dry. The two go well together.', 'keep')];
    if (rain > 0.4 && season === 3) return [saying('It snows on the busy and on the lazy alike. I have tried both, and it is true.', 'Stay warm.', 'I am wearing everything I own.')];
    if (rain > 0.4) return [saying('The rain tells the same story all day. Drip, drip, drip. I still listen, in case the end is a new one.', 'Does it have an end?', 'It always stops in the end. But it never says why.')];
    if (mist > 0.5) return [saying('In this mist I wished a fence post a good day. It was a very pleasant talk.', 'What did it say?', 'It agreed with me. More people should be like that.')];
    if (hour !== 'day') return [];
    return [[
      saying('It is spring, and things grow. This morning I felt a little taller myself.', 'You look taller.', 'I am standing on my toes. But thank you.', 'herb'),
      saying('The days are long now. In the evening there is always a piece of day left over.', 'And what do you do with it?', 'I put it away for the winter. One can never have enough.', 'sun'),
      saying('The leaves are turning. I have told them that there is no hurry, but nobody ever listens to me.', 'I am listening.', 'Then you are kinder than the leaves.', 'herb'),
      saying('It is so cold that one can see what one says. So I try to say only good things.', 'That is worth doing all year.', 'Look, that was a big one. It nearly reached the roof.'),
    ][season]];
  },

  evening: ({ hour, rain, indoors, has, who, tavern }) => (hour !== 'evening' ? [] : tavern === 'in' ? [
    saying('This is the best hour of the day. The door is shut, the fire is lit, and nobody can find a reason to get up.', 'Is there room for one more?', 'Here there always is. We only have to breathe in.', 'flame'),
    saying('I came in for one cup. That was some time ago, and I am still looking for the bottom of it.', 'Do not stay too long.', 'Only until somebody carries me out. That has never happened yet, but I like to be ready.', 'bread'),
  ] : rain <= 0.4 && !indoors && !tavern && has('campfire') && who.job !== 'defender' ? [
    saying('This is the best hour of the day. The day\'s work is over, the fire is warm, and even the hammers are quiet.', 'Is there room for one more?', 'At our fire there always is. Mind the smoke, it likes new people.', 'flame'),
  ] : []),

  friend: ({ friend }) => (!friend ? [] : [
    saying(`${friend.name} and I get on very well. ${friend.name} talks, and I say that it is so. The next day it is the other way around.`, 'Everybody needs a friend like that.', `That is just what I keep telling ${friend.name}.`, 'people'),
    saying(`If you are looking for ${friend.name}, listen for the laughing. But please do not ask about the goose.`, 'What about the goose?', `Oh no. I promised ${friend.name} that I would never tell it.`, 'people'),
    saying(`${friend.name} snores. I say that as a friend, and in a low voice.`, 'I will not say a word.', 'Thank you. There is more than enough noise already.', 'people'),
  ]),

  tavern: ({ tavern, hour }) => (tavern !== 'there' || hour !== 'day' ? [] : [
    saying('In the evening we all go to the tavern. My nose is there already. It never waits for the rest of me.', 'It is still early.', 'Tell that to my nose. It does not know what time it is.', 'bread'),
    saying('Bess has two rules in her tavern: nobody goes home hungry, and nobody sings before the second cup.', 'Which one do you like better?', 'The first. But if I ever begin to sing, everybody else will be glad of the second.', 'bread'),
  ]),

  feast: ({ feast, supper }) => (feast === 'on' ? [
    saying('This is what I call a good day. I came for the food, and I am staying for the song.', 'Do you like the songs?', 'All that I know the words of. And of the others I like the end.', 'horn'),
    saying('One of the guests asked me who lives here. I said that I do. I felt very tall as I said it.', 'You do live here.', 'I know. But now somebody else knows it too.', 'people'),
  ] : feast === 'missed' && supper === 'fed' ? [
    wish('Do you know what this place needs? A feast. With guests and flags and somebody who sings too loudly.', 'What would it take?', 'Ten dishes from your stores and a dry day. Stand by the fire before the evening comes, and blow your horn.', 'horn'),
  ] : []),

  infirmary: ({ has, who }) => (has('infirmary') ? [
    saying('Ottilie looked at my thumb. She said that I will keep it. I have been very fond of it ever since.', 'What was wrong with it?', 'A splinter. But it was a proud and terrible splinter.', 'herb'),
    saying('The infirmary smells of herbs and clean linen. I walk by slowly, and I feel better before I am past it.', 'Then it works from the outside too.', 'I told Ottilie that. She wants me to pay for it.', 'herb'),
  ] : who.job === 'defender' ? [
    wish('When one of us is knocked down, there is nobody here who knows what to do. We put a hat over their face and wait.', 'I will build you an infirmary.', 'Then we will be on our feet again in half the time. And we can have our hats back.', 'herb'),
  ] : []),

  chapel: ({ has, hour }) => (has('chapel') ? [
    saying('When the bell rings I put down whatever is in my hands. Yesterday that was a hen.', 'Was she hurt?', 'She was very much surprised. We have not spoken since.', 'star'),
    hour === 'day'
      ? saying('The bell will ring when the work is done. I have never listened for anything so hard in my life.', 'It is a while yet.', 'I know. I am practicing.', 'hours')
      : saying('It is quiet in the chapel at night. A knight can keep watch there until the sun comes up.', 'What for?', 'They say that blows do you less harm on the day after. And you get to sit down.', 'moon'),
  ] : []),

  ravens: ({ has }) => (has('raven_tower') ? [
    saying('One of the ravens looks at me as if it knew something. I think that it does.', 'What does it know?', 'It will not say. It only looks at my bread.', 'raven'),
    saying('I climbed up to the loft once. The ravens were very polite, and I came down without my hat.', 'Shall I ask for it back?', 'Leave it to them. There is hay in it by now, and somebody is asleep.', 'raven'),
  ] : []),

  scribe: ({ has }) => (has('scribes_house') ? [
    saying('Everything that happens here is written down now. I have begun to stand up straighter.', 'Is it about you?', 'Not yet. But the page for tomorrow is still empty.', 'quill'),
    saying('I had somebody read me the chronicle. It is all true, but I remember more shouting.', 'Shall I have that put in?', 'Leave it as it is. My children are going to read it.', 'book'),
  ] : []),

  windmill: ({ has }) => (has('windmill') ? [
    saying('I watched the sails of the mill until I was giddy. Now I know how the wheat feels.', 'Sit down for a while.', 'I did. The ground went on turning, but slowly, out of politeness.', 'wheat'),
    saying('Since we have the mill there are two loaves where there was one. I have checked it. I ate both.', 'Leave some for the others.', 'There are always more. That is the wonderful thing about two.', 'bread'),
  ] : []),
};
