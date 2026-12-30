// How content each of the player's people is: what they have that makes somebody glad to live there, and what they would like.
// It is worked out from how they live at this moment and never saved. Each thing that they have makes them work a little faster
// (data/trips.ts), and nobody works the slower for what they lack.
//
// The guards keep out of it: they do without a hut and without supper, and what they do is told by their level.
import { memoLast } from '@/lib/memo';
import { inSentence } from '@/lib/words';
import { bedFor, isBed, isHut } from './beds';
import { isMerry } from './data/feast';
import { HAPPENINGS } from './data/happenings';
import { livesIn } from './data/villagers';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { worldEnv } from './env';
import { majorEventOn, type MajorEvent } from './majorEvents';
import { seatsAt } from './seats';
import type { GameState } from './store/gameStore';
import { hasSeat, isFed, tavernAt } from './supper';
import { isBuilt, type Villager } from './types';

/** what it goes by: the store, or as much of it */
export type Realm = Pick<GameState, 'villagers' | 'buildings' | 'chronicle'>;
export interface Contentment {
  /** what they have, and what they lack, by the name they would call it */
  has: string[];
  lacks: string[];
  /** so much of the time of their work all that they have saves them */
  saves: number;
}

/** so much of it each thing does that they have, and so much more the good spirits after a feast, which cost the player something */
const EACH = 0.01, FEAST = 0.05;

/** what is no quiet day at home while it is going on (the Chronicle has it when it is over); the others are somewhere else */
const AT_HOME: readonly (MajorEvent | null)[] = ['raid', 'cedricSiege', 'cedricFinalStand', 'dragon', 'blackDragon'];

const contentments = memoLast((villagers: Realm['villagers'], buildings: Realm['buildings'], chronicle: Realm['chronicle'], day: number, isAttacked: boolean, _seats: unknown) => {
  const beds = buildings.filter(isBed), fires = new Set(buildings.flatMap((b) => (b.type === 'campfire' && isBuilt(b) ? [b.world ?? null] : [])));
  const folk = villagers.filter((v) => v.job !== 'defender');
  // (what a newer game than this one has written into the save is nothing to them)
  const shaken = chronicle.filter((h) => day - h.day <= (HAPPENINGS[h.kind]?.unrest ?? -1));
  const isQuiet = (world: string | null) => !(world === null && isAttacked) && !shaken.some(({ kind, name }) => (
    world === null ? !HAPPENINGS[kind].settlement : HAPPENINGS[kind].settlement && name === inSentence(WORLD_DESTINATION_BY_ID[world]?.name ?? '')
  ));
  return new Map(folk.map((v): [string, Contentment] => {
    const world = livesIn(v), bed = bedFor(v, { buildings: beds, villagers });
    const all: [what: string, is: boolean, saves?: number, lacking?: string][] = [
      ['a hut of their own', !!bed && isHut(bed) && bed.owner === v.id],
      // (a settlement feeds itself)
      ...(world === null ? [['supper', isFed(v, day)], ['a seat at a long table', hasSeat(v, { villagers, buildings })]] as typeof all : []),
      ['a fire in the evening', fires.has(world) || (world === null && !!tavernAt(buildings))],
      ['quiet days', isQuiet(world)],
      ...(world === null ? [['the last feast', isMerry(chronicle, day), FEAST, 'a feast']] as typeof all : []),
    ];
    const had = all.filter(([, is]) => is), lacks = all.filter(([, is]) => !is);
    return [v.id, { has: had.map(([what]) => what), lacks: lacks.map(([what, , , lacking = what]) => lacking), saves: had.reduce((sum, [, , saves = EACH]) => sum + saves, 0) }];
  }));
});

/** what makes somebody content, and what they would like; null for a guard */
export const contentmentOf = ({ id }: Pick<Villager, 'id'>, { villagers, buildings, chronicle }: Realm): Contentment | null =>
  contentments(villagers, buildings, chronicle, worldEnv.dayCount, AT_HOME.includes(majorEventOn()), seatsAt(buildings)).get(id) ?? null;

/** how much of the time their work takes them for it */
export const contentTimes = (v: Pick<Villager, 'id'>, realm: Realm): number => 1 - (contentmentOf(v, realm)?.saves ?? 0);
