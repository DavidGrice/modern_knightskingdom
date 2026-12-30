// The outlaw bands' captains (their people: data/captains.ts; what is saved of them: types/world.ts's BandCaptain). A
// captain leads every raid of the band on the homestead. Whoever gets away from one comes back a rank higher, tougher and
// with more men; when one falls, the next in the list takes over at the first rank, and the band is the weaker for it.
// One rule says which it was (raidDirector.ts, as a raid ends): who still leads the band then has got away.
//
// Pure, as game/hideouts.ts is: each rule takes the band's saved row and hands one back, and nothing here rolls dice.
import { CAPTAINS, TITLES, type CaptainOfTheirs } from './data/captains';
import { itemOf, type Plan } from './crafting/designs';
import { HIDEOUT_AT, hideoutSpot } from './data/hideouts';
import type { BandCaptain, CaptainDeed, FallenCaptain, Hideout, ItemId } from './types';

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
/** the saddled horses that are no house's: one of them for whoever has beaten the player */
const HORSES = ['l7339212', 'l7339211'] as const;
/** by which drawing the weapon is made that a captain of each rank leaves */
const LEAVES: readonly Plan[] = ['base', 'base', 'forged', 'forged', 'crested'];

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
  /** what they ride to a raid: whoever has beaten the player comes on a horse, with the lion of his own shield on their arm */
  horse?: (typeof HORSES)[number];
}

/** The captain of the band at `destination` who came after `n` others, at a rank: null where there is no band. */
export function captainNo(destination: string, { n, rank, tookShield }: Pick<BandCaptain, 'n' | 'rank' | 'tookShield'>): Captain | null {
  const theirs = CAPTAINS[HIDEOUT_AT[destination]?.id];
  if (!theirs) return null;
  const who = theirs[n % ROUND], name = numbered(who.name, Math.floor(n / ROUND)), title = TITLES[rank - 1];
  const captain = { ...who, name, title, rank, called: `${title} ${name}` };
  return tookShield ? { ...captain, arms: { ...who.arms, shield: true }, horse: HORSES[n % HORSES.length] } : captain;
}

/** who leads a band now */
export const captainOf = (h: Hideout): Captain | null => captainNo(h.destination, leaderOf(h));

/** Who comes to defend a band's own camp: nobody on the day that a captain of theirs has fallen. The next takes over only
 *  then, or a player who comes and goes would find one after the other there, and a weapon with each. */
export const captainAtCamp = (h: Hideout, day: number): Captain | null => (h.fallen?.at(-1)?.day === day ? null : captainOf(h));

/** how much tougher a captain of this rank is, and how much harder they hit, than one of the first */
export const captainStrength = (rank: number) => ({ health: 1 + HEALTH_PER_RANK * (rank - 1), blow: 1 + BLOW_PER_RANK * (rank - 1) });

/** The weapon a captain leaves for the Armory: something to cut with, or something on a long shaft, as they had themselves, and
 *  the finer the higher they had risen. */
export function weaponLeft({ arms: { weapon }, rank }: Captain): ItemId {
  return itemOf({ kind: weapon === 'halberd' || weapon === 'axe' || weapon === 'spear' ? 'halberd' : 'sword', plan: LEAVES[rank - 1] });
}

/** whether the player has met who leads a band now, and not only heard of them */
export const hasMet = (h: Hideout): boolean => !!leaderOf(h).deed;

/** a captain the player knows of, by where their camp is; `seen`: has met, and not only heard of */
export interface KnownCaptain { name: string; at: { x: number; z: number }; seen: boolean }
/** The captains known to be in `world`, for a map of it: one of each band whose camp there has been found, while it has any
 *  men. */
export function captainsKnownIn(world: string, hideouts: readonly Hideout[]): KnownCaptain[] {
  return hideouts.flatMap((h) => {
    const site = HIDEOUT_AT[h.destination], captain = captainOf(h);
    return h.destination === world && h.scouted && h.strength > 0 && site && captain
      ? [{ name: captain.called, at: hideoutSpot(site), seen: hasMet(h) }] : [];
  });
}

/** how many more men follow a captain of this rank */
export const menAdded = (rank: number): number => MORE_MEN_AT.filter((at) => rank >= at).length;

const withRow = (hideouts: Hideout[], destination: string, change: (h: Hideout) => Hideout): Hideout[] =>
  hideouts.map((h) => (h.destination === destination ? change(h) : h));

/** The bands after a fight whose captain is still on their feet, `day` being the day it ended: they rise a rank for what
 *  they did. Who only got away does so once in RISES_AGAIN days, and who only came to defend their camp does not. */
export function captainBack(hideouts: Hideout[], destination: string, deed: CaptainDeed, day: number): Hideout[] {
  return withRow(hideouts, destination, (h) => {
    const was = leaderOf(h);
    const rises = was.rank < TOP_RANK && deed !== 'defended' && (deed !== 'escaped' || was.day === undefined || day - was.day >= RISES_AGAIN);
    const now: BandCaptain = { ...was, deed, ...(rises && { rank: was.rank + 1, day }), ...((deed === 'felled' || deed === 'won') && { tookShield: true }) };
    return { ...h, captain: now };
  });
}

/** The bands after a captain's fall, or once one is `taken` prisoner: the next of the band takes over, at the first rank. (What
 *  it costs the band in men is the store's to say: hideoutSlice.ts.) */
export function captainFallen(hideouts: Hideout[], destination: string, day: number, taken = false): Hideout[] {
  return withRow(hideouts, destination, (h) => {
    const { n, rank } = leaderOf(h), fallen: FallenCaptain[] = [...(h.fallen ?? []), { n, rank, day, ...(taken && { taken }) }];
    return { ...h, captain: { n: n + 1, rank: 1 }, fallen: fallen.slice(-REMEMBERED) };
  });
}

/** The bands after a captain who was a prisoner is free again: they lead their band as they did before, and whoever had taken
 *  over follows them once more. Not if that one has been brought down since, or has led the band against the player, or stands
 *  before him now (`isOut`). Then the band is somebody else's for good. `deed`: how they got free. */
export function captainFree(hideouts: Hideout[], destination: string, captain: BandCaptain, isOut = false, deed: CaptainDeed = 'escaped'): Hideout[] {
  return withRow(hideouts, destination, (h) => {
    const next = leaderOf(h);
    return next.n !== captain.n + 1 || next.deed || isOut ? h
      : { ...h, captain: { ...captain, deed }, fallen: h.fallen?.filter((one) => one.n !== captain.n) };
  });
}
