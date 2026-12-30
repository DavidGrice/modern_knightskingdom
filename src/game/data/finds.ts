// What an errand sends somebody out into the world for (an errand of the kind 'find', data/quests/hall.ts): where it is, and
// what one does with it there. It is offered to whoever has taken up that errand (interaction/finds.ts); to anybody else it is
// only something to see.
import type { SoundName } from '@/lib/audioCatalog';
import { ownToWorld } from '@/lib/math';
import type { ActiveSideQuest } from '../types/save';
import { RIVAL_WALLS_AT } from './castles';
import { flagOn, MADE, type SetDown } from './dressing';

export const FINDS = {
  /** the banner over the walls that Cedric is having built, west of his castle */
  cedricsBanner: { errand: 'k_banner', label: 'Take down the red banner', hold: 2.4, sound: 'thud' },
  /** the rose in the floor of the Crypt's last chamber (brickwork/floors.ts) */
  sunkenRose: { errand: 'q_rose', label: 'Draw the rose', hold: 3, sound: 'brick_link' },
} satisfies Record<string, { errand: string; label: string; hold: number; sound: SoundName }>;
export type FindId = keyof typeof FINDS;

/** (asked for every frame, so without going through the errands) */
interface Errands { sideQuest: ActiveSideQuest | null; completedSideQuests: readonly string[] }
type Errand = Pick<Errands, 'sideQuest'>;
const isOut = (id: FindId, { sideQuest }: Errand): boolean => sideQuest?.questId === FINDS[id].errand;
/** whether somebody is out for it, and has not found it yet */
export const looksFor = (id: FindId, st: Errand): boolean => isOut(id, st) && !st.sideQuest!.have;
/** Whether Cedric's banner flies: until it is taken down for the King. (Whoever gives the errand up after that finds a new one.) */
export const doesBannerFly = (st: Errands): boolean => (isOut('cedricsBanner', st) ? !st.sideQuest!.have : !st.completedSideQuests.includes('k_banner'));

/** In the yard behind them, which is open at the back. (Not in the very middle: that is where the walls themselves are set
 *  down, and no two settings of a world are at one spot: Scenery.tsx tells them apart by it.) */
export const BANNER_AT = { world: RIVAL_WALLS_AT.world, ...ownToWorld(RIVAL_WALLS_AT, 0, -0.7) };
/** three poles one on the other, so that it flies over the wall in front, which is 4.6 m high */
const POLES = 3;
export const CEDRICS_BANNER: SetDown[] = [
  ...Array.from({ length: POLES }, (_, i): SetDown => ({ what: 'flagpole', x: 0, z: 0, y: i * MADE.flagpole[1] })),
  flagOn(0, 0, POLES * MADE.flagpole[1], '#b3202a'),
];
/** where two of his men stand by it, on the open side */
export const BANNER_WATCH = [-2.5, 2.5].map((side) => ownToWorld(RIVAL_WALLS_AT, side, -5));
