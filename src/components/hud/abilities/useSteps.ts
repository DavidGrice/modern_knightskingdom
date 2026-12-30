'use client';
// What was done with the shield, the floor and the pictures since the window was opened, one step after the other, so that each can be taken
// back. The window itself keeps it, for its pages come and go. A page takes back only what it shows: on the pictures' own one the
// stones that were poured, and on the shield's one all the rest, whichever of the two was done last.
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

interface Step { was: Mosaic; pours: boolean }
/** which steps are meant: those of pouring stones, or the others */
type Which = Pick<Step, 'pours'>;

export interface Steps {
  /** Does something, and tells what has come of it: `first`, then what woke or fell asleep, or else `otherwise`, and `last`.
   *  Null if nothing has changed. `isGreat`: whether it sounds like something great, where nothing has woken by it. */
  change: (act: () => void, words: { first?: string; otherwise?: () => string; last?: () => string; isGreat?: () => boolean }) => string | null;
  canUndo: (which: Which) => boolean;
  /** takes back the last of these steps, and tells which it was and what has come of it */
  undo: (which: Which) => string | null;
}

export function useSteps(): Steps {
  const [back, setBack] = useState<readonly Step[]>([]);
  const lastOf = ({ pours }: Which) => back.findLast((step) => step.pours === pours);
  return {
    change: (act, { first, otherwise, last, isGreat }) => {
      const before = now();
      act();
      const after = now();
      if (after.mosaic === before.mosaic) return null;
      setBack((all) => [...all, { was: before.mosaic, pours: after.mosaic.poured !== before.mosaic.poured }].slice(-REMEMBERED));
      const { better: wakes, words } = changeWords(before, after), better = wakes || !!isGreat?.();
      audio.play(better ? 'unlock' : 'brick_connect', better ? .5 : .7);
      return [first, words || otherwise?.(), last?.()].filter(Boolean).join(' ');
    },
    canUndo: (which) => !!lastOf(which),
    undo: (which) => {
      const step = lastOf(which);
      if (!step) return null;
      const before = now(), { mosaic } = before, { was, pours } = step;
      useGameStore.getState().layAsBefore(pours ? { ...mosaic, poured: was.poured } : { ...was, poured: mosaic.poured });
      setBack((all) => all.filter((it) => it !== step));
      audio.play('brick_link', .5);
      return [
        'Taken back.', pours && 'The stones are loose again.',
        !pours && was.shield !== mosaic.shield && `You carry ${theThing(was.shield)} again.`, !pours && was.floor !== mosaic.floor && `In your hall lies ${theThing(was.floor)} again.`,
        changeWords(before, now()).words,
      ].filter(Boolean).join(' ');
    },
  };
}
