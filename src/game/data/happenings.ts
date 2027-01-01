// How each kind of happening is told: in the Chronicle, by those who live where it happened, and by the people one meets on the
// road. A new kind is a row here, its name in HappeningKind (types/world.ts), and one `recordEvent` where it happens. Only what
// is so every time may be said: a raid can be beaten back without the player, and who leaves with nothing may have come for
// nothing.
import { capital, counted } from '@/lib/words';
import type { Happening, HappeningKind } from '../types';
import { PHASES } from './phases';
import { saying, type Saying } from './villageTalk';

interface Told {
  /** its line in the Chronicle */
  chronicle: (h: Happening) => string;
  /** what somebody says who lives where it happened (villageTalk.ts): each of them one of these */
  village: readonly ((h: Happening) => Saying)[];
  /** ...and a guard, if it was something else to those on watch */
  guard?: (h: Happening) => Saying;
  /** ...and the one whom it happened to, if it is one of them */
  self?: (h: Happening) => Saying;
  /** what somebody from elsewhere says who has heard of it (encounters/news.ts); nothing: nobody out there has */
  road?: (h: Happening) => string;
  /** it happened in the settlement that it is named for, and not at the homestead */
  settlement?: true;
  /** for so many days after it nobody there calls the days quiet (contentment.ts): the next one after an attack that did no harm, or
   *  a night in which the jail broke open, and three after a loss */
  unrest?: 1 | 3;
}

/** whose raid it was (more than one of them each time), who came, and where it was */
const raiders = ({ name = 'raiders' }: Happening) => name;
/** ...and for those who saw them: "outlaws" and "raiders", as they are called whose name nobody knows, are not all there are */
const theRaiders = (h: Happening) => raiders(h).replace(/^[a-z]+$/, 'the $&');
const some = ({ name = 'somebody' }: Happening) => name;
const captain = ({ name = 'the captain of the outlaws' }: Happening) => name;
const there = ({ name = 'the edge of the wild' }: Happening) => name;

export const HAPPENINGS: Readonly<Record<HappeningKind, Told>> = {
  raidWon: {
    unrest: 1,
    chronicle: (h) => `${capital(raiders(h))} raided your homestead and were beaten back.`,
    village: [
      (h) => saying(`So much for ${theRaiders(h)}. I shook the whole time, but it was my fist that I shook.`, 'What matters is that we still stand here.', 'We do. My knees are only now hearing of it.', 'shield'),
      (h) => saying(`My heart is still going like a drum. But ${theRaiders(h)} are gone, and we are not.`, 'I am glad that you are safe.', 'So am I. I had only just begun to feel at home here.'),
    ],
    road: (h) => `So ${raiders(h)} went for your homestead, and it still stands. I have heard it told three ways, and I like all of them.`,
  },
  raidLost: {
    unrest: 3,
    chronicle: (h) => `${capital(raiders(h))} raided your homestead, and nobody could stop them.`,
    village: [
      (h) => saying(`Nobody could stop ${theRaiders(h)}. I was very brave about it, right up to the moment when I saw them.`, 'We will be ready next time.', 'I believe you. With a few more guards at the gate I would believe it at night too.', 'shield'),
      (h) => saying(`I still see ${theRaiders(h)} whenever I close my eyes. So I blink very fast.`, 'They will not find it so easy again.', 'Good. Then I will try a long blink tonight.', 'shield'),
    ],
    road: () => 'I heard about the raid on your homestead. Bad news walks faster than I do. Put somebody strong on the gate, if you will hear it from a stranger.',
  },
  settlementWon: {
    unrest: 1,
    chronicle: (h) => `Your settlement at ${there(h)} was raided, and the raiders were beaten.`,
    village: [
      () => saying('Raiders came for us, and we are still here. I say it out loud now and then, because I like how it sounds.', 'I am proud of all of you.', 'Say that once more, and a little louder. The others should hear it too.', 'shield'),
    ],
    road: (h) => `They were raided at ${there(h)}, and they are still there. I would not have bet on it, and I am glad that nobody asked me to.`,
    settlement: true,
  },
  settlementLost: {
    unrest: 3,
    chronicle: (h) => `Your settlement at ${there(h)} was raided, and nobody could stop the raiders.`,
    village: [
      () => saying('Raiders came, and nobody could stop them. We have swept up, and we begin again.', 'Next time we will stop them.', 'That is good to hear. I will leave the broom by the door all the same.', 'shield'),
    ],
    road: (h) => `It went badly at ${there(h)}, they say. Somebody should look in on those people.`,
    settlement: true,
  },
  settlementFallen: {
    unrest: 3,
    chronicle: (h) => `Your settlement at ${there(h)} was surrounded for two days, and then it was lost.`,
    village: [
      () => saying('They took the whole place, and now they sit about and tell us what to do. Not one of them can cook.', 'I have come to take it back.', 'Then I will burn their supper once more, as a farewell.', 'shield'),
    ],
    road: (h) => `Strangers have put up their flag at ${there(h)}, I hear. I would want that back, if it were mine.`,
    settlement: true,
  },
  settlementRetaken: {
    unrest: 1,
    chronicle: (h) => `You took back your settlement at ${there(h)}.`,
    village: [
      () => saying('You came back for us! I had a speech ready for this day, and now I have forgotten it.', 'You do not need one.', 'It was very good. There was a part about a goose.', 'flag'),
    ],
    road: (h) => `You have ${there(h)} back, I hear. Good. The other ones were bad for business.`,
    settlement: true,
  },
  fell: {
    unrest: 3,
    chronicle: ({ name = 'something', count = 1 }) => `${capital(name)} ${count > 1 ? `and ${counted(count - 1, 'more piece')} of your homestead ` : ''}fell.`,
    village: [
      ({ name = 'something', count = 1 }) => saying(
        `${capital(name)} came down${count > 1 ? ', and it was not the only one,' : ''} with a noise that I felt in my teeth.`,
        'What falls can be built again.', 'Yes. But could it fall a little more quietly next time?', 'hammer',
      ),
    ],
  },
  dragonRouted: {
    unrest: 1,
    chronicle: () => 'A dragon attacked your homestead and was driven off.',
    village: [
      () => saying('Did you see the dragon turn and go? I waved it goodbye with both arms, as soon as it was far enough away.', 'That was brave of you.', 'It was very far away. But my arms were brave.', 'flame'),
      () => saying('A dragon, over our own roofs! And off it flew, with its tail between its legs. I did not know that dragons can do that.', 'This one learned it here.', 'Then I will tell it like that for the rest of my life.', 'flame'),
    ],
  },
  dragonLeft: {
    unrest: 1,
    chronicle: () => 'A dragon attacked your homestead and flew off again in its own time.',
    village: [
      () => saying('The dragon left when it was tired of us. I was tired of it long before that.', 'Next time we drive it off.', 'Then we should have more bows. I say so for a friend, who is afraid.', 'longbow'),
    ],
  },
  blackDragonRouted: {
    unrest: 1,
    chronicle: () => 'The black dragon attacked your homestead and was driven off.',
    village: [
      () => saying('That was the black dragon, and it was driven off. When I am old I will tell of it so often that everybody hides from me.', 'I will come and listen.', 'You have to. You are in it.', 'flame'),
    ],
  },
  blackDragonLeft: {
    unrest: 1,
    chronicle: () => 'The black dragon attacked your homestead and flew off again in its own time.',
    village: [
      () => saying('The black dragon went away all by itself. I think it only wanted to see whether we are afraid. We are.', 'So was I.', 'Thank you for saying so. Now I am a little less afraid, and you have to be a little more.'),
    ],
  },
  cedricRouted: {
    unrest: 1,
    chronicle: () => 'Cedric the Bull laid siege to your homestead, and his war party was beaten.',
    village: [
      () => saying('The Bull came with his whole war party, and it was beaten. I have to say it again. It was beaten!', 'And I will say it with you.', 'It was beaten! Oh, that feels good.', 'swords'),
    ],
    road: () => "I met some of the Bull's men on the road. They walked very fast, and they did not want to say where they had been.",
  },
  cedricLeft: {
    unrest: 1,
    chronicle: () => 'Cedric the Bull laid siege to your homestead. It held until his engines were gone.',
    village: [
      () => saying('The Bull shot at us with everything he had, and here we stand. I call that stubborn, and I mean us.', 'Stubborn is what we do best.', 'I will have that sewn on a cushion.', 'keep'),
    ],
    road: () => 'They say that the Bull has been at your homestead with his engines, and that it held. I should like to know what you build with.',
  },
  cedricTaken: {
    chronicle: () => 'Cedric the Bull was beaten at his camp and led away in chains.',
    village: [
      () => saying('The Bull in chains! I think of it all day long, and then I have to whistle.', 'Whistle as much as you like.', 'You have not heard me whistle. But thank you.', 'swords'),
    ],
  },
  cedricFree: {
    chronicle: () => 'Cedric the Bull broke out of his cell and went back to his camp.',
    village: [
      () => saying('The Bull is out again. I sleep with one eye open now. It is always the same one, and it is getting tired.', 'We have beaten him before.', 'That is true. I will tell the eye.', 'eye'),
    ],
    road: () => 'The Bull is out again. I wonder what they make those cells of. Cheese, perhaps.',
  },
  campBurned: {
    chronicle: ({ name = 'the outlaws' }) => `You burned down the camp of ${name}.`,
    village: [
      ({ name = 'the outlaws' }) => saying(`So the camp of ${name} is gone. A quiet night is a strange thing. I believe that I could get used to it.`, 'That was the idea.', 'It is a very good idea. Have some more of those.', 'flame'),
    ],
    road: ({ name = 'the outlaws' }) => `Somebody has burned down the camp of ${name}. I slept through the night for once. If it was you, sleep well yourself.`,
  },
  captainFell: {
    chronicle: (h) => `${capital(captain(h))}, who led the outlaws against you, fell.`,
    village: [
      (h) => saying(`They say that ${captain(h)} has fallen. I have put away the pitchfork that I slept beside.`, 'You will sleep better without it.', 'I do not know. One grows fond of a pitchfork.', 'swords'),
    ],
    road: (h) => `So ${captain(h)} has fallen. I told a stranger at the last inn, and he bought me a pie. You may bring me such news at any time.`,
  },
  captainTaken: {
    chronicle: (h) => `You took ${captain(h)} prisoner.`,
    village: [
      (h) => saying(`You had ${captain(h)} on a rope! I have told everybody that I was there. I was not, but I would have liked to be.`, 'It was a good rope.', 'I will tell them that I made it.', 'lock'),
    ],
    road: (h) => `You took ${captain(h)} alive, I hear. Most of us are happy just to get away.`,
  },
  captainFree: {
    chronicle: (h) => `${capital(captain(h))}, who was your prisoner, got free.`,
    village: [
      (h) => saying(`I hear that ${captain(h)} got free. I do hope that we parted as friends.`, 'I would not count on it.', 'Then I will go and look for my pitchfork.', 'eye'),
    ],
    road: (h) => `They tell me that ${captain(h)} got free. I walk in the middle of the road now, where I can see both sides of it.`,
  },
  lockedUp: {
    chronicle: (h) => `${capital(some(h))} was locked up in your jail.`,
    village: [
      (h) => saying(`You have locked up ${some(h)}. I walked past the jail twice, only to look stern.`, 'Did it help?', 'Somebody waved at me. So, no.', 'lock'),
      (h) => saying(`They say that you have put ${some(h)} behind bars. I looked at our own door last night, and it has no lock at all.`, 'Nobody wants to rob you.', 'I know. I have seen what we own. But one can be proud too.', 'lock'),
    ],
    road: (h) => `So you have locked up ${some(h)}. Behind bars is where I like to meet a raider best.`,
  },
  ransomed: {
    chronicle: (h) => `${capital(some(h))} paid to be free, and left your jail.`,
    village: [
      (h) => saying(`So ${some(h)} has paid and is gone. I saw you count the gold. You did it twice.`, 'One has to be sure.', 'I count my turnips twice. The second time there is always one fewer.', 'coin'),
    ],
    road: (h) => `So ${some(h)} paid you to get out of jail. They do say that robbing people costs you dear in the end.`,
  },
  toLeo: {
    chronicle: (h) => `You handed ${some(h)} over to King Leo.`,
    village: [
      (h) => saying(`They say that ${some(h)} is with the king now. In all my life nobody has ever handed me to a king.`, 'Would you like that?', 'No. But one likes to be asked.', 'crown'),
    ],
    road: (h) => `You handed ${some(h)} to King Leo, I hear. The king has everything, so it is hard to find something for him.`,
  },
  toCedric: {
    chronicle: (h) => `You handed ${some(h)} over to Cedric the Bull.`,
    village: [
      (h) => saying(`So you gave ${some(h)} to the Bull. I only ask because I would like to know whom you give away, and when.`, 'Never one of you.', 'Good. Then I will unpack again.', 'bull'),
    ],
    road: (h) => `You handed ${some(h)} to the Bull, I hear. Did he say thank you? I have a bet on it.`,
  },
  wonOver: {
    chronicle: (h) => `${capital(some(h))}, who was your prisoner, came to live at your homestead.`,
    village: [
      (h) => saying(`${capital(some(h))} sat in our jail, and now sits at our table. I have counted the spoons, and they are all there.`, 'Everybody should have a second chance.', 'And a spoon. I will stop counting tomorrow.', 'people'),
    ],
    self: () => saying('I came here with a rope around my hands, and now I have a bed of my own. I still look for the rope now and then.', 'It is not coming back.', 'I know. I hung my washing on it.', 'people'),
    road: (h) => `You let ${some(h)} out of the jail and into your homestead, I hear. That is very wise or very brave, and I am glad that I do not have to say which.`,
  },
  brokeOut: {
    unrest: 1,
    chronicle: (h) => `${capital(some(h))} broke out of your jail.`,
    village: [
      () => saying('They broke out of the jail in the night! I got up at once and held the door shut. My own door, I mean.', 'It will not happen again.', 'If it does, tell them to be quieter. Some of us have to get up early.', 'lock'),
      () => saying('There were more people in that jail than there is room for. One more, and the walls would have broken out too.', 'We should build a bigger one.', 'Yes. And with a thicker door. The door is where they came out.', 'lock'),
    ],
    road: () => 'Your jail had more guests than room, I hear, and now it has plenty of room. That is one way to do it.',
  },
  joined: {
    chronicle: (h) => `${capital(some(h))} joined your homestead.`,
    village: [
      (h) => saying(`${capital(some(h))} is one of us now, and not only a neighbor. I have moved my stool over a little.`, 'There is room for everybody.', 'There is now. It took a good push.', 'people'),
    ],
    self: () => saying('I have been your neighbor long enough. It was time that I came over and made myself useful.', 'I am glad that you did.', 'So am I. And it is not far to walk.', 'people'),
    road: (h) => `${capital(some(h))} has thrown in with you, I hear. It speaks for somebody when the neighbors do that.`,
  },
  newcomer: {
    chronicle: (h) => `${capital(some(h))} came to live at your homestead.`,
    village: [
      (h) => saying(`${capital(some(h))} lives with us now, and is already asking where the good spoons are.`, 'Make them feel at home.', 'We do. We have shown them all the spoons. There are two.', 'people'),
      (h) => saying(`We are one more now. ${capital(some(h))} asked where to sit, and I said anywhere. I hope that it was not my place.`, 'There is room for everybody.', 'That is what I said. I only meant it a little less.', 'people'),
    ],
    self: () => saying('I live here now, and nobody has sent me away yet. I take that as a good sign.', 'You are welcome here.', 'I will write that down. Or I would, if I had thought of bringing a pen.', 'people'),
    road: (h) => `They tell me that ${some(h)} lives at your homestead now. Be good to them. A new roof is a strange thing for the first week.`,
  },
  kingFound: {
    chronicle: () => "You found King Leo in the middle of the maze in the Queen's Gardens.",
    village: [
      () => saying("They say that you got to the middle of the Queen's maze. My cousin went in on a Tuesday and came out on a Friday.", 'Did your cousin find the King?', 'My cousin found a bench, and was very glad of it.', 'crown'),
    ],
    road: () => "I hear that you found the King in the Queen's maze. I once found the way out of it, but that was the way in.",
  },
  chessWon: {
    chronicle: () => "You beat Old Wystan at chess on the Queen's living board.",
    village: [
      () => saying('You beat Old Wystan at chess! He has sat on that bench for so long that the moss knows how to play.', 'It was a good game.', 'I believe you. I would have lost it by lunch, and I would not have noticed until dinner.', 'crown'),
    ],
    road: () => "They say that somebody has beaten Old Wystan on the Queen's chessboard, and that it was you. He tells it to everybody who sits down, and he tells it very well.",
  },
  riddlesSolved: {
    chronicle: () => "You solved all three riddles of the Builders' Field.",
    village: [
      () => saying('You solved the riddles of the First Builders! I once spent a day on the first one, and then I built a stool out of it.', 'Is it a good stool?', 'It has one brick too many. I sit beside that.', 'stone'),
    ],
    road: () => "I hear that you have solved the giants' riddles. I hope that they do not come back and ask who moved their bricks.",
  },
  feast: {
    chronicle: () => 'You called everybody at your homestead to a feast.',
    village: [
      () => saying('You called us to a feast! I had my spoon in my hand before the horn was silent.', 'You are quick.', 'Only with a spoon. Ask anybody who has seen me with a shovel.', 'horn'),
      () => saying('A feast, and with guests! I have washed behind my ears, and nobody has looked there yet.', 'I am sure that they shine.', 'They do. I would lend you a candle, but you will not need one.', 'bread'),
      () => saying('I have hung up the horn again, where I can see it. In case it wants to be blown once more.', 'We will have another feast.', 'I was only going to dust it. But since you say so.', 'horn'),
    ],
    guard: () => saying('I have heard your horn. Friends hear a horn, and so do others, so I would rather keep watch.', 'I will send you a cup.', 'Put it where I can see it. I keep watch over cups as well.', 'horn'),
    road: () => 'They say that you have called people to a feast. I must have been standing downwind of the wrong hill.',
  },
  joust: {
    chronicle: (h) => `You won ${(h.count ?? 1) > 1 ? `${h.count} jousts` : 'a joust'} against ${some(h)} at the Tourney Grounds.`,
    village: [
      (h) => saying(`You have won a joust against ${some(h)}! I tried it on a barrel this morning. The barrel won.`, 'A barrel sits very well.', 'That is what I told it. It did not even smile.', 'spear'),
      (h) => saying(`They tell it all over the yard, how you beat ${some(h)} in the lists. In my story the horse can talk.`, 'What does it say?', 'It says "faster." It is not a clever horse, but it knows what it wants.', 'horse'),
    ],
    road: (h) => `So it was you who won against ${some(h)} in the lists! I would shake your hand, but I hear what it can do with a lance.`,
  },
  placeWon: {
    chronicle: (h) => `The people at ${there(h)} came over to your side.`,
    village: [
      (h) => saying(`They hold with us at ${there(h)} now, I hear. I have waved in that direction, to be polite.`, 'Did anybody wave back?', 'It is very far away. But I had the feeling that somebody did.', 'flag'),
    ],
    road: (h) => `I came by ${there(h)}. They speak well of you there now. One of them did it for so long that my soup got cold.`,
  },
  placeLost: {
    chronicle: (h) => `The people at ${there(h)} turned away from your side.`,
    village: [
      (h) => saying(`They do not hold with us any more at ${there(h)}, people say. I take back the wave.`, 'We will win them back.', 'Good. I still have the arm for it.', 'flag'),
    ],
    road: (h) => `They have changed their minds about you at ${there(h)}, it seems. A good deed or two might change them back.`,
  },
  castleTaken: {
    chronicle: () => 'You took the Rival Castle.',
    village: [
      () => saying('You have taken a whole castle! I once took a chair from an inn, and I was proud of that for a year.', 'You can be proud of us for longer.', 'I will. And I will take the chair back tomorrow.', 'keep'),
    ],
    road: () => 'The great castle has changed hands, and they say that the hands are yours. I hope that you have somebody to do the sweeping.',
  },
  warWon: {
    chronicle: () => 'You won the last battle, and the war between King Leo and Cedric the Bull was over.',
    village: [
      () => saying('The war is over! I have looked under the bed, and there is nobody there any more. I used to hope that, and now I know it.', 'Now we can all sleep.', 'I am much too glad to sleep. But I will lie down and be glad there.', 'crown'),
    ],
    road: () => 'No more war! I have walked these roads for years with my head pulled in, and only now do I see how tall the trees are.',
  },
  grown: {
    chronicle: (h) => `Your settlement at ${there(h)} became ${PHASES[h.count ?? 0]?.name ?? 'a larger place'}.`,
    village: [
      (h) => saying(`We are ${PHASES[h.count ?? 0]?.name ?? 'a larger place'} now. I have walked round all of it twice, to be sure that it is still there.`, 'You have built it well.', 'We have. I carried the nails.', 'keep'),
      () => saying('Look at all the roofs! I used to know everybody here by their cough. Now I have to learn names.', 'It suits this place.', 'It does. And it is a good deal warmer.', 'keep'),
    ],
    road: (h) => `They have been building at ${there(h)}, I hear. When I first came by, there was nothing there but grass and one man who talked to it.`,
    settlement: true,
  },
  tourney: {
    chronicle: (h) => `A tournament was held at ${there(h)}.`,
    village: [
      () => saying('The tournament! I shouted for the one in blue until I had no voice. Then I learned that they were both in blue.', 'So your side won.', 'Twice!', 'swords'),
    ],
    road: (h) => `I am on my way home from the tournament at ${there(h)}. I fell off nothing at all, and I was only watching.`,
    settlement: true,
  },
  founded: {
    chronicle: (h) => `You founded a settlement at ${there(h)}.`,
    village: [
      () => saying('A place of our own! I have walked around it and counted the corners. They are all there.', 'Make a good home of it.', 'We have begun already. Somebody has hung up a pot.', 'keep'),
    ],
    road: (h) => `They tell me that people have settled at ${there(h)}, and that it is your doing. I said that it sounded like you.`,
    settlement: true,
  },
};
