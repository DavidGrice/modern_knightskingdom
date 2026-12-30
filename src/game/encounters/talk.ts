// The words between the player and somebody on the road, or at home (villageTalk.ts). What is said, and what can be answered, is
// a page; an answer does something, and leads to the next page or ends the talk. The world goes on meanwhile: whoever waits,
// waits only so long.
// The window itself (components/encounters/Meeting.tsx) knows nothing of this: it draws what it is given (`Talk`).
import type { Saying } from '../data/villageTalk';
import { useGameStore } from '../store/gameStore';
import { inTalk, useRoad } from './folk';
import type { Choice, Folk, Page, Talk } from './types';

export type Pages = Record<string, () => Page>;

/** What somebody has to say, one after the other from page '0' on, and what the player can say to each. `leave`: how he goes;
 *  `heard`: he has said it to them */
export function sayings(words: readonly Saying[], hello: string, leave: Choice, heard: () => void): Pages {
  const more = (n: number): Choice[] => (n + 1 < words.length ? [{ words: n ? 'And what else?' : 'What else is there?', mark: 'horn', does: () => `${n + 1}` }] : []);
  return Object.fromEntries(words.flatMap(({ says, answer }, n): [string, () => Page][] => [
    [`${n}`, () => ({
      words: n ? says : `${hello} ${says}`,
      choices: [...(answer ? [{ words: answer.words, mark: answer.mark, does: () => { heard(); return `back${n}`; } }] : []), ...more(n), leave],
    })],
    ...(answer ? [[`back${n}`, () => ({ words: answer.back, choices: [...more(n), leave] })] as [string, () => Page]] : []),
  ]));
}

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
