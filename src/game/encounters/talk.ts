// The words between the player and somebody on the road, or at home (villageTalk.ts). What is said, and what can be answered, is
// a page; an answer does something, and leads to the next page or ends the talk. The world goes on meanwhile: whoever waits,
// waits only so long.
// The window itself (components/encounters/Meeting.tsx) knows nothing of this: it draws what it is given (`Talk`).
import { useGameStore } from '../store/gameStore';
import { inTalk, useRoad } from './folk';
import type { Folk, Page, Talk } from './types';

export type Pages = Record<string, () => Page>;

const on = (): Talk | null => useRoad.getState().talk;

/** whoever has something to say */
type Speaker = Pick<Folk, 'id' | 'name' | 'what' | 'look'>;

/** `where`: the title of the window */
export function openTalk(who: Speaker | null, pages: Pages, first: string, where = 'On the road'): void {
  const show = (name: string) => {
    const page = pages[name]();
    const talk: Talk = {
      where,
      who: who && { name: who.name, what: who.what, look: who.look },
      words: page.words,
      choices: page.choices.map(({ words, mark, does }) => ({
        words, mark,
        act: () => {
          if (on() !== talk) return; // (answered already)
          if (!does) { talk.leave(); return; }
          const next = does();
          if (on() !== talk) return; // (what it did has shut the window: a fight, a knighting)
          if (next) show(next);
          else closeTalk();
        },
      })),
      leave: () => { if (on() === talk) { closeTalk(); page.leave?.(); } },
    };
    useRoad.setState({ talk });
  };
  show(first);
  inTalk.with = who?.id ?? null;
  useGameStore.getState().setPanel('meeting');
}

export function closeTalk(): void {
  inTalk.with = null;
  useRoad.setState({ talk: null });
  if (useGameStore.getState().panel === 'meeting') useGameStore.getState().setPanel('none');
}

// whatever else shuts the window (another one in its place, a blow that fells the player) is a leave taken
useGameStore.subscribe((s) => { if (s.panel !== 'meeting') on()?.leave(); });
