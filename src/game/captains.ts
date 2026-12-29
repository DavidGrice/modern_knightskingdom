// The outlaw bands' captains (their people: data/captains.ts; what is saved of them: types/world.ts's BandCaptain). A
// captain leads every raid of the band on the homestead. Whoever gets away from one comes back a rank higher, tougher and
// with more men; when one falls, the next in the list takes over at the first rank, and the band is the weaker for it.
// One rule says which it was (raidDirector.ts, as a raid ends): who still leads the band then has got away.
//
// Pure, as game/hideouts.ts is: each rule takes the band's saved row and hands one back, and nothing here rolls dice.
import { CAPTAINS, TITLES, type CaptainOfTheirs } from './data/captains';
import { HIDEOUT_AT } from './data/hideouts';
import type { BandCaptain, CaptainDeed, FallenCaptain, Hideout } from './types';

export const TOP_RANK = TITLES.length;
/** So many captains a band has before their names come round again. Written down, not counted off the list: a name added
 *  to it later must rename nobody in a save. */
export const ROUND = 20;
/** what each rank above the first adds to a captain's health and to their blow */
const HEALTH_PER_RANK = 0.2, BLOW_PER_RANK = 0.08;
/** the ranks at which one more man follows them */
const MORE_MEN_AT = [3, 5];
/** who only gets away rises again no sooner than so many days after they last rose; who beat the player, or robbed him,
 *  rises at once */
const RISES_AGAIN = 5;
/** so many of its fallen captains a band remembers */
const REMEMBERED = 12;

const FIRST: BandCaptain = { n: 0, rank: 1 };
/** who leads a band now, as it is saved: none yet is its first captain */
export const leaderOf = (h: Hideout): BandCaptain => h.captain ?? FIRST;

const ORDINALS = ['Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
/** the second to bear a name is "the Second", and so on */
const numbered = (name: string, before: number): string => (before === 0 ? name : `${name} the ${ORDINALS[before - 1] ?? `${before + 1}th`}`);

/** a captain as the player meets them */
export interface Captain extends CaptainOfTheirs {
  /** with the title, as every line about them has it: "High Captain Ulf Longtooth" */
  called: string;
  title: string;
  rank: number;
}

/** The captain of the band at `destination` who came after `n` others, at a rank: null where there is no band. */
export function captainNo(destination: string, { n, rank }: Pick<BandCaptain, 'n' | 'rank'>): Captain | null {
  const theirs = CAPTAINS[HIDEOUT_AT[destination]?.id];
  if (!theirs) return null;
  const who = theirs[n % ROUND], name = numbered(who.name, Math.floor(n / ROUND)), title = TITLES[rank - 1];
  return { ...who, name, title, rank, called: `${title} ${name}` };
}

/** who leads a band now */
export const captainOf = (h: Hideout): Captain | null => captainNo(h.destination, leaderOf(h));

/** how much tougher a captain of this rank is, and how much harder they hit, than one of the first */
export const captainStrength = (rank: number) => ({ health: 1 + HEALTH_PER_RANK * (rank - 1), blow: 1 + BLOW_PER_RANK * (rank - 1) });

/** how many more men follow a captain of this rank */
export const menAdded = (rank: number): number => MORE_MEN_AT.filter((at) => rank >= at).length;

const withRow = (hideouts: Hideout[], destination: string, change: (h: Hideout) => Hideout): Hideout[] =>
  hideouts.map((h) => (h.destination === destination ? change(h) : h));

/** The bands after a raid whose captain is still on their feet, `day` being the day it ended: they rise a rank for what
 *  they did. Who only got away does so once in RISES_AGAIN days. */
export function captainBack(hideouts: Hideout[], destination: string, deed: CaptainDeed, day: number): Hideout[] {
  return withRow(hideouts, destination, (h) => {
    const was = leaderOf(h);
    const rises = was.rank < TOP_RANK && (deed !== 'escaped' || was.day === undefined || day - was.day >= RISES_AGAIN);
    return { ...h, captain: rises ? { ...was, rank: was.rank + 1, deed, day } : { ...was, deed } };
  });
}

/** The bands after a captain's fall: the next of the band takes over, at the first rank. (What it costs the band in men is
 *  the store's to say: hideoutSlice.ts.) */
export function captainFallen(hideouts: Hideout[], destination: string, day: number): Hideout[] {
  return withRow(hideouts, destination, (h) => {
    const { n, rank } = leaderOf(h), fallen: FallenCaptain[] = [...(h.fallen ?? []), { n, rank, day }];
    return { ...h, captain: { n: n + 1, rank: 1 }, fallen: fallen.slice(-REMEMBERED) };
  });
}
