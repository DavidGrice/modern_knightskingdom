import { beforeEach, describe, expect, it } from 'vitest';
import { gameClock } from './clock';
import { anyMarks, clearMarks, LASTS, markedFoe, markFoes, markOf, pointedOut, scoutMark } from './markedFoes';
import { runSessionResetHooks } from './store/sessionHooks';

const pass = (seconds: number) => gameClock.advance(seconds);
/** those of 1 to 9 who shine now */
const shining = () => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((id) => markOf(id));
const near = (...ids: number[]) => ids.map((id) => ({ id, far: 0 }));

beforeEach(clearMarks);

describe('a mark of the player\'s', () => {
  it('comes up quickly, stays, fades out over its last seconds and is over', () => {
    markFoes(near(1), 1);
    let at = 0;
    const strengths = [0.075, 1, 12, 13.75, 14.5, 15.1].map((moment) => {
      pass(moment - at);
      at = moment;
      return markOf(1)?.strength ?? null;
    });
    expect(strengths).toEqual([expect.closeTo(0.5), 1, 1, expect.closeTo(0.5), expect.closeTo(0.2), null]);
    expect([LASTS.player, anyMarks()]).toEqual([15, false]);
  });

  it('runs out over the land: whoever is far off lights up later, and shines as long as anybody', () => {
    markFoes([{ id: 1, far: 5 }, { id: 2, far: 70 }], null);
    pass(0.1);
    expect(shining()).toEqual([1]);
    pass(0.65);
    expect(shining()).toEqual([1, 2]);
    pass(14.35); // 15.1 s
    expect(shining()).toEqual([2]);
  });

  it('is made fresh by marking again, without a flicker, and only whom the player had not marked is news', () => {
    expect(markFoes(near(1, 2), null)).toEqual([1, 2]);
    pass(14);
    const faint = markOf(1)!.strength;
    expect(markFoes([{ id: 1, far: 60 }, { id: 3, far: 0 }], null)).toEqual([3]);
    expect([faint < 1, markOf(1)!.strength]).toEqual([true, expect.closeTo(faint)]);
    pass(2);
    expect(shining()).toEqual([1, 3]);
    pass(13);
    expect(shining()).toEqual([1]); // (as long as it takes the mark to run out to where they are)
  });

  it('is not put off by marking again before it has run out to them', () => {
    for (let i = 0; i < 4; i++) {
      markFoes([{ id: 1, far: 70 }], null);
      pass(0.2);
    }
    expect(shining()).toEqual([1]);
  });

  it('has one focus at the most, who stays it until the player looks at another', () => {
    markFoes(near(1, 2), 1);
    pass(1);
    const focus = () => shining().filter((id) => markOf(id)!.focus);
    expect(focus()).toEqual([1]);
    markFoes(near(1, 2, 3), null);
    expect(focus()).toEqual([1]);
    markFoes(near(2, 3), 3);
    pass(1);
    expect(focus()).toEqual([3]);
  });

  it('is gone with the game it was made in', () => {
    markFoes(near(1), 1);
    runSessionResetHooks();
    expect(anyMarks()).toBe(false);
  });
});

describe('a scout\'s', () => {
  it('is shorter, points out nobody to the player\'s side, and takes nothing from the player\'s', () => {
    markFoes([{ id: 1, far: 70 }], 1);
    scoutMark(1); // (before the player's has run out to them)
    scoutMark(2);
    pass(1);
    expect([1, 2].map((id) => [markOf(id)!.by, markOf(id)!.focus, pointedOut(id)])).toEqual([['player', true, true], ['scout', false, false]]);
    pass(7.5);
    expect(shining()).toEqual([1]);
  });

  it('becomes the player\'s when they mark them too, and that is news', () => {
    scoutMark(1);
    pass(1);
    expect(markFoes([{ id: 1, far: 70 }], null)).toEqual([1]);
    expect([pointedOut(1), markOf(1)!.strength]).toEqual([true, 1]); // (they shone already)
  });
});

describe('whom somebody goes for', () => {
  const foes = [{ id: 1, at: 5 }, { id: 2, at: 12 }, { id: 3, at: 30 }, { id: 4, at: 3 }];
  const goes = (reach?: number) => markedFoe(foes, ({ at }) => at, reach)?.id ?? null;

  it('the focus, if they are in reach, or else the nearest who is marked', () => {
    expect(goes()).toBeNull();
    markFoes(near(1, 2, 3), 3);
    pass(1);
    expect([goes(), goes(30), goes(29), goes(5), goes(4)]).toEqual([3, 3, 1, 1, null]);
  });

  it('nobody whom only a scout has pointed out', () => {
    scoutMark(4);
    pass(1);
    expect(goes()).toBeNull();
  });
});
