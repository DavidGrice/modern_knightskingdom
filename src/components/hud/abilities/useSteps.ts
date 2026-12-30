'use client';
// What was done with the shield, the floor and the pictures since the window was opened, one step after the other, so that each can be taken
// back. The window itself keeps it, for its pages come and go.
import { useState } from 'react';
import { theThing } from '@/game/mosaic/makings';
import { levelsOf, type Mosaic } from '@/game/mosaic/mosaic';
import { readWorn } from '@/game/mosaic/read';
import { useGameStore } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { changeWords } from './words';

/** so many steps can be taken back */
const REMEMBERED = 40;

/** the shield as it is now, whatever a page saw as it was last drawn */
export const now = () => {
  const { mosaic, xp, skillTree } = useGameStore.getState();
  return { mosaic, talents: skillTree, reading: readWorn(mosaic, levelsOf(xp)) };
};

export interface Steps {
  /** Does something, and tells what has come of it: `first`, then what woke or fell asleep, or else `otherwise`, and `last`.
   *  Null if nothing has changed. `isGreat`: whether it sounds like something great, where nothing has woken by it. */
  change: (act: () => void, words: { first?: string; otherwise?: () => string; last?: () => string; isGreat?: () => boolean }) => string | null;
  canUndo: boolean;
  /** takes the last step back, and tells which */
  undo: () => string | null;
}

export function useSteps(): Steps {
  const [back, setBack] = useState<readonly Mosaic[]>([]);
  return {
    change: (act, { first, otherwise, last, isGreat }) => {
      const before = now();
      act();
      const after = now();
      if (after.mosaic === before.mosaic) return null;
      setBack((all) => [...all, before.mosaic].slice(-REMEMBERED));
      const { better: wakes, words } = changeWords(before, after), better = wakes || !!isGreat?.();
      audio.play(better ? 'unlock' : 'brick_connect', better ? .5 : .7);
      return [first, words || otherwise?.(), last?.()].filter(Boolean).join(' ');
    },
    canUndo: back.length > 0,
    undo: () => {
      const was = back.at(-1);
      if (!was) return null;
      const { mosaic } = now();
      useGameStore.getState().layAsBefore(was);
      setBack((all) => all.slice(0, -1));
      audio.play('brick_link', .5);
      return ['Taken back.', was.shield !== mosaic.shield && `You carry ${theThing(was.shield)} again.`, was.floor !== mosaic.floor && `In your hall lies ${theThing(was.floor)} again.`, was.poured !== mosaic.poured && 'The stones are loose again.'].filter(Boolean).join(' ');
    },
  };
}
