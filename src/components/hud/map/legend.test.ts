// What the legend of the large map says.
import { describe, expect, it } from 'vitest';
import type { MapMark } from '@/lib/mapMarks';
import { legendOf, lineOf } from './legend';

const mark = (as: MapMark['as']): MapMark => ({ x: 0, z: 0, as });

describe('the signs in it', () => {
  it('are those that are on the map, each once, whoever looks at it first', () => {
    expect(legendOf([])).toEqual([{ as: 'you', name: 'You' }]);
    expect(legendOf([mark('foe'), mark({ find: 'fish' }), mark('ally'), mark('foe'), mark({ find: 'stone' }), mark('goal')]).map(({ name }) => name)).toEqual(['You', 'Your quest', 'Your guards', 'Foes', 'Stone', 'Fish']);
    expect(legendOf([mark('folk'), mark({ find: 'iron' }), mark({ find: 'herb' })])).toEqual([{ as: 'you', name: 'You' }, { as: 'folk', name: 'People' }, { as: { find: 'iron' }, name: 'Iron' }, { as: { find: 'herb' }, name: 'Herbs' }]);
  });

  it('are no pins, for those have their name beside them, nor what is told on the ring of the round map', () => {
    expect(legendOf([mark({ pin: 'keep' }), mark(undefined), { x: 0, z: 0, bead: 'home' }])).toHaveLength(1);
  });
});

describe('the line of its scale', () => {
  it('is as many round meters as there is room for', () => {
    // (a metre is so many rem, and the line is no longer than seven of those)
    expect([0.1, 0.13, 0.2, 0.3, 0.5, 0.8].map((near) => lineOf(near, 7))).toEqual([50, 50, 20, 20, 10, 5]);
    for (const near of [0.04, 0.09, 0.17, 0.31, 0.55]) expect(near * lineOf(near, 7)).toBeLessThanOrEqual(7);
    expect([lineOf(0.0001, 7), lineOf(0, 7), lineOf(9, 7)]).toEqual([500, 500, 5]);
  });
});
