// The volumes of the pieces that have some of their own (public/assets/collision.json), as large as the piece is now.
import { describe, expect, it } from 'vitest';
import { shapesFrom } from './collisionShapes';
import { heightOf } from './data/buildables';

/** as high as `top`, and a quarter of a metre off the middle */
const volume = (top: number) => ({ cx: 0.25, cy: top / 2, cz: -0.25, hx: 0.5, hy: top / 2, hz: 0.4 });

describe("the volumes in the file, made for the pieces' sizes of then", () => {
  it('grow and shrink with the piece, every way', () => {
    const { barrel, stonewall } = shapesFrom({ barrel: [volume(1), volume(0.5)], stonewall: [volume(heightOf('stonewall'))] });
    const times = heightOf('barrel'); // (the file has it a metre high)
    expect(barrel).toEqual([1, 0.5].map((top) => ({
      cx: 0.25 * times, cy: (top / 2) * times, cz: -0.25 * times, hx: 0.5 * times, hy: (top / 2) * times, hz: 0.4 * times,
    })));
    expect(stonewall).toEqual([volume(heightOf('stonewall'))]);
  });

  it('go to whatever is the same model over again, under its own size', () => {
    const { gatehouse_arch: large, gen_16_l302721: small } = shapesFrom({ gen_16_l302721: [volume(heightOf('gen_16_l302721'))] });
    expect(small[0].hx).toBeCloseTo(0.5, 9);
    expect(large[0].hx).toBeCloseTo(0.5 * (0.05 / 0.04375), 6); // (a castle's masonry is an eighth larger)
  });

  it('are none for a piece the game does not have, one the file has nothing of, or the bed', () => {
    expect(shapesFrom({ 'no such piece': [volume(1)], barrel: [], bed: [volume(1)] })).toEqual({});
  });
});
