// The joust that is being ridden now, if one is, for everybody who has to know of it: whoever draws it, and whoever would look for
// Richard at his post meanwhile. lists.ts makes it and moves it on. And whether the lists are dressed for a feast day, and who has
// come to ride there: feastDay.ts sees to that.
//
// A leaf: it brings in nothing of the game but types.
import { create } from 'zustand';
import type { Opponent } from '../data/tilt';
import type { Tilt } from './rules';

export interface Joust {
  foe: Opponent;
  /** changes from frame to frame, in place */
  tilt: Tilt;
}

interface Lists {
  joust: Joust | null;
  /** it is a feast day there */
  isDressed: boolean;
  /** who stands there and waits for the player to ride against them, besides Richard */
  waiting: readonly Opponent[];
}

export const useLists = create<Lists>(() => ({ joust: null, isDressed: false, waiting: [] }));
export const joustNow = (): Joust | null => useLists.getState().joust;
export const areListsDressed = (): boolean => useLists.getState().isDressed;
/** whether he is in the saddle, and so not where he stands at other times */
export const isInTheLists = (id: string): boolean => joustNow()?.foe.id === id;
