// What is told of an outlaw band's captain, and what a captain calls out: as a raid comes, as it ends, as one falls, in the
// raid report, on the travel map and in the Collection Book.
import { captainNo, captainOf, hasMet, leaderOf, menAdded, type Captain } from './captains';
import { aName, capital } from '@/lib/words';
import { HIDEOUT_AT } from './data/hideouts';
import { pronouns } from './encounters/people';
import type { BandCaptain, CaptainDeed, Hideout } from './types';

/** as the raid comes: `band` is what the player knows the raiders by, if anything */
export function captainComes({ called, horse }: Captain, { deed }: BandCaptain, band: string | null): string {
  const how = horse ? ' is back on horseback, under the lion of your own shield, and'
    : deed === 'defended' ? ' has come after you, and' : deed ? ' is back, and' : '';
  return `${called}${how} leads ${band ?? 'a band of outlaws'} against your homestead!`;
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
  defended: [
    'You came to my fire. Now I have come to yours.',
    'You found your way to my camp. I found the way to your gate.',
    'You left my camp in such a hurry. We were not done.',
  ],
  ransomed: [
    'I paid you good gold. I have come to fetch it.',
    'Your soup was thin and your straw was damp. I want my money back.',
    'You counted my gold twice. This time I count yours.',
  ],
};
export function captainCalls({ n, rank, deed }: BandCaptain): string {
  const calls = CALLS[deed ?? 'first'];
  return calls[(n + rank) % calls.length];
}

const AT_BAY = [
  'You come here, to my own fire? Then it ends here.',
  'Nobody burns down my camp. Come on!',
  'I have run before. Not from my own home!',
];
/** what they call out as they come to defend their own camp */
export const captainAtBay = ({ rank, name }: Captain): string => AT_BAY[(rank + name.length) % AT_BAY.length];

const DID: Record<CaptainDeed, string> = {
  escaped: 'got away', robbed: 'got away with your goods', won: 'has won this time', felled: 'struck you down',
  defended: 'came to defend the camp', ransomed: 'paid to be free',
};
/** as the fight has ended and its captain is still on their feet: who they were in it, and who they are now */
export function captainGone(destination: string, was: BandCaptain, now: BandCaptain): string {
  const before = captainNo(destination, was), after = captainNo(destination, now);
  if (!before || !after || !now.deed) return '';
  const { them, they } = pronouns(before), more = menAdded(now.rank) > menAdded(was.rank) ? ' with more men' : '';
  const how = now.tookShield && !was.tookShield ? ' on horseback' : '';
  const next = now.rank > was.rank ? `They call ${them} ${after.title} now, and ${they}` : capital(they);
  return `${before.called} ${DID[now.deed]}. ${next} will be back${how}${how && more && ', and'}${more}.`;
}

/** As one has fallen: `band` is what the player knows them by, `left` how strong they still are after a raid (null: it was at
 *  their camp, where it cost them nothing but the captain), `weapon` what is in the Armory now, if they had any. */
export function captainLost(band: string | null, left: number | null, weapon: string | null): string {
  const so = left === null ? 'Somebody else will lead them.' : left > 0 ? 'They are weaker now, and somebody else will lead them.' : 'They are beaten, for now.';
  return `${capital(band ?? 'the outlaws')} have lost their captain. ${so}${weapon ? ` ${capital(aName(weapon))} was left behind, and is in your Armory now.` : ''}`;
}

/** What a raid's report says of the captain who came with it, `n` in the band's row `h` as the raid is settled: what they did,
 *  or that they fell or were taken prisoner. */
export function captainInRaid(h: Hideout, n: number, deed: CaptainDeed): string | undefined {
  const leads = leaderOf(h), lost = leads.n === n ? null : h.fallen?.find((one) => one.n === n) ?? { n, rank: 1, taken: false };
  const who = captainNo(h.destination, lost ?? leads);
  return who ? `${who.called} ${!lost ? DID[deed] : lost.taken ? 'was taken prisoner' : 'has fallen'}` : undefined;
}

/** what one did last time, said to the player */
const LAST_TIME: Record<CaptainDeed, string> = {
  escaped: 'got away from you', robbed: 'got away with your goods', won: 'beat you', felled: 'struck you down',
  defended: 'fought you at the camp', ransomed: 'paid you to go free',
};

/** who leads a band whose camp the player has found, for the travel map; '' where nobody does */
export function captainOnMap(h: Hideout): string {
  const captain = captainOf(h), { deed } = leaderOf(h);
  if (!captain || h.strength <= 0) return '';
  return `They are led by ${captain.called}, ${deed ? `who ${LAST_TIME[deed]} last time` : 'whom you have yet to meet'}.`;
}

const WITH: Partial<Record<Captain['arms']['weapon'], string>> = {
  axe: 'an axe', halberd: 'a halberd', spear: 'a spear', sword: 'a sword', greatsword: 'a great sword',
};
/** how one fights, and what helps against it */
function howTheyFight(captain: Captain): string {
  const { them, their } = pronouns(captain);
  switch (captain.way) {
    case 'shield': return `Keeps a shield up, and from the front your blows hardly hurt ${them}. Get round to ${their} side.`;
    case 'spell': return `Throws spells from afar. Keep moving, and get close to ${them}.`;
    case 'coward': return `Runs as soon as it hurts, and runs fast. Do not let ${them} out of your reach.`;
    default: return `Fights with ${WITH[captain.arms.weapon] ?? 'whatever is at hand'}, and only runs when badly hurt.`;
  }
}

/** a captain's page in the Collection Book */
export interface CaptainPage {
  /** the band and their place in it: one to a page, for good */
  id: string;
  called: string;
  leads: string;
  /** nothing, of one the player has only heard of */
  fights?: string;
  /** what has become of them */
  now: string;
}

/** The Collection Book's pages of the bands' captains, band by band: who leads it now, if the player has met or heard of them, and
 *  those who have fallen, the last first. */
export function captainPages(hideouts: readonly Hideout[]): CaptainPage[] {
  return hideouts.flatMap((h) => {
    const site = HIDEOUT_AT[h.destination], captain = captainOf(h), { n, deed } = leaderOf(h);
    if (!site || !captain) return [];
    const leads = h.scouted ? capital(site.band) : 'Outlaws whose camp you have not found';
    const page = (of: Captain, at: number, now: string, met = true): CaptainPage => (
      { id: `${h.destination} ${at}`, called: of.called, leads, ...(met && { fights: howTheyFight(of) }), now }
    );
    const { They } = pronouns(captain);
    const living = hasMet(h) ? [page(captain, n, `${They} ${LAST_TIME[deed!]} last time.${captain.horse ? ` ${They} rides a horse now, under the lion of your own shield.` : ''}`)]
      : h.scouted && h.strength > 0 ? [page(captain, n, 'You have heard the name, but you have yet to meet.', false)] : [];
    const fallen = [...h.fallen ?? []].reverse().map((one) => page(captainNo(h.destination, one)!, one.n, `${one.taken ? 'Was taken prisoner' : 'Fell'} on day ${one.day}.`));
    return [...living, ...fallen];
  });
}
