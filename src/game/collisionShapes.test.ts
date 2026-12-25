// The volumes of the pieces that have some of their own (public/assets/collision.json), as large as the piece is now.
import { describe, expect, it } from 'vitest';
import { shapeFor, shapesFrom } from './collisionShapes';
import { heightOf, sizeFor } from './data/buildables';
import { GATEWAY } from './data/builds';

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

describe("the castle's gate, whose volumes the file does not have", () => {
  const gate = shapeFor('gate')!, stays = gate.filter((box) => box.stays), goes = gate.filter((box) => !box.stays);
  /** what of these is at a spot so far to the side of its middle, so high up and so far in */
  const at = (boxes: typeof gate, x: number, y: number, z = 0) => boxes.some((b) => Math.abs(x - b.cx) < b.hx && Math.abs(y - b.cy) < b.hy && Math.abs(z - b.cz) < b.hz);

  it('are known from the first moment on, and are not those of the lattice that stood for it once', () => {
    expect(gate.length).toBeGreaterThan(3);
    expect(shapesFrom({ gate: [volume(3)] })).toEqual({});
  });

  it('are as large as it is', () => {
    const [w, d] = sizeFor('gate', 0), edge = (way: 'x' | 'y' | 'z', sign: 1 | -1) => sign * Math.max(...gate.map((b) => sign * b[`c${way}`] + b[`h${way}`]));
    expect([edge('x', -1), edge('x', 1), edge('y', -1), edge('y', 1), edge('z', -1), edge('z', 1)])
      .toEqual([-w / 2, w / 2, 0, heightOf('gate'), -d / 2, d / 2].map((v) => expect.closeTo(v, 9)));
  });

  it('leave the way through free between its posts and under its arch, up to where the portcullis hangs then', () => {
    const half = GATEWAY / 2;
    for (const y of [0.1, 1.7, 3.5]) {
      expect([-half + 0.05, 0, half - 0.05].map((x) => at(stays, x, y))).toEqual([false, false, false]);
      expect([-half - 0.05, half + 0.05].map((x) => at(stays, x, y))).toEqual([true, true]);
    }
    // the arch comes down lower at its ends than in its middle, and over it is wall
    expect([[0, 4.2], [half - 0.1, 4.2], [-half + 0.1, 4.2], [0, 4.6]].map(([x, y]) => at(stays, x, y))).toEqual([false, true, true, true]);
    // the battlement stands out before the wall and behind it, and only that
    expect([[4.6, 0.6], [5.5, 0.6], [5.5, -0.6]].map(([y, z]) => at(stays, 0, y, z))).toEqual([false, true, true]);
  });

  it('close it from post to post while the portcullis is down', () => {
    for (const x of [-1.59, 0, 1.59]) for (const y of [0.05, 2, 4.9]) expect(at(goes, x, y), `${x} ${y}`).toBe(true);
    expect(goes.every((b) => b.hz < 0.1)).toBe(true);
  });
});
