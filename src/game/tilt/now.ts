// The joust that is being ridden now, if one is, for everybody who has to know of it: whoever draws it, and whoever would look for
// Richard at his post meanwhile. lists.ts makes it and moves it on.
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

export const useLists = create<{ joust: Joust | null }>(() => ({ joust: null }));
export const joustNow = (): Joust | null => useLists.getState().joust;
/** whether he is in the saddle, and so not where he stands at other times */
export const isInTheLists = (id: string): boolean => joustNow()?.foe.id === id;
