// The stones of every style, and what is painted with them: that each can be told from the others, that a painter leaves the
// pen as it found it, and that a stone looks the same every time.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { contrast } from '@/testing/css';
import { browserToPaintIn, pen } from '@/testing/pen';
import { chance, corners, edges, lightness, mixed, tint, within } from './paint';
import { SKINS } from './rows';
import { SIDES, type Skin, type Stones } from './skin';
import { twoColours } from './twoColours';

const SKILLS = ['building', 'combat', 'farming', 'fishing', 'mining', 'smithing', 'woodcutting'];
const wrong: string[] = [];
beforeAll(() => browserToPaintIn(wrong));
afterAll(() => vi.unstubAllGlobals());

/** how far apart two colours are, 0 to 441 */
const apart = (a: string, b: string) => {
  const parts = (colour: string) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)), [x, y] = [parts(a), parts(b)];
  return Math.hypot(...x.map((part, i) => part - y[i]));
};
/** paints a stone of every size, alone and with others on any of its sides, and a place where none lies */
function paintAll(stones: Stones) {
  const paper = pen();
  for (const s of [1, 3.5, 8, 17, 40, 90]) {
    for (let on = 0; on < 16; on++) for (const colour of Object.values(stones.dyes)) stones.stone(paper.g, s, colour, on, on % 7);
    for (let n = 0; n < 7; n++) stones.bare(paper.g, s, n);
  }
  return paper;
}

describe.each(SKINS.map(({ id }) => id))('the stones of %s', (id) => {
  const load = async () => ((await import(`./${id}/index.ts`)) as { default: Skin }).default.stones;

  it('have a colour for each skill, and no two that could be taken for one another', async () => {
    const { dyes, bed, rim } = await load(), colours = Object.values(dyes);
    expect(Object.keys(dyes).sort()).toEqual(SKILLS);
    for (const colour of [...colours, bed, ...rim]) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(rim).toHaveLength(4);
    const near = colours.flatMap((a, i) => colours.slice(i + 1).map((b) => [a, b, Math.round(apart(a, b))] as const)).filter(([,, far]) => far < 60);
    expect(near).toEqual([]);
  });

  it('are painted at any size, on their own and among others', async () => {
    const paper = paintAll(await load());
    expect([...new Set([...paper.wrong, ...wrong])]).toEqual([]);
    expect(paper.depth()).toBe(0);
  });

  it('look the same every time', async () => {
    const stones = await load(), dice = vi.spyOn(Math, 'random');
    expect([...paintAll(stones).calls]).toEqual([...paintAll(stones).calls]);
    expect(dice).not.toHaveBeenCalled();
    dice.mockRestore();
  });
});

describe('the stones of stronger contrast', () => {
  it('have two colours and no more', () => {
    const { dyes, bed, rim } = twoColours('#102030', '#f0f8ff');
    expect(new Set([...Object.values(dyes), bed])).toEqual(new Set(['#f0f8ff']));
    expect(new Set(rim)).toEqual(new Set(['#102030']));
    expect(contrast('#102030', '#f0f8ff')).toBeGreaterThan(7);
    const paper = paintAll(twoColours('#102030', '#f0f8ff'));
    expect(paper.wrong).toEqual([]);
    expect(paper.depth()).toBe(0);
  });
});

describe('what the painters of stones have in common', () => {
  it('mixes colours', () => {
    expect(mixed('#000000', '#ff8040', .5)).toBe('#804020');
    expect(mixed('#123456', '#ffffff', 0)).toBe('#123456');
    expect(tint('#808080', 1)).toBe('#ffffff');
    expect(tint('#808080', -.5)).toBe('#404040');
    expect([lightness('#000000'), lightness('#ffffff')]).toEqual([0, 1]);
    expect(lightness('#00ff00')).toBeCloseTo(.59);
  });

  it('throws dice that always fall the same way', () => {
    const thrown = Array.from({ length: 300 }, (_, n) => chance(n));
    expect(thrown).toEqual(Array.from({ length: 300 }, (_, n) => chance(n)));
    expect(thrown.every((it) => it >= 0 && it < 1)).toBe(true);
    const high = thrown.filter((it) => it > .5).length;
    expect(high).toBeGreaterThan(110);
    expect(high).toBeLessThan(190);
  });

  it('keeps a stone clear of its edge only where its plate ends', () => {
    expect(within(10, 0, 1)).toEqual([1, 1, 8, 8]);
    expect(within(10, SIDES.left | SIDES.right, 1)).toEqual([0, 1, 10, 8]);
    expect(within(10, 15, 1)).toEqual([0, 0, 10, 10]);
    expect(corners(0, 3)).toEqual([3, 3, 3, 3]);
    expect(corners(SIDES.left, 3)).toEqual([0, 3, 3, 0]); // upper left, upper right, lower right, lower left
    expect(corners(SIDES.above | SIDES.below, 3)).toEqual([0, 0, 0, 0]);
    const { g, calls } = pen();
    edges(g, 10, SIDES.above | SIDES.left | SIDES.right, 1, '#ffffff', '#000000');
    expect(calls.get('fillRect')).toBe(1); // (below)
  });
});
