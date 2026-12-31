// The three ways in which the war between King Leo and Cedric can end, and how each is told. Whichever it is, the realm goes on, and
// so may the player.
import type { MarkName } from '@/lib/marks';
import type { Side } from '../war';

export type EndingId = 'crown' | 'bull' | 'own';
export const ENDS_AS: Readonly<Record<Side, EndingId>> = { leo: 'crown', cedric: 'bull', own: 'own' };

interface Ending {
  /** what the player is called from then on, after "the" */
  title: string;
  mark: MarkName;
  head: string;
  /** what has become of them all */
  tale: readonly string[];
}
export const ENDINGS: Readonly<Record<EndingId, Ending>> = {
  crown: {
    title: 'Shield of the Realm', mark: 'crown', head: 'The lion keeps the crown',
    tale: [
      'King Leo has the bells rung for three days. On the fourth the bell ringer hides the rope.',
      'Cedric the Bull sits behind bars in his own old camp, and tells everybody who walks by that he let you win.',
      'His men have gone home. Most of them turn out to be quite good at growing cabbages.',
      'The King says that the realm has one crown, and that it rests on your shield.',
    ],
  },
  bull: {
    title: 'Right Hand of the Bull', mark: 'bull', head: 'The Bull takes the crown',
    tale: [
      'Cedric the Bull wears the crown now. It is a little too small for him, and nobody has told him.',
      'King Leo keeps his castle and his chair, but he has to ask before he sits down. He says that he has never slept so well.',
      'The royal knights have put their banners away, and nobody comes to your homestead in the name of the King any more.',
      'The Bull calls you his right hand. He is left-handed, but he means it well.',
    ],
  },
  own: {
    title: 'Founder of a House', mark: 'flag', head: 'A third banner',
    tale: [
      'Neither the lion nor the bull has won. Between the two of them stands a new banner, and it is yours.',
      'Cedric is behind bars, and King Leo has written you a letter. It is long, and the word "neighbor" is in it four times.',
      'The people of the realm may choose now whom they pay and whom they feed. Most of them choose lunch.',
      'Nobody gave you a crown. The village smith has offered to make one, if you bring the iron.',
    ],
  },
};
/** what peace adds to the gold that a keep and the settlements bring in */
export const PEACE_TIMES = 1.25;
