// The riddles of the First Builders' Field: each has an answer, and only bricks that belong there can be laid.
import { describe, expect, it } from 'vitest';
import { BRICKS } from '../../brickwork/lay';
import { answerTo, canLay, isCut, isSolved, pieceOn, placeFor, RIDDLES, sizeLaid, type Placed } from './riddles';

describe.each(RIDDLES)('the riddle of $name', (riddle) => {
  const { shape, pieces } = riddle, studs = shape.join('').split('X').length - 1;

  it('has bricks for every stud of its shape, and none too many', () => {
    expect(pieces.reduce((all, { w, d }) => all + w * d, 0)).toBe(studs);
    expect(new Set(shape.map((row) => row.length)).size).toBe(1);
    for (const { w, d } of pieces) expect(BRICKS.some((one) => Math.max(one.w, one.d) === Math.max(w, d) && Math.min(one.w, one.d) === Math.min(w, d)), `a brick of ${w} by ${d}`).toBe(true);
  });

  it('can be solved: every stud is covered, by one brick each', () => {
    const answer = answerTo(riddle)!;
    expect(isSolved(answer)).toBe(true);
    let covered = 0;
    answer.forEach((at, i) => {
      expect(canLay(riddle, answer, i, at)).toBe(true);
      const [w, d] = sizeLaid(pieces[i], at.across);
      covered += w * d;
    });
    expect(covered).toBe(studs);
    shape.forEach((row, z) => [...row].forEach((_, x) => expect(pieceOn(riddle, answer, x, z) >= 0).toBe(isCut(riddle, x, z))));
  });

  it('takes no brick off the shape or on another', () => {
    const none = pieces.map(() => null), long = pieces.findIndex(({ w }) => w === Math.max(...pieces.map((one) => one.w)));
    expect(canLay(riddle, none, long, { x: shape[0].length - 1, z: 0, across: false })).toBe(false);
    const at = placeFor(riddle, none, long, 0, shape.findIndex((row) => !row.includes('.')), false)!, laid: (Placed | null)[] = pieces.map((_, i) => (i === long ? at : null));
    expect(canLay(riddle, laid, long === 0 ? 1 : 0, { x: at.x, z: at.z, across: false })).toBe(false);
    expect(isSolved(laid)).toBe(false);
  });
});
