// How content each of the player's people is: what they have that makes somebody glad to live there, and what they would like.
// It is worked out from how they live at this moment and never saved. Each thing that they have makes them work a little faster
// (data/trips.ts), and nobody works the slower for what they lack.
//
// The guards do without a hut and without supper, and nobody expects quiet days of theirs. They ask for other things, and what they have of those makes them strike
// harder, for they have no work that it could make them faster at (`courageOf`).
import { memoLast } from '@/lib/memo';
import { inSentence } from '@/lib/words';
import { bedFor, isBed, isHut } from './beds';
import { isMerry } from './data/feast';
import { HAPPENINGS } from './data/happenings';
import { livesIn } from './data/villagers';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { worldEnv } from './env';
import { infirmaryIn } from './infirmary';
import { majorEventOn, type MajorEvent } from './majorEvents';
import { seatsAt } from './seats';
import { standsIn } from './standing';
import type { GameState } from './store/gameStore';
import { hasSeat, isFed, tavernAt } from './supper';
import { isBuilt, type Villager } from './types';

/** what it goes by: the store, or as much of it */
export type Realm = Pick<GameState, 'villagers' | 'buildings' | 'chronicle'>;
export interface Contentment {
  /** what they have, and what they lack, by the name they would call it */
  has: string[];
  lacks: string[];
  /** so much of the time of their work all that they have saves them; and a guard strikes so much harder for it */
  saves: number;
}

/** so much of it each thing does that they have, and so much more the good spirits after a feast, which cost the player something */
const EACH = 0.01, FEAST = 0.05;
/** ...and what each thing does for the blows of a guard, the feast as much as for the others */
const EACH_BLOW = 0.02;

/** what is no quiet day at home while it is going on (the Chronicle has it when it is over); the others are somewhere else */
const AT_HOME: readonly (MajorEvent | null)[] = ['raid', 'cedricSiege', 'cedricFinalStand', 'dragon', 'blackDragon'];

const contentments = memoLast((villagers: Realm['villagers'], buildings: Realm['buildings'], chronicle: Realm['chronicle'], day: number, isAttacked: boolean, _seats: unknown) => {
  const beds = buildings.filter(isBed), fires = new Set(buildings.flatMap((b) => (b.type === 'campfire' && isBuilt(b) ? [b.world ?? null] : [])));
  // (what a newer game than this one has written into the save is nothing to them)
  const shaken = chronicle.filter((h) => day - h.day <= (HAPPENINGS[h.kind]?.unrest ?? -Infinity));
  const isQuiet = (world: string | null) => !(world === null && isAttacked) && !shaken.some(({ kind, name }) => (
    world === null ? !HAPPENINGS[kind].settlement : HAPPENINGS[kind].settlement && name === inSentence(WORLD_DESTINATION_BY_ID[world]?.name ?? '')
  ));
  return new Map(villagers.map((v): [string, Contentment] => {
    const world = livesIn(v), bed = bedFor(v, { buildings: beds, villagers }), guards = v.job === 'defender', each = guards ? EACH_BLOW : EACH;
    const isMerryHere = world === null && isMerry(chronicle, day);
    // (nobody misses a chapel who has none, and so nothing gets worse for want of one)
    const rings: [string, boolean][] = standsIn(buildings, 'chapel', world) ? [['the evening bell', true]] : [];
    const all: [what: string, is: boolean, saves?: number, lacking?: string][] = guards ? [
      ['a bed of their own', bed?.owner === v.id],
      ['a fire to warm their hands at', fires.has(world) || (world === null && !!tavernAt(buildings)), each, 'a fire at night'],
      ['an infirmary', infirmaryIn(buildings, world)],
      ...(world === null ? [['the last feast', isMerryHere, FEAST, 'a feast']] as typeof all : []),
      ...rings,
    ] : [
      ['a hut of their own', !!bed && isHut(bed) && bed.owner === v.id],
      // (a settlement feeds itself)
      ...(world === null ? [['supper', isFed(v, day)], ['a seat at a long table', hasSeat(v, { villagers, buildings })]] as typeof all : []),
      ['a fire in the evening', fires.has(world) || (world === null && !!tavernAt(buildings))],
      ['quiet days', isQuiet(world)],
      ...(world === null ? [['the last feast', isMerryHere, FEAST, 'a feast']] as typeof all : []),
      ...rings,
    ];
    const had = all.filter(([, is]) => is), lacks = all.filter(([, is]) => !is);
    return [v.id, { has: had.map(([what]) => what), lacks: lacks.map(([what, , , lacking = what]) => lacking), saves: had.reduce((sum, [, , saves = each]) => sum + saves, 0) }];
  }));
});

/** what makes somebody content, and what they would like; null for whoever is not on the roster */
export const contentmentOf = ({ id }: Pick<Villager, 'id'>, { villagers, buildings, chronicle }: Realm): Contentment | null =>
  contentments(villagers, buildings, chronicle, worldEnv.dayCount, AT_HOME.includes(majorEventOn()), seatsAt(buildings)).get(id) ?? null;

/** how much of the time their work takes them for it */
export const contentTimes = (v: Pick<Villager, 'id' | 'job'>, realm: Realm): number => 1 - (v.job === 'defender' ? 0 : contentmentOf(v, realm)?.saves ?? 0);
/** how much harder a guard strikes for it: as much as he strikes by himself, times this */
export const courageOf = (v: Pick<Villager, 'id'>, realm: Realm): number => 1 + (contentmentOf(v, realm)?.saves ?? 0);

/** How good life is in a world: so much of all that would make its people content is there, of 1; 0 with nobody there. */
export function lifeIn(world: string | null, realm: Realm): number {
  const all = realm.villagers.filter((v) => livesIn(v) === world).map((v) => contentmentOf(v, realm)!), has = all.reduce((n, is) => n + is.has.length, 0);
  return has / Math.max(1, all.reduce((n, is) => n + is.has.length + is.lacks.length, 0));
}
