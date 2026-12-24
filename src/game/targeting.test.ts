import { afterEach, describe, expect, it } from 'vitest';
import { unregisterHitbox } from './hitbox';
import { aimAt, type Aimable } from './targeting';
import { standFigure } from '@/testing/figure';

type Vec = { x: number; y: number; z: number };
const EYE = { x: 0, y: 1.6, z: 0 };
const NORTH = { x: 0, y: 0, z: -1 };
/** the look from `eye` straight at a point */
const toward = (eye: Vec, x: number, y: number, z: number): Vec => {
  const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
  return { x: (x - eye.x) / d, y: (y - eye.y) / d, z: (z - eye.z) / d };
};
const somebody = (key: string, x: number, z: number, over: Partial<Aimable> = {}): Aimable => (
  { key, kind: 'npc', name: key, standing: 'friendly', x, z, feet: 0, height: 1.8, ...over }
);

afterEach(() => { unregisterHitbox('7'); });

describe('whom the crosshair is on', () => {
  it('is the nearest on the line of the look, and how far off they are', () => {
    const people = [somebody('far', 0, -9), somebody('near', 0.2, -4), somebody('beside', 1, -2), somebody('behind', 0, 3)];
    const on = aimAt(EYE, NORTH, people)!;
    expect([on.key, on.x, on.z, on.height]).toEqual(['near', 0.2, -4, 1.8]);
    expect(on.distance).toBeCloseTo(4 - Math.sqrt(0.55 ** 2 - 0.2 ** 2), 6);
    expect(aimAt(EYE, NORTH, [people[2], people[3]])).toBeNull();
    expect(aimAt(EYE, NORTH, [])).toBeNull();
  });

  it('is nobody further off than one can make out', () => {
    expect(aimAt(EYE, NORTH, [somebody('there', 0, -70)])?.key).toBe('there');
    expect(aimAt(EYE, NORTH, [somebody('there', 0, -71)])).toBeNull();
  });

  it('is somebody seen from above or below as well: from a tower, up on a wall, across a hill', () => {
    // a look down used to meet the post only where it crossed the height of the eyes, so that nobody down there was seen
    const tower = { x: 0, y: 14, z: 0 }, below = somebody('below', 0, -5);
    for (const y of [0.1, 0.9, 1.75]) expect(aimAt(tower, toward(tower, 0, y, -5), [below])?.key, `at ${y} m`).toBe('below');
    expect(aimAt(tower, toward(tower, 0, 3.2, -5), [below])).toBeNull(); // over their head
    expect(aimAt(tower, NORTH, [below])).toBeNull();
    const guard = somebody('guard', 0, -5, { feet: 6, height: 7.8 });
    expect(aimAt(EYE, toward(EYE, 0, 7, -5), [guard])).toMatchObject({ key: 'guard', height: 7.8 });
    expect(aimAt(EYE, NORTH, [guard])).toBeNull();
    // straight up and straight down are looks at nobody, and not at somebody whose place one stands in
    for (const y of [1, -1]) expect(aimAt(EYE, { x: 0, y, z: 0 }, [somebody('here', 0, 0)])).toBeNull();
    expect(aimAt(EYE, NORTH, [somebody('here', 0, 0)])).toBeNull();
  });

  it('is a foe by the boxes that shots at him are tested against, and by his post where a look just misses them', () => {
    const rider = somebody('enemy:7', 0, -10, { kind: 'mountedRaider', standing: 'hostile', height: 3, boxes: '7' });
    // his boxes not measured yet: the post
    expect(aimAt(EYE, NORTH, [rider])!.distance).toBeCloseTo(9.45, 6);
    standFigure('7', { x: 0, y: 1.2, z: -10 }, 0, [{ part: 'body', at: [0, 1, 0], half: [0.3, 0.3, 0.2] }]); // 1.9 to 2.5 m up, on his horse
    const at = aimAt(EYE, toward(EYE, 0, 2.2, -10), [rider])!;
    expect([at.key, at.height]).toEqual(['enemy:7', 3]);
    expect(at.distance).toBeCloseTo(Math.hypot(9.8, 0.6 * 0.98), 3);
    expect(aimAt(EYE, NORTH, [rider])!.distance).toBeCloseTo(9.45, 6); // (his horse)
    // up to the top of his head, in the saddle: nobody's post but a rider's goes as high
    expect(aimAt(EYE, toward(EYE, 0.45, 2.7, -10), [rider])?.key).toBe('enemy:7');
    expect(aimAt(EYE, toward(EYE, 0.45, 2.7, -10), [somebody('walker', 0, -10)])).toBeNull();
    // and what is told of him is what was handed in, less what only the look needed
    expect(aimAt(EYE, NORTH, [{ ...rider, hp: 3, maxHp: 16, known: true }])).toEqual({
      key: 'enemy:7', kind: 'mountedRaider', name: 'enemy:7', standing: 'hostile', hp: 3, maxHp: 16, known: true,
      x: 0, z: -10, distance: expect.any(Number), height: 3,
    });
  });
});
