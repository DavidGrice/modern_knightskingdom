// G-15a · the outlaw bands: two hideouts away from home (data/hideouts.ts) that grow stronger day by day, and whose
// strength is what drives the raids — how likely one is each hour (directors/raidTiming.ts), how many come and whether
// with a ram (directors/raidDirector.ts), how soon a settlement is tried again and by how many (settlementRaid.ts), and
// how risky the caravan roads are (data/caravan.ts). All of them read ONE number, hideoutPressure(): 1 with no band of
// any strength, when every one of them is what it was before there were bands.
//
// The bands are nobody's men (OD-20): what the pressure adds is theirs, whatever the player's standing — never more of
// the crown's knights or of Cedric's own raids. A band whose raid is beaten off is a strength the weaker for it, and
// burning it out (burntOut, G-16a's) keeps it down for days.
//
// Pure: each rule takes the saved record and hands one back; store/slices/hideoutSlice.ts keeps it. Nothing here draws
// from Math.random — a day is the same however it is passed, and however often a save of it is loaded.
import { hashId, mulberry32 } from '@/lib/rng';
import { counted } from '@/lib/words';
import { HIDEOUTS, HIDEOUT_AT } from './data/hideouts';
import type { House } from './data/allegiance';
import type { Hideout } from './types';

export const MAX_STRENGTH = 5;
/** the pressure each strength of a band adds — the one place to tune it: at their top, two bands make a raid
 *  1 + 2 x 5 x this as likely each hour as none does */
const PRESSURE_PER_STRENGTH = 0.15;
const PRESSURE_TOP = 1 + HIDEOUTS.length * MAX_STRENGTH * PRESSURE_PER_STRENGTH;
/** the strength at which a band brings a ram to its raid on the homestead, and a ladder where there is a wall-walk */
export const SIEGE_STRENGTH = 4;
/** the share of the pressure's top (pressureShare) at which another raider joins a band's raid on the homestead */
const EXTRA_RAIDERS_AT = [0.4, 0.8];
/** a tamed falcon finds a band it has not found yet about one day in this many */
const FALCON_FINDS_IN = 5;
/** metres from a hideout's middle within which a player finds its band's tracks */
export const HIDEOUT_SIGHT = 45;

/** the day's own roll for a site (0-1): the same day answers the same, for one `what` and another apart */
function dayRoll(day: number, destination: string, what: string): number {
  return mulberry32((hashId(`${destination} ${what}`) ^ Math.imul(day + 1, 0x9e3779b1)) >>> 0)();
}

/** both bands at nothing, as they stand on `day`: a new game's, and a save's from before them — whose bands begin with
 *  the day it is loaded on, not with the two hundred gone before */
export function freshHideouts(day: number): Hideout[] {
  return HIDEOUTS.map((site) => freshRow(site.destination, day));
}
function freshRow(destination: string, day: number): Hideout {
  return { destination, strength: 0, scouted: false, burntUntil: 0, lastGrowthDay: day };
}

export function hideoutOf(hideouts: readonly Hideout[], destination: string | null): Hideout | undefined {
  return hideouts.find((h) => h.destination === destination);
}

/** Whether a band lies hidden at `destination`: the player has not found its camp yet. No map has it, or who is in it. (Where one
 *  was beaten down before it was ever found, nobody hides any more: its walls are there for all to see.) */
export function isHidden(hideouts: readonly Hideout[], destination: string | null): boolean {
  const h = hideoutOf(hideouts, destination);
  return !!h && !h.scouted && h.strength > 0;
}

/** How hard the outlaws press, from 1 (no band of any strength): what every raid and every road reads. */
export function hideoutPressure(hideouts: readonly Hideout[]): number {
  return 1 + hideouts.reduce((a, h) => a + h.strength, 0) * PRESSURE_PER_STRENGTH;
}

/** a pressure as a share of its top, 0 to 1 — to set beside the houses' own (data/allegiance.ts's contestedPressure) */
export function pressureShare(pressure: number): number {
  return Math.min(1, (pressure - 1) / (PRESSURE_TOP - 1));
}

/** how many more raiders than the stores draw (raidTiming.ts's raidSize) come in a band's raid on the homestead */
export function raidersAdded(pressure: number): number {
  return EXTRA_RAIDERS_AT.filter((at) => pressureShare(pressure) >= at).length;
}

/** whether a band is strong enough that the bands' next raid on the homestead is sure to bring the ram, and the ladder */
export function siegeSure(hideouts: readonly Hideout[]): boolean {
  return hideouts.some((h) => h.strength >= SIEGE_STRENGTH);
}

/** days from one growth to the next: two, or (one time in five) three — some eleven from nothing to full strength */
const growthGap = (since: number, destination: string) => (dayRoll(since, destination, 'grows') < 0.8 ? 2 : 3);

/** The bands as `day` dawns: each a strength stronger if its time has come — never twice for one day, none while it is
 *  burnt out, and one at the most however many days have gone. The same list back when none has grown. G-16a · nor a
 *  band `held`, its camp under the player's assault: grown in the fight, it would raise its stronghold round him
 *  (fortifiedSites) and keep it once burnt out — it grows at the first dawn after the assault, if it is not burnt out.
 *  G-16b · nor one he besieges: grown to 5, its walls would gain crossbowmen in the siege. */
export function grownHideouts(hideouts: Hideout[], day: number, held: readonly (string | null)[] = []): Hideout[] {
  // a list that is not the sites' own, in their order — a save from before one of them, or with one since moved or gone
  // — is made theirs as the day turns: a row for each site, kept where it had one, and none for a site there is not
  let grew = hideouts.length !== HIDEOUTS.length || HIDEOUTS.some((s, i) => hideouts[i].destination !== s.destination);
  const next = HIDEOUTS.map(({ destination }) => {
    const h = hideoutOf(hideouts, destination) ?? freshRow(destination, day);
    // counted from its last growth, or from the day its fire burns out: nothing before
    const since = Math.max(h.lastGrowthDay, h.burntUntil);
    if (h.strength >= MAX_STRENGTH || held.includes(destination) || day - since < growthGap(since, destination)) return h;
    grew = true;
    return { ...h, strength: h.strength + 1, lastGrowthDay: day };
  });
  return grew ? next : hideouts;
}

/** days a beaten band licks its wounds before its next growth is even counted. With the strength alone the raids it cost
 *  were no check at all: over 400 days of a player who beats every one off, the two bands stood at 8.6 of 10 between
 *  them on average; with this, at 3.8 (Cedric not met: a raid he leads costs them nothing). */
const BEATEN_REST = 2;

/** the bands with one a strength weaker, its raid beaten off on `day` */
export function weakenedHideouts(hideouts: Hideout[], destination: string, day: number): Hideout[] {
  return hideouts.map((h) => (h.destination === destination && h.strength > 0 ? { ...h, strength: h.strength - 1, lastGrowthDay: day + BEATEN_REST } : h));
}

/** G-16a · the bands with one burnt out: nothing left of it, and nothing grows there until the day `until` */
export function burntOut(hideouts: Hideout[], destination: string, until: number): Hideout[] {
  return hideouts.map((h) => (h.destination === destination ? { ...h, strength: 0, burntUntil: until } : h));
}

/** the band a tamed falcon finds on `day`, if it finds one: not one found already, nor one with no men to see */
export function falconFinds(hideouts: readonly Hideout[], day: number): string | null {
  return hideouts.find((h) => h.strength > 0 && !h.scouted && dayRoll(day, h.destination, 'falcon') < 1 / FALCON_FINDS_IN)?.destination ?? null;
}

/** whose raid it is: a house's — the crown's knights ('leo') or Cedric's own —, or the outlaws' (no house): one of the
 *  bands', named by its hideout's destination, or, with no band of any strength, only Gilbert's */
export interface RaidSource { house: House | null; band: string | null }

/** which band sends a raid on `day`: either, by their strengths; null with none of any strength */
export function raidingBand(hideouts: readonly Hideout[], day: number): string | null {
  let at = dayRoll(day, 'raid', 'band') * hideouts.reduce((a, h) => a + h.strength, 0);
  for (const h of hideouts) {
    if (at < h.strength) return h.destination;
    at -= h.strength;
  }
  return null;
}

/** the band behind a raid by its name, once its hideout has been found — null for a house's raid, and for a band the
 *  player does not know */
export function knownBand(source: RaidSource | null, hideouts: readonly Hideout[]): string | null {
  return source?.band && hideoutOf(hideouts, source.band)?.scouted ? HIDEOUT_AT[source.band]?.band ?? null : null;
}

/** whose men a home raid's were, as its report says it */
export function raidersNamed(source: RaidSource, hideouts: readonly Hideout[]): string {
  if (source.house) return source.house === 'leo' ? "the crown's knights" : 'Cedric the Bull and his men';
  return knownBand(source, hideouts) ?? (source.band ? 'a band of outlaws whose hideout you have not found' : 'Gilbert the Bad and his bandits');
}

/** ...and as they are called by whoever tells of it later, when the band may long have been found */
export function raidersCalled(source: RaidSource, hideouts: readonly Hideout[]): string {
  return source.band && !knownBand(source, hideouts) ? 'outlaws' : raidersNamed(source, hideouts);
}

/** G-16a · the days a band burnt out on `today` has still to wait before it begins to gather again: none once it may */
export function quietFor(h: Hideout, today: number): number {
  return h.strength > 0 ? 0 : Math.max(0, h.burntUntil - today);
}

/** how strong a band is, and what that does to the player, as the travel map says it — G-16a: one burnt out, `quiet`
 *  days still to wait (quietFor), says so */
export function strengthWords(strength: number, quiet = 0): { strength: string; effect: string } {
  if (strength <= 0 && quiet > 0) {
    return { strength: `camp burned down, quiet for ${counted(quiet, 'more day')}`, effect: 'They send no raiders until they gather again.' };
  }
  if (strength <= 0) return { strength: 'beaten', effect: 'They are no danger for now, but they will gather again.' };
  const men = ['', 'a few men', 'a small band', 'a strong band', 'a very strong band', 'at full strength'][strength];
  if (strength < SIEGE_STRENGTH) return { strength: men, effect: 'Raids come more often because of them, and caravans are robbed on the road.' };
  return { strength: men, effect: 'Raids come more often and with more men because of them, and caravans are robbed on the road. When they attack your homestead, they bring a ram.' };
}
