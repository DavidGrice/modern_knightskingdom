// The words between the player and somebody there, where an answer does more than lead on.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { begin, game } from '@/testing/session';
import { useRoad } from './folk';
import { openTalk } from './talk';

beforeEach(() => { begin(); useRoad.setState({ folk: [], things: [], talk: null }); });

describe('an answer', () => {
  it('that has shut the window leads to no other page', () => {
    const leave = vi.fn(), next = vi.fn(() => ({ words: 'And then?', choices: [] }));
    openTalk(null, {
      // (as the last bit of skill that makes a knight of the player, there and then)
      ask: () => ({ words: 'Well?', choices: [{ words: 'So be it.', mark: 'hand', does: () => { game().setPanel('none'); return 'next'; } }], leave }),
      next,
    }, 'ask');
    useRoad.getState().talk!.choices[0].act();
    expect([useRoad.getState().talk, game().panel, leave.mock.calls.length, next.mock.calls.length]).toEqual([null, 'none', 1, 0]);
  });
});
