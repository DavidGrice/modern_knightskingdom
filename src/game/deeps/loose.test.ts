// Which jewels lie loose in the Jewel Deeps, and where.
import { describe, expect, it } from 'vitest';
import { hollowAt } from '../brickwork/rock';
import { STONES } from '../crafting/jewels';
import { clashes } from '@/testing/bricks';
import { theDeeps } from '../ownPlaces';
import { GROWS_FOR, looseIn, looseToday, nextLoose, rubbleAt, spotBy } from './loose';
import { CHAMBERS, CRYSTALS, heightOf, STUD } from './plan';

describe('the loose jewels', () => {
  it('are one in every chamber for whoever comes there first', () => {
    expect(looseToday({ dug: {} }, 1).map(({ stone }) => stone)).toEqual(STONES);
  });

  it('are gone when they are dug out, and some days later the next one is loose, by another cluster as often as not', () => {
    const today = (dug: number, day: number) => looseToday({ dug: { ruby: dug } }, day).map(({ stone }) => stone);
    for (let day = 5; day < 5 + GROWS_FOR; day++) expect(today(5, day)).not.toContain('ruby');
    expect(today(5, 5 + GROWS_FOR)).toContain('ruby');
    expect(today(5, 40)).toEqual(STONES); // (it waits)
    expect([5, 6, 7, 8, 20].map((day) => nextLoose({ dug: { ruby: 5, sapphire: 5, emerald: 5, diamond: 5 } }, day))).toEqual([3, 2, 1, 0, 0]);
    expect(nextLoose({ dug: { ruby: 5 } }, 5)).toBe(0);
    // whoever comes for it as soon as it is there finds it by all of the clusters in turn, on whatever day they began
    for (const stone of STONES) {
      const there = CRYSTALS.filter((cluster) => cluster.jewel === stone && spotBy(cluster));
      for (const began of [0, 1, 2]) {
        const by = Array.from({ length: 40 }, (_, i) => looseIn(stone, { dug: { [stone]: began + i * GROWS_FOR } }).by);
        for (const cluster of there) expect(by.filter((one) => one === cluster).length, `${stone} from ${began}, ${cluster.x} ${cluster.z}`).toBeGreaterThan(1);
      }
    }
    // by a small cluster it is a flawed one, by the great one clear, and none is perfect
    for (const stone of STONES) {
      for (let day = 0; day < 40; day++) {
        const { jewel, by: cluster } = looseIn(stone, { dug: { [stone]: day } });
        expect([jewel.stone, cluster.jewel, jewel.cut]).toEqual([stone, stone, cluster.great ? 'clear' : 'flawed']);
      }
    }
  });

  it('lie by their cluster, on the bare floor of the chamber, whichever cluster it is; but there are some that nobody gets to', () => {
    const { rock, works, crystals } = theDeeps(), clusters = CRYSTALS.filter(spotBy);
    expect(CRYSTALS.length - clusters.length).toBeLessThan(5);
    for (const stone of STONES) expect(clusters.filter(({ jewel, great }) => jewel === stone && great)).toHaveLength(1);
    for (const cluster of clusters) {
      const { x, y, z } = spotBy(cluster)!, room = CHAMBERS[cluster.jewel];
      expect(Math.hypot(x / STUD - cluster.x, z / STUD - cluster.z), `${cluster.x} ${cluster.z}`).toBeLessThan(7);
      expect(hollowAt(rock, Math.floor(x / STUD), Math.floor(z / STUD))![0]).toBe(room.floor);
      expect(y).toBe(heightOf(room.floor));
      // and the rubble it lies on is in nothing else
      const near = [...works, ...crystals].filter(({ at }) => Math.hypot(at[0] - x / STUD, at[2] - z / STUD) < 12);
      expect(near.length).toBeGreaterThan(0);
      expect(clashes([...near, ...rubbleAt({ x, y, z })]).filter((two) => two.includes('l614100'))).toEqual([]);
    }
  });
});
