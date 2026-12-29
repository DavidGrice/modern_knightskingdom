// What is told of an outlaw band's captain, and what a captain calls out: as a raid comes, as it ends, and as one falls.
import { captainNo, menAdded, type Captain } from './captains';
import { capital } from '@/lib/words';
import { pronouns } from './encounters/people';
import type { BandCaptain, CaptainDeed } from './types';

/** as the raid comes: `band` is what the player knows the raiders by, if anything */
export function captainComes({ called }: Captain, { deed }: BandCaptain, band: string | null): string {
  return `${called} ${deed ? 'is back, and leads' : 'leads'} ${band ?? 'a band of outlaws'} against your homestead!`;
}

/** what they call out as they come, by what they last did */
const CALLS: Record<CaptainDeed | 'first', readonly string[]> = {
  first: [
    'You do not know me yet. You will.',
    'My men are hungry, and your stores are full. You see where this is going.',
    'Nice walls. It would be a shame to climb them.',
  ],
  escaped: [
    'You let me get away. That was a mistake.',
    'You ran me off once. Did you think I would stay away?',
    'I have had time to think about you.',
  ],
  robbed: [
    'Your stores were good to us. We are back for the rest.',
    'Thank you for the goods last time. We have brought bigger sacks.',
    'We ran out. You understand.',
  ],
  won: [
    'I have beaten you before. It is easier the second time.',
    'You have cleaned up already? You did not have to do that for us.',
    'Same as last time, everybody. You know where the stores are.',
  ],
  felled: [
    'Back on your feet? I can change that.',
    'How is your head? Mine is fine.',
    'You slept through the best part last time.',
  ],
};
export function captainCalls({ n, rank, deed }: BandCaptain): string {
  const calls = CALLS[deed ?? 'first'];
  return calls[(n + rank) % calls.length];
}

const DID: Record<CaptainDeed, string> = {
  escaped: 'got away', robbed: 'got away with your goods', won: 'has won this time', felled: 'struck you down',
};
/** as the raid has ended and its captain is still on their feet: who they were in it, and who they are now */
export function captainGone(destination: string, was: BandCaptain, now: BandCaptain): string {
  const before = captainNo(destination, was), after = captainNo(destination, now);
  if (!before || !after || !now.deed) return '';
  const { them, they } = pronouns(before), more = menAdded(now.rank) > menAdded(was.rank) ? ' with more men' : '';
  const next = now.rank > was.rank ? `They call ${them} ${after.title} now, and ${they}` : capital(they);
  return `${before.called} ${DID[now.deed]}. ${next} will be back${more}.`;
}

/** as one has fallen: `band` is what the player knows them by, `left` how strong they still are */
export function captainLost(band: string | null, left: number): string {
  const who = capital(band ?? 'the outlaws');
  return left > 0 ? `${who} have lost their captain, and they are weaker now. Somebody else will lead them.` : `${who} have lost their captain. They are beaten, for now.`;
}
