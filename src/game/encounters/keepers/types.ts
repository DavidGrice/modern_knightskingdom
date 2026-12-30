import type { Arms } from '../../combat/fightClips';
import type { Saying } from '../../data/villageTalk';
import type { FigureLook } from '../../types';
import type { Pages } from '../talk';

/** a spot they stand at, in studs from the middle of the place, and the way they look there (facing.ts); on a round: for so
 *  many seconds, and then they go on to the next. `high`: they stand there on something so many metres over the ground (and stay
 *  there: nobody finds their way up or down) */
export interface Stop { x: number; z: number; yaw?: number; stays?: number; high?: number }

/** what they do now and again where they stand: a clip, for so many seconds, and how long until the next time */
export interface Habit {
  clip: string;
  lasts: number;
  timeScale?: number;
  rests: readonly [min: number, max: number];
  /** a pickaxe hits the rock, so many seconds after it is swung */
  strikes?: number;
}

/** Somebody who is always to be found in one of the game's own places. */
export interface Keeper {
  /** what they are called, and what they are */
  name: string;
  what: string;
  look: FigureLook;
  /** where they are; more than one: they go from each to the next, and from the last to the first again */
  at: readonly Stop[];
  arms?: Arms;
  tool?: 'pickaxe';
  /** they sit there: how high the seat is over the ground (metres) */
  seat?: number;
  habit?: Habit;
  /** they are under the ground, and about for whoever is down there too */
  below?: true;
  /** whether they are about just now; without it they always are */
  when?: () => boolean;
  /** what they call out to whoever comes up to them for the first time */
  calls?: string | (() => string | null);
  /** what they have to say, another thing first on every day... */
  says?: readonly Saying[];
  /** ...or all that can be talked about with them, from the page `hail` on */
  pages?: () => Pages;
}
