// How each kind of happening is told: in the Chronicle, and by the people one meets on the road. A new kind is a row here, its
// name in HappeningKind (types/world.ts), and one `recordEvent` where it happens. Only what is so every time may be said: a
// raid can be beaten back without the player, and who leaves with nothing may have come for nothing.
import { capital, counted } from '@/lib/words';
import type { Happening, HappeningKind } from '../types';

interface Told {
  /** its line in the Chronicle */
  chronicle: (h: Happening) => string;
  /** what somebody from elsewhere says who has heard of it (encounters/news.ts); nothing: nobody out there has */
  road?: (h: Happening) => string;
}

/** whose raid it was (more than one of them each time), who came, and where it was */
const raiders = ({ name = 'raiders' }: Happening) => name;
const some = ({ name = 'somebody' }: Happening) => name;
const there = ({ name = 'the edge of the wild' }: Happening) => name;

export const HAPPENINGS: Readonly<Record<HappeningKind, Told>> = {
  raidWon: {
    chronicle: (h) => `${capital(raiders(h))} raided your homestead and were beaten back.`,
    road: (h) => `So ${raiders(h)} went for your homestead, and it still stands. I have heard it told three ways, and I like all of them.`,
  },
  raidLost: {
    chronicle: (h) => `${capital(raiders(h))} raided your homestead, and nobody could stop them.`,
    road: () => 'I heard about the raid on your homestead. Bad news walks faster than I do. Put somebody strong on the gate, if you will hear it from a stranger.',
  },
  settlementWon: {
    chronicle: (h) => `Your settlement at ${there(h)} was raided, and the raiders were beaten.`,
    road: (h) => `They were raided at ${there(h)}, and they are still there. I would not have bet on it, and I am glad that nobody asked me to.`,
  },
  settlementLost: {
    chronicle: (h) => `Your settlement at ${there(h)} was raided, and nobody could stop the raiders.`,
    road: (h) => `It went badly at ${there(h)}, they say. Somebody should look in on those people.`,
  },
  fell: {
    chronicle: ({ name = 'something', count = 1 }) => `${capital(name)} ${count > 1 ? `and ${counted(count - 1, 'more piece')} of your homestead ` : ''}fell.`,
  },
  dragonRouted: { chronicle: () => 'A dragon attacked your homestead and was driven off.' },
  dragonLeft: { chronicle: () => 'A dragon attacked your homestead and flew off again in its own time.' },
  blackDragonRouted: { chronicle: () => 'The black dragon attacked your homestead and was driven off.' },
  blackDragonLeft: { chronicle: () => 'The black dragon attacked your homestead and flew off again in its own time.' },
  cedricRouted: {
    chronicle: () => 'Cedric the Bull laid siege to your homestead, and his war party was beaten.',
    road: () => "I met some of the Bull's men on the road. They walked very fast, and they did not want to say where they had been.",
  },
  cedricLeft: {
    chronicle: () => 'Cedric the Bull laid siege to your homestead. It held until his engines were gone.',
    road: () => 'They say that the Bull has been at your homestead with his engines, and that it held. I should like to know what you build with.',
  },
  cedricTaken: { chronicle: () => 'Cedric the Bull was beaten at his camp and led away in chains.' },
  cedricFree: {
    chronicle: () => 'Cedric the Bull broke out of his cell and went back to his camp.',
    road: () => 'The Bull is out again. I wonder what they make those cells of. Cheese, perhaps.',
  },
  campBurned: {
    chronicle: ({ name = 'the outlaws' }) => `You burned down the camp of ${name}.`,
    road: ({ name = 'the outlaws' }) => `Somebody has burned down the camp of ${name}. I slept through the night for once. If it was you, sleep well yourself.`,
  },
  joined: {
    chronicle: (h) => `${capital(some(h))} joined your homestead.`,
    road: (h) => `${capital(some(h))} has thrown in with you, I hear. It speaks for somebody when the neighbors do that.`,
  },
  newcomer: {
    chronicle: (h) => `${capital(some(h))} came to live at your homestead.`,
    road: (h) => `They tell me that ${some(h)} lives at your homestead now. Be good to them. A new roof is a strange thing for the first week.`,
  },
  founded: {
    chronicle: (h) => `You founded a settlement at ${there(h)}.`,
    road: (h) => `They tell me that people have settled at ${there(h)}, and that it is your doing. I said that it sounded like you.`,
  },
};
